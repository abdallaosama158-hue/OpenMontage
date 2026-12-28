import { Buffer } from 'buffer'
import { BUILTIN_FONTS } from '../../shared/constants'
import { readFile } from './fs'
export function createCanvas(w: number, h: number) {
  const c = document.createElement('canvas') as HTMLCanvasElement & { encode(f: 'png' | 'jpeg', q?: number): Promise<Buffer> }; c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h))
  c.encode = (f, q = 92) => new Promise((ok, no) => c.toBlob(b => (b ? b.arrayBuffer().then(a => ok(Buffer.from(a))) : no(new Error('الصورة أكبر من ذاكرة هذا التلفون.'))), `image/${f}`, q / 100)); return c
}
export async function loadImage(d: Uint8Array): Promise<ImageBitmap | HTMLImageElement> {
  const svg = /^\s*</.test(new TextDecoder().decode(d.subarray(0, 64))), b = new Blob([d as Uint8Array<ArrayBuffer>], svg ? { type: 'image/svg+xml' } : {})
  // The server turns photos upright itself, so the browser must not do it a second time.
  if (!svg) return createImageBitmap(b, { imageOrientation: 'none' })
  const u = URL.createObjectURL(b), i = new Image(); try { i.src = u; await i.decode(); return i } finally { URL.revokeObjectURL(u) }
}
const jobs: Promise<unknown>[] = []; let built = false
export const GlobalFonts = { registerFromPath(p: string, family: string) { if (p.startsWith('fonts/') || /^\w+-\d+\.ttf$/.test(p)) return true; const j = readFile(p).then(d => new FontFace(family, d as unknown as ArrayBuffer).load()).then(f => (document.fonts.add(f), true)).catch(() => false); jobs.push(j); return j } }
export const fontsReady = async () => { if (!built) { built = true; for (const f of BUILTIN_FONTS) for (const w of f.weights) jobs.push(document.fonts.load(`${w} 20px "${f.family}"`, 'بيكي Aa1')) } await Promise.all(jobs.splice(0)) }
const P = Path2D
export { P as Path2D }
