import { copyFile, mkdir, open, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { createCanvas, GlobalFonts, loadImage, Path2D } from '@napi-rs/canvas'
import { BUILTIN_FONTS } from '../shared/constants'
import type { Env } from '../shared/render'
import type { BrandFont, CanvasDoc } from '../shared/types'
import { bad } from './lib'

export const FILE = /^[0-9a-f-]{36}(\.full)?\.(png|jpg|webp|svg|ttf|otf|woff2|pdf)$/
export const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', ttf: 'font/ttf', otf: 'font/otf', woff2: 'font/woff2', pdf: 'application/pdf' }
export type Kind = 'photo' | 'reference' | 'logo' | 'element' | 'font' | 'pdf'
const KINDS: Record<Kind, string[]> = { photo: ['png', 'jpg', 'webp'], reference: ['png', 'jpg', 'webp'], logo: ['svg', 'png'], element: ['svg', 'png'], font: ['ttf', 'otf', 'woff2'], pdf: ['pdf'] }
/** Trust the bytes, never the file name. */
export function sniff(b: Buffer): string | null {
  const h = b.subarray(0, 12)
  if (h.subarray(0, 4).toString('hex') === '89504e47') return 'png'
  if (h.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpg'
  if (h.toString('latin1', 0, 4) === 'RIFF' && h.toString('latin1', 8, 12) === 'WEBP') return 'webp'
  if (h.toString('latin1', 0, 5) === '%PDF-') return 'pdf'
  if (h.toString('latin1', 0, 4) === 'wOF2') return 'woff2'
  if (h.toString('latin1', 0, 4) === 'OTTO') return 'otf'
  if (h.readUInt32BE(0) === 0x00010000 || h.toString('latin1', 0, 4) === 'true') return 'ttf'
  if (/^\s*(<\?xml[^>]*>|<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|\s)*<svg[\s>]/i.test(b.subarray(0, 4096).toString('utf8'))) return 'svg'
  return null
}
export const SVG_BAD = /<script|<foreignObject|<iframe|<!ENTITY|\son\w+\s*=|javascript:|(?:href|src)\s*=\s*["']?\s*(?!#|data:image\/)[^\s"'>]|url\(\s*["']?\s*(?!#)[^)]/i
export function exifOrientation(b: Buffer): number {
  if (b.length < 4 || b.readUInt16BE(0) !== 0xffd8) return 1
  for (let i = 2; i + 4 < b.length;) {
    if (b[i] !== 0xff) return 1
    const m = b[i + 1], len = b.readUInt16BE(i + 2)
    if (m === 0xe1 && b.toString('latin1', i + 4, i + 8) === 'Exif') {
      const t = i + 10; if (t + 8 > b.length) return 1
      const le = b.toString('latin1', t, t + 2) === 'II', r16 = (o: number) => (le ? b.readUInt16LE(o) : b.readUInt16BE(o)), r32 = (o: number) => (le ? b.readUInt32LE(o) : b.readUInt32BE(o))
      const d = t + r32(t + 4); if (d + 2 > b.length) return 1
      for (let k = 0, n = r16(d); k < n && d + 14 + k * 12 <= b.length; k++) if (r16(d + 2 + k * 12) === 0x0112) return r16(d + 10 + k * 12)
      return 1
    }
    if (m === 0xda) return 1
    i += 2 + len
  }
  return 1
}
export class Files {
  constructor(public dir: string, public fontDir: string) {
    for (const f of BUILTIN_FONTS) for (const w of f.weights) GlobalFonts.registerFromPath(join(fontDir, `${f.file}-${w}.ttf`), f.family)
  }
  tmp = (id: string) => join(this.dir, 'uploads', id)
  path(brand: string, name: string) { if (!FILE.test(name) || !/^[0-9a-f-]{36}$/.test(brand)) throw bad('مسار ملف غير صالح.'); return join(this.dir, 'files', brand, name) }
  url = (brand: string, name: string) => `/api/brands/${brand}/files/${name}`
  /** Only this brand's own files resolve. A document cannot point at another brand, a remote host, or the disk. */
  fromUrl(brand: string, url: string) { const p = `/api/brands/${brand}/files/`; if (!url.startsWith(p)) throw bad('ملف من خارج هذا البراند.'); return this.path(brand, url.slice(p.length)) }
  async chunk(id: string, offset: number, data: Buffer) { await mkdir(join(this.dir, 'uploads'), { recursive: true }); const f = await open(this.tmp(id), offset === 0 ? 'w' : 'r+'); try { await f.write(data, 0, data.length, offset) } finally { await f.close() } }
  async put(brand: string, ext: string, data: Buffer | string) { const n = `${randomUUID()}.${ext}`; await mkdir(join(this.dir, 'files', brand), { recursive: true }); await writeFile(this.path(brand, n), data); return this.url(brand, n) }
  async finish(brand: string, id: string, kind: Kind) {
    const src = this.tmp(id), buf = await readFile(src), ext = sniff(buf)
    if (!ext || !KINDS[kind].includes(ext)) { await rm(src, { force: true }); throw bad(`الصيغة غير مدعومة. المقبول: ${KINDS[kind].join('، ').toUpperCase()}.`) }
    if (ext === 'svg' && SVG_BAD.test(buf.toString('utf8'))) { await rm(src, { force: true }); throw bad('ملف SVG يحتوي سكربتاً أو رابطاً خارجياً. صدّره من جديد كمسارات فقط.') }
    await mkdir(join(this.dir, 'files', brand), { recursive: true })
    const uid = randomUUID()
    if (kind === 'photo' || kind === 'reference') {
      let img; try { img = await loadImage(buf) } catch { await rm(src, { force: true }); throw bad('الصورة تالفة ولا يمكن قراءتها.') }
      if (img.width * img.height > 80e6) { await rm(src, { force: true }); throw bad('أبعاد الصورة كبيرة جداً. الحد 80 ميجابكسل.') }
      const o = exifOrientation(buf), turn = o >= 5
      const draw = async (max: number, q: number) => {
        const s = Math.min(1, max / Math.max(img.width, img.height)), w = Math.round((turn ? img.height : img.width) * s), h = Math.round((turn ? img.width : img.height) * s), c = createCanvas(w, h), x = c.getContext('2d')
        if (ext !== 'jpg') { x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, w, h) }
        const M: Record<number, number[]> = { 2: [-1, 0, 0, 1, w, 0], 3: [-1, 0, 0, -1, w, h], 4: [1, 0, 0, -1, 0, h], 5: [0, 1, 1, 0, 0, 0], 6: [0, 1, -1, 0, w, 0], 7: [0, -1, -1, 0, w, h], 8: [0, -1, 1, 0, 0, h] }
        if (M[o]) x.transform(...(M[o] as [number, number, number, number, number, number]))
        x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, turn ? h : w, turn ? w : h); return { b: await c.encode('jpeg', q), w, h }
      }
      const pv = await draw(2048, 88), full = await draw(5000, 95)
      await writeFile(this.path(brand, `${uid}.jpg`), pv.b); await writeFile(this.path(brand, `${uid}.full.jpg`), full.b); await rm(src, { force: true })
      return { url: this.url(brand, `${uid}.jpg`), w: pv.w, h: pv.h, bytes: buf.length }
    }
    let w = 0, h = 0
    if (kind === 'logo' || kind === 'element') try { const i = await loadImage(buf); w = i.width; h = i.height } catch { await rm(src, { force: true }); throw bad('الملف تالف ولا يمكن رسمه.') }
    const n = `${uid}.${ext}`
    if (kind === 'font') { if (!(await GlobalFonts.registerFromPath(src, `check-${uid}`))) { await rm(src, { force: true }); throw bad('ملف الخط تالف.') } }
    await rename(src, this.path(brand, n)).catch(async () => { await copyFile(src, this.path(brand, n)); await rm(src) })
    return { url: this.url(brand, n), w, h, bytes: buf.length }
  }
  private seen = new Set<string>()
  registerFonts(brand: string, fonts: BrandFont[]) {
    for (const f of fonts) if (f.file_url?.startsWith('/api/') && !this.seen.has(f.id)) { GlobalFonts.registerFromPath(this.fromUrl(brand, f.file_url), `pf-${f.id}`); this.seen.add(f.id) }
  }
  /** In the phone app fonts load asynchronously; drawing waits for them here. On Node they are ready at once. */
  fontsReady: () => Promise<unknown> = async () => {}
  async env(brand: string, docs: CanvasDoc[]): Promise<Env> {
    await this.fontsReady()
    const urls = new Set(docs.flatMap(d => [d.photo?.url, d.logo?.src, ...d.elements.map(e => e.src)]).filter((x): x is string => !!x)), map = new Map<string, any>()
    for (const u of urls) { let p = this.fromUrl(brand, u); const f = p.replace(/\.jpg$/, '.full.jpg'); if (await stat(f).catch(() => null)) p = f; try { map.set(u, await loadImage(await readFile(p))) } catch { throw bad('ملف مستخدم في التصميم مفقود من التخزين.') } }
    return { canvas: (w, h) => createCanvas(w, h), image: u => map.get(u), path: d => new Path2D(d) }
  }
}
