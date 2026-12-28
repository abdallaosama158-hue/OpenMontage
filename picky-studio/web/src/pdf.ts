import * as pdfjs from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { dist, toHex } from '../../shared/color'
pdfjs.GlobalWorkerOptions.workerSrc = worker

export interface Extracted { colors: { hex: string; pct: number; name: string; printed: boolean }[]; fonts: { family: string; weight: number; count: number }[]; logos: { blob: Blob; url: string; aspect: number; page: number; dark: boolean }[]; pages: number }
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c }
const png = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error())), 'image/png'))

/** Reads colours, fonts and logo candidates. Tone, meaning and reasons are not in a PDF and are never guessed. */
export async function readGuide(file: File, on: (pct: number, stage: string) => void): Promise<Extracted> {
  on(2, 'قراءة'); const task = pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false } as any), doc = await task.promise, n = Math.min(doc.numPages, 60)
  const area = new Map<string, number>(), printed = new Map<string, string>(), names = new Map<string, Map<string, number>>(), fonts = new Map<string, number>(), logos: Extracted['logos'] = [], seen = new Set<string>(); let total = 0
  for (let p = 1; p <= n; p++) {
    const page = await doc.getPage(p), base = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 420 / Math.max(base.width, base.height) }), c = canvas(vp.width, vp.height), x = c.getContext('2d', { willReadFrequently: true })!
    await page.render({ canvas: c, canvasContext: x, viewport: vp } as any).promise
    const d = x.getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 8) { const h = toHex(d[i], d[i + 1], d[i + 2]); area.set(h, (area.get(h) ?? 0) + 1); total++ }
    const txt = await page.getTextContent(), items = txt.items.filter((i: any) => i.str?.trim()) as any[]
    // PDFs break "Warm Bone" into separate words; join words on one line before looking for a colour's name.
    const phrases: { s: string; x: number; y: number; w: number }[] = []; for (const o of items.filter((o: any) => /^[A-Za-z][A-Za-z ]{1,24}$/.test(o.str.trim())).sort((a: any, b: any) => b.transform[5] - a.transform[5] || a.transform[4] - b.transform[4])) { const X = o.transform[4], Y = o.transform[5], l = phrases[phrases.length - 1]; if (l && Math.abs(l.y - Y) < 2 && X - l.x - l.w < 8 && X >= l.x) { l.s += ' ' + o.str.trim(); l.w = X + o.width - l.x } else phrases.push({ s: o.str.trim(), x: X, y: Y, w: o.width }) }
    for (const it of items) {
      let name = ''; try { name = (page.commonObjs.get(it.fontName) as any)?.name ?? '' } catch { /* not resolved */ }
      if (name) fonts.set(name.replace(/^[A-Z]{6}\+/, ''), (fonts.get(name.replace(/^[A-Z]{6}\+/, '')) ?? 0) + it.str.length)
      for (const m of it.str.matchAll(/#([0-9A-Fa-f]{6})\b/g)) { const hex = '#' + m[1].toUpperCase(), y = it.transform[5]; const add = (n: string, w: number) => { n = n.trim(); if (n) { const v = names.get(hex) ?? new Map(); v.set(n, (v.get(n) ?? 0) + w); names.set(hex, v) } }
        const inline = new RegExp(`([A-Z][a-z]+(?: [A-Z][a-z]+){0,2})\\s*#${m[1]}`).exec(it.str); if (inline) add(inline[1], 3)
        const row = phrases.filter(o => Math.abs(o.y - y) < 4), near = row.length === 1 ? row[0] : phrases.filter(o => Math.abs(o.y - y) < 60 && Math.min(Math.abs(o.x - it.transform[4]), Math.abs(o.x + o.w - it.transform[4] - it.width)) < 14).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0]; if (near) add(near.s, row.length === 1 ? 2 : 1); if (!printed.has(hex)) printed.set(hex, '') }
    }
    if (logos.length < 6 && p <= 30) {
      const ops = await page.getOperatorList()
      for (let i = 0; i < ops.fnArray.length && logos.length < 6; i++) if (ops.fnArray[i] === pdfjs.OPS.paintImageXObject) {
        const id = ops.argsArray[i][0] as string; let o: any; try { o = await new Promise((ok, no) => { const t = setTimeout(no, 1500), s = id.startsWith('g_') ? page.commonObjs : page.objs; (s as any).get(id, (v: any) => { clearTimeout(t); ok(v) }) }) } catch { continue }
        if (!o || o.width < 60 || o.height < 60 || o.width * o.height > 9e6) continue
        const c2 = canvas(o.width, o.height), y = c2.getContext('2d', { willReadFrequently: true })!; if (o.bitmap) y.drawImage(o.bitmap, 0, 0); else if (o.data && o.kind === 3) y.putImageData(new ImageData(new Uint8ClampedArray(o.data), o.width, o.height), 0, 0); else continue
        const q = y.getImageData(0, 0, o.width, o.height).data; let clear = 0, L = 0, solid = 0, x0 = o.width, y0 = o.height, x1 = 0, y1 = 0
        for (let k = 3, j = 0; k < q.length; k += 4, j++) if (q[k] < 20) clear++; else { solid++; L += (q[k - 3] + q[k - 2] + q[k - 1]) / 3; const X = j % o.width, Y = (j / o.width) | 0; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y }
        // A logo in a guide is a cut-out: transparent around it. Full photographs are skipped.
        if (clear / (o.width * o.height) < 0.12 || solid < 200) continue
        const w = x1 - x0 + 1, h = y1 - y0 + 1, key = `${w}x${h}`; if (seen.has(key)) continue; seen.add(key)
        const out = canvas(w, h); out.getContext('2d')!.drawImage(c2, x0, y0, w, h, 0, 0, w, h); const blob = await png(out); logos.push({ blob, url: URL.createObjectURL(blob), aspect: w / h, page: p, dark: L / solid > 150 })
      }
    }
    on(5 + (p / n) * 90, p / n < 0.4 ? 'ألوان' : p / n < 0.75 ? 'خطوط' : 'لوجو'); page.cleanup()
  }
  void task.destroy()
  const merged: Extracted['colors'] = [...printed.keys()].map(hex => ({ hex, name: [...(names.get(hex) ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '', pct: 0, printed: true }))
  for (const [hex, a] of [...area].sort((a, b) => b[1] - a[1]).slice(0, 400)) { const m = merged.find(c => dist(c.hex, hex) < 22); if (m) m.pct += (a / total) * 100; else if (!merged.some(c => c.printed) || printed.size < 2) { if ((a / total) * 100 > 0.4 && merged.length < 10) merged.push({ hex, name: '', pct: (a / total) * 100, printed: false }) } }
  return { colors: merged.sort((a, b) => b.pct - a.pct).slice(0, 12), fonts: [...fonts].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([f, c]) => ({ family: f.replace(/[-,]?(Regular|Bold|Medium|SemiBold|Light|Black|Italic|MT|PS)+$/gi, '').replace(/([a-z])([A-Z])/g, '$1 $2'), weight: /black/i.test(f) ? 900 : /semi/i.test(f) ? 600 : /bold/i.test(f) ? 700 : /medium/i.test(f) ? 500 : 400, count: c })), logos, pages: doc.numPages }
}
/** Logo delivered as PDF: first page on a transparent ground. */
export async function pdfToPng(file: File): Promise<File> { const doc = await pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false } as any).promise, page = await doc.getPage(1), b = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: 1200 / Math.max(b.width, b.height) }), c = canvas(v.width, v.height); await page.render({ canvas: c, canvasContext: c.getContext('2d')!, viewport: v, background: 'rgba(0,0,0,0)' } as any).promise; return new File([await png(c)], file.name.replace(/\.pdf$/i, '.png'), { type: 'image/png' }) }
