// The "legacy" build and ./old together cover recent browser features that many phones' built-in browsers still lack.
import './old'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { dist, toHex } from '../../shared/color'
import { caption, type Cell, cells, type Guide, readPages } from '../../shared/guide'

export interface FoundLogo { blob: Blob; url: string; page: number; dark: boolean; name: string; px: number | null; mm: number | null }
export interface Extracted extends Guide { areas: { hex: string; pct: number }[]; logos: FoundLogo[]; pages: number; missed: number[] }
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c }
const ctx = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!
const png = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error())), 'image/png'))
export class Locked extends Error { constructor(public wrong: boolean) { super('locked') } }
async function open(file: File, password?: string) {
  const kit = new URL('/pdfkit/', location.href).href, port = new Worker(new URL('./pdf.worker.ts', import.meta.url), { type: 'module' }), worker = pdfjs.PDFWorker.create({ port }), close = () => { worker.destroy(); port.terminate() }
  const broken = new Promise<never>((_ok, no) => { port.onerror = () => no(new Error('worker')) })
  try { const doc = await Promise.race([broken, pdfjs.getDocument({ worker, data: await file.arrayBuffer(), password, isEvalSupported: false, standardFontDataUrl: kit + 'standard_fonts/', wasmUrl: kit + 'wasm/', verbosity: 0 } as any).promise]); return { doc, close } } catch (e: any) { close(); if (e?.name === 'PasswordException') throw new Locked(e.code === 2); throw e }
}
async function render(page: any, long: number, background?: string) { const b = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: long / Math.max(b.width, b.height) }), c = canvas(v.width, v.height); await page.render({ canvas: c, canvasContext: ctx(c), viewport: v, ...(background ? { background } : {}) }).promise; return { c, k: v.scale as number, h: b.height as number } }

/** Lifts a flat drawing off a plain ground. Returns null for photographs and for anything without a plain ground. */
function lift(c: HTMLCanvasElement): HTMLCanvasElement | null {
  const w = c.width, h = c.height, x = ctx(c), im = x.getImageData(0, 0, w, h), d = im.data, at = (i: number, j: number) => (j * w + i) * 4, px = (q: number) => [d[q], d[q + 1], d[q + 2]]
  const corner = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)], g = px(corner[0]), far = (q: number) => Math.abs(d[q] - g[0]) + Math.abs(d[q + 1] - g[1]) + Math.abs(d[q + 2] - g[2]); if (corner.some(q => d[q + 3] < 250 || far(q) > 24)) return null
  const tones = new Map<number, number>(); for (let q = 0; q < d.length; q += 4) { const t = (d[q] >> 5 << 6) | (d[q + 1] >> 5 << 3) | (d[q + 2] >> 5); tones.set(t, (tones.get(t) ?? 0) + 1) }
  if ([...tones.values()].filter(n => n > w * h * 0.004).length > 12) return null
  for (let q = 0; q < d.length; q += 4) { const f = far(q), a = f < 18 ? 0 : Math.min(1, f / 110); if (a > 0 && a < 1) for (let k = 0; k < 3; k++) d[q + k] = Math.max(0, Math.min(255, (d[q + k] - g[k] * (1 - a)) / a)); d[q + 3] = a * 255 }
  const o = canvas(w, h); ctx(o).putImageData(im, 0, 0); return o
}
/** Trims the clear edges. Null when there is nothing on it, or when it fills its box like a photograph. */
function trim(c: HTMLCanvasElement) {
  const w = c.width, h = c.height, q = ctx(c).getImageData(0, 0, w, h).data; let L = 0, n = 0, x0 = w, y0 = h, x1 = 0, y1 = 0
  for (let j = 0, k = 3; j < h; j++) for (let i = 0; i < w; i++, k += 4) if (q[k] >= 20) { n++; L += (q[k - 3] + q[k - 2] + q[k - 1]) / 3; if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j }
  if (n < 200 || n / (w * h) > 0.88) return null
  const o = canvas(x1 - x0 + 1, y1 - y0 + 1); ctx(o).drawImage(c, -x0, -y0); return { c: o, dark: L / n > 150 }
}
/** Logos drawn as shapes: the largest drawing on a page about the logo that is neither text nor a photograph. */
async function drawn(page: any, cs: Cell[]) {
  const { c, k, h: H } = await render(page, 1600), S = 10, w = Math.floor(c.width / S), h = Math.floor(c.height / S), d = ctx(c).getImageData(0, 0, c.width, c.height).data, g = [d[0], d[1], d[2]], on = new Uint8Array(w * h)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let a = 0; a < S * S && !on[j * w + i]; a += 3) { const q = ((j * S + (a / S | 0)) * c.width + i * S + a % S) * 4; if (Math.abs(d[q] - g[0]) + Math.abs(d[q + 1] - g[1]) + Math.abs(d[q + 2] - g[2]) > 60) on[j * w + i] = 1 }
  for (const t of cs) for (let j = Math.floor((H - t.y - t.size) * k / S); j <= (H - t.y + t.size * 0.35) * k / S; j++) for (let i = Math.floor(t.x * k / S); i <= t.r * k / S; i++) if (i >= 0 && j >= 0 && i < w && j < h) on[j * w + i] = 0
  const best: { n: number; b: number[] }[] = []
  for (let s = 0; s < on.length; s++) if (on[s] === 1) { const b = [w, h, 0, 0], st = [s]; let n = 0; on[s] = 2; while (st.length) { const p = st.pop()!, i = p % w, j = p / w | 0; n++; b[0] = Math.min(b[0], i); b[1] = Math.min(b[1], j); b[2] = Math.max(b[2], i); b[3] = Math.max(b[3], j); for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const a = i + di, e = j + dj; if (a >= 0 && e >= 0 && a < w && e < h && on[e * w + a] === 1) { on[e * w + a] = 2; st.push(e * w + a) } } } const W = b[2] - b[0] + 1, V = b[3] - b[1] + 1; if (W > 3 && V > 3 && W < w * 0.8 && V < h * 0.6 && W / V < 9 && V / W < 5) best.push({ n, b }) }
  const out: { c: HTMLCanvasElement; dark: boolean; box: { x: number; y: number; r: number } }[] = []
  for (const { b } of best.sort((a, b) => b.n - a.n).slice(0, 2)) { const x = Math.max(0, b[0] * S - S), y = Math.max(0, b[1] * S - S), W = (b[2] - b[0] + 3) * S, V = (b[3] - b[1] + 3) * S, p = canvas(W, V); ctx(p).fillStyle = `rgb(${g})`; ctx(p).fillRect(0, 0, W, V); ctx(p).drawImage(c, -x, -y); const l = lift(p), t = l && trim(l); if (t) out.push({ ...t, box: { x: x / k, r: (x + W) / k, y: H - (y + V) / k } }) }
  return out
}

