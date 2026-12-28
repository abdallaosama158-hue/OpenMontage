import { Buffer } from 'buffer'
import { b64, bridge, CHUNK } from '../bridge'
const full = () => new Error('تعذّر الحفظ على التلفون. تحقق من المساحة المتاحة.')
const put = (p: string, u: Uint8Array, at: number) => { for (let i = 0; i < u.length || i === 0; i += CHUNK) if (!bridge.fsWrite(p, b64(u.subarray(i, i + CHUNK)), at + i)) throw full() }
export async function readFile(p: string) { const r = await fetch(p.startsWith('seed-assets/') ? '/' + p : '/_fs/' + p); if (!r.ok) throw new Error('ENOENT ' + p); return Buffer.from(await r.arrayBuffer()) }
/** Written beside the target, then renamed, so a kill halfway never leaves half a file under the real name. */
export async function writeFile(p: string, d: Uint8Array | string) { put(p + '.part', typeof d === 'string' ? new TextEncoder().encode(d) : d, 0); if (!bridge.fsRename(p + '.part', p)) throw full() }
export async function stat(p: string) { const size = bridge.fsSize(p); if (size < 0) throw new Error('ENOENT ' + p); return { size } }
export async function rm(p: string) { bridge.fsDelete(p) }
export async function rename(a: string, b: string) { if (!bridge.fsRename(a, b)) throw full() }
export async function copyFile(a: string, b: string) { await writeFile(b, await readFile(a)) }
export async function mkdir() {}
export async function open(p: string, mode: string) { if (mode === 'w') bridge.fsDelete(p); return { write: async (d: Uint8Array, off: number, len: number, at: number) => put(p, d.subarray(off, off + len), at), close: async () => {} } }
export const existsSync = () => false
export const mkdirSync = () => {}
export const readFileSync = (): never => { throw new Error('unavailable') }
export const writeFileSync = readFileSync
export const createReadStream = readFileSync
