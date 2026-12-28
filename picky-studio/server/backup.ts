import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { strFromU8, strToU8, Unzip, UnzipInflate, UnzipPassThrough, Zip, ZipDeflate, ZipPassThrough } from 'fflate'
import type { Db, Q } from './db'
import { FILE, Files, sniff, SVG_BAD } from './files'
import { bad, J, slugify } from './lib'

/** Parents before children. Platform tokens, sessions and the account itself never leave the device. */
const TABLES = ['identity_versions', 'palette_colors', 'font_assets', 'library_elements', 'logo_assets', 'element_relations', 'element_colors', 'styles', 'posts', 'variants', 'post_elements', 'schedules', 'metric_snapshots', 'preference_rules', '"references"', 'audit_log'] as const
interface Data { format: 1; at: string; brands: any[]; style_versions: any[]; builtin: { id: string; slug: string; versions: { id: string; version: number }[] }[]; tables: Record<string, any[]> }
const builtins = (q: Q): Promise<Data['builtin']> => q("select s.id, s.slug, (select jsonb_agg(jsonb_build_object('id',v.id,'version',v.version) order by v.version) from style_versions v where v.style_id=s.id) versions from styles s where s.brand_id is null")

export async function dump(q: Q): Promise<string> {
  const tables: Data['tables'] = {}; for (const t of TABLES) tables[t] = (await q(`select to_jsonb(t) r from ${t} t where brand_id is not null`)).map(x => x.r)
  return J({ format: 1, at: new Date().toISOString(), brands: (await q('select to_jsonb(b) r from brands b')).map(x => x.r), builtin: await builtins(q), style_versions: (await q('select to_jsonb(v) r from style_versions v join styles s on s.id=v.style_id where s.brand_id is not null')).map(x => x.r), tables } satisfies Data)
}
const URLS = /\/api\/brands\/([0-9a-f-]{36})\/files\/([0-9a-f-]{36}(?:\.full)?\.\w+)/g
/** One zip, streamed: the data first, then only the files that data still points to. */
export async function* makeBackup(q: Q, files: Files): AsyncGenerator<Uint8Array> {
  let out: Uint8Array[] = [], fail: Error | null = null; const zip = new Zip((e, d) => { if (e) fail = e; else out.push(d) })
  const flush = function* () { if (fail) throw fail; const o = out; out = []; yield* o }
  const text = await dump(q), head = new ZipDeflate('picky.json', { level: 6 }); zip.add(head); head.push(strToU8(text), true); yield* flush()
  const seen = new Set<string>()
  for (const [, b, n] of text.matchAll(URLS)) for (const name of [n, n.replace(/^([0-9a-f-]{36})\.jpg$/, '$1.full.jpg')]) {
    if (seen.has(b + name)) continue; seen.add(b + name)
    const p = files.path(b, name); if (!(await stat(p).catch(() => null))) continue
    const f = new ZipPassThrough(`files/${b}/${name}`); zip.add(f); f.push(new Uint8Array(await readFile(p)), true); yield* flush()
  }
  zip.end(); yield* flush()
}
/** Puts data back in one transaction. A brand that is in the backup is replaced; every other brand is left alone. */
export async function load(db: Db, raw: string): Promise<{ brands: string[] }> {
  let d: Data; try { d = JSON.parse(raw) } catch { throw bad('ملف النسخة تالف.') }
  if (d?.format !== 1 || !Array.isArray(d.brands) || !d.tables || !Array.isArray(d.builtin)) throw bad('هذا الملف ليس نسخة احتياطية من بيكي.')
  // Built-in styles get a new id on every install, and designs mention those ids in several places.
  const here = await builtins(db.q); let text = J({ brands: d.brands, tables: d.tables, style_versions: d.style_versions })
  for (const o of d.builtin) { const n = here.find(x => x.slug === o.slug); if (!n) continue; text = text.replaceAll(o.id, n.id); for (const v of o.versions ?? []) text = text.replaceAll(v.id, (n.versions.find(x => x.version === v.version) ?? n.versions[n.versions.length - 1]).id) }
  d = { ...d, ...JSON.parse(text) }
  const ids = new Set(d.brands.map(b => b.id)), put = (q: Q, t: string, rows: any[]) => (rows.length ? q(`insert into ${t} select * from jsonb_populate_recordset(null::${t}, $1::jsonb)`, [J(rows)]) : null)
  try {
    await db.tx(async q => {
      for (const id of ids) await q('delete from brands where id=$1', [id])
      for (const b of d.brands) { let slug = b.slug; for (let i = 2; (await q('select 1 from brands where slug=$1', [slug])).length; i++) slug = `${slugify(b.slug)}-${i}`; await put(q, 'brands', [{ ...b, slug }]) }
      for (const t of TABLES) {
        const rows = (d.tables[t] ?? []).filter(r => ids.has(r.brand_id)); await put(q, t, t === 'schedules' || t === 'metric_snapshots' ? rows.map(r => ({ ...r, account_id: null })) : t === 'variants' ? rows.map(r => ({ ...r, saved_by: null })) : rows)
        if (t === 'styles') { const own = new Set(rows.map(r => r.id)); await put(q, 'style_versions', (d.style_versions ?? []).filter(v => own.has(v.style_id))) }
      }
    })
  } catch (e) { console.error('restore', e); throw bad('النسخة ناقصة أو من إصدار مختلف. لم يتغيّر شيء عندك.') }
  return { brands: d.brands.map(b => b.name) }
}
export async function restoreBackup(db: Db, files: Files, body: AsyncIterable<Uint8Array>) {
  const done: { name: string; data: Uint8Array }[] = []; let fail: Error | null = null, data: string | null = null
  const un = new Unzip(f => {
    const parts: Uint8Array[] = []; let n = 0, cap = f.name === 'picky.json' ? 256e6 : 64e6
    f.ondata = (e, d, end) => { if (e) { fail = e; return } n += d.length; if (n > cap) { fail = new Error('size'); f.terminate(); return } parts.push(d); if (end) { const a = new Uint8Array(n); let o = 0; for (const p of parts) { a.set(p, o); o += p.length } done.push({ name: f.name, data: a }) } }
    f.start()
  }); un.register(UnzipPassThrough); un.register(UnzipInflate)
  const settle = async () => {
    if (fail) throw bad('ملف النسخة تالف أو ناقص. لم يتغيّر شيء عندك.')
    for (const f of done.splice(0)) {
      if (f.name === 'picky.json') { data = strFromU8(f.data); continue }
      const [, b, n] = /^files\/([0-9a-f-]{36})\/([^/]+)$/.exec(f.name) ?? []; if (!b || !FILE.test(n)) continue
      const buf = Buffer.from(f.data), ext = sniff(buf); if (ext !== n.split('.').pop() || (ext === 'svg' && SVG_BAD.test(buf.toString('utf8')))) continue
      await mkdir(join(files.dir, 'files', b), { recursive: true }); await writeFile(files.path(b, n), buf)
    }
  }
  try { for await (const c of body) { un.push(new Uint8Array(c), false); await settle() } un.push(new Uint8Array(0), true) } catch (e: any) { if (e.code === 422) throw e; fail = e }
  await settle(); if (data === null) throw bad('هذا الملف ليس نسخة احتياطية من بيكي.')
  return load(db, data)
}
