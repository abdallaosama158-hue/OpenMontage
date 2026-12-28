import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import { buildApp } from '../server/app'
import { openDb } from '../server/db'
import { loadKit } from '../server/kit'
import { design as layout } from '../shared/checks'
import type { CanvasDoc, PhotoRef, Ratio, Template } from '../shared/types'

export const PASSWORD = 'correct horse battery'
export async function boot(fetcher?: typeof fetch) {
  const db = await openDb({ url: process.env.TEST_DATABASE_URL }), dataDir = mkdtempSync(join(tmpdir(), 'picky-'))
  if (process.env.TEST_DATABASE_URL) await db.q('truncate users, brands, sessions cascade')
  const { app, engine, files } = await buildApp({ db, dataDir, root: resolve(__dirname, '..'), fetcher, publicUrl: 'https://studio.example' })
  const jar = { v: '' }
  const client = (j = jar) => async (method: string, url: string, body?: any, headers: any = {}) => {
    const raw = Buffer.isBuffer(body), r = await app.inject({ method: method as any, url, payload: body, headers: { 'x-picky': '1', cookie: j.v, ...(raw ? { 'content-type': 'application/octet-stream' } : {}), ...headers } })
    const c = r.headers['set-cookie']; if (c) j.v = String(Array.isArray(c) ? c[0] : c).split(';')[0]
    let json: any = null; try { json = r.json() } catch { /* binary */ } return { status: r.statusCode, json, raw: r.rawPayload, headers: r.headers }
  }
  const api = client(); const setup = await api('POST', '/api/setup', { name: 'Test', password: PASSWORD, tz: 'Africa/Cairo' })
  const brand = (await api('GET', '/api/brands')).json[0].id as string, B = `/api/brands/${brand}`
  const upload = async (kind: string, data: Buffer, base = B) => { const u = (await api('POST', `${base}/uploads`, { name: 'f', kind, size: data.length, checksum: String(data.length) + kind + Math.random() })).json; for (let o = 0; o < data.length; o += 2097152) await api('PUT', `${base}/uploads/${u.id}?offset=${o}`, data.subarray(o, o + 2097152)); return api('POST', `${base}/uploads/${u.id}/finish`) }
  const photo = async (): Promise<PhotoRef> => { const c = createCanvas(1200, 1500), x = c.getContext('2d'); x.fillStyle = '#e9e4da'; x.fillRect(0, 0, 1200, 1500); x.fillStyle = '#7a4a2a'; x.beginPath(); x.arc(600, 1000, 260, 0, 7); x.fill(); const r = await upload('photo', await c.encode('jpeg', 90)); return { url: r.json.url, w: r.json.w, h: r.json.h, analysis: { focus: { x: 0.5, y: 0.67 }, confidence: 0.9, subject: '', space: { top: 0.45, bottom: 0.1, left: 0.2, right: 0.2 }, near: [] } } }
  const design = async (slug: string, ratio: Ratio, template: Template, p: PhotoRef | null, content = { headline: 'قهوة الصباح وصلت', sub: 'متاحة الآن', cta: 'اطلبها' }): Promise<CanvasDoc> => { const kit = await loadKit(db.q, brand), env = await files.env(brand, p ? [{ photo: p, elements: [], logo: null } as any] : []); return layout({ ratio, style: kit.styles.find(s => s.slug === slug)!, template, kit, content, photo: p, env }) }
  const post = async (slug = 'minimal', extra: any = {}) => { const p = (await api('POST', `${B}/posts`, { goal: 'sales', platform: 'instagram', ratio: '4:5', title: 'قهوة الصباح', ...extra })).json.id; const doc = await design(slug, extra.ratio ?? '4:5', 'type', null); const s = await api('PUT', `${B}/posts/${p}/draft`, { base_rev: 0, canvas: doc, no_photo: true, step: 5 }); return { id: p as string, doc, save: s } }
  return { app, db, engine, files, api, client, setup, brand, B, upload, photo, design, post }
}
