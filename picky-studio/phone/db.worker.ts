import type { PGlite } from '@electric-sql/pglite'
import { openPg } from './pg'
let db: PGlite
const boot = openPg().then(d => { db = d })
onmessage = async ({ data: { id, sql, params } }) => { try { await boot; postMessage({ id, rows: (await db.query(sql, params)).rows }) } catch (e: any) { postMessage({ id, error: e?.message ?? String(e), code: e?.code }) } }
// A copy to storage can trip over a file Postgres has just removed. Copy again once things settle.
addEventListener('unhandledrejection', e => { if (e.reason?.name !== 'ErrnoError') return; e.preventDefault(); setTimeout(() => void db?.syncToFs().catch(() => {}), 300) })
