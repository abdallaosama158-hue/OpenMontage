import { ICONS, RATIOS } from './constants'
import { contrast, lum, ratioL, rgb } from './color'
import type { CanvasDoc, DocElement, DocLogo, TextBlock } from './types'

/** Thin seam so the browser and the server (Skia) draw with exactly this code. */
export interface Env { canvas(w: number, h: number): any; image(url: string): any | undefined; path(d: string): any }
export interface Box { x: number; y: number; w: number; h: number }

const ARABIC = /[\u0600-\u06FF]/
export const fontCss = (b: Pick<TextBlock, 'weight' | 'size' | 'font'>) => `${b.weight} ${b.size}px ${b.font}`
function setup(ctx: any, b: TextBlock) {
  ctx.font = fontCss(b)
  ctx.direction = ARABIC.test(b.text) || !b.text ? 'rtl' : 'ltr'
  // Letter-spacing breaks Arabic joins, so it applies to Latin text only.
  if ('letterSpacing' in ctx) ctx.letterSpacing = ARABIC.test(b.text) ? '0px' : `${(b.tracking * b.size).toFixed(2)}px`
}
export function layoutText(ctx: any, b: TextBlock): { lines: string[]; widths: number[]; h: number; box: Box } {
  setup(ctx, b)
  const lines: string[] = []
  for (const para of b.text.split('\n')) {
    let cur = ''
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = cur ? cur + ' ' + word : word
      if (cur && ctx.measureText(next).width > b.w) { lines.push(cur); cur = word } else cur = next
    }
    lines.push(cur)
  }
  const widths = lines.map(l => ctx.measureText(l).width as number)
  const w = Math.max(0, ...widths), h = lines.length * b.size * b.leading
  const x = b.align === 'right' ? b.x + b.w - w : b.align === 'center' ? b.x + (b.w - w) / 2 : b.x
  return { lines, widths, h, box: { x, y: b.y, w, h } }
}
export function logoBox(l: DocLogo, doc: Pick<CanvasDoc, 'ratio'>): Box {
  const R = RATIOS[doc.ratio], w = l.aspect >= 1 ? l.size : l.size * l.aspect, h = l.aspect >= 1 ? l.size / l.aspect : l.size
  return {
    w, h,
    x: l.h === 'left' ? R.side : l.h === 'right' ? R.w - R.side - w : (R.w - w) / 2,
    y: l.v === 'top' ? R.top : l.v === 'bottom' ? R.h - R.bottom - h : (R.h - h) / 2,
  }
}
export const clearSpace = (l: DocLogo) => Math.round(l.size * 0.18)
export const overlap = (a: Box, b: Box, pad = 0) => a.x < b.x + b.w + pad && a.x + a.w > b.x - pad && a.y < b.y + b.h + pad && a.y + a.h > b.y - pad

