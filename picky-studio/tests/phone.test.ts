import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { unzipSync, zipSync } from 'fflate'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../server/app'
import { openDb } from '../server/db'
import { sniff } from '../server/files'
import { caption, suggestions, tags } from '../shared/suggest'
import { EN } from '../web/src/tr/en'
import { boot } from './helpers'

let t: Awaited<ReturnType<typeof boot>>
beforeAll(async () => { t = await boot() })
afterAll(async () => { await t.app.close(); await t.db.close() })
const zip = { 'content-type': 'application/zip' }

describe('backup', () => {
  it('moves everything to another device, where designs still draw', async () => {
    const p = await t.photo(), { id } = await t.post(), doc = await t.design('editorial', '4:5', 'stack', p)
    const s = await t.api('PUT', `${t.B}/posts/${id}/draft`, { base_rev: 1, photos: [p], canvas: doc, step: 5 }); expect(s.status, JSON.stringify(s.json)).toBe(200)
    await t.api('POST', `${t.B}/posts/${id}/schedule`, { at: '2030-01-05T19:30' })
    const b = await t.api('GET', '/api/backup'), z = unzipSync(new Uint8Array(b.raw)), raw = Buffer.from(z['picky.json']).toString()
    expect(b.status).toBe(200); expect(raw).not.toMatch(/"(password|recovery|token\w*)":/); expect(Object.keys(z).some(n => n.startsWith('files/'))).toBe(true)
    const o = await boot()
    try {
      const r = await o.api('POST', '/api/restore', b.raw, zip); expect(r.status, JSON.stringify(r.json)).toBe(200)
      expect((await o.api('GET', '/api/brands')).json).toHaveLength(2)
      const x = (await o.api('GET', `${t.B}/posts/${id}`)).json; expect(x.variant.canvas.texts[0].text).toBe(doc.texts[0].text); expect(x.schedules).toHaveLength(1)
      expect((await o.api('GET', p.url)).raw.equals((await t.api('GET', p.url)).raw)).toBe(true)
      const e = await o.api('POST', `${t.B}/posts/${id}/export`, { image: true, accept: true }); expect(e.status, JSON.stringify(e.json)).toBe(200); expect(['png', 'jpg']).toContain(sniff(e.raw))
      // Restoring again replaces, it does not duplicate.
      expect((await o.api('POST', '/api/restore', b.raw, zip)).status).toBe(200); expect((await o.api('GET', '/api/brands')).json).toHaveLength(2)
    } finally { await o.app.close(); await o.db.close() }
  })
  it('refuses a damaged or foreign file and leaves the work alone', async () => {
    const b = (await t.api('GET', '/api/backup')).raw, before = (await t.api('GET', `${t.B}/posts`)).json.length
    expect((await t.api('POST', '/api/restore', b.subarray(0, b.length >> 1), zip)).status).toBe(422)
    expect((await t.api('POST', '/api/restore', Buffer.from('not a zip'), zip)).status).toBe(422)
    const d = JSON.parse(Buffer.from(unzipSync(new Uint8Array(b))['picky.json']).toString()); d.tables.posts[0].goal = null; d.tables.posts[0].id = 'x'
    expect((await t.api('POST', '/api/restore', Buffer.from(zipSync({ 'picky.json': Buffer.from(JSON.stringify(d)) })), zip)).status).toBe(422)
    expect((await t.api('GET', `${t.B}/posts`)).json).toHaveLength(before)
  })
  it('never writes outside a brand folder, nor a file that is not what it says', async () => {
    const { readdirSync } = await import('node:fs'), d = Buffer.from(unzipSync(new Uint8Array((await t.api('GET', '/api/backup')).raw))['picky.json']), seen = () => readdirSync(t.files.dir, { recursive: true }).length, n = seen()
    const evil = zipSync({ 'files/../../evil.png': Buffer.from('x'), [`files/${t.brand}/../../evil.png`]: Buffer.from('x'), [`files/${t.brand}/${t.brand}.png`]: Buffer.from('<script>'), 'picky.json': d })
    expect((await t.api('POST', '/api/restore', Buffer.from(evil), zip)).status).toBe(200); expect(seen()).toBe(n)
  })
  it('needs a session', async () => { const a = t.client({ v: '' }); expect((await a('GET', '/api/backup')).status).toBe(401); expect((await a('POST', '/api/restore', Buffer.from('x'), zip)).status).toBe(401) })
})
describe('on the phone', () => {
  it('reminds at the time, and never claims to have published', async () => {
    const { app, engine } = await buildApp({ db: t.db, dataDir: mkdtempSync(join(tmpdir(), 'picky-')), root: resolve(__dirname, '..'), local: true })
    const { id } = await t.post(), r = await t.api('POST', `${t.B}/posts/${id}/schedule`, { at: '2030-01-05T19:30' }); await t.db.q("update schedules set run_at=now() - interval '3 hours' where id=$1", [r.json.id])
    await engine.tick(); const x = (await t.api('GET', `${t.B}/posts/${id}`)).json; expect(x.post.status).not.toBe('published'); expect(x.schedules[0].error).toContain('حان الموعد')
    expect((await t.api('GET', `${t.B}/workspace`)).json.attention.some((a: any) => a.to.includes(id))).toBe(true); await app.close()
  })
})
describe('text suggestions', () => {
  it('uses the language of the title and gives different ideas', () => {
    for (const g of ['sales', 'awareness', 'leads', 'engagement', 'launch'] as const) {
      const ar = suggestions(g, 'قهوة الصباح', 'friendly'), en = suggestions(g, 'Cold brew', 'friendly')
      expect(new Set(ar.map(x => JSON.stringify(x))).size).toBe(ar.length); expect(ar.length).toBeGreaterThan(3)
      expect(JSON.stringify(en)).not.toMatch(/[\u0600-\u06ff]/); expect(JSON.stringify([ar, en])).not.toContain('{t}')
      expect(caption(g, 'Cold brew', 'friendly', 1)).not.toMatch(/[\u0600-\u06ff{]/); expect(caption(g, 'قهوة', 'friendly', 0)).toContain('قهوة')
    }
    expect(tags('قهوة الصباح', 'بيكي')).toContain('#')
  })
})
describe('English', () => {
  it('has no blanks, no leftover Arabic, and the same placeholders', () => {
    for (const [ar, en] of EN) { expect(en.trim(), ar).not.toBe(''); if (ar !== 'بيكي Aa1') expect(en, ar).not.toMatch(/[\u0621-\u064a]/); expect((en.match(/\{\d\}/g) ?? []).sort(), ar).toEqual((ar.match(/\{\d\}/g) ?? []).sort()) }
  })
})
