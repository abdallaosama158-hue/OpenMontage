import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildApp } from './app'
import { openDb } from './db'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), dataDir = resolve(process.env.DATA_DIR ?? join(root, 'data'))
const db = await openDb({ url: process.env.DATABASE_URL, dir: dataDir })
const { app, engine } = await buildApp({ db, dataDir, root, secureCookie: (process.env.PUBLIC_URL ?? '').startsWith('https://') })
const port = Number(process.env.PORT ?? 8787)
await app.listen({ port, host: process.env.HOST ?? '127.0.0.1' })
console.log(`Picky Studio: http://localhost:${port} (${process.env.DATABASE_URL ? 'Postgres' : 'embedded Postgres'}, data in ${dataDir})`)
let busy = false
const timer = setInterval(async () => { if (busy) return; busy = true; try { await engine.tick() } catch (e) { console.error('scheduler', e) } finally { busy = false } }, 15_000)
for (const s of ['SIGINT', 'SIGTERM'] as const) process.once(s, async () => { clearInterval(timer); await app.close(); await db.close(); process.exit(0) })