function cover(iw: number, ih: number, b: Box, f: { x: number; y: number }, zoom = 1) {
  const s = Math.max(b.w / iw, b.h / ih) * zoom, sw = b.w / s, sh = b.h / s
  const cl = (v: number, hi: number) => Math.max(0, Math.min(hi, v))
  return { sx: cl(f.x * iw - sw / 2, iw - sw), sy: cl(f.y * ih - sh / 2, ih - sh), sw, sh }
}
function treat(ctx: any, w: number, h: number, fx: string, ink: string) {
  if (fx === 'none' || fx === 'blur') return
  const im = ctx.getImageData(0, 0, w, h), d = im.data, [kr, kg, kb] = rgb(ink)
  const con = (v: number, c: number) => Math.max(0, Math.min(255, (v - 128) * c + 128))
  for (let i = 0; i < d.length; i += 4) {
    const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    if (fx === 'contrast') for (let k = 0; k < 3; k++) d[i + k] = con(d[i + k], 1.25)
    else if (fx === 'mono') { const t = con(g, 1.15) / 255; d[i] = kr + (255 - kr) * t; d[i + 1] = kg + (255 - kg) * t; d[i + 2] = kb + (255 - kb) * t }
    else if (fx === 'soft') for (let k = 0; k < 3; k++) d[i + k] = con(d[i + k] * 0.85 + g * 0.15, 0.9) + 6
    else if (fx === 'dark') for (let k = 0; k < 3; k++) d[i + k] = con(d[i + k] * 0.8 + g * 0.2, 1.05) * 0.72
  }
  ctx.putImageData(im, 0, 0)
}
function clip(ctx: any, b: Box, shape: string) {
  ctx.beginPath()
  if (shape === 'arch') { const r = Math.min(b.w / 2, b.h); ctx.moveTo(b.x, b.y + b.h); ctx.lineTo(b.x, b.y + r); ctx.arc(b.x + b.w / 2, b.y + r, b.w / 2, Math.PI, 0); ctx.lineTo(b.x + b.w, b.y + b.h); ctx.closePath() }
  else if (shape === 'circle') { const r = Math.min(b.w, b.h) / 2; ctx.arc(b.x + b.w / 2, b.y + b.h / 2, r, 0, Math.PI * 2) }
  else if (shape === 'cut') { const k = b.h * 0.18; ctx.moveTo(b.x, b.y + k); ctx.lineTo(b.x + b.w, b.y); ctx.lineTo(b.x + b.w, b.y + b.h); ctx.lineTo(b.x, b.y + b.h); ctx.closePath() }
  else ctx.rect(b.x, b.y, b.w, b.h)
  ctx.clip()
}
function drawPhoto(ctx: any, doc: CanvasDoc, env: Env, scale: number) {
  const p = doc.photo!, img = env.image(p.url)
  const ink = p.scrim ?? '#141413'
  const one = (b: Box, focus: { x: number; y: number }, shape: string, zoom = 1) => {
    ctx.save(); clip(ctx, b, shape)
    if (!img) { ctx.globalAlpha = 0.12; ctx.fillStyle = ink; ctx.fillRect(b.x, b.y, b.w, b.h); ctx.restore(); return }
    const w = Math.max(1, Math.round(b.w * scale)), h = Math.max(1, Math.round(b.h * scale))
    const c = cover(img.width, img.height, b, focus, zoom), off = env.canvas(w, h), o = off.getContext('2d')
    o.imageSmoothingEnabled = true; o.imageSmoothingQuality = 'high'
    if (p.fx === 'blur') {
      let tw = Math.max(8, Math.round(w / (w / 28))), th = Math.max(8, Math.round((tw * h) / w)), cur = env.canvas(tw, th)
      cur.getContext('2d').drawImage(img, c.sx, c.sy, c.sw, c.sh, 0, 0, tw, th)
      // Upscale in small steps: a cheap, engine-independent blur.
      while (tw * 2 < w) { const n = env.canvas(tw * 2, th * 2), x = n.getContext('2d'); x.imageSmoothingEnabled = true; x.drawImage(cur, 0, 0, tw, th, 0, 0, tw * 2, th * 2); cur = n; tw *= 2; th *= 2 }
      o.drawImage(cur, 0, 0, tw, th, 0, 0, w, h)
    } else o.drawImage(img, c.sx, c.sy, c.sw, c.sh, 0, 0, w, h)
    treat(o, w, h, p.fx, ink)
    ctx.drawImage(off, 0, 0, w, h, b.x, b.y, b.w, b.h)
    ctx.restore()
  }
  if (p.shape === 'multi') {
    const g = 16, big = p.w * 0.64
    one({ x: p.x, y: p.y, w: big, h: p.h }, p.analysis.focus, 'rect')
    const sx = p.x + big + g, sw = p.w - big - g, sh = (p.h - g) / 2
    one({ x: sx, y: p.y, w: sw, h: sh }, p.analysis.focus, 'rect', 2.2)
    one({ x: sx, y: p.y + sh + g, w: sw, h: sh }, { x: 1 - p.analysis.focus.x, y: 1 - p.analysis.focus.y }, 'rect', 1.4)
  } else one(p, p.analysis.focus, p.shape === 'full' || p.shape === 'inset' ? 'rect' : p.shape)
  if (p.scrim) {
    const [r, g, b] = rgb(p.scrim), head = doc.texts[0], below = !head || head.y > p.y + p.h / 2
    const gr = ctx.createLinearGradient(0, below ? p.y + p.h : p.y, 0, below ? p.y + p.h * 0.3 : p.y + p.h * 0.7)
    gr.addColorStop(0, `rgba(${r},${g},${b},.88)`); gr.addColorStop(0.5, `rgba(${r},${g},${b},.62)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`)
    ctx.fillStyle = gr; ctx.fillRect(p.x, p.y, p.w, p.h)
  }
}
function drawElement(ctx: any, e: DocElement, env: Env) {
  ctx.save(); ctx.globalAlpha = e.opacity; ctx.fillStyle = ctx.strokeStyle = e.color; ctx.lineWidth = e.thick ?? 2
  const img = e.src ? env.image(e.src) : undefined
  if (img) {
    if (e.role === 'pattern') {
      const t = 180, th = (t * img.height) / img.width
      ctx.beginPath(); ctx.rect(e.x, e.y, e.w, e.h); ctx.clip()
      for (let y = e.y; y < e.y + e.h; y += th) for (let x = e.x; x < e.x + e.w; x += t) ctx.drawImage(img, x, y, t, th)
    } else { const s = Math.min(e.w / img.width, e.h / img.height); ctx.drawImage(img, e.x + (e.w - img.width * s) / 2, e.y + (e.h - img.height * s) / 2, img.width * s, img.height * s) }
    ctx.restore(); return
  }
  const p = e.primitive
  if (p === 'rule' || p === 'block' || p === 'badge') ctx.fillRect(e.x, e.y, e.w, e.h)
  else if (p === 'frame') { const t = e.thick ?? 6; ctx.strokeRect(e.x + t / 2, e.y + t / 2, e.w - t, e.h - t) }
  else if (p === 'grid') { ctx.beginPath(); for (let i = 0; i <= 12; i++) { const x = e.x + (e.w * i) / 12; ctx.moveTo(x, e.y); ctx.lineTo(x, e.y + e.h) } ctx.stroke() }
  else if (p === 'curve') { ctx.beginPath(); ctx.ellipse(e.x + e.w / 2, e.y + e.h / 2, e.w / 2, e.h / 2, -0.35, 0, Math.PI * 2); ctx.fill() }
  else if (p === 'bars') {
    ctx.beginPath(); ctx.rect(e.x, e.y, e.w, e.h); ctx.clip()
    for (let i = 0; i < 3; i++) { const x = e.x + e.w * (0.12 + i * 0.3), w = e.w * 0.16; ctx.beginPath(); ctx.moveTo(x, e.y + e.h); ctx.lineTo(x + w, e.y + e.h); ctx.lineTo(x + w + e.h * 0.4, e.y); ctx.lineTo(x + e.h * 0.4, e.y); ctx.closePath(); ctx.fill() }
  } else if (p === 'pattern-grid') {
    ctx.beginPath(); ctx.rect(e.x, e.y, e.w, e.h); ctx.clip(); ctx.beginPath()
    const d = e.w + e.h, k = 72
    for (let i = -d; i < d; i += k) { ctx.moveTo(e.x + i, e.y); ctx.lineTo(e.x + i + e.h * 0.3, e.y + e.h); ctx.moveTo(e.x, e.y + i); ctx.lineTo(e.x + e.w, e.y + i - e.w * 0.3) }
    ctx.stroke()
  } else if (p === 'pattern-dots') { for (let y = e.y + 24; y < e.y + e.h; y += 56) for (let x = e.x + 24; x < e.x + e.w; x += 56) { ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill() } }
  else if (p?.startsWith('icon:')) { const s = e.w / 24; ctx.translate(e.x, e.y); ctx.scale(s, s); ctx.lineWidth = 1.5; ctx.lineJoin = ctx.lineCap = 'round'; ctx.stroke(env.path(ICONS[p.slice(5)] ?? ICONS.star)) }
  ctx.restore()
}
export interface RenderOpts { scale?: number; skipText?: boolean; skipPhoto?: boolean; skipLogo?: boolean; placeholder?: boolean }
export function render(ctx: any, doc: CanvasDoc, env: Env, o: RenderOpts = {}) {
  const R = RATIOS[doc.ratio], scale = o.scale ?? 1
  ctx.save(); ctx.scale(scale, scale)
  ctx.fillStyle = doc.bg; ctx.fillRect(0, 0, R.w, R.h)
  doc.elements.filter(e => e.z === 'back').forEach(e => drawElement(ctx, e, env))
  if (doc.photo && !o.skipPhoto) drawPhoto(ctx, doc, env, scale)
  for (const p of doc.panels) { ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, p.w, p.h) }
  doc.elements.filter(e => e.z === 'front').forEach(e => drawElement(ctx, e, env))
  if (!o.skipText) for (const b of doc.texts) {
    const ghost = !b.text.trim()
    if (ghost && (!o.placeholder || b.role !== 'headline')) continue
    const t = ghost ? { ...b, text: b.role === 'headline' ? 'اكتب العنوان' : b.role === 'sub' ? 'سطر ثانوي' : 'الإجراء' } : b
    const L = layoutText(ctx, t), lh = b.size * b.leading
    ctx.save(); ctx.globalAlpha = ghost ? 0.35 : 1; ctx.fillStyle = b.color; ctx.textBaseline = 'alphabetic'; ctx.textAlign = b.align
    const x = b.align === 'right' ? b.x + b.w : b.align === 'center' ? b.x + b.w / 2 : b.x
    L.lines.forEach((l, i) => ctx.fillText(l, x, b.y + i * lh + lh / 2 + b.size * 0.3))
    ctx.restore()
  }
  if (doc.logo && !o.skipLogo) { const img = env.image(doc.logo.src), b = logoBox(doc.logo, doc); if (img) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, b.x, b.y, b.w, b.h) } }
  ctx.restore()
}

