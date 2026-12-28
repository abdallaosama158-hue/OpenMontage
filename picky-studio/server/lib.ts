import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt as _s, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { Q } from './db'

export class Err extends Error { constructor(public code: number, message: string, public extra: Record<string, unknown> = {}) { super(message) } }
export const bad = (m: string, extra?: Record<string, unknown>) => new Err(422, m, extra)
export const notFound = (what = 'العنصر المطلوب غير موجود.') => new Err(404, what)

const scrypt = promisify(_s) as (p: string, s: string, n: number) => Promise<Buffer>
export async function hashPw(p: string) { const s = randomBytes(16).toString('hex'); return `${s}:${(await scrypt(p, s, 64)).toString('hex')}` }
export async function checkPw(p: string, h: string) { const [s, k] = h.split(':'); return timingSafeEqual(Buffer.from(k, 'hex'), await scrypt(p, s, 64)) }
export const sha = (s: string | Buffer) => createHash('sha256').update(s).digest('hex')
export const token = (n = 32) => randomBytes(n).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export function loadSecret(dir: string) {
  if (process.env.PICKY_SECRET) return createHash('sha256').update(process.env.PICKY_SECRET).digest()
  const f = join(dir, 'secret.key'); mkdirSync(dir, { recursive: true })
  if (!existsSync(f)) writeFileSync(f, randomBytes(32).toString('hex'), { mode: 0o600 })
  return Buffer.from(readFileSync(f, 'utf8').trim(), 'hex')
}
export function seal(key: Buffer, s: string) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv), e = Buffer.concat([c.update(s, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), e]).toString('base64') }
export function unseal(key: Buffer, s: string) { const b = Buffer.from(s, 'base64'), d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8') }

export const validTz = (tz: string) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true } catch { return false } }
const tzOffset = (t: number, tz: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(t).map(x => [x.type, +x.value]))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000
}
/** "2026-12-28T19:30" as wall-clock time in tz -> UTC instant. */
export function zoned(local: string, tz: string) {
  const g = Date.parse(local.slice(0, 16) + ':00Z'); if (Number.isNaN(g)) throw bad('الموعد غير صالح.')
  let t = g - tzOffset(g, tz); t = g - tzOffset(t, tz); return new Date(t)
}
export const localParts = (d: Date, tz: string) => new Date(d.getTime() + tzOffset(d.getTime(), tz)).toISOString()

export const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'brand'
export const audit = (q: Q, brand: string | null, actor: string, action: string, type: string, id: string | null, before: unknown = null, after: unknown = null) =>
  q('insert into audit_log(brand_id,actor,action,target_type,target_id,before,after) values($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)', [brand, actor, action, type, id, before == null ? null : JSON.stringify(before), after == null ? null : JSON.stringify(after)])
export const J = (v: unknown) => JSON.stringify(v)
