import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { unzipSync } from 'fflate'
import { loadImage } from '@napi-rs/canvas'
import { boot, PASSWORD } from './helpers'
import { exifOrientation, sniff } from '../server/files'
import { zoned } from '../server/lib'

let t: Awaited<ReturnType<typeof boot>>, calls: { url: string; init: any }[] = [], reply: (u: string) => Response
const ok = (b: unknown, h = {}) => new Response(JSON.stringify(b), { status: 200, headers: h })
beforeAll(async () => { t = await boot((async (u: any, init: any) => { calls.push({ url: String(u), init }); return reply(String(u)) }) as any) })
afterAll(async () => { await t.app.close(); await t.db.close() })

describe('account', () => {
  it('allows one account only, and shows the recovery code once', async () => {
    expect(t.setup.json.recovery).toHaveLength(20)
    expect((await t.api('POST', '/api/setup', { name: 'x', password: PASSWORD })).status).toBe(409)
  })
  it('refuses anonymous reads, foreign writes and wrong passwords', async () => {
    const anon = t.client({ v: '' })
    expect((await anon('GET', '/api/brands')).status).toBe(401)
    expect((await t.api('POST', '/api/logout', {}, { 'x-picky': '' })).status).toBe(403)
    expect((await anon('POST', '/api/login', { password: 'nope' })).status).toBe(401)
  })
  it('ends another session remotely, only with the password', async () => {
    const jar = { v: '' }, other = t.client(jar); await other('POST', '/api/login', { password: PASSWORD })
    const s = (await t.api('GET', '/api/sessions')).json.find((x: any) => !x.current)
    expect((await t.api('POST', `/api/sessions/${s.id}/revoke`, { password: 'bad' })).status).toBe(403)
    expect((await t.api('POST', `/api/sessions/${s.id}/revoke`, { password: PASSWORD })).status).toBe(200)
    expect((await other('GET', '/api/brands')).status).toBe(401)
  })
})
describe('brand isolation', () => {
  it('gives each brand its own logo for its square', async () => {
    const l = (await t.api('GET', '/api/brands')).json[0].logo; expect(l).toMatchObject({ dark: false }); expect((await t.api('GET', l.url)).status).toBe(200); expect((await t.api('GET', t.B)).json.logo).toEqual(l)
    const o = (await t.api('POST', '/api/brands', { name: 'Bare' })).json.id; expect((await t.api('GET', `/api/brands/${o}`)).json.logo).toBeNull(); await t.db.q('delete from brands where id=$1', [o])
  })
  it('never crosses brands, by id, by file, or by document', async () => {
    const o = (await t.api('POST', '/api/brands', { name: 'Other' })).json.id, O = `/api/brands/${o}`
    const el = (await t.api('GET', `${t.B}/library`)).json.elements[0], p = await t.photo(), po = await t.post()
    expect((await t.api('GET', `${O}/library/${el.id}`)).status).toBe(404)
    expect((await t.api('GET', p.url.replace(t.brand, o))).status).toBe(404)
    expect((await t.api('GET', `${O}/posts/${po.id}`)).status).toBe(404)
    const op = (await t.api('POST', `${O}/posts`, { goal: 'sales', platform: 'instagram', ratio: '4:5' })).json.id
    expect((await t.api('PUT', `${O}/posts/${op}/draft`, { base_rev: 0, canvas: po.doc })).status).toBe(422)
    expect((await t.api('GET', `${O}/kit`)).json.styles.filter((s: any) => s.allowed)).toHaveLength(3)
  })
})
describe('uploads', () => {
  it('resumes from the last confirmed byte and rejects gaps', async () => {
    const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(3_000_000)])
    const u = (await t.api('POST', `${t.B}/uploads`, { name: 'a.png', kind: 'photo', size: png.length, checksum: 'k1' })).json
    expect((await t.api('PUT', `${t.B}/uploads/${u.id}?offset=0`, png.subarray(0, 2097152))).json.done).toBe(2097152)
    expect((await t.api('PUT', `${t.B}/uploads/${u.id}?offset=0`, png.subarray(0, 10))).status).toBe(409)
    expect((await t.api('POST', `${t.B}/uploads`, { name: 'a.png', kind: 'photo', size: png.length, checksum: 'k1' })).json).toEqual({ id: u.id, done: 2097152 })
    expect((await t.api('POST', `${t.B}/uploads/${u.id}/finish`)).status).toBe(409)
    expect((await t.api('POST', `${t.B}/uploads`, { name: 'b', kind: 'photo', size: 25 * 1048576, checksum: 'k' })).json.error).toContain('24MB')
  })
  it('trusts bytes, not names, and refuses active SVG', async () => {
    expect((await t.upload('photo', Buffer.from('<html>hello there</html>'))).status).toBe(422)
    for (const s of ['<script>1</script>', '<image href="https://evil.example/x.png"/>', '<rect onload="x()"/>', '<rect fill="url(http://e.example)"/>']) expect((await t.upload('logo', Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">${s}</svg>`))).status).toBe(422)
    const good = await t.upload('logo', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><defs><path id="a" d="M0 0h100v50H0z"/></defs><use href="#a"/></svg>')); expect(good.json.w).toBe(100)
    expect((await t.api('GET', good.json.url)).headers['content-security-policy']).toContain('sandbox')
    expect((await t.api('GET', `${t.B}/files/..%2f..%2fsecret.key`)).status).not.toBe(200)
  })
  it('reads EXIF orientation', () => { const b = Buffer.from('ffd8ffe1002245786966000049492a0008000000010012010300010000000600000000000000ffd9', 'hex'); expect(sniff(b)).toBe('jpg'); expect(exifOrientation(b)).toBe(6) })
})
describe('library', () => {
  it('refuses an element without a function or a reason', async () => { expect((await t.api('POST', `${t.B}/library`, { name: 'x', category: 'shape', primitive: 'bars', function: 'يملأ', why: '' })).json.field).toBe('why') })
  it('protects logo files but lets them be documented', async () => {
    const logo = (await t.api('GET', `${t.B}/library`)).json.elements.find((e: any) => e.logo?.variant === 'full')
    expect((await t.api('PATCH', `${t.B}/library/${logo.id}`, { file_url: null })).json.rule).toBe(5); expect((await t.api('DELETE', `${t.B}/library/${logo.id}`)).status).toBe(422)
    expect((await t.api('PATCH', `${t.B}/library/${logo.id}`, { why: 'سبب جديد' })).status).toBe(200)
  })
  it('stores relations both ways, and deprecates instead of deleting when used', async () => {
    const els = (await t.api('GET', `${t.B}/library`)).json.elements, a = els.find((e: any) => e.primitive === 'rule'), b = els.find((e: any) => e.primitive === 'grid')
    await t.api('POST', `${t.B}/library/${a.id}/relations`, { related_id: b.id, relation: 'يُستخدم معه' }); expect((await t.api('GET', `${t.B}/library/${b.id}`)).json.relations.some((r: any) => r.related_id === a.id)).toBe(true)
    await t.post('swiss'); expect((await t.api('GET', `${t.B}/library/${b.id}`)).json.posts.length).toBeGreaterThan(0); expect((await t.api('DELETE', `${t.B}/library/${b.id}`)).json.deprecated).toBe(true)
    await t.api('PATCH', `${t.B}/library/${b.id}`, { state: 'approved' })
  })
})
describe('identity versions', () => {
  it('makes a new version on each palette change and keeps the old one', async () => {
    const id = (await t.api('GET', `${t.B}/identity`)).json, cols = id.colors.map((c: any) => (c.name === 'Raw Kraft' ? { ...c, hex: '#c49e77' } : c))
    expect((await t.api('PUT', `${t.B}/identity/colors`, { colors: cols })).json.version).toBe(id.version.version + 1)
    expect((await t.api('GET', `${t.B}/kit?version=${id.version.id}`)).json.colors.find((c: any) => c.name === 'Raw Kraft').hex).toBe('#C49E76')
    expect((await t.api('PUT', `${t.B}/identity/colors`, { colors: [{ ...cols[0], hex: 'red' }] })).json.error).toContain('#RRGGBB')
  })
  it('lets a retired colour come back under its old record, and names a duplicate', async () => {
    const put = (colors: any[]) => t.api('PUT', `${t.B}/identity/colors`, { colors }), all = async () => (await t.api('GET', `${t.B}/identity`)).json.colors as any[], add = { name: 'Teal', hex: '#0A7E8C', group: 'secondary' }
    expect((await put([...await all(), add])).status).toBe(200); const teal = (await all()).find(c => c.name === 'Teal')
    expect((await put((await all()).map(c => (c.key === teal.key ? { ...c, state: 'deprecated' } : c)))).status).toBe(200)
    expect((await put([...await all(), { ...add, name: 'Teal again' }])).status).toBe(200)
    expect((await all()).filter(c => c.hex === '#0A7E8C').map(c => [c.name, c.state, c.key])).toEqual([['Teal again', 'approved', teal.key]])
    expect((await put([...await all(), { ...add, name: 'Copy' }])).json.error).toContain('Teal again'); expect((await put((await all()).filter(c => c.key !== teal.key))).status).toBe(200)
  })
})
describe('guardrails on save and export', () => {
  it('refuses off-palette colours, foreign fonts, small logos and logo effects', async () => {
    const { id, doc, save } = await t.post(); expect(save.status, JSON.stringify(save.json)).toBe(200); const put = (c: any) => t.api('PUT', `${t.B}/posts/${id}/draft`, { base_rev: 1, canvas: c })
    expect((await put({ ...doc, bg: '#F4F1EB' })).json.rule).toBe('colors')
    expect((await put({ ...doc, texts: doc.texts.map(x => ({ ...x, font: 'Comic Sans' })) })).json.rule).toBe('fonts')
    expect((await put({ ...doc, logo: { ...doc.logo!, size: 40 } })).json.rule).toBe('logo')
    expect((await put({ ...doc, logo: { ...doc.logo!, shadow: true } })).status).toBe(422)
    expect((await put({ ...doc, elements: [{ element_id: crypto.randomUUID(), version: 1, role: 'x', primitive: 'rule', src: null, x: 0, y: 0, w: 9, h: 9, color: doc.bg, z: 'back', opacity: 1 }] })).json.rule).toBe('elements')
    expect((await put({ ...doc, style_id: (await t.api('GET', `${t.B}/styles`)).json.find((s: any) => s.slug === 'y2k').id })).json.rule).toBe('style')
  })
  it('never exports past a hard failure, and warnings are accepted one by one', async () => {
    const { id, doc } = await t.post(), X = `${t.B}/posts/${id}`
    await t.api('PUT', `${X}/draft`, { base_rev: 1, canvas: { ...doc, texts: doc.texts.map(x => ({ ...x, x: x.x - 700 })) } })
    expect((await t.api('POST', `${X}/export`, {})).json.rule).toBe('safe'); expect((await t.api('POST', `${X}/accept`, { check: 'colors' })).status).toBe(422)
    expect((await t.api('POST', `${X}/accept`, { check: 'safe' })).json.accepted).toHaveLength(1); expect((await t.api('POST', `${X}/export`, {})).status).toBe(200)
    await t.api('PUT', `${X}/draft`, { base_rev: 2, canvas: { ...doc, logo: { ...doc.logo!, v: 'middle' } } }) // editing clears acceptances
    const r = await t.api('POST', `${X}/export`, {}); expect(r.json.rule).toBe('logo')
  })
  it('exports a named zip at exact sizes for several ratios', async () => {
    const { id } = await t.post('editorial'), r = await t.api('POST', `${t.B}/posts/${id}/export`, { ratios: ['4:5', '1:1', '16:9'], format: 'png' }); expect(r.status, JSON.stringify(r.json)).toBe(200)
    const z = unzipSync(new Uint8Array(r.raw)), names = Object.keys(z); expect(names).toHaveLength(4); expect(names[0]).toMatch(/^picky_ig_4x5_\d{4}-\d\d-\d\d_v1\.png$/)
    const i = await loadImage(Buffer.from(z[names[0]])); expect([i.width, i.height]).toEqual([1080, 1350])
  })
})
describe('drafts', () => {
  it('keeps both versions on a real conflict', async () => {
    const { id, doc } = await t.post(), jar = { v: '' }, phone = t.client(jar); await phone('POST', '/api/login', { password: PASSWORD })
    const edit = (s: string) => ({ ...doc, texts: doc.texts.map(x => (x.role === 'headline' ? { ...x, text: s } : x)) })
    await t.api('PUT', `${t.B}/posts/${id}/draft`, { base_rev: 1, canvas: edit('من الكمبيوتر') }); const r = await phone('PUT', `${t.B}/posts/${id}/draft`, { base_rev: 1, canvas: edit('من التلفون') }); expect(r.json.conflict).toBe(true)
    const v = (await t.api('GET', `${t.B}/posts/${id}`)).json; expect(v.variant.canvas.texts[0].text).toBe('من التلفون'); expect(v.copies).toHaveLength(1)
    await t.api('POST', `${t.B}/posts/${id}/copies/${v.copies[0].id}/restore`); const w = (await t.api('GET', `${t.B}/posts/${id}`)).json; expect(w.variant.canvas.texts[0].text).toBe('من الكمبيوتر'); expect(w.copies).toHaveLength(1)
  })
})
describe('custom styles', () => {
  it('saves a style that breaks the logo rule as blocked, naming the rule', async () => {
    const base = (await t.api('GET', `${t.B}/styles`)).json.find((s: any) => s.slug === 'editorial'), { name_en, group, ...def } = base.definition
    const bad = (await t.api('POST', `${t.B}/styles`, { name: 'لامع', definition: { ...def, logo_effect: 'shine' } })).json; expect(bad.blocked_reason).toContain('القاعدة 1')
    expect((await t.api('POST', `${t.B}/styles`, { name: 'ثامن', definition: { ...def, extra_color: '#00FF00' } })).json.blocked_reason).toContain('القاعدة 2')
    const good = (await t.api('POST', `${t.B}/styles`, { name: 'تحريري داكن', definition: { ...def, params: { ...def.params, bg: 'primary' } } })).json; expect(good.blocked_reason).toBeNull()
    await t.api('PUT', `${t.B}/styles/${good.id}`, { name: 'تحريري داكن', definition: def }); expect((await t.api('GET', `${t.B}/styles`)).json.find((s: any) => s.id === good.id).version).toBe(2)
  })
})
describe('publishing', () => {
  it('never says published without the platform, and shows its words as they are', async () => {
    const { id } = await t.post(), X = `${t.B}/posts/${id}`; expect((await t.api('POST', `${X}/publish`)).json.need).toBe('account')
    reply = () => new Response('{"error":{"message":"Invalid OAuth access token.","code":190}}', { status: 400 }); expect((await t.api('PUT', `${t.B}/accounts/facebook`, { external_id: '123', token: 'abcdefghij' })).json.error).toContain('Invalid OAuth access token.')
    reply = () => ok({ username: 'picky' }); expect((await t.api('PUT', `${t.B}/accounts/instagram`, { external_id: '123', token: 'secret-token-1' })).json.handle).toBe('picky')
    expect(JSON.stringify(await t.db.q('select * from platform_accounts'))).not.toContain('secret-token-1'); expect(JSON.stringify((await t.api('GET', `${t.B}/accounts`)).json)).not.toContain('token')
    reply = u => (u.includes('/media?') || u.endsWith('/media') ? new Response('{"error":{"message":"Media type not supported"}}', { status: 400 }) : ok({}))
    expect((await t.api('POST', `${X}/publish`)).json).toMatchObject({ state: 'failed', error: 'Media type not supported' }); expect((await t.api('GET', X)).json.post.status).toBe('failed'); expect((await t.api('GET', `${t.B}/workspace`)).json.attention[0].why).toBe('Media type not supported')
    calls = []; reply = u => (u.endsWith('/media') ? ok({ id: 'c1' }) : u.includes('status_code') ? ok({ status_code: 'FINISHED' }) : ok({ id: 'ig_9' }))
    const s = (await t.api('GET', X)).json.schedules[0]; await t.api('PATCH', `${t.B}/schedules/${s.id}`, { retry: true }); const p = (await t.api('GET', X)).json; expect(p.post.status).toBe('published')
    const link = JSON.parse(calls[0].init.body).image_url as string; const img = await t.client({ v: '' })('GET', new URL(link).pathname); expect(img.status).toBe(200); expect(sniff(img.raw)).toBe('jpg')
    expect((await t.api('PUT', `${X}/draft`, { base_rev: 9, title: 'x' })).status).toBe(422)
  })
  it('re-checks a scheduled post before sending and sends it back if it broke', async () => {
    const { id } = await t.post(), X = `${t.B}/posts/${id}`; const r = await t.api('POST', `${X}/schedule`, { at: '2030-01-05T19:30' }); expect(r.status).toBe(200)
    expect((await t.api('GET', `${t.B}/schedules`)).json.at(-1)).toMatchObject({ local: '2030-01-05T19:30', state: 'scheduled' }); expect((await t.api('POST', `${X}/schedule`, { at: '2020-01-05T19:30' })).status).toBe(422)
    const logo = (await t.api('GET', X)).json.variant.canvas.logo.element_id; await t.db.q("update library_elements set state='deprecated' where id=$1", [logo]); await t.db.q("update schedules set run_at=now() - interval '1 minute' where id=$1", [r.json.id]); calls = []; await t.engine.tick()
    const p = (await t.api('GET', X)).json; expect(p.post.status).toBe('draft'); expect(p.schedules[0].error).toContain('اللوجو'); expect(calls).toHaveLength(0); await t.db.q("update library_elements set state='approved' where id=$1", [logo])
  })
  it('does not fire a promise that is over an hour late', async () => { const { id } = await t.post(), X = `${t.B}/posts/${id}`, r = await t.api('POST', `${X}/schedule`, { at: '2030-01-05T19:30' }); await t.db.q("update schedules set run_at=now() - interval '3 hours' where id=$1", [r.json.id]); calls = []; await t.engine.tick(); expect(calls).toHaveLength(0); expect((await t.api('GET', X)).json.schedules[0]).toMatchObject({ state: 'scheduled' }) })
  it('handles brand time zones including DST', () => { expect(zoned('2026-01-10T19:30', 'Africa/Cairo').toISOString()).toBe('2026-01-10T17:30:00.000Z'); expect(zoned('2026-07-10T19:30', 'Africa/Cairo').toISOString()).toBe('2026-07-10T16:30:00.000Z') })
})
describe('learning and insights', () => {
  it('turns three consistent posts into a visible rule, and forgets on demand', async () => {
    await t.db.q('delete from posts where brand_id=$1', [t.brand]); await t.api('DELETE', `${t.B}/preferences`); const ids = []
    for (let i = 0; i < 3; i++) { const { id } = await t.post(); ids.push(id); if (i === 1) expect((await t.api('GET', `${t.B}/preferences`)).json).toMatchObject({ cold: true, rules: [] }); expect((await t.api('POST', `${t.B}/posts/${id}/published-manually`, {})).status).toBe(200) }
    const p = (await t.api('GET', `${t.B}/preferences`)).json; expect(p.cold).toBe(false); expect(p.rules.find((r: any) => r.kind === 'words')).toMatchObject({ source_count: 3, rule_text: 'يفضّل عناوين من 3 إلى 5 كلمات' })
    for (const [i, m] of [[0, [1000, 50, 20]], [1, [1200, 60, 30]], [2, [150, 9, 9]]] as const) await t.api('POST', `${t.B}/posts/${ids[i]}/metrics`, { reach: m[0], engagement: m[1], clicks: m[2] })
    const verdicts = async () => (await t.api('GET', `${t.B}/insights`)).json.map((x: any) => x.verdict); expect(await verdicts()).toEqual(['small', 'nobase', 'nobase'])
    // Three earlier posts with numbers are needed before "your average" means anything.
    for (const m of [[1100, 55, 25], [1500, 70, 40], [1000, 40, 10]]) { const { id } = await t.post(); await t.api('POST', `${t.B}/posts/${id}/published-manually`, {}); await t.api('POST', `${t.B}/posts/${id}/metrics`, { reach: m[0], engagement: m[1], clicks: m[2] }) }
    expect((await verdicts()).slice(0, 2)).toEqual(['missed', 'met'])
    await t.api('DELETE', `${t.B}/preferences`); expect((await t.api('GET', `${t.B}/preferences`)).json).toMatchObject({ rules: [], notes: [] })
  })
})
