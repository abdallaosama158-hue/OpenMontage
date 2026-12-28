import { RATIOS, primitiveName } from './constants'
import { inkOn, lumHex, pick, ratioL } from './color'
import { type Box, type Env, layoutText, logoBox, measure } from './render'
import type { BrandFont, BrandKit, CanvasDoc, DocElement, DocLogo, FontRole, H, LibraryElement, PhotoRef, Ratio, Style, Template, TextBlock, V } from './types'

export interface Content { headline: string; sub: string; cta: string }
export interface Missing { need: string; message: string }
export const MIN_LOGO_SHARE = 0.3

export const usable = (e: LibraryElement) => e.state === 'approved' && !e.forbidden_in.includes('الاستوديو') && e.importance > 1
export const fontUsable = (f: BrandFont) => !!f.file_url
export function fontFor(fonts: BrandFont[], role: FontRole) {
  const live = fonts.filter(fontUsable)
  return live.find(f => f.role === role) ?? (role === 'serif' ? undefined : live.find(f => f.role === 'heading') ?? live[0])
}
function findEl(els: LibraryElement[], need: string) {
  const ok = els.filter(usable).sort((a, b) => b.importance - a.importance)
  if (need === 'pattern' || need === 'icon') return ok.find(e => e.category === need && (e.primitive || e.file_url))
  return ok.find(e => e.primitive === need)
}
export function missingFor(style: Style, kit: BrandKit): Missing | null {
  for (const need of style.definition.requires ?? []) if (!findEl(kit.elements, need)) {
    const n = primitiveName(need)
    return { need, message: `هذا التكوين يحتاج «${n}»، ومكتبة البراند ليس فيها «${n}».` }
  }
  return null
}
export const logoOptions = (els: LibraryElement[]) => els.filter(e => e.category === 'logo' && usable(e) && e.file_url && e.logo)
export function chooseLogo(els: LibraryElement[], bgLum: number): LibraryElement | undefined {
  const o = logoOptions(els).sort((a, b) => b.importance - a.importance)
  return o.find(e => e.logo!.allowed_backgrounds === 'both') ?? o.find(e => e.logo!.allowed_backgrounds === (bgLum > 0.35 ? 'light' : 'dark')) ?? o[0]
}
export const logoToDoc = (e: LibraryElement, v: V, h: H, size: number): DocLogo => ({
  element_id: e.id, version: e.version, src: e.file_url!, aspect: e.logo!.aspect, min_px: e.logo!.min_digital_px, bg: e.logo!.allowed_backgrounds, v, h, size: Math.max(size, e.logo!.min_digital_px),
})

