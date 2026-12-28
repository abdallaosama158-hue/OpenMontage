import { Buffer } from 'buffer'
;(globalThis as any).Buffer = Buffer
import { buildApp } from '../server/app'
import { dump, load } from '../server/backup'
import type { Db, Q } from '../server/db'
import { sha, token } from '../server/lib'
import { fontsReady } from './shims/canvas'
import { readFile, stat, writeFile } from './shims/fs'
import { tr } from '../web/src/tr/lang'
import { bridge } from './bridge'

const JAR = 'picky:session', AUTO = 'data/auto.json'
function viaWorker(): { send: Q; close: () => void } {
  const w = new Worker(new URL('./db.worker.ts', import.meta.url), { type: 'module' }), wait = new Map<number, { ok: (v: any) => void; no: (e: Error) => void }>(); let n = 0
  w.onmessage = ({ data: d }) => { const p = wait.get(d.id)!; wait.delete(d.id); d.error === undefined ? p.ok(d.rows) : p.no(Object.assign(new Error(d.error), { code: d.code })) }
  w.onerror = e => { for (const p of wait.values()) p.no(Object.assign(new Error(e.message || 'worker'), { worker: true })); wait.clear() }
  return { send: (sql, params) => new Promise((ok, no) => { const id = ++n; wait.set(id, { ok, no }); w.postMessage({ id, sql, params }) }), close: () => w.terminate() }
}
/** Should a phone refuse the worker, the database still runs, only on the page's own thread. */
async function inPage(): Promise<{ send: Q; close: () => void }> { const { openPg } = await import('./pg'), d = await openPg(); return { send: async (s, p) => (await d.query(s, p)).rows as any, close: () => void d.close() } }
async function openLocal(): Promise<Db> {
  let c = viaWorker(), tail: Promise<unknown> = Promise.resolve(); try { await c.send('select 1') } catch (e: any) { c.close(); if (!e.worker) throw e; c = await inPage() }
  const send = c.send
  // One connection: a transaction holds the queue, so nothing slips in between its statements.
  const turn = <T>(f: () => Promise<T>): Promise<T> => { const r = tail.then(f); tail = r.catch(() => {}); return r }
  return { q: (s, p) => turn(() => send(s, p)) as any, tx: f => turn(async () => { await send('begin'); try { const r = await f(send); await send('commit'); return r } catch (e) { await send('rollback').catch(() => {}); throw e } }), close: async () => c.close() }
}
const wipe = () => new Promise<void>((ok, no) => { const r = indexedDB.deleteDatabase('/pglite/picky'); r.onsuccess = () => ok(); r.onerror = () => no(r.error); r.onblocked = () => ok() })
export interface Phone { fetch(url: string, init?: RequestInit): Promise<Response>; rescued: boolean }
export async function start(): Promise<Phone> {
  void navigator.storage?.persist?.().catch(() => {})
  let db: Db, rescued = false
  try { db = await openLocal() } catch (e) {
    // The database will not open: rebuild it from the copy kept beside the photos.
    console.error('db', e); if (!(await stat(AUTO).catch(() => null))) throw e
    await wipe(); db = await openLocal(); rescued = true
  }
  const { app, engine, files } = await buildApp({ db, dataDir: 'data', root: '', local: true }) as any
  files.fontsReady = fontsReady
  if (rescued) { await load(db, (await readFile(AUTO)).toString('utf8')); await db.q("insert into users(name,password,recovery) select 'أنا','x:00','x:00' where not exists(select 1 from users)") }
  // The phone's own lock is the lock: whoever opens the app is its owner.
  const [u] = await db.q('select id from users limit 1'); app.jar.picky = localStorage.getItem(JAR) ?? ''
  if (u && !(await db.q("select 1 from sessions where token_hash=$1 and revoked_at is null and last_seen > now() - interval '50 days'", [sha(app.jar.picky)])).length) { const t = token(); await db.q('insert into sessions(user_id,token_hash,device) values($1,$2,$3)', [u.id, sha(t), 'Android']); app.jar.picky = t; localStorage.setItem(JAR, t) }
  const alarms = async () => { const l = await db.q("select s.id, s.run_at, s.post_id, s.brand_id, s.platform, p.title from schedules s join posts p on p.id=s.post_id join brands b on b.id=s.brand_id and b.archived_at is null where s.state='scheduled' and s.run_at > now() order by s.run_at limit 60"); bridge.alarms(JSON.stringify(l.map((x: any) => ({ id: x.id, at: new Date(x.run_at).getTime(), head: tr('حان وقت النشر'), title: `${x.title || tr('منشورك')} — ${tr('جاهز. اضغط لتشاركه.')}`, to: `/b/${x.brand_id}/studio/${x.post_id}/5` })))) }
  let dirty = !!u, last = ''
  const keep = async () => { if (!dirty) return; dirty = false; const s = await dump(db.q); if (s.slice(60) !== last) { await writeFile(AUTO, s); last = s.slice(60) } }
  setInterval(() => void engine.tick().catch(console.error), 15_000); setInterval(() => void keep().catch(console.error), 120_000); void engine.tick().then(alarms).catch(console.error)
  addEventListener('picky:lang', () => void alarms().catch(console.error))
  document.addEventListener('visibilitychange', () => { if (document.hidden) void keep().catch(console.error) })
  return { rescued, async fetch(url, init = {}) {
    if (init.signal?.aborted) throw new DOMException('', 'AbortError')
    const m = init.method ?? 'GET', b = init.body, h = Object.fromEntries([...new Headers(init.headers)]), zip = h['content-type'] === 'application/zip', body = b instanceof Blob ? (zip ? pull(b.stream()) : Buffer.from(await b.arrayBuffer())) : typeof b === 'string' ? JSON.parse(b) : undefined
    const r = await app.call({ method: m, url, body, headers: { ...h, 'user-agent': navigator.userAgent } }); localStorage.setItem(JAR, app.jar.picky ?? '')
    if (m !== 'GET') { dirty = true; if (/schedule|publish|restore|archive|reject|\/posts\/[^/]+$/.test(url)) void alarms().catch(console.error) }
    if (r.body && typeof r.body[Symbol.asyncIterator] === 'function') { const it = r.body[Symbol.asyncIterator](); return new Response(new ReadableStream({ async pull(c) { const { done, value } = await it.next(); done ? c.close() : c.enqueue(value) } }), { status: r.status, headers: r.headers }) }
    return r.body instanceof Uint8Array ? new Response(r.body as Uint8Array<ArrayBuffer>, { status: r.status, headers: r.headers }) : new Response(JSON.stringify(r.body ?? null), { status: r.status, headers: { ...r.headers, 'content-type': 'application/json' } })
  } }
}
async function* pull(s: ReadableStream<Uint8Array>) { const r = s.getReader(); for (;;) { const { done, value } = await r.read(); if (done) return; yield value } }
