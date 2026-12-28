import { PLATFORMS, RATIOS } from './constants'
import { contrast, lumHex, nearest, pick, ratioL } from './color'
import { backPanel, chooseLogo, compose, type ComposeInput, contentOf, fontUsable, logoOptions, logoToDoc, MIN_LOGO_SHARE, usable } from './compose'
import { type Box, type Env, clearSpace, layoutText, logoBox, measure, type Measured, overlap } from './render'
import type { BrandKit, CanvasDoc, CheckResult, H, Platform, V } from './types'

export function docColors(d: CanvasDoc): string[] {
  return [...new Set([d.bg, ...d.panels.map(p => p.color), ...d.elements.map(e => e.color), ...d.texts.map(t => t.color), ...(d.photo?.scrim ? [d.photo.scrim] : [])])]
}
export const paletteHexes = (k: BrandKit) => k.colors.filter(c => c.state === 'approved').map(c => c.hex)
export const strayColors = (d: CanvasDoc, k: BrandKit) => { const ok = new Set(paletteHexes(k)); return docColors(d).filter(c => !ok.has(c)) }
export const badFonts = (d: CanvasDoc, k: BrandKit) => { const ok = new Set(k.fonts.filter(fontUsable).map(f => f.css)); return [...new Set(d.texts.filter(t => t.text.trim() && !ok.has(t.font)).map(t => t.font))] }
export function badElements(d: CanvasDoc, k: BrandKit) {
  return d.elements.map(e => ({ e, rec: k.elements.find(x => x.id === e.element_id) })).filter(({ rec }) => !rec || !usable(rec))
}
/** Rules 1 + 4: official file, allowed size, allowed slot, clear space, allowed background. */
export function logoProblem(d: CanvasDoc, k: BrandKit, m: Measured): string | null {
  const l = d.logo
  if (!l) return 'لا لوجو في التصميم.'
  const rec = k.elements.find(e => e.id === l.element_id)
  if (!rec || !usable(rec) || rec.category !== 'logo') return 'نسخة اللوجو غير معتمدة أو مهجورة.'
  if (l.size < (rec.logo?.min_digital_px ?? l.min_px)) return `حجم اللوجو ${Math.round(l.size)}px أقل من الحد الأدنى ${rec.logo?.min_digital_px}px.`
  if (l.size > 1080 * MIN_LOGO_SHARE) return 'حجم اللوجو أكبر من النطاق المسموح (30% من العرض).'
  const box = logoBox(l, d), c = clearSpace(l)
  for (const [id, b] of Object.entries(m.boxes)) if (overlap(b, box, c)) return `نص «${id === 'headline' ? 'العنوان' : id === 'sub' ? 'السطر الثانوي' : 'الإجراء'}» داخل المساحة الحرة حول اللوجو.`
  const bg = rec.logo?.allowed_backgrounds
  if (bg === 'light' && m.logoLum.lo < 0.3) return 'النسخة المخصّصة للأسطح الفاتحة موضوعة على خلفية داكنة أو مزدحمة.'
  if (bg === 'dark' && m.logoLum.hi > 0.2) return 'النسخة المخصّصة للأسطح الداكنة موضوعة على خلفية فاتحة أو مزدحمة.'
  return null
}
export function safeOverflow(d: CanvasDoc, m: Measured) {
  const R = RATIOS[d.ratio]; let worst = 0
  for (const b of Object.values(m.boxes)) worst = Math.max(worst, R.side - b.x, R.top - b.y, b.x + b.w - (R.w - R.side), b.y + b.h - (R.h - R.bottom))
  return Math.max(0, Math.round(worst - 1))
}
const TN: Record<string, string> = { headline: 'العنوان', sub: 'السطر الثانوي', cta: 'الإجراء' }
/** Two text blocks printed over each other read as neither. */
export function textClash(m: Measured): string | null {
  const b = Object.entries(m.boxes)
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) if (overlap(b[i][1], b[j][1], -4)) return `«${TN[b[i][0]]}» فوق «${TN[b[j][0]]}».`
  return null
}
export function runChecks(d: CanvasDoc, k: BrandKit, m: Measured, platform: Platform): CheckResult[] {
  const out: CheckResult[] = [], push = (n: number, id: string, title: string, level: CheckResult['level'], bad: string | null, good: string, fix?: string) => out.push({ n, id, title, level, verdict: bad ? level : 'pass', detail: bad ?? good, fix: bad ? fix : undefined })
  const stray = strayColors(d, k), fonts = badFonts(d, k), els = badElements(d, k), style = k.styles.find(s => s.id === d.style_id)
  push(1, 'colors', 'كل الألوان من لوحة البراند', 'stop', stray.length ? `خارج اللوحة: ${stray.join('، ')}` : null, `${docColors(d).length} ألوان، كلها من اللوحة.`, 'استبدل بأقرب لون من اللوحة')
  push(2, 'fonts', 'الخطوط معتمدة ومرفوعة', 'stop', fonts.length ? 'خط غير معتمد أو بلا ملف.' : null, 'كل النصوص بخطوط معتمدة.', 'استخدم خط البراند')
  push(3, 'logo', 'اللوجو في موضع مسموح وبحجم داخل النطاق', 'stop', logoProblem(d, k, m), `${Math.round(d.logo?.size ?? 0)}px، ومساحته الحرة محفوظة.`, 'أعده إلى أقرب موضع صالح')
  push(4, 'elements', 'لا عنصر محظور أو مهجور في التصميم', 'stop', els.length ? `${els.map(x => x.rec?.name ?? 'عنصر محذوف').join('، ')} غير مسموح.` : null, `عدد العناصر من المكتبة: ${d.elements.length + (d.logo ? 1 : 0)}.`, 'احذف العنصر المخالف')
  push(5, 'accent', 'سقف التمييز ≤ 5%', 'warn', m.accentPct > 5 ? `التمييز ${m.accentPct.toFixed(1)}% من المساحة، والسقف 5%.` : null, `${m.accentPct.toFixed(1)}% من 5%.`, 'قلّل التمييز')
  const cs = Object.values(m.contrast), low = cs.length ? Math.min(...cs) : 21
  push(6, 'contrast', 'تباين النص مع خلفيته ≥ 4.5 : 1', 'warn', low < 4.5 ? `أقل تباين مقاس ${low.toFixed(1)} : 1.` : null, cs.length ? `أقل تباين مقاس ${low.toFixed(1)} : 1.` : 'لا نص في التصميم.', 'اختر أقرب لون يجتاز')
  const over = safeOverflow(d, m)
  push(7, 'safe', 'النص داخل المنطقة الآمنة', 'warn', over ? `النص خارج المنطقة الآمنة بمقدار ${over}px.` : textClash(m), 'كل النص داخل المنطقة الآمنة، ولا نص فوق نص.', 'أعد الترتيب داخل المنطقة')
  const undoc = [...d.elements.map(e => e.element_id), d.logo?.element_id].map(id => k.elements.find(e => e.id === id)).filter(e => e && (!e.function || !e.why)).map(e => e!.name)
  const palDoc = docColors(d).map(h => k.colors.find(c => c.hex === h)).filter(c => c && (!c.role || !c.why)).map(c => c!.name)
  const un = [...new Set([...undoc, ...palDoc])]
  push(8, 'documented', 'كل العناصر موثّقة (وظيفة وسبب)', 'info', un.length ? `يحتاج توثيقاً: ${un.join('، ')}.` : null, 'كل العناصر موثّقة.')
  push(9, 'style', 'النمط مسموح لهذا البراند', 'stop', !style ? 'النمط غير موجود.' : style.blocked_reason ? style.blocked_reason : !style.allowed ? `نمط «${style.name}» غير مسموح لهذا البراند.` : null, `نمط «${style?.name ?? ''}» مسموح.`)
  const pr = PLATFORMS[platform]
  push(10, 'ratio', 'المقاس مطابق للمنصة', 'info', pr.ratios.includes(d.ratio) ? null : `${d.ratio} ليس من مقاسات ${pr.name}. الأنسب ${pr.ratios[0]}.`, `${d.ratio} مدعوم على ${pr.name}.`)
  return out
}
export const checkDoc = (d: CanvasDoc, k: BrandKit, env: Env, platform: Platform) => { const m = measure(d, env, k.colors.find(c => c.group === 'accent' && c.state === 'approved')?.hex ?? null); return { measured: m, results: runChecks(d, k, m, platform) } }