export interface ComposeInput { ratio: Ratio; style: Style; template: Template; kit: BrandKit; content: Content; photo: PhotoRef | null; env: Env }
export function compose(i: ComposeInput): CanvasDoc {
  const { ratio, style, kit, content, env } = i, p = style.definition.params, R = RATIOS[ratio], wide = ratio === '16:9'
  const template: Template = !i.photo ? 'type' : i.template
  const photo = template === 'type' ? null : i.photo
  const ctx = env.canvas(8, 8).getContext('2d')
  const C: Box = { x: R.side + p.margin, y: R.top + p.margin * 0.5, w: R.w - 2 * (R.side + p.margin), h: R.h - R.top - R.bottom - p.margin }
  const gap = { tight: 20, medium: 32, generous: 56 }[p.gap]
  let bg = pick(kit.colors, p.bg)
  const surface = pick(kit.colors, 'surface'), accent = pick(kit.colors, 'accent'), border = pick(kit.colors, 'border'), shade = pick(kit.colors, 'shade')
  const doc: CanvasDoc = { ratio, style_id: style.id, style_version: style.version, template, bg, photo: null, panels: [], elements: [], texts: [], logo: null }
  const add = (need: string, role: string, b: Box, color: string, x: Partial<DocElement> = {}) => {
    const e = findEl(kit.elements, need); if (!e) return false
    doc.elements.push({ element_id: e.id, version: e.version, role, primitive: e.primitive, src: e.file_url, ...b, color, z: 'back', opacity: 1, ...x }); return true
  }
  const heading = fontFor(kit.fonts, p.font === 'serif' ? 'serif' : 'heading') ?? fontFor(kit.fonts, 'heading'), body = fontFor(kit.fonts, 'body') ?? heading
  let align: H = p.align
  const mk = (role: TextBlock['role'], text: string): TextBlock => {
    const f = role === 'headline' ? heading : body
    return { id: role, role, text, x: C.x, y: C.y, w: C.w, size: role === 'headline' ? p.headline : p.body, weight: role === 'headline' ? p.weight : role === 'cta' ? 700 : 400, leading: role === 'headline' ? p.leading : 1.6, tracking: role === 'headline' ? p.tracking : 0, align, color: '', font: f?.css ?? 'sans-serif' }
  }
  const head = mk('headline', content.headline), sub = mk('sub', content.sub), cta = mk('cta', content.cta)
  const texts = doc.texts = [head, sub, cta]
  const height = (b: TextBlock) => (b.text.trim() ? layoutText(ctx, b).h : 0)
  const total = () => { const hs = texts.map(height).filter(Boolean); return hs.reduce((a, b) => a + b, 0) + gap * Math.max(0, hs.length - 1) }
  const fit = (w: number, maxH: number) => {
    texts.forEach(b => (b.w = w))
    const longest = () => { ctx.font = `${head.weight} ${head.size}px ${head.font}`; return Math.max(0, ...head.text.split(/\s+/).map(x => ctx.measureText(x).width as number)) }
    while (head.size > 40 && (longest() > w || total() > maxH)) head.size -= 4
    while (sub.size > 24 && total() > maxH) { sub.size -= 2; cta.size = sub.size }
  }
  const flow = (b: Box, at: 'start' | 'middle' | 'end') => {
    fit(b.w, b.h)
    let y = at === 'start' ? b.y : at === 'end' ? b.y + b.h - total() : b.y + Math.max(0, (b.h - total()) / 2)
    for (const t of texts) { t.x = b.x; t.align = align; t.y = y; const h = height(t); if (h) y += h + gap }
    return y - gap
  }
  // Logo
  const bgL = lumHex(bg), logoEl = chooseLogo(kit.elements, bgL)
  const setLogo = (v: V, h: H, L = bgL) => { const e = L === bgL ? logoEl : chooseLogo(kit.elements, L); doc.logo = e ? logoToDoc(e, v, h, Math.round(p.logoScale * 1080)) : null; return doc.logo ? logoBox(doc.logo, doc) : { x: 0, y: p.logoV === 'top' ? R.top : R.h - R.bottom, w: 0, h: 0 } }
  const pad = 48
  const put = (b: Box, shape = p.photoShape) => { doc.photo = { ...photo!, ...b, shape, fx: p.photoFx, scrim: null } }
  const inks = (on: string) => { texts.forEach(t => (t.color = inkOn(kit.colors, on))) }
  inks(bg)

  if (template === 'type') {
    const lb = setLogo(p.logoV, p.logoH)
    const r = { ...C }
    const icon = p.ornaments.find(o => o === 'icon' || o === 'icon-big')
    if (lb.h) { if (p.logoV === 'top') { r.y = Math.max(C.y, lb.y + lb.h + pad); r.h = C.y + C.h - r.y } else r.h = Math.min(C.h, lb.y - pad - C.y) }
    const isz = icon === 'icon-big' ? 260 : 120, hasIcon = icon && findEl(kit.elements, 'icon')
    if (hasIcon) { r.y += isz + gap; r.h -= isz + gap }
    flow(r, align === 'center' ? 'middle' : p.logoV === 'top' ? 'end' : hasIcon ? 'start' : 'middle')
    if (hasIcon) add('icon', 'icon', { x: align === 'right' ? r.x + r.w - isz : align === 'center' ? r.x + (r.w - isz) / 2 : r.x, y: head.y - isz - gap * 0.6, w: isz, h: isz }, inkOn(kit.colors, bg))
  } else if (template === 'stack') {
    if (wide) {
      const side: H = align === 'left' ? 'left' : 'right', half = R.w / 2
      const lb = setLogo(p.logoV === 'middle' ? 'bottom' : p.logoV, side)
      const r = { x: side === 'right' ? half + 40 : R.side, y: C.y, w: half - R.side - 40, h: C.h }
      if (align === 'center') align = 'right'
      if (lb.h) { if (doc.logo!.v === 'top') { r.y = lb.y + lb.h + pad; r.h = C.y + C.h - r.y } else r.h = lb.y - pad - r.y }
      flow(r, 'middle')
      const inset = p.photoShape !== 'rect' && p.photoShape !== 'full' ? 64 : 0
      put({ x: (side === 'right' ? 0 : half) + inset, y: inset, w: half - 2 * inset, h: R.h - 2 * inset })
    } else {
      const lb = setLogo(p.logoV, p.logoH), top = p.logoV === 'top' && lb.h ? Math.max(C.y, lb.y + lb.h + pad) : C.y
      const end = flow({ x: C.x, y: top, w: C.w, h: R.h * 0.4 }, 'start')
      const y = end + pad, bottom = p.logoV === 'bottom' && lb.h ? lb.y - pad : null
      const bleed = p.photoShape === 'rect' || p.photoShape === 'full' || p.photoShape === 'cut'
      const b = bleed ? { x: 0, y, w: R.w, h: (bottom ?? R.h) - y } : { x: C.x, y, w: C.w, h: (bottom ?? R.h - R.bottom) - y }
      if (p.photoShape === 'arch') { const w = Math.min(b.w, b.h * 0.9); b.x += (b.w - w) / 2; b.w = w }
      put(b)
    }
  } else if (template === 'strip') {
    if (align === 'center') align = 'right'
    const lh: H = align === 'right' ? 'left' : 'right', lb = setLogo('bottom', lh)
    const w = R.w - 2 * R.side - (lb.w ? lb.w + pad : 0), maxH = R.h * (wide ? 0.4 : 0.32)
    fit(w, maxH)
    const h = Math.max(total(), lb.h), y = R.h - R.bottom - h
    flow({ x: align === 'right' ? R.w - R.side - w : R.side, y, w, h }, 'middle')
    const top = y - pad
    put({ x: 0, y: 0, w: R.w, h: top }, p.photoShape === 'multi' ? 'multi' : 'full')
    doc.panels.push({ x: 0, y: top, w: R.w, h: R.h - top, color: bg })
  } else {
    put({ x: 0, y: 0, w: R.w, h: R.h }, 'full')
    const sp = photo!.analysis.space
    const zone = p.scrim ? 'bottom' : wide ? (Math.max(sp.left, sp.right) > Math.max(sp.top, sp.bottom) * 0.8 ? (sp.right >= sp.left ? 'right' : 'left') : sp.top >= sp.bottom ? 'top' : 'bottom') : sp.top >= sp.bottom ? 'top' : 'bottom'
    const free = Math.min(0.5, Math.max(0.3, sp[zone]))
    const r: Box = zone === 'top' ? { ...C, h: R.h * free - C.y + 40 } : zone === 'bottom' ? { ...C, y: R.h * (1 - free), h: C.y + C.h - R.h * (1 - free) } : { ...C, x: zone === 'right' ? R.w * (1 - Math.max(0.4, free)) : C.x, w: R.w * Math.max(0.4, free) - R.side }
    r.h = Math.max(r.h, 260); if (zone === 'bottom') r.y = C.y + C.h - r.h
    flow(r, zone === 'top' ? 'start' : zone === 'bottom' ? 'end' : 'middle')
    const v: V = zone === 'top' ? 'bottom' : zone === 'bottom' ? 'top' : 'bottom'
    setLogo(v, zone === 'right' ? 'left' : zone === 'left' ? 'right' : p.logoH)
    if (p.scrim) { doc.photo!.scrim = pick(kit.colors, 'primary'); texts.forEach(t => (t.color = inkOn(kit.colors, doc.photo!.scrim!))) }
    if (p.ornaments.includes('panel')) backPanel(doc, ctx, surface, kit)
    const m = measure(doc, env, null)
    if (!p.scrim && !doc.panels.length) {
      const L = Object.values(m.under).flat(), mean = L.reduce((a, b) => a + b, 0) / Math.max(1, L.length)
      const opts = [pick(kit.colors, 'primary'), surface].sort((a, b) => ratioL(lumHex(b), mean) - ratioL(lumHex(a), mean))
      texts.forEach(t => (t.color = opts[0]))
      const c = measure(doc, env, null).contrast
      if (Object.values(c).some(v => v < 4.5)) backPanel(doc, ctx, bg, kit)
    }
    if (doc.logo) { const e = chooseLogo(kit.elements, m.logoLum.mean); if (e) doc.logo = logoToDoc(e, doc.logo.v, doc.logo.h, doc.logo.size) }
  }

  // Ornaments: every one is a library record. If the record is absent, it is simply not drawn.
  const ink = inkOn(kit.colors, bg), flat = template !== 'space'
  for (const o of p.ornaments) {
    if (o === 'grid' && flat) add('grid', 'grid', { x: R.side, y: 0, w: R.w - 2 * R.side, h: R.h }, border, { opacity: 0.35, thick: 1 })
    if (o === 'rule' && flat && template !== 'strip' && head.text.trim()) add('rule', 'rule', { x: C.x, y: Math.max(8, head.y - gap * 0.6), w: C.w, h: 2 }, ink)
    if (o === 'frame') add('frame', 'frame', { x: 24, y: 24, w: R.w - 48, h: R.h - 48 }, ink, { z: 'front', thick: 4 })
    if (o === 'frame-thick') add('frame', 'frame', { x: 0, y: 0, w: R.w, h: R.h }, ink, { z: 'front', thick: 28 })
    if (o === 'frame-offset') { add('frame', 'frame', { x: 28, y: 28, w: R.w - 64, h: R.h - 64 }, ink, { z: 'front', thick: 4 }); add('frame', 'frame', { x: 38, y: 38, w: R.w - 64, h: R.h - 64 }, border, { thick: 4 }) }
    if (o === 'pattern') add('pattern', 'pattern', { x: 0, y: 0, w: R.w, h: R.h }, border, { opacity: 0.5, thick: 1 })
    if (o === 'bars') add('bars', 'bars', { x: 0, y: flat && doc.photo ? doc.photo.y - 60 : R.h * 0.72, w: R.w, h: 220 }, border, { opacity: 0.6 })
    if (o === 'curve') add('curve', 'curve', { x: -R.w * 0.2, y: R.h * 0.45, w: R.w * 0.95, h: R.h * 0.5 }, shade)
    if (o === 'icon-big' && doc.photo) add('icon', 'icon', { x: align === 'left' ? R.w - R.side - 120 : R.side, y: doc.photo.y + (flat ? 24 : R.top), w: 120, h: 120 }, ink)
    if (o === 'block' && template === 'type' && sub.text.trim()) { const b = layoutText(ctx, sub), q = 28; add('block', 'block', { x: C.x - q, y: sub.y - q, w: C.w + 2 * q, h: b.h + 2 * q }, shade); sub.color = inkOn(kit.colors, shade) }
  }
  if (p.accentUse === 'line' && flat && head.text.trim()) { const h = height(head); add('rule', 'accent', { x: align === 'right' ? head.x + head.w - 96 : align === 'center' ? head.x + (head.w - 96) / 2 : head.x, y: head.y + h + gap / 2 - 5, w: 96, h: 6 }, accent, { z: 'front' }) }
  if (p.accentUse === 'badge' && cta.text.trim()) { const b = layoutText(ctx, cta).box; if (add('badge', 'accent', { x: b.x - 24, y: b.y - 6, w: b.w + 48, h: b.h + 12 }, accent, { z: 'front' })) cta.color = inkOn(kit.colors, accent) }
  // Tidy geometry so stored documents stay readable.
  const round = (o: any) => { for (const k of ['x', 'y', 'w', 'h']) if (k in o) o[k] = Math.round(o[k]) }
  ;[...doc.texts, ...doc.elements, ...doc.panels, ...(doc.photo ? [doc.photo] : [])].forEach(round)
  return doc
}
export function backPanel(doc: CanvasDoc, ctx: any, color: string, kit: BrandKit) {
  const bs = doc.texts.filter(t => t.text.trim()).map(t => layoutText(ctx, t).box); if (!bs.length) return
  const q = 36, x = Math.min(...bs.map(b => b.x)) - q, y = Math.min(...bs.map(b => b.y)) - q
  doc.panels = [...doc.panels.slice(0, 4), { x, y, w: Math.max(...bs.map(b => b.x + b.w)) + q - x, h: Math.max(...bs.map(b => b.y + b.h)) + q - y, color }]
  doc.texts.forEach(t => (t.color = inkOn(kit.colors, color)))
}
/** Keeps the user's text; only the rules change. */
export const contentOf = (d: CanvasDoc | null | undefined): Content => { const g = (r: string) => d?.texts.find(t => t.role === r)?.text ?? ''; return { headline: g('headline'), sub: g('sub'), cta: g('cta') } }
