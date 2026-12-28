import { Buffer } from 'buffer'
import { scrypt as hash } from '@noble/hashes/scrypt.js'
import { sha256 } from '@noble/hashes/sha2.js'
export const randomUUID = () => crypto.randomUUID()
export const randomBytes = (n: number) => Buffer.from(crypto.getRandomValues(new Uint8Array(n)))
export const createHash = (_n: string) => { const h = sha256.create(), o = { update: (s: string | Uint8Array) => (h.update(typeof s === 'string' ? new TextEncoder().encode(s) : s), o), digest: (e?: 'hex') => { const b = Buffer.from(h.digest()); return e ? b.toString(e) : b } }; return o }
export const scrypt = (p: string, s: string, n: number, cb: (e: null, v: Buffer) => void) => cb(null, Buffer.from(hash(new TextEncoder().encode(p), new TextEncoder().encode(s), { N: 16384, r: 8, p: 1, dkLen: n })))
export const timingSafeEqual = (a: Uint8Array, b: Uint8Array) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0 }
/** Platform tokens are never kept on a phone: sharing goes through the platform's own app. */
export const createCipheriv = (): never => { throw new Error('unavailable') }
export const createDecipheriv = createCipheriv