export function logoSlots(d: CanvasDoc, k: BrandKit, env: Env): { v: V; h: H; ok: boolean; reason: string | null }[] {
  const out = []
  for (const v of ['top', 'middle', 'bottom'] as V[]) for (const h of ['right', 'center', 'left'] as H[]) {
    if (!d.logo) { out.push({ v, h, ok: false, reason: 'لا لوجو' }); continue }
    const c = { ...d, logo: { ...d.logo, v, h } }, reason = logoProblem(c, k, measure(c, env, null))
    out.push({ v, h, ok: !reason, reason })
  }
  return out
}
export function applyFix(id: string, src: CanvasDoc, k: BrandKit, env: Env): CanvasDoc {
  const d: CanvasDoc = structuredClone(src), R = RATIOS[d.ratio], ctx = env.canvas(8, 8).getContext('2d')
  if (id === 'colors') {
    const pal = k.colors.filter(c => c.state === 'approved'), fix = (h: string) => (pal.some(c => c.hex === h) ? h : nearest(h, pal)?.hex ?? h)
    d.bg = fix(d.bg); d.panels.forEach(p => (p.color = fix(p.color))); d.elements.forEach(e => (e.color = fix(e.color))); d.texts.forEach(t => (t.color = fix(t.color))); if (d.photo?.scrim) d.photo.scrim = fix(d.photo.scrim)
  }
  if (id === 'fonts') { const ok = k.fonts.filter(fontUsable), css = new Set(ok.map(f => f.css)); d.texts.forEach(t => { if (!css.has(t.font)) t.font = (ok.find(f => f.role === (t.role === 'headline' ? 'heading' : 'body')) ?? ok[0])?.css ?? t.font }) }
  if (id === 'elements') { const bad = new Set(badElements(d, k).map(x => x.e)); d.elements = d.elements.filter(e => !bad.has(e)) }
  if (id === 'logo') {
    const cur = d.logo ?? { v: 'bottom' as V, h: 'left' as H, size: 120 }, vs: V[] = ['top', 'middle', 'bottom'], hs: H[] = ['right', 'center', 'left']
    const slots = vs.flatMap(v => hs.map(h => ({ v, h, d: Math.abs(vs.indexOf(v) - vs.indexOf(cur.v)) + Math.abs(hs.indexOf(h) - hs.indexOf(cur.h)) }))).sort((a, b) => a.d - b.d)
    for (const size of [Math.min(cur.size, 1080 * MIN_LOGO_SHARE), 0]) for (const s of slots) for (const e of logoOptions(k.elements)) {
      const t = { ...d, logo: logoToDoc(e, s.v, s.h, size) }
      if (!logoProblem(t, k, measure(t, env, null))) return t
    }
    // Nowhere on the photo is quiet enough: give the official file its own plain plate in a permitted colour.
    for (const s of slots) for (const e of logoOptions(k.elements)) {
      const logo = logoToDoc(e, s.v, s.h, cur.size), b = logoBox(logo, d), c = clearSpace(logo), color = pick(k.colors, e.logo!.allowed_backgrounds === 'dark' ? 'primary' : 'surface')
      const t = { ...d, logo, panels: [...d.panels.slice(0, 5), { x: Math.round(b.x - c), y: Math.round(b.y - c), w: Math.round(b.w + 2 * c), h: Math.round(b.h + 2 * c), color }] }
      if (!logoProblem(t, k, measure(t, env, null))) return t
    }
  }
  if (id === 'accent') { const ac = pick(k.colors, 'accent'), big = d.elements.filter(e => e.color === ac).sort((a, b) => b.w * b.h - a.w * a.h); if (d.bg === ac) d.bg = pick(k.colors, 'surface'); else if (big[0]) big[0].color = pick(k.colors, 'primary'); d.panels.forEach(p => { if (p.color === ac) p.color = pick(k.colors, 'surface') }); return applyFix('contrast', d, k, env) }
  if (id === 'contrast') {
    const m = measure(d, env, null), pal = k.colors.filter(c => c.state === 'approved' && ['primary', 'surface', 'secondary'].includes(c.group))
    for (const t of d.texts) if ((m.contrast[t.id] ?? 21) < 4.5) {
      const L = m.under[t.id], worst = (h: string) => { const c = L.map(v => ratioL(v, lumHex(h))).sort((a, b) => a - b); return c[Math.floor(c.length * 0.1)] ?? 21 }
      const best = pal.sort((a, b) => worst(b.hex) - worst(a.hex))[0]; if (best) t.color = best.hex
    }
    if (Object.values(measure(d, env, null).contrast).some(c => c < 4.5)) backPanel(d, ctx, pick(k.colors, 'surface'), k)
  }
  if (id === 'safe') { for (const t of d.texts) clampText(t, d, ctx); restack(d, ctx) }
  return d
}
/** Compose, then make sure the logo landed somewhere its own record allows. */
export function design(i: ComposeInput): CanvasDoc {
  const d = compose(i); return logoProblem(d, i.kit, measure(d, i.env, null)) ? applyFix('logo', d, i.kit, i.env) : d
}
/** Text can move, but never out of the safe area. Returns true when it had to be held at the edge. */
export function clampText(t: CanvasDoc['texts'][number], d: Pick<CanvasDoc, 'ratio'>, ctx: any): boolean {
  const R = RATIOS[d.ratio], maxW = R.w - 2 * R.side, maxH = R.h - R.top - R.bottom, x0 = t.x, y0 = t.y
  t.w = Math.min(t.w, maxW)
  let b: Box = layoutText(ctx, t).box
  while ((b.h > maxH || b.w > maxW) && t.size > 24) { t.size -= 2; b = layoutText(ctx, t).box }
  t.x += Math.max(0, R.side - b.x) - Math.max(0, b.x + b.w - (R.w - R.side)); t.y += Math.max(0, R.top - b.y) - Math.max(0, b.y + b.h - (R.h - R.bottom))
  t.x = Math.round(t.x); t.y = Math.round(t.y)
  return Math.abs(t.x - x0) > 1 || Math.abs(t.y - y0) > 1
}
/** After one block changes size, the blocks under it keep their distance, and the stack stays off the photo and inside the safe area. */
export function restack(d: CanvasDoc, ctx: any, changed?: { id: string; before: Box }) {
  const live = () => d.texts.filter(t => t.text.trim()).map(t => ({ t, b: layoutText(ctx, t).box })).sort((a, b) => a.b.y - b.b.y), meet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w
  // A divider belongs to the text it sits next to, so it travels with that edge.
  const at0 = live().map(x => (changed && x.t.id === changed.id ? { t: x.t, b: changed.before } : x))
  const ties = d.elements.filter(e => e.h <= 20 && e.w > e.h).flatMap(e => at0.flatMap(x => (meet({ x: e.x, y: 0, w: e.w, h: 0 }, x.b) ? [{ e, t: x.t, top: true, gap: e.y - x.b.y }, { e, t: x.t, top: false, gap: e.y - x.b.y - x.b.h }] : [])).filter(z => (z.top ? z.gap <= 0 : z.gap >= -8) && Math.abs(z.gap) < 90).sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap)).slice(0, 1))
  stack(d, ctx, live, meet, changed)
  for (const z of ties) { const b = layoutText(ctx, z.t).box; z.e.y = Math.round((z.top ? b.y : b.y + b.h) + z.gap) }
}
function stack(d: CanvasDoc, ctx: any, live: () => { t: CanvasDoc['texts'][number]; b: Box }[], meet: (a: Box, b: Box) => boolean, changed?: { id: string; before: Box }) {
  const R = RATIOS[d.ratio]
  if (changed) { const h = d.texts.find(t => t.id === changed.id); if (h) clampText(h, d, ctx) }
  if (changed) { const c = live().find(x => x.t.id === changed.id); if (c) { const old = changed.before.y + changed.before.h, by = c.b.y + c.b.h - old; for (const x of live()) if (x.t !== c.t && x.b.y >= old - 4 && meet(x.b, c.b)) x.t.y += Math.round(by) } }
  const p = d.photo, framed = p && (p.w < R.w * 0.98 || p.h < R.h * 0.98), first = live()[0]?.b, below = framed && first && first.y < p.y, lo = framed && !below && p.y + p.h < R.h * 0.8 && first && first.y >= p.y + p.h - 20 ? p.y + p.h + 12 : R.top, hi = below && p.y > R.top + 120 ? p.y - 12 : R.h - R.bottom
  let packed = false
  for (let n = 0; n < 120; n++) {
    let l = live(); if (!l.length) return
    for (let i = 1; i < l.length; i++) for (let j = 0; j < i; j++) { const a = l[j].b, b = l[i].b; if (meet(a, b) && b.y < a.y + a.h + 4) { l[i].t.y += Math.round(a.y + a.h + 8 - b.y); l = live() } }
    const top = Math.min(...l.map(x => x.b.y)), bot = Math.max(...l.map(x => x.b.y + x.b.h)), up = Math.max(0, Math.min(bot - hi, top - lo)); if (up) l.forEach(x => (x.t.y -= Math.round(up)))
    if (bot - up <= hi + 1) return
    const big = l.reduce((a, b) => (b.t.size > a.t.size ? b : a)); if (big.t.size <= 28) {
      // Nothing left to shrink: close the gaps instead of spilling over the edge.
      if (packed) return
      packed = true; l.forEach(x => (x.t.leading = Math.min(x.t.leading, 1.2))); l = live(); let y = Math.max(lo, hi - l.reduce((n, x) => n + x.b.h + 6, 0)); for (const x of l) { x.t.y += Math.round(y - x.b.y); y += x.b.h + 6 } continue
    }
    const h0 = big.b.h; big.t.size -= 2; const cut = h0 - layoutText(ctx, big.t).box.h; for (const x of l) if (x.t !== big.t && x.b.y > big.b.y) x.t.y -= Math.round(cut)
  }
}
export { contentOf, contrast, chooseLogo }