export interface Measured { contrast: Record<string, number>; logoLum: { mean: number; lo: number; hi: number }; accentPct: number; textPct: number; boxes: Record<string, Box>; under: Record<string, number[]> }
/** Measures the drawn result rather than trusting the document. */
export function measure(doc: CanvasDoc, env: Env, accent: string | null): Measured {
  const R = RATIOS[doc.ratio], s = 0.25, W = Math.round(R.w * s), H = Math.round(R.h * s)
  const c = env.canvas(W, H), ctx = c.getContext('2d', { willReadFrequently: true })
  render(ctx, doc, env, { scale: s, skipText: true, skipLogo: true })
  const px = ctx.getImageData(0, 0, W, H).data
  const lums = (b: Box) => {
    const out: number[] = []
    for (let y = Math.max(0, Math.floor(b.y * s)); y < Math.min(H, Math.ceil((b.y + b.h) * s)); y += 2) for (let x = Math.max(0, Math.floor(b.x * s)); x < Math.min(W, Math.ceil((b.x + b.w) * s)); x += 2) { const i = (y * W + x) * 4; out.push(lum(px[i], px[i + 1], px[i + 2])) }
    return out.sort((a, b) => a - b)
  }
  const m: Measured = { contrast: {}, logoLum: { mean: 1, lo: 1, hi: 1 }, accentPct: 0, textPct: 0, boxes: {}, under: {} }
  for (const b of doc.texts) {
    if (!b.text.trim()) continue
    const box = layoutText(ctx, b).box; m.boxes[b.id] = box; m.textPct += (box.w * box.h) / (R.w * R.h) * 100
    const L = lums(box); m.under[b.id] = L
    const tl = lum(...rgb(b.color)), cs = L.map(v => ratioL(v, tl)).sort((a, b) => a - b)
    // 10th percentile: a few stray pixels are fine, a bright patch under a word is not.
    m.contrast[b.id] = cs.length ? cs[Math.floor(cs.length * 0.1)] : 21
  }
  if (doc.logo) { const L = lums(logoBox(doc.logo, doc)); if (L.length) m.logoLum = { mean: L.reduce((a, b) => a + b, 0) / L.length, lo: L[Math.floor(L.length * 0.1)], hi: L[Math.floor(L.length * 0.9)] } }
  if (accent) {
    const c2 = env.canvas(W, H), x2 = c2.getContext('2d', { willReadFrequently: true })
    render(x2, doc, env, { scale: s, skipPhoto: true, skipLogo: true })
    m.accentPct = accentShare(x2.getImageData(0, 0, W, H).data, accent)
  }
  return m
}
export function accentShare(d: Uint8ClampedArray | Uint8Array, accent: string) {
  const [r, g, b] = rgb(accent); let n = 0
  for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b) < 40) n++
  return (n / (d.length / 4)) * 100
}
export { contrast }