/** Reads the whole guide: colours with their names, roles and shares, fonts, tone, and logos with their limits. A page that fails is reported, not hidden. */
export async function readGuide(file: File, on: (pct: number, stage: string) => void, password?: string): Promise<Extracted> {
  on(2, 'قراءة'); const { doc, close } = await open(file, password), n = Math.min(doc.numPages, 400), text: Cell[][] = [], fonts = new Map<string, string>(), missed: number[] = [], logos: FoundLogo[] = [], seen = new Set<string>()
  const add = async (t: { c: HTMLCanvasElement; dark: boolean }, page: number, cs: Cell[], box: { x: number; y: number; r: number }) => { const key = `${t.c.width}x${t.c.height}`; if (seen.has(key) || logos.length >= 8) return; seen.add(key); const blob = await png(t.c); logos.push({ blob, url: URL.createObjectURL(blob), page, dark: t.dark, ...caption(cs, box) }) }
  for (let p = 1; p <= n; p++) {
    let cs: Cell[] = []
    try {
      const page = await doc.getPage(p), txt = await page.getTextContent(), ops = p <= 120 ? await page.getOperatorList() : null
      const m: { s: string; x: number; y: number; w: number; size: number; font: string }[] = []; for (const i of txt.items as any[]) { if (!i.str?.trim()) continue; if (!fonts.has(i.fontName)) try { fonts.set(i.fontName, (page.commonObjs.get(i.fontName) as any)?.name ?? '') } catch { /* not loaded yet */ } m.push({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, size: Math.hypot(i.transform[2], i.transform[3]), font: i.fontName }) }
      cs = cells(m)
      if (ops) {
        let t = [1, 0, 0, 1, 0, 0]; const st: number[][] = [], mul = (a: number[], b: ArrayLike<number>) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]
        for (let i = 0; i < ops.fnArray.length && logos.length < 8; i++) {
          const f = ops.fnArray[i], a = ops.argsArray[i]; if (f === pdfjs.OPS.save) st.push(t); else if (f === pdfjs.OPS.restore) t = st.pop() ?? t; else if (f === pdfjs.OPS.transform) t = mul(t, a); else if (f === pdfjs.OPS.paintFormXObjectBegin) { st.push(t); if (a[0]) t = mul(t, a[0]) } else if (f === pdfjs.OPS.paintFormXObjectEnd) t = st.pop() ?? t
          if (f !== pdfjs.OPS.paintImageXObject) continue
          try {
            const id = a[0] as string, o: any = await new Promise((ok, no) => { const w = setTimeout(no, 4000), s: any = id.startsWith('g_') ? page.commonObjs : page.objs; s.get(id, (v: any) => { clearTimeout(w); ok(v) }) })
            if (!o || o.width < 48 || o.height < 48 || o.width * o.height > 16e6) continue
            const c = canvas(o.width, o.height), y = ctx(c); if (o.bitmap) y.drawImage(o.bitmap, 0, 0); else if (o.data && o.kind === 3) y.putImageData(new ImageData(new Uint8ClampedArray(o.data), o.width, o.height), 0, 0); else if (o.data && o.kind === 2) { const im = y.createImageData(o.width, o.height); for (let s = 0, e = 0; e < im.data.length; s += 3, e += 4) { im.data[e] = o.data[s]; im.data[e + 1] = o.data[s + 1]; im.data[e + 2] = o.data[s + 2]; im.data[e + 3] = 255 } y.putImageData(im, 0, 0) } else continue
            // A whole scanned page is not a logo.
            const box = { x: Math.min(t[4], t[4] + t[0]), r: Math.max(t[4], t[4] + t[0]), y: Math.min(t[5], t[5] + t[3]) }; if (box.r - box.x > 0.85 * (page.view[2] - page.view[0])) continue
            const cut = trim(c) ?? (l => l && trim(l))(lift(c)); if (cut) await add(cut, p, cs, box)
          } catch { /* one unreadable picture does not stop the guide */ }
        }
      }
      page.cleanup()
    } catch { missed.push(p) }
    text.push(cs); on(5 + (p / n) * 75, p / n < 0.4 ? 'ألوان' : p / n < 0.75 ? 'خطوط' : 'لوجو')
  }
  if (missed.length === n) { close(); throw new Error('unreadable') }
  const g = readPages(text, id => fonts.get(id) ?? '')
  if (!logos.length) for (const p of g.logoPages.slice(0, 6)) try { for (const l of await drawn(await doc.getPage(p), text[p - 1])) await add(l, p, text[p - 1], l.box) } catch { /* no drawing found */ }
  // No printed codes: measure the colours the pages are painted with.
  const area = new Map<string, number>(); let total = 0; const areas: Extracted['areas'] = []
  if (g.colors.filter(c => !c.loose).length < 2) for (let i = 0, m = Math.min(n, 24); i < m; i++) try { const p = 1 + Math.floor(i * n / m), { c } = await render(await doc.getPage(p), 420), d = ctx(c).getImageData(0, 0, c.width, c.height).data; for (let q = 0; q < d.length; q += 8) { const h = toHex(d[q], d[q + 1], d[q + 2]); area.set(h, (area.get(h) ?? 0) + 1); total++ } on(80 + (i / m) * 18, 'ألوان') } catch { /* counted from the other pages */ }
  for (const [hex, a] of [...area].sort((x, y) => y[1] - x[1]).slice(0, 600)) { const m = areas.find(c => dist(c.hex, hex) < 40), v = (a / total) * 100; if (m) m.pct += v; else if (v > 0.25 && areas.length < 10 && !g.colors.some(c => dist(c.hex, hex) < 40)) areas.push({ hex, pct: v }) }
  close(); return { ...g, areas, logos, pages: doc.numPages, missed }
}
/** Logo delivered as PDF: first page on a transparent ground. */
export async function pdfToPng(file: File): Promise<File> { const { doc, close } = await open(file), { c } = await render(await doc.getPage(1), 1200, 'rgba(0,0,0,0)'), b = await png(c); close(); return new File([b], file.name.replace(/\.pdf$/i, '.png'), { type: 'image/png' }) }
