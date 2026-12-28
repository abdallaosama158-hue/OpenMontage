import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import pg from 'pg'
import { SCHEMA } from './ddl'

export type Q = <T = any>(sql: string, params?: unknown[]) => Promise<T[]>
export interface Db { q: Q; tx<T>(fn: (q: Q) => Promise<T>): Promise<T>; close(): Promise<void> }

export { SCHEMA }
export async function openDb(o: { url?: string; dir?: string }): Promise<Db> {
  if (o.url) {
    const pool = new pg.Pool({ connectionString: o.url, max: 10 })
    await pool.query(SCHEMA)
    return {
      q: async (s, p) => (await pool.query(s, p as any[])).rows,
      tx: async fn => { const c = await pool.connect(); try { await c.query('begin'); const r = await fn(async (s, p) => (await c.query(s, p as any[])).rows as any); await c.query('commit'); return r } catch (e) { await c.query('rollback'); throw e } finally { c.release() } },
      close: () => pool.end(),
    }
  }
  if (o.dir) mkdirSync(o.dir, { recursive: true })
  const db = o.dir ? new PGlite(join(o.dir, 'pg')) : new PGlite()
  await db.exec(SCHEMA)
  return { q: async (s, p) => (await db.query(s, p as any[])).rows as any, tx: fn => db.transaction(t => fn(async (s, p) => (await t.query(s, p as any[])).rows as any)) as any, close: () => db.close() }
}
