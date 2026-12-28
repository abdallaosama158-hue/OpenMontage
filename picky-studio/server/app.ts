import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify'
import cookie from '@fastify/cookie'
import fstatic from '@fastify/static'
import { existsSync, createReadStream } from 'node:fs'
import { readFile, rm, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { DEFAULT_STYLES, GOALS, GROUPS, LIMITS, PLATFORMS } from '../shared/constants'
import { contrast } from '../shared/color'
import { badFonts, paletteHexes, strayColors } from '../shared/checks'
import { styleBlockReason } from '../shared/styles'
import type { CanvasDoc, Goal, Platform } from '../shared/types'
import type { Db, Q } from './db'
import { Readable } from 'node:stream'
import { makeBackup, restoreBackup } from './backup'
import { DUE, Engine, current } from './engine'
import { Files, MIME, type Kind } from './files'
import { elements, fontOut, identity, loadKit, styles } from './kit'
import { learnReject, rules } from './learning'
import { audit, bad, checkPw, Err, hashPw, J, loadSecret, localParts, notFound, seal, sha, slugify, token, unseal, validTz, zoned } from './lib'
import { type Fetch, metrics, verify } from './platforms'
import { builtinFont, seedPicky, seedStyles } from './seed'
import { BrandZ, ColorZ, DraftZ, ElementZ, FontZ, LogoZ, PlatformZ, PostPatch, Ratio, StyleZ } from './schema'

export interface AppOptions { db: Db; dataDir: string; root: string; fetcher?: Fetch; publicUrl?: string; secureCookie?: boolean; local?: boolean }
interface Me { id: string; name: string; session: string }
declare module 'fastify' { interface FastifyRequest { me: Me; brand: any } }
const uuid = z.uuid()
const parse = <T>(s: z.ZodType<T>, v: unknown): T => { const r = s.safeParse(v); if (!r.success) { const i = r.error.issues[0]; throw bad(/[\u0600-\u06FF]/.test(i.message) ? i.message : `قيمة غير صالحة في الحقل «${i.path.join('.') || '؟'}».`, { field: i.path.join('.') }) } return r.data }

export async function buildApp(o: AppOptions): Promise<{ app: FastifyInstance; engine: Engine; files: Files }> {
  const { db } = o, q = db.q, key = loadSecret(o.dataDir), web = join(o.root, 'dist/web')
  const fontDir = [join(o.root, 'web/public/fonts'), join(web, 'fonts')].find(existsSync)!
  const files = new Files(o.dataDir, fontDir), engine = new Engine(db, files, key, o.fetcher, o.publicUrl, o.local)
  await seedStyles(q); await engine.recover()
  const app = Fastify({ bodyLimit: 3 * 1024 * 1024, logger: false, trustProxy: process.env.TRUST_PROXY === '1' })
  await app.register(cookie)
  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' }, (_r, b, done) => done(null, b))
  app.addContentTypeParser('application/zip', (_r, stream, done) => done(null, stream))
  app.setErrorHandler((e: any, req, res) => {
    if (e instanceof Err) return res.code(e.code).send({ error: e.message, ...e.extra })
    if (e.statusCode === 413) return res.code(413).send({ error: 'الملف أكبر من الحد المسموح.' })
    if (e.statusCode && e.statusCode < 500) return res.code(e.statusCode).send({ error: 'الطلب غير صالح.' })
    console.error(req.method, req.url, e); return res.code(500).send({ error: 'حدث خطأ في الخادم. عملك محفوظ على الجهاز؛ أعد المحاولة.' })
  })
  app.addHook('onSend', async (_req, res) => {
    res.header('X-Content-Type-Options', 'nosniff').header('X-Frame-Options', 'DENY').header('Referrer-Policy', 'same-origin').header('Cross-Origin-Resource-Policy', 'same-origin').header('Permissions-Policy', 'geolocation=(), microphone=(), camera=()')
    if (!res.hasHeader('Content-Security-Policy')) res.header('Content-Security-Policy', "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; font-src 'self' data: blob:; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
  })

  /* ---------- Account ---------- */
  const COOKIE = 'picky', fails = new Map<string, { n: number; until: number }>()
  const throttle = (ip: string) => { const f = fails.get(ip); if (f && f.n >= 8 && f.until > Date.now()) throw new Err(429, 'محاولات كثيرة. انتظر ربع ساعة ثم أعد المحاولة.') }
  const failed = (ip: string) => { const f = fails.get(ip); fails.set(ip, { n: (f && f.until > Date.now() ? f.n : 0) + 1, until: Date.now() + 900_000 }) }
  const device = (ua = '') => `${/iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Linux'} — ${/Edg\//.test(ua) ? 'Edge' : /Firefox/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'متصفح'}`
  const open = async (req: FastifyRequest, res: any, user: any, tz?: string) => {
    const t = token(); await q('insert into sessions(user_id,token_hash,device,city) values($1,$2,$3,$4)', [user.id, sha(t), device(req.headers['user-agent']), tz && validTz(tz) ? tz.split('/').pop()!.replace(/_/g, ' ') : null])
    res.setCookie(COOKIE, t, { httpOnly: true, sameSite: 'strict', secure: !!o.secureCookie, path: '/', maxAge: 60 * 86400 })
  }
  const PUBLIC = new Set(['/api/state', '/api/setup', '/api/login', '/api/recover', '/api/health'])
  app.addHook('onRequest', async req => {
    const path = req.url.split('?')[0]; if (!path.startsWith('/api/')) return
    // Browsers cannot add this header cross-site without a CORS grant, which this server never gives.
    if (req.method !== 'GET' && req.headers['x-picky'] !== '1') throw new Err(403, 'طلب مرفوض.')
    if (PUBLIC.has(path)) return
    const t = req.cookies[COOKIE]; if (!t) throw new Err(401, 'سجّل الدخول أولاً.')
    const [s] = await q("select s.id, u.id uid, u.name from sessions s join users u on u.id=s.user_id where s.token_hash=$1 and s.revoked_at is null and s.last_seen > now() - interval '60 days'", [sha(t)])
    if (!s) throw new Err(401, 'انتهت الجلسة. سجّل الدخول من جديد.')
    req.me = { id: s.uid, name: s.name, session: s.id }
    q("update sessions set last_seen=now() where id=$1 and last_seen < now() - interval '20 seconds'", [s.id]).catch(() => {})
  })
  const pw = z.string().min(10, 'كلمة المرور 10 أحرف على الأقل.').max(200)
  app.get('/api/health', async () => ({ ok: (await q('select 1 ok')).length === 1, app: 'picky' }))
  app.get('/api/state', async req => {
    const [u] = await q('select count(*)::int n from users'); const t = req.cookies[COOKIE]
    const [s] = t ? await q('select u.name from sessions s join users u on u.id=s.user_id where token_hash=$1 and revoked_at is null', [sha(t)]) : []
    return { setup: u.n > 0, user: s?.name ?? null }
  })
  app.post('/api/setup', async (req, res) => {
    const b = parse(z.object({ name: z.string().trim().min(1, 'اكتب اسمك.').max(60), password: pw, tz: z.string().max(60).default('UTC'), picky: z.boolean().default(true) }), req.body), rec = token(15), hp = await hashPw(b.password), hr = await hashPw(rec)
    // One account by design: the insert itself refuses a second one.
    const [u] = await q('insert into users(name,password,recovery) select $1,$2,$3 where not exists(select 1 from users) returning id', [b.name, hp, hr]); if (!u) throw new Err(409, 'يوجد حساب بالفعل. سجّل الدخول.')
    if (b.picky) await seedPicky(q, files, join(o.root, 'seed-assets'), b.name, validTz(b.tz) ? b.tz : 'UTC')
    await open(req, res, u, b.tz); return { recovery: rec }
  })
  app.post('/api/login', async (req, res) => {
    throttle(req.ip); const b = parse(z.object({ password: z.string().max(200), tz: z.string().max(60).optional() }), req.body), [u] = await q('select * from users limit 1')
    if (!u || !(await checkPw(b.password, u.password))) { failed(req.ip); throw new Err(401, 'كلمة المرور غير صحيحة.') }
    fails.delete(req.ip); await open(req, res, u, b.tz); return { ok: true }
  })
  app.post('/api/recover', async (req, res) => {
    throttle(req.ip); const b = parse(z.object({ code: z.string().max(100), password: pw }), req.body), [u] = await q('select * from users limit 1')
    if (!u || !(await checkPw(b.code.trim(), u.recovery))) { failed(req.ip); throw new Err(401, 'رمز الاستعادة غير صحيح.') }
    const rec = token(15); await q('update users set password=$2, recovery=$3 where id=$1', [u.id, await hashPw(b.password), await hashPw(rec)]); await q('update sessions set revoked_at=now() where user_id=$1 and revoked_at is null', [u.id])
    await open(req, res, u); return { recovery: rec }
  })
  app.post('/api/logout', async (req, res) => { await q('update sessions set revoked_at=now() where id=$1', [req.me.session]); res.clearCookie(COOKIE, { path: '/' }); return { ok: true } })
  app.get('/api/sessions', async req => (await q("select s.id, s.device, s.city, s.last_seen, p.title open_title, s.open_post from sessions s left join posts p on p.id=s.open_post where s.revoked_at is null and s.last_seen > now() - interval '60 days' order by s.last_seen desc")).map(s => ({ ...s, current: s.id === req.me.session })))
  app.post('/api/sessions/:id/revoke', async req => {
    throttle(req.ip); const id = parse(uuid, (req.params as any).id), b = parse(z.object({ password: z.string().max(200) }), req.body), [u] = await q('select * from users where id=$1', [req.me.id])
    if (!(await checkPw(b.password, u.password))) { failed(req.ip); throw new Err(403, 'كلمة المرور غير صحيحة.') }
    await q('update sessions set revoked_at=now() where id=$1 and user_id=$2', [id, u.id]); return { ok: true }
  })

  /* ---------- Backup ---------- */
  app.get('/api/backup', async (_req, res) => res.header('Content-Type', 'application/zip').header('Content-Disposition', `attachment; filename="picky-backup-${new Date().toISOString().slice(0, 10)}.zip"`).send(Readable.from(makeBackup(q, files))))
  app.post('/api/restore', { bodyLimit: 4 * 1024 ** 3 }, async req => { if (!req.body || typeof (req.body as any)[Symbol.asyncIterator] !== 'function') throw bad('ارفع ملف النسخة الاحتياطية.'); return restoreBackup(db, files, req.body as AsyncIterable<Uint8Array>) })

  /* ---------- Brands ---------- */
  /** The logo that reads best in a small square: made for light, and closest to square. */
  const MARK = `(select jsonb_build_object('url',e.file_url,'dark',l.allowed_backgrounds='dark') from library_elements e join logo_assets l on l.element_id=e.id where e.brand_id=b.id and e.state='approved' and e.file_url is not null order by (l.allowed_backgrounds='dark'), abs(ln(greatest(l.aspect,0.01))), e.created_at limit 1) logo`
  app.get('/api/brands', async () => q(`select b.id,b.name,b.slug,b.industry,b.archived_at,${MARK}, (select max(version) from identity_versions v where v.brand_id=b.id and approved_at is not null) identity,
    (select count(*)::int from library_elements e where e.brand_id=b.id) elements, (select count(*)::int from library_elements e where e.brand_id=b.id and (function='' or why='')) undocumented,
    (select count(*)::int from palette_colors c where c.brand_id=b.id and c.state='approved' and c.identity_version_id=(select id from identity_versions v where v.brand_id=b.id and approved_at is not null order by version desc limit 1)) colors,
    (select max(updated_at) from posts p where p.brand_id=b.id) last_post from brands b order by b.archived_at nulls first, b.created_at desc`))
  app.post('/api/brands', async req => {
    const b = parse(BrandZ, req.body); if (!validTz(b.timezone)) throw bad('المنطقة الزمنية غير معروفة.')
    let slug = slugify(b.name); for (let i = 2; (await q('select 1 from brands where slug=$1', [slug])).length; i++) slug = `${slugify(b.name)}-${i}`
    const [r] = await q('insert into brands(name,slug,industry,audience,markets,tone,timezone,allowed_styles) values($1,$2,$3,$4,$5,$6,$7,$8::jsonb) returning id', [b.name, slug, b.industry, b.audience, b.markets, b.tone, b.timezone, J(DEFAULT_STYLES)])
    await audit(q, r.id, req.me.name, 'أنشأ البراند', 'brand', r.id, null, b); return r
  })

  await app.register(async s => {
    s.addHook('preHandler', async req => { const id = parse(uuid, (req.params as any).b); const [b] = await q('select * from brands where id=$1', [id]); if (!b) throw notFound('البراند غير موجود.'); if (b.archived_at && req.method !== 'GET' && !req.url.endsWith('/restore')) throw bad('البراند مؤرشف. استعده أولاً.'); req.brand = b })
    const P = (req: FastifyRequest, k = 'id') => parse(uuid, (req.params as any)[k])
    const log = (req: FastifyRequest, action: string, type: string, id: string | null, before?: unknown, after?: unknown, qq: Q = q) => audit(qq, req.brand.id, req.me.name, action, type, id, before, after)

    s.get('', async req => ({ ...req.brand, ...(await q(`select ${MARK} from brands b where b.id=$1`, [req.brand.id]))[0] }))
    s.patch('', async req => { const b = parse(BrandZ, { ...req.brand, ...(req.body as object) }); if (!validTz(b.timezone)) throw bad('المنطقة الزمنية غير معروفة.'); await q('update brands set name=$2,industry=$3,audience=$4,markets=$5,tone=$6,timezone=$7 where id=$1', [req.brand.id, b.name, b.industry, b.audience, b.markets, b.tone, b.timezone]); await log(req, 'عدّل بيانات البيزنس', 'brand', req.brand.id, parse(BrandZ, req.brand), b); return { ok: true } })
    s.post('/archive', async req => { const { name } = parse(z.object({ name: z.string() }), req.body); if (name.trim() !== req.brand.name) throw bad('اكتب اسم البراند كما هو للتأكيد.'); await q('update brands set archived_at=now() where id=$1', [req.brand.id]); await log(req, 'أرشف البراند', 'brand', req.brand.id); return { ok: true } })
    s.post('/restore', async req => { await q('update brands set archived_at=null where id=$1', [req.brand.id]); await log(req, 'استعاد البراند', 'brand', req.brand.id); return { ok: true } })
    s.get('/kit', async req => { const k = await loadKit(q, req.brand.id, (req.query as any).version ? parse(uuid, (req.query as any).version) : null); return { ...k, brand: req.brand } })

    s.get('/files/:name', async (req, res) => {
      const n = (req.params as any).name as string, p = files.path(req.brand.id, n), st = await stat(p).catch(() => null); if (!st) throw notFound('الملف غير موجود.')
      res.header('Content-Type', MIME[n.split('.').pop()!]).header('Content-Length', st.size).header('Cache-Control', 'private, max-age=31536000, immutable').header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox")
      return res.send(createReadStream(p))
    })

    /* ----- Resumable uploads: 2 MB chunks, resume from the last confirmed byte ----- */
    const maxOf: Record<Kind, number> = { photo: LIMITS.photo, reference: LIMITS.reference, logo: LIMITS.logo, element: LIMITS.logo, font: LIMITS.font, pdf: LIMITS.pdf }
    s.get('/uploads', async req => q("select id,name,kind,bytes_total,bytes_done,checksum from uploads where brand_id=$1 and state='open' and bytes_done>0 and updated_at > now() - interval '7 days' order by updated_at desc", [req.brand.id]))
    s.post('/uploads', async req => {
      const b = parse(z.object({ name: z.string().max(300), kind: z.enum(['photo', 'reference', 'logo', 'element', 'font', 'pdf']), size: z.number().int().positive(), checksum: z.string().max(200) }), req.body)
      if (b.size > maxOf[b.kind]) throw bad(`الملف كبير جداً (${Math.round(b.size / 1048576)}MB). الحد ${maxOf[b.kind] / 1048576}MB. صغّره ثم أعد رفعه.`)
      const [old] = await q("select id,bytes_done from uploads where brand_id=$1 and kind=$2 and checksum=$3 and bytes_total=$4 and state='open' order by updated_at desc limit 1", [req.brand.id, b.kind, b.checksum, b.size]); if (old && (old.bytes_done === 0 || (await stat(files.tmp(old.id)).catch(() => null)))) return { id: old.id, done: old.bytes_done }
      const id = randomUUID(); await q('insert into uploads(id,brand_id,file_key,name,kind,bytes_total,checksum) values($1,$2,$3,$4,$5,$6,$7)', [id, req.brand.id, id, b.name, b.kind, b.size, b.checksum]); return { id, done: 0 }
    })
    s.get('/uploads/:id', async req => { const [u] = await q('select id,bytes_done done,state,file_url from uploads where brand_id=$1 and id=$2', [req.brand.id, P(req)]); if (!u) throw notFound(); return u })
    s.put('/uploads/:id', async req => {
      const [u] = await q("select * from uploads where brand_id=$1 and id=$2 and state='open'", [req.brand.id, P(req)]); if (!u) throw notFound('الرفع غير موجود.')
      const offset = Number((req.query as any).offset), data = req.body as Buffer
      if (!Buffer.isBuffer(data) || !data.length) throw bad('مقطع فارغ.')
      if (offset !== u.bytes_done) throw new Err(409, 'موضع المقطع لا يطابق آخر مقطع مؤكَّد.', { done: u.bytes_done })
      if (offset + data.length > u.bytes_total) throw bad('المقطع يتجاوز حجم الملف المعلن.')
      await files.chunk(u.id, offset, data); const [r] = await q('update uploads set bytes_done=$3, updated_at=now() where brand_id=$1 and id=$2 returning bytes_done', [req.brand.id, u.id, offset + data.length]); return { done: r.bytes_done }
    })
    s.post('/uploads/:id/finish', async req => {
      const [u] = await q("select * from uploads where brand_id=$1 and id=$2 and state='open'", [req.brand.id, P(req)]); if (!u) throw notFound('الرفع غير موجود.')
      if (u.bytes_done !== u.bytes_total) throw new Err(409, 'الرفع لم يكتمل.', { done: u.bytes_done })
      try { const r = await files.finish(req.brand.id, u.id, u.kind); await q("update uploads set state='done', file_url=$3 where brand_id=$1 and id=$2", [req.brand.id, u.id, r.url]); return r } catch (e) { await q("update uploads set state='failed' where brand_id=$1 and id=$2", [req.brand.id, u.id]); throw e }
    })
    s.delete('/uploads/:id', async req => { const id = P(req); const r = await q("update uploads set state='cancelled' where brand_id=$1 and id=$2 returning id", [req.brand.id, id]); if (r.length) await rm(files.tmp(id), { force: true }); return { ok: true } })
    const own = async (brand: string, url: string | null) => { if (url && !(await stat(files.fromUrl(brand, url)).catch(() => null))) throw bad('الملف غير موجود. ارفعه من جديد.') }

    /* ----- Identity: every change is a new version; nothing is overwritten ----- */
    type Color = z.infer<typeof ColorZ>
    const newVersion = async (qq: Q, brand: string, colors: Color[], note: string, source: string | null = null) => {
      // A retired colour that comes back takes its old record with it, instead of blocking the new one as a duplicate.
      const back = new Map(colors.filter(c => c.state === 'approved').map(c => [c.hex, c])), used = new Set(colors.filter(c => c.state === 'approved').map(c => c.key)), held = new Set<string>()
      colors = colors.filter(c => { if (c.state === 'approved') return true; const l = back.get(c.hex); if (l && !l.key && c.key && !used.has(c.key)) { l.key = c.key; used.add(c.key) } if (l || held.has(c.hex) || c.key && used.has(c.key)) return false; held.add(c.hex); return true })
      const live = colors.filter(c => c.state === 'approved'), twice = live.find((c, i) => live.findIndex(x => x.hex === c.hex) !== i); if (twice) throw bad(`اللون ${twice.hex} موجود في اللوحة باسم «${live.find(c => c.hex === twice.hex)!.name}».`)
      if (!live.some(c => c.group === 'primary')) throw bad('اعتمد لوناً أساسياً واحداً على الأقل.')
      for (const [g, d] of Object.entries(GROUPS)) if (live.filter(c => c.group === g).length > d.max) throw bad(`مجموعة «${d.name}» لا تقبل أكثر من ${d.max}.`)
      const [v] = await qq('insert into identity_versions(brand_id,version,approved_at,source_file,note) values($1,(select coalesce(max(version),0)+1 from identity_versions where brand_id=$1),now(),$2,$3) returning id,version', [brand, source, note])
      for (const [i, c] of colors.entries()) { const notes = live.filter(x => x.hex !== c.hex).map(x => `${x.name} ${contrast(c.hex, x.hex).toFixed(1)}`).join(' · '); await qq('insert into palette_colors(brand_id,identity_version_id,key,position,name,hex,"group",role,meaning,why,share_pct,allowed_in,forbidden_in,contrast_notes,state) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14,$15)', [brand, v.id, c.key ?? randomUUID(), i, c.name, c.hex, c.group, c.role, c.meaning, c.why, c.share_pct, J(c.allowed_in), J(c.forbidden_in), notes, c.state]) }
      return v
    }
    const addFont = async (qq: Q, brand: string, f: z.infer<typeof FontZ>) => {
      const url = f.file_url ?? builtinFont(f.family); if (f.file_url) await own(brand, f.file_url)
      await qq('update font_assets set active=false where brand_id=$1 and role=$2 and active', [brand, f.role])
      const [r] = await qq('insert into font_assets(brand_id,family,weight,role,file_url,fallback) values($1,$2,$3,$4,$5,$6) returning *', [brand, f.family, f.weight, f.role, url, f.fallback]); return r
    }
    const addLogo = async (qq: Q, brand: string, l: z.infer<typeof LogoZ>, aspect: number) => {
      const [e] = await qq("insert into library_elements(brand_id,name,category,file_url,importance,state,protected,function,why,tags) values($1,$2,'logo',$3,5,'approved',true,$4,$5,$6::jsonb) returning id", [brand, l.name, l.file_url, l.function, l.why, J(['لوجو'])])
      await qq('insert into logo_assets(brand_id,element_id,variant,min_print_mm,min_digital_px,allowed_backgrounds,aspect) values($1,$2,$3,$4,$5,$6,$7)', [brand, e.id, l.variant, l.min_print_mm, l.min_digital_px, l.allowed_backgrounds, aspect]); return e.id as string
    }
    const aspectOf = async (brand: string, url: string) => { const { loadImage } = await import('@napi-rs/canvas'); const i = await loadImage(await readFile(files.fromUrl(brand, url))); return i.width / i.height }
    s.get('/identity', async req => {
      const [k, versions, inactive] = await Promise.all([loadKit(q, req.brand.id), q('select id,version,approved_at,note from identity_versions where brand_id=$1 order by version desc limit 50', [req.brand.id]), q('select * from font_assets where brand_id=$1 and not active order by created_at desc limit 10', [req.brand.id])])
      return { version: k.version, colors: k.colors, fonts: k.fonts, logos: k.elements.filter(e => e.category === 'logo'), versions, old_fonts: inactive.map(fontOut) }
    })
    s.post('/identity/approve', async req => {
      const b = parse(z.object({ colors: z.array(ColorZ).min(1, 'اعتمد لوناً أساسياً واحداً على الأقل.').max(40), fonts: z.array(FontZ).max(4), logos: z.array(LogoZ).max(8), tone: z.string().max(200).optional(), source_file: z.string().max(300).nullable().default(null), note: z.string().max(200).default('') }), req.body), B = req.brand.id
      const cur = await loadKit(q, B); if (!b.fonts.some(f => f.role === 'heading') && !cur.fonts.some(f => f.role === 'heading')) throw bad('اعتمد خط عنوان واحداً على الأقل.')
      for (const l of b.logos) await own(B, l.file_url); if (b.source_file) await own(B, b.source_file)
      const asp = await Promise.all(b.logos.map(l => aspectOf(B, l.file_url)))
      return db.tx(async qq => {
        // Colours that vanished stay on record as deprecated; old posts keep the version they were made with.
        const gone = cur.colors.filter(c => !b.colors.some(n => n.key === c.key || n.hex === c.hex)).map(c => ({ ...parse(ColorZ, { ...c, state: 'deprecated' }), key: c.key }))
        const v = await newVersion(qq, B, [...b.colors, ...gone], b.note || 'اعتماد من دليل الهوية', b.source_file)
        for (const f of b.fonts) await addFont(qq, B, f)
        for (const [i, l] of b.logos.entries()) await addLogo(qq, B, l, asp[i])
        if (b.tone) await qq('update brands set tone=$2 where id=$1', [B, b.tone])
        await log(req, `اعتمد الهوية، الإصدار ${v.version}`, 'identity', v.id, null, { colors: b.colors.length, fonts: b.fonts.length, logos: b.logos.length }, qq); return v
      })
    })
    s.put('/identity/colors', async req => {
      const colors = parse(z.object({ colors: z.array(ColorZ).min(1).max(300), note: z.string().max(200).default('') }), req.body), before = (await identity(q, req.brand.id)).colors
      return db.tx(async qq => { const v = await newVersion(qq, req.brand.id, colors.colors, colors.note || 'تعديل اللوحة'); await log(req, `عدّل اللوحة، الإصدار ${v.version}`, 'palette', v.id, before.map(c => `${c.name} ${c.hex}`), colors.colors.map(c => `${c.name} ${c.hex}`), qq); return v })
    })
    s.post('/identity/fonts', async req => { const f = parse(FontZ, req.body); return db.tx(async qq => { const r = await addFont(qq, req.brand.id, f); const cur = (await identity(qq, req.brand.id)).colors; if (cur.length) await newVersion(qq, req.brand.id, cur.map(c => ({ ...parse(ColorZ, c), key: c.key })), `خط جديد: ${f.family}`); await log(req, `اعتمد خط ${f.family}`, 'font', r.id, null, f, qq); return fontOut(r) }) })
    s.post('/identity/logos', async req => { const l = parse(LogoZ, req.body), B = req.brand.id; await own(B, l.file_url); const a = await aspectOf(B, l.file_url); return db.tx(async qq => { const id = await addLogo(qq, B, l, a); await log(req, `أضاف نسخة لوجو: ${l.name}`, 'logo', id, null, l, qq); return { id } }) })
    s.patch('/identity/logos/:id', async req => {
      const b = parse(z.object({ file_url: z.string().max(300), min_print_mm: z.number().int().min(1).max(500), min_digital_px: z.number().int().min(8).max(324), allowed_backgrounds: z.enum(['light', 'dark', 'both']) }).partial(), req.body), B = req.brand.id, id = P(req)
      const [e] = await q('select e.*, l.min_print_mm, l.min_digital_px, l.allowed_backgrounds, l.aspect from library_elements e join logo_assets l on l.element_id=e.id where e.brand_id=$1 and e.id=$2', [B, id]); if (!e) throw notFound('نسخة اللوجو غير موجودة.')
      let aspect = e.aspect; if (b.file_url) { await own(B, b.file_url); aspect = await aspectOf(B, b.file_url) }
      await db.tx(async qq => {
        if (b.file_url) await qq("update library_elements set file_url=$3, version=version+1, state='approved', history=history||$4::jsonb where brand_id=$1 and id=$2", [B, id, b.file_url, J([{ version: e.version, file_url: e.file_url, at: new Date() }])])
        await qq('update logo_assets set min_print_mm=$3,min_digital_px=$4,allowed_backgrounds=$5,aspect=$6 where brand_id=$1 and element_id=$2', [B, id, b.min_print_mm ?? e.min_print_mm, b.min_digital_px ?? e.min_digital_px, b.allowed_backgrounds ?? e.allowed_backgrounds, aspect])
        await log(req, b.file_url ? `استبدل ملف ${e.name} بإصدار جديد` : `عدّل حدود ${e.name}`, 'logo', id, { px: e.min_digital_px, mm: e.min_print_mm, version: e.version }, b, qq)
      }); return { ok: true }
    })
    s.get('/audit', async req => q('select * from audit_log where brand_id=$1 order by at desc limit 200', [req.brand.id]))

    /* ----- Library ----- */
    s.get('/library', async req => ({ elements: await elements(q, req.brand.id), ...(await identity(q, req.brand.id)) }))
    s.get('/library/:id', async req => {
      const id = P(req), e = (await elements(q, req.brand.id)).find(x => x.id === id); if (!e) throw notFound()
      const posts = await q('select distinct p.id,p.title,p.status,p.updated_at,v.preview_url from post_elements pe join variants v on v.id=pe.variant_id and v.is_current join posts p on p.id=v.post_id where pe.brand_id=$1 and pe.element_id=$2 order by p.updated_at desc', [req.brand.id, id])
      const [h] = await q('select history from library_elements where brand_id=$1 and id=$2', [req.brand.id, id]); return { ...e, posts, history: h.history }
    })
    const links = async (qq: Q, B: string, id: string, colors: string[]) => { await qq('delete from element_colors where brand_id=$1 and element_id=$2', [B, id]); for (const c of new Set(colors)) await qq('insert into element_colors(brand_id,element_id,color_id) values($1,$2,$3)', [B, id, c]) }
    s.post('/library', async req => {
      const e = parse(ElementZ, req.body), B = req.brand.id; await own(B, e.file_url)
      if (!e.function || !e.why) throw bad('لا يُحفظ عنصر بلا وظيفة وبلا سبب. اكتب الحقلين.', { field: !e.function ? 'function' : 'why' })
      if (['shape', 'icon', 'pattern'].includes(e.category) && !e.file_url && !e.primitive) throw bad('ارفع ملفاً أو اختر شكلاً يرسمه الاستوديو.')
      return db.tx(async qq => { const [r] = await qq('insert into library_elements(brand_id,name,category,file_url,primitive,importance,state,function,why,allowed_in,forbidden_in,tags) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb) returning id', [B, e.name, e.category, e.file_url, e.primitive, e.importance, e.state, e.function, e.why, J(e.allowed_in), J(e.forbidden_in), J(e.tags)]); await links(qq, B, r.id, e.colors); await log(req, `أضاف عنصر ${e.name}`, 'element', r.id, null, e, qq); return r })
    })
    s.patch('/library/:id', async req => {
      const B = req.brand.id, id = P(req), [cur] = await q('select * from library_elements where brand_id=$1 and id=$2', [B, id]); if (!cur) throw notFound()
      const b = req.body as any, docs = z.object({ function: z.string().trim().max(500), why: z.string().trim().max(500), allowed_in: ElementZ.shape.allowed_in.unwrap(), forbidden_in: ElementZ.shape.forbidden_in.unwrap(), tags: ElementZ.shape.tags.unwrap(), importance: z.number().int().min(1).max(5), colors: z.array(z.uuid()).max(20) }).partial()
      if (cur.protected && ['name', 'file_url', 'category', 'primitive', 'state'].some(k => k in b && b[k] !== cur[k])) throw bad('عنصر محمي: لا يُعدَّل ولا يُحذف. استبدل ملفه بإصدار جديد من شاشة الهوية.', { rule: 5 })
      const n = cur.protected ? { ...cur, ...parse(docs, b) } : { ...cur, ...parse(z.object({ ...docs.shape, name: z.string().trim().min(1).max(80).optional(), file_url: z.string().max(300).nullable().optional(), primitive: z.string().max(40).nullable().optional(), state: z.enum(['approved', 'draft', 'deprecated']).optional() }), b) }
      if (!n.function || !n.why) throw bad('الوظيفة والسبب إلزاميان.', { field: !n.function ? 'function' : 'why' }); if (n.file_url !== cur.file_url) await own(B, n.file_url)
      const ver = n.file_url !== cur.file_url || n.primitive !== cur.primitive
      await db.tx(async qq => {
        await qq('update library_elements set name=$3,file_url=$4,primitive=$5,importance=$6,state=$7,function=$8,why=$9,allowed_in=$10::jsonb,forbidden_in=$11::jsonb,tags=$12::jsonb,version=version+$13,history=history||$14::jsonb where brand_id=$1 and id=$2', [B, id, n.name, n.file_url, n.primitive, n.importance, n.state, n.function, n.why, J(n.allowed_in), J(n.forbidden_in), J(n.tags), ver ? 1 : 0, J(ver ? [{ version: cur.version, file_url: cur.file_url, primitive: cur.primitive, at: new Date() }] : [])])
        if (b.colors) await links(qq, B, id, b.colors)
        await log(req, `عدّل عنصر ${n.name}`, 'element', id, { function: cur.function, why: cur.why, state: cur.state, importance: cur.importance, version: cur.version }, { function: n.function, why: n.why, state: n.state, importance: n.importance }, qq)
      }); return { ok: true }
    })
    s.delete('/library/:id', async req => {
      const B = req.brand.id, id = P(req), [e] = await q('select * from library_elements where brand_id=$1 and id=$2', [B, id]); if (!e) throw notFound(); if (e.protected) throw bad('عنصر محمي: لا يُحذف.', { rule: 5 })
      const used = (await q('select 1 from post_elements where brand_id=$1 and element_id=$2 limit 1', [B, id])).length > 0
      if (used) await q("update library_elements set state='deprecated' where brand_id=$1 and id=$2", [B, id]); else await q('delete from library_elements where brand_id=$1 and id=$2', [B, id])
      await log(req, `${used ? 'هجر' : 'حذف'} عنصر ${e.name}`, 'element', id, e, null); return { deprecated: used }
    })
    s.post('/library/:id/relations', async req => {
      const B = req.brand.id, id = P(req), b = parse(z.object({ related_id: uuid, relation: z.enum(['يُستخدم معه', 'يُستبدل به']) }), req.body); if (id === b.related_id) throw bad('لا يرتبط العنصر بنفسه.')
      if ((await q('select 1 from library_elements where brand_id=$1 and id in ($2,$3)', [B, id, b.related_id])).length !== 2) throw notFound()
      await db.tx(async qq => { for (const [x, y] of [[id, b.related_id], [b.related_id, id]]) await qq('insert into element_relations(brand_id,element_id,related_id,relation) values($1,$2,$3,$4) on conflict(element_id,related_id) do update set relation=excluded.relation', [B, x, y, b.relation]) }); return { ok: true }
    })
    s.delete('/library/:id/relations/:r', async req => { const id = P(req), r = P(req, 'r'); await q('delete from element_relations where brand_id=$1 and ((element_id=$2 and related_id=$3) or (element_id=$3 and related_id=$2))', [req.brand.id, id, r]); return { ok: true } })

    /* ----- Styles ----- */
    s.get('/styles', async req => styles(q, req.brand.id))
    s.put('/styles/allowed', async req => { const { slug, allowed } = parse(z.object({ slug: z.string().max(60), allowed: z.boolean() }), req.body); if (!(await q('select 1 from styles where brand_id is null and slug=$1', [slug])).length) throw notFound('النمط غير موجود.'); const set = new Set<string>(req.brand.allowed_styles); allowed ? set.add(slug) : set.delete(slug); await q('update brands set allowed_styles=$2::jsonb where id=$1', [req.brand.id, J([...set])]); await log(req, `${allowed ? 'سمح بنمط' : 'منع نمط'} ${slug}`, 'style', null); return { ok: true } })
    const vet = async (B: string, def: any) => { const k = await loadKit(q, B); return styleBlockReason(def, paletteHexes(k), k.fonts.some(f => f.role === 'serif' && f.file_url)) }
    const putStyle = async (req: FastifyRequest, B: string, st: z.infer<typeof StyleZ>, id?: string) => {
      const def = { ...st.definition, name_en: st.name, group: 'مخصص' }, reason = await vet(B, def)
      return db.tx(async qq => {
        let sid = id; if (sid) await qq('update styles set name=$3,description=$4,definition=$5::jsonb,blocked_reason=$6 where brand_id=$1 and id=$2', [B, sid, st.name, st.description, J(def), reason])
        else [{ id: sid }] = await qq("insert into styles(brand_id,name,slug,description,origin,base_style_id,definition,blocked_reason) values($1,$2,$3,$4,'custom',$5,$6::jsonb,$7) returning id", [B, st.name, `custom-${randomUUID().slice(0, 8)}`, st.description, st.base_style_id, J(def), reason])
        await qq('insert into style_versions(style_id,version,definition) values($1,(select coalesce(max(version),0)+1 from style_versions where style_id=$1),$2::jsonb)', [sid, J(def)])
        await audit(qq, B, req.me.name, `${id ? 'عدّل' : 'أنشأ'} نمط ${st.name}`, 'style', sid!, null, { blocked: reason }); return { id: sid, blocked_reason: reason }
      })
    }
    s.post('/styles', async req => putStyle(req, req.brand.id, parse(StyleZ, req.body)))
    const custom = async (req: FastifyRequest) => { const [x] = await q('select * from styles where brand_id=$1 and id=$2', [req.brand.id, P(req)]); if (!x) throw notFound('النمط المخصص غير موجود. الأنماط الجاهزة لا تُعدَّل، بل تُنسخ إلى نمط مخصص.'); return x }
    s.put('/styles/:id', async req => { const x = await custom(req); return putStyle(req, req.brand.id, parse(StyleZ, req.body), x.id) })
    s.delete('/styles/:id', async req => { const x = await custom(req), used = (await q('select 1 from variants where brand_id=$1 and style_id=$2 limit 1', [req.brand.id, x.id])).length > 0; if (used) await q('update styles set archived_at=now() where id=$1', [x.id]); else await q('delete from styles where id=$1', [x.id]); await log(req, `${used ? 'أرشف' : 'حذف'} نمط ${x.name}`, 'style', x.id); return { archived: used } })
    s.post('/styles/:id/copy', async req => { const x = await custom(req), { to } = parse(z.object({ to: uuid }), req.body); if (!(await q('select 1 from brands where id=$1 and archived_at is null', [to])).length) throw notFound('البراند غير موجود.'); const { name_en, group, ...definition } = x.definition; return putStyle(req, to, parse(StyleZ, { name: x.name, description: x.description, base_style_id: null, definition })) })

    /* ----- References ----- */
    s.get('/references', async req => q('select id,file_url,tags,note,created_at from "references" where brand_id=$1 and deleted_at is null order by created_at desc', [req.brand.id]))
    s.post('/references', async req => { const b = parse(z.object({ file_url: z.string().max(300), tags: z.array(z.string().max(30)).max(6).default([]), note: z.string().max(200).default('') }), req.body); await own(req.brand.id, b.file_url); const [r] = await q(`insert into "references"(brand_id,file_url,tags,note) select $1,$2,$3::jsonb,$4 where (select count(*) from "references" where brand_id=$1 and deleted_at is null) < ${LIMITS.references} returning id`, [req.brand.id, b.file_url, J(b.tags), b.note]); if (!r) throw bad(`وصلت إلى الحد: ${LIMITS.references} مرجعاً. احذف مرجعاً لتضيف غيره.`); return r })
    s.patch('/references/:id', async req => { const b = parse(z.object({ tags: z.array(z.string().max(30)).max(6), note: z.string().max(200), deleted: z.boolean() }).partial(), req.body), [r] = await q('select * from "references" where brand_id=$1 and id=$2', [req.brand.id, P(req)]); if (!r) throw notFound('المرجع غير موجود.'); await q('update "references" set tags=$3::jsonb, note=$4, deleted_at=$5 where brand_id=$1 and id=$2', [req.brand.id, r.id, J(b.tags ?? r.tags), b.note ?? r.note, b.deleted === undefined ? r.deleted_at : b.deleted ? new Date() : null]); return { ok: true } })

    /* ----- Studio ----- */
    s.get('/posts', async req => q(`select p.id,p.title,p.goal,p.goal_name,p.platform,p.ratio,p.status,p.step,p.updated_at,v.preview_url, coalesce((select t->>'text' from jsonb_array_elements(v.canvas->'texts') t where t->>'role'='headline' limit 1),'') headline, s.run_at, s.error, s.state schedule_state from posts p left join variants v on v.post_id=p.id and v.is_current left join lateral (select run_at,error,state from schedules where post_id=p.id order by created_at desc limit 1) s on true where p.brand_id=$1 order by p.updated_at desc limit 300`, [req.brand.id]))
    s.post('/posts', async req => {
      const b = parse(PostPatch.required({ goal: true, platform: true, ratio: true }), req.body)
      if (!PLATFORMS[b.platform].supported) throw bad(`${PLATFORMS[b.platform].name} غير مدعوم في هذا الإصدار.`)
      return db.tx(async qq => { const [p] = await qq('insert into posts(brand_id,goal,goal_name,goal_metric,audience,platform,ratio,tone,title,planned_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id', [req.brand.id, b.goal, b.goal_name ?? null, b.goal_metric ?? null, b.audience ?? 'current', b.platform, b.ratio, b.tone ?? null, b.title ?? '', b.planned ? zoned(b.planned, req.brand.timezone) : null]); await qq('insert into variants(brand_id,post_id,ratio) values($1,$2,$3)', [req.brand.id, p.id, b.ratio]); return p })
    })
    const view = async (req: FastifyRequest, id: string) => {
      const { post, variant } = await current(q, req.brand.id, id), copies = await q('select id,rev,device,saved_at,preview_url from variants where brand_id=$1 and post_id=$2 and not is_current order by saved_at desc', [req.brand.id, id]), sched = await q('select * from schedules where brand_id=$1 and post_id=$2 order by created_at desc', [req.brand.id, id])
      const [other] = await q("select device,last_seen from sessions where open_post=$1 and id<>$2 and revoked_at is null and last_seen > now() - interval '45 seconds' limit 1", [id, req.me.session])
      return { post: { ...post, planned: post.planned_at ? localParts(new Date(post.planned_at), req.brand.timezone).slice(0, 16) : null }, variant, copies, schedules: sched, other: other ?? null }
    }
    s.get('/posts/:id', async req => { const id = P(req), v = await view(req, id); await q('update sessions set open_post=$2, last_seen=now() where id=$1', [req.me.session, id]); return v })
    s.post('/posts/:id/presence', async req => { const id = P(req), { open } = parse(z.object({ open: z.boolean() }), req.body); await q('update sessions set open_post=$2, last_seen=now() where id=$1', [req.me.session, open ? id : null]); const { variant } = await current(q, req.brand.id, id), [other] = await q("select device,last_seen from sessions where open_post=$1 and id<>$2 and revoked_at is null and last_seen > now() - interval '45 seconds' limit 1", [id, req.me.session]); return { other: other ?? null, rev: variant.rev } })

    /** Layer 2: the server measures again. A document that breaks a hard rule is refused; the local draft stays. */
    const guard = async (B: string, d: CanvasDoc, post: any) => {
      const k = await loadKit(q, B), stray = strayColors(d, k); if (stray.length) throw bad(`لم يُحفظ: لون خارج اللوحة (${stray.join('، ')}).`, { rule: 'colors' })
      if (badFonts(d, k).length) throw bad('لم يُحفظ: خط غير معتمد.', { rule: 'fonts' })
      const url = (src: string | null, e: any) => src === null || src === e.file_url
      for (const e of d.elements) { const r = k.elements.find(x => x.id === e.element_id); if (!r || r.state === 'deprecated' || !url(e.src, r) || e.primitive !== r.primitive) throw bad(`لم يُحفظ: عنصر من خارج مكتبة البراند أو مهجور${r ? ` (${r.name})` : ''}.`, { rule: 'elements' }) }
      if (d.logo) { const r = k.elements.find(x => x.id === d.logo!.element_id); if (!r?.logo || !r.file_url || r.state !== 'approved' || d.logo.src !== r.file_url || Math.abs(d.logo.aspect - r.logo.aspect) > 0.01) throw bad('لم يُحفظ: ملف اللوجو ليس النسخة المعتمدة الحالية.', { rule: 'logo' }); if (d.logo.size < r.logo.min_digital_px) throw bad(`لم يُحفظ: اللوجو أصغر من حده الأدنى ${r.logo.min_digital_px}px.`, { rule: 'logo' }) }
      const st = k.styles.find(x => x.id === d.style_id); if (!st) throw bad('لم يُحفظ: النمط غير موجود.', { rule: 'style' }); if (!st.allowed) throw bad(`لم يُحفظ: ${st.blocked_reason ?? `نمط «${st.name}» غير مسموح لهذا البراند.`}`, { rule: 'style' })
      if (d.photo) { files.fromUrl(B, d.photo.url); if (post.photos && !post.photos.some((p: any) => p.url === d.photo!.url)) throw bad('لم يُحفظ: الصورة ليست من صور هذا المنشور.') }
      return { style: st, version: k.version }
    }
    s.put('/posts/:id/draft', async req => {
      const B = req.brand.id, id = P(req), b = parse(DraftZ, req.body), { post, variant } = await current(q, B, id)
      if (['published', 'publishing'].includes(post.status)) throw bad('المنشور المنشور لا يُعدَّل. انسخه ليصبح مسودة جديدة.')
      for (const p of b.photos ?? []) files.fromUrl(B, p.url)
      const n = { ...post, ...Object.fromEntries(Object.entries(b).filter(([k, v]) => v !== undefined && k in post)) }
      if (!PLATFORMS[n.platform as Platform].supported) throw bad('المنصة غير مدعومة في هذا الإصدار.')
      const g = b.canvas ? await guard(B, b.canvas as CanvasDoc, n) : null, planned = b.planned === undefined ? post.planned_at : b.planned ? zoned(b.planned, req.brand.timezone) : null
      return db.tx(async qq => {
        const [cur] = await qq('select * from variants where brand_id=$1 and id=$2 for update', [B, variant.id]), touched = b.canvas !== undefined, changed = touched && J(sorted(b.canvas)) !== J(sorted(cur.canvas))
        const conflict = changed && b.base_rev !== cur.rev && cur.saved_by !== req.me.session && !!cur.canvas
        if (conflict) await qq('insert into variants(brand_id,post_id,identity_version_id,style_id,style_version_id,ratio,canvas,preview_url,rev,is_current,saved_by,device,saved_at) select brand_id,post_id,identity_version_id,style_id,style_version_id,ratio,canvas,preview_url,rev,false,saved_by,device,saved_at from variants where id=$1', [cur.id])
        await qq('update posts set goal=$3,goal_name=$4,goal_metric=$5,audience=$6,platform=$7,ratio=$8,tone=$9,title=$10,planned_at=$11,step=$12,photos=$13::jsonb,photo=$14,no_photo=$15,caption=$16,hashtags=$17,accepted=$18::jsonb,updated_at=now() where brand_id=$1 and id=$2', [B, id, n.goal, n.goal_name, n.goal_metric, n.audience, n.platform, n.ratio, n.tone, n.title, planned, n.step, J(n.photos), n.photo, n.no_photo, n.caption, n.hashtags, J(changed ? [] : post.accepted)])
        let rev = cur.rev
        if (changed) {
          const d = b.canvas as CanvasDoc | null
          ;[{ rev }] = await qq('update variants set canvas=$3::jsonb, ratio=$4, style_id=$5, style_version_id=$6, identity_version_id=$7, rev=rev+1, saved_by=$8, device=$9, saved_at=now() where brand_id=$1 and id=$2 returning rev', [B, cur.id, d ? J(d) : null, d?.ratio ?? n.ratio, d?.style_id ?? null, g?.style.version_id ?? null, g?.version?.id ?? null, req.me.session, device(req.headers['user-agent'])])
          await qq('delete from post_elements where brand_id=$1 and variant_id=$2', [B, cur.id])
          if (d) { const seen = new Set<string>(); for (const e of [...d.elements.map(e => [e.element_id, e.version, e.role] as const), ...(d.logo ? [[d.logo.element_id, d.logo.version, 'logo'] as const] : [])]) if (!seen.has(e[0] + e[2])) { seen.add(e[0] + e[2]); await qq('insert into post_elements(brand_id,variant_id,element_id,element_version,role_in_design) values($1,$2,$3,$4,$5)', [B, cur.id, ...e]) } }
        }
        return { rev, conflict, accepted: changed ? [] : post.accepted }
      })
    })
    /** The thumbnail is drawn here, from the saved document, so it can never show something that was not saved. */
    s.post('/posts/:id/preview', async req => {
      const { variant, kit, env } = await engine.check(req.brand.id, P(req)), { createCanvas } = await import('@napi-rs/canvas'), { render } = await import('../shared/render'), { RATIOS } = await import('../shared/constants'), R = RATIOS[variant.canvas.ratio as '1:1'], c = createCanvas(Math.round(R.w * 0.4), Math.round(R.h * 0.4)); void kit
      render(c.getContext('2d'), variant.canvas, env, { scale: 0.4 }); const u = await files.put(req.brand.id, 'jpg', await c.encode('jpeg', 85)), old = variant.preview_url
      await q('update variants set preview_url=$3 where brand_id=$1 and id=$2', [req.brand.id, variant.id, u]); const shared = old && (await q('select 1 from variants where brand_id=$1 and preview_url=$2 limit 1', [req.brand.id, old])).length; if (old && !shared) await rm(files.fromUrl(req.brand.id, old), { force: true }); return { url: u }
    })
    s.post('/posts/:id/copies/:c/restore', async req => { const B = req.brand.id, id = P(req), c = P(req, 'c'), { post } = await current(q, B, id); if (['published', 'publishing'].includes(post.status)) throw bad('المنشور المنشور لا يُعدَّل.'); await db.tx(async qq => { const [x] = await qq('select rev from variants where brand_id=$1 and post_id=$2 and is_current', [B, id]); const r = await qq('update variants set is_current=true, rev=$4 where brand_id=$1 and post_id=$2 and id=$3 and not is_current returning id', [B, id, c, x.rev + 1]); if (!r.length) throw notFound('النسخة غير موجودة.'); await qq('update variants set is_current=false where brand_id=$1 and post_id=$2 and id<>$3 and is_current', [B, id, c]); await qq("update posts set accepted='[]' where brand_id=$1 and id=$2", [B, id]) }); return { ok: true } })
    s.post('/posts/:id/duplicate', async req => { const B = req.brand.id, id = P(req), { variant } = await current(q, B, id); return db.tx(async qq => { const [p] = await qq('insert into posts(brand_id,goal,goal_name,goal_metric,audience,platform,ratio,tone,title,step,photos,photo,no_photo,caption,hashtags) select brand_id,goal,goal_name,goal_metric,audience,platform,ratio,tone,title,least(step,4),photos,photo,no_photo,caption,hashtags from posts where brand_id=$1 and id=$2 returning id', [B, id]); await qq('insert into variants(brand_id,post_id,identity_version_id,style_id,style_version_id,ratio,canvas,preview_url) select brand_id,$3,identity_version_id,style_id,style_version_id,ratio,canvas,preview_url from variants where brand_id=$1 and id=$2', [B, variant.id, p.id]); return p }) })
    s.delete('/posts/:id', async req => { const r = await q("delete from posts where brand_id=$1 and id=$2 and status in ('draft','cancelled','failed') returning id", [req.brand.id, P(req)]); if (!r.length) throw bad('يُحذف المنشور وهو مسودة أو ملغى أو فاشل فقط.'); return { ok: true } })

    s.get('/posts/:id/checks', async req => { const { results, measured, post } = await engine.check(req.brand.id, P(req)); return { results, accent: measured.accentPct, text: measured.textPct, accepted: post.accepted } })
    s.post('/posts/:id/accept', async req => {
      const { check } = parse(z.object({ check: z.string().max(20) }), req.body), { results, post } = await engine.check(req.brand.id, P(req)), r = results.find(x => x.id === check)
      if (!r || r.verdict !== 'warn') throw bad('هذا الفحص لا يُقبل. الفحوصات الصارمة لا تُتجاوَز.'); if (post.accepted.some((a: any) => a.id === check)) return { accepted: post.accepted }
      const accepted = [...post.accepted, { id: check, detail: r.detail, by: req.me.name, at: new Date().toISOString() }]; await q('update posts set accepted=$3::jsonb where brand_id=$1 and id=$2', [req.brand.id, post.id, J(accepted)]); await log(req, `قبل تحذير «${r.title}»`, 'post', post.id, null, r.detail); return { accepted }
    })
    s.post('/posts/:id/reject', async req => { const { reason } = parse(z.object({ reason: z.string().trim().max(200) }), req.body), { post } = await current(q, req.brand.id, P(req)); if (post.status !== 'draft') throw bad('يُرفض المنشور وهو مسودة فقط.'); if (reason) await learnReject(q, post, reason); await q('update posts set step=4, updated_at=now() where brand_id=$1 and id=$2', [req.brand.id, post.id]); await log(req, reason ? `رفض التصميم: ${reason}` : 'رفض التصميم بلا سبب مكتوب', 'post', post.id); return { ok: true } })
    s.post('/posts/:id/export', async (req, res) => {
      const b = parse(z.object({ ratios: z.array(Ratio).max(4).optional(), format: z.enum(['auto', 'png', 'jpg']).default('auto'), image: z.boolean().default(false) }), req.body), out = await engine.produce(req.brand.id, P(req), b)
      await engine.finalize(req.brand.id, out.post, out.variant); if (b.image) return res.header('Content-Type', out.files[0].mime).header('Content-Disposition', `attachment; filename="${out.files[0].name}"`).send(out.files[0].data); const zip = engine.package(out); return res.header('Content-Type', 'application/zip').header('Content-Disposition', `attachment; filename="${zip.name}"`).send(zip.data)
    })

    /* ----- Publish ----- */
    const conflicts = (B: string, platform: string, at: Date, not: string) => q("select s.id, p.title, s.run_at from schedules s join posts p on p.id=s.post_id where s.brand_id=$1 and s.platform=$2 and s.state='scheduled' and s.post_id<>$3 and abs(extract(epoch from (s.run_at - $4::timestamptz))) < 3600", [B, platform, not, at])
    const captionNote = (p: any) => { const pr = PLATFORMS[p.platform as Platform], n = [p.caption, p.hashtags].filter(Boolean).join('\n\n').length, t = (p.hashtags.match(/#/g) ?? []).length; return n > pr.chars ? `النص أطول من حد ${pr.name} بمقدار ${n - pr.chars} حرفاً.` : t > pr.tags ? `الوسوم أكثر من حد ${pr.name} بمقدار ${t - pr.tags}.` : null }
    const plan = async (req: FastifyRequest, at: Date, okCaption: boolean) => {
      const B = req.brand.id, { post, variant, results } = await engine.check(B, P(req)); if (['published', 'publishing'].includes(post.status)) throw bad('المنشور منشور بالفعل. انسخه لتعيد نشره.'); engine.gate(results, post.accepted)
      const note = captionNote(post); if (note && !okCaption) throw new Err(409, note, { confirm: 'caption' })
      await engine.finalize(B, post, variant, at); await q("update schedules set state='cancelled' where brand_id=$1 and post_id=$2 and state in ('scheduled','failed')", [B, post.id])
      const [acc] = await q('select id from platform_accounts where brand_id=$1 and platform=$2', [B, post.platform]), clash = await conflicts(B, post.platform, at, post.id)
      const [sc] = await q("insert into schedules(brand_id,variant_id,post_id,account_id,platform,run_at,timezone,state) values($1,$2,$3,$4,$5,$6,$7,'scheduled') returning id", [B, variant.id, post.id, acc?.id ?? null, post.platform, at, req.brand.timezone]); await q("update posts set status='scheduled', step=5, updated_at=now() where brand_id=$1 and id=$2", [B, post.id]); return { id: sc.id, conflicts: clash, linked: !!acc }
    }
    const flag = z.boolean().default(false)
    s.post('/posts/:id/schedule', async req => { const b = parse(z.object({ at: z.string().max(20), ok_caption: flag }), req.body), at = zoned(b.at, req.brand.timezone); if (at.getTime() < Date.now() - 60_000) throw bad('الموعد في الماضي. اختر وقتاً قادماً.'); return plan(req, at, b.ok_caption) })
    s.post('/posts/:id/publish', async req => {
      const b = parse(z.object({ ok_caption: flag }), req.body ?? {}), { post } = await current(q, req.brand.id, P(req)), name = PLATFORMS[post.platform as Platform].name, [acc] = await q('select status from platform_accounts where brand_id=$1 and platform=$2', [req.brand.id, post.platform]); if (!acc) throw bad(`${name} غير مربوط. اربط الحساب، أو صدّر الملف وانشره يدوياً.`, { need: 'account' })
      const r = await plan(req, new Date(), b.ok_caption); await engine.run(r.id); const [x] = await q('select state,error,external_url from schedules where id=$1', [r.id]); return x
    })
    s.post('/posts/:id/published-manually', async req => {
      const b = parse(z.object({ url: z.union([z.literal(''), z.url({ protocol: /^https?$/ })]).default('') }), req.body), B = req.brand.id, { post, variant, results } = await engine.check(B, P(req)); if (['published', 'publishing'].includes(post.status)) throw bad('المنشور منشور بالفعل.'); engine.gate(results, post.accepted); await engine.finalize(B, post, variant, new Date())
      await q("update schedules set state='cancelled' where brand_id=$1 and post_id=$2 and state in ('scheduled','failed')", [B, post.id]); await q("insert into schedules(brand_id,variant_id,post_id,platform,run_at,timezone,state,method,external_url,published_at) values($1,$2,$3,$4,now(),$5,'published','manual',$6,now())", [B, variant.id, post.id, post.platform, req.brand.timezone, b.url || null]); await q("update posts set status='published', updated_at=now() where brand_id=$1 and id=$2", [B, post.id]); await log(req, 'أكّد نشراً يدوياً', 'post', post.id); return { ok: true }
    })
    s.get('/schedules', async req => (await q("select s.*, p.title, p.goal, p.ratio, v.preview_url from schedules s join posts p on p.id=s.post_id join variants v on v.id=s.variant_id where s.brand_id=$1 and s.state<>'cancelled' order by s.run_at", [req.brand.id])).map(x => ({ ...x, local: localParts(new Date(x.run_at), req.brand.timezone).slice(0, 16) })))
    s.patch('/schedules/:id', async req => {
      const b = parse(z.object({ at: z.string().max(20).optional(), cancel: z.boolean().optional(), retry: z.boolean().optional() }), req.body), B = req.brand.id, [x] = await q('select * from schedules where brand_id=$1 and id=$2', [B, P(req)]); if (!x) throw notFound('الموعد غير موجود.')
      if (!['scheduled', 'failed'].includes(x.state)) throw bad('لا يُعدَّل موعد نُشر أو قيد النشر.')
      if (b.cancel) { await q("update schedules set state='cancelled' where id=$1", [x.id]); await q("update posts set status='draft', updated_at=now() where brand_id=$1 and id=$2", [B, x.post_id]); return { ok: true } }
      const at = b.at ? zoned(b.at, req.brand.timezone) : b.retry ? new Date() : null; if (!at) throw bad('لا تغيير.'); if (at.getTime() < Date.now() - 60_000) throw bad('الموعد في الماضي. اختر وقتاً قادماً.')
      await q("update schedules set state='scheduled', error=null, run_at=$2 where id=$1", [x.id, at]); await q("update posts set status='scheduled' where brand_id=$1 and id=$2", [B, x.post_id]); if (b.retry) await engine.run(x.id); return { conflicts: await conflicts(B, x.platform, at, x.post_id) }
    })
    s.get('/accounts', async req => q('select id,platform,handle,external_id,expires_at,last_checked,status,error from platform_accounts where brand_id=$1', [req.brand.id]))
    s.put('/accounts/:p', async req => {
      const platform = parse(PlatformZ, (req.params as any).p), b = parse(z.object({ external_id: z.string().trim().max(120).default(''), token: z.string().trim().min(8, 'الصق رمز الوصول.').max(4000), expires: z.string().max(12).nullable().default(null) }), req.body); if (!PLATFORMS[platform].supported) throw bad('المنصة غير مدعومة في هذا الإصدار.')
      if (platform !== 'x' && !b.external_id) throw bad('معرّف الحساب أو الصفحة مطلوب.'); if (platform === 'linkedin' && !/^urn:li:(person|organization):[\w-]+$/.test(b.external_id)) throw bad('معرّف LinkedIn بصيغة urn:li:organization:123 أو urn:li:person:abc.'); if (['instagram', 'facebook'].includes(platform) && !/^\d+$/.test(b.external_id)) throw bad('معرّف الحساب أرقام فقط.')
      let who; try { who = await verify(o.fetcher ?? fetch, { platform, external_id: b.external_id, token: b.token }) } catch (e: any) { throw bad(`لم يُربط الحساب. رد ${PLATFORMS[platform].name}: ${e.message}`) }
      await q("insert into platform_accounts(brand_id,platform,handle,external_id,token_enc,expires_at,last_checked) values($1,$2,$3,$4,$5,$6,now()) on conflict(brand_id,platform) do update set handle=$3,external_id=$4,token_enc=$5,expires_at=$6,last_checked=now(),status='connected',error=null", [req.brand.id, platform, who.name ?? b.external_id, b.external_id, seal(key, b.token), b.expires ? new Date(b.expires) : null]); await log(req, `ربط حساب ${PLATFORMS[platform].name}`, 'account', null, null, { handle: who.name }); return { handle: who.name }
    })
    s.delete('/accounts/:p', async req => { const p = parse(PlatformZ, (req.params as any).p); await q('delete from platform_accounts where brand_id=$1 and platform=$2', [req.brand.id, p]); await log(req, `فصل حساب ${PLATFORMS[p].name}`, 'account', null); return { ok: true } })

    /* ----- Insights: judged against the goal and this brand's own average, never across platforms ----- */
    s.get('/insights', async req => {
      const rows = await q(`select p.id,p.title,p.goal,p.goal_name,p.goal_metric,p.platform,v.preview_url,v.id variant_id,s.published_at,s.external_id,s.external_url,s.method,m.reach,m.engagement,m.clicks,m.captured_at,m.source from posts p join variants v on v.post_id=p.id and v.is_current join lateral (select * from schedules where post_id=p.id and state='published' order by published_at desc limit 1) s on true left join lateral (select * from metric_snapshots where post_id=p.id order by captured_at desc limit 1) m on true where p.brand_id=$1 and p.status='published' order by s.published_at desc`, [req.brand.id])
      return rows.map((r, i) => {
        const metric = (r.goal === 'custom' ? r.goal_metric : GOALS[r.goal as Goal].metric) ?? 'reach', prev = rows.slice(i + 1).filter(x => x.platform === r.platform && x.reach != null).slice(0, 10), avg = (k: string) => prev.reduce((a, x) => a + x[k], 0) / prev.length
        const base = prev.length ? { reach: avg('reach'), engagement: avg('engagement'), clicks: avg('clicks'), n: prev.length } : null, val = r[metric], ref = base?.[metric as 'reach']
        const verdict = r.reach == null ? 'none' : r.reach < 200 ? 'small' : !base || base.n < 3 || !ref ? 'nobase' : val >= ref ? 'met' : val >= ref * 0.8 ? 'near' : 'missed'
        return { ...r, metric, base, verdict }
      })
    })
    const M = z.number().int().min(0).max(2_000_000_000)
    s.post('/posts/:id/metrics', async req => { const b = parse(z.object({ reach: M, engagement: M, clicks: M }), req.body), { post, variant } = await current(q, req.brand.id, P(req)); if (post.status !== 'published') throw bad('الأرقام لمنشور منشور فقط.'); await q("insert into metric_snapshots(brand_id,variant_id,post_id,platform,reach,engagement,clicks,source) values($1,$2,$3,$4,$5,$6,$7,'manual')", [req.brand.id, variant.id, post.id, post.platform, b.reach, b.engagement, b.clicks]); return { ok: true } })
    s.post('/posts/:id/metrics/refresh', async req => {
      const B = req.brand.id, id = P(req), [x] = await q("select s.*, a.external_id acc_ext, a.token_enc, a.id acc from schedules s join platform_accounts a on a.brand_id=s.brand_id and a.platform=s.platform where s.brand_id=$1 and s.post_id=$2 and s.state='published' and s.method='api' order by published_at desc limit 1", [B, id]); if (!x) throw bad('نُشر يدوياً أو حسابه غير مربوط. أدخل الأرقام يدوياً.')
      let m; try { m = await metrics(o.fetcher ?? fetch, { platform: x.platform, external_id: x.acc_ext, token: unseal(key, x.token_enc) }, x.external_id) } catch (e: any) { throw bad(e.message) }
      await q("insert into metric_snapshots(brand_id,variant_id,post_id,account_id,platform,reach,engagement,clicks,source) values($1,$2,$3,$4,$5,$6,$7,$8,'api')", [B, x.variant_id, id, x.acc, x.platform, m.reach, m.engagement, m.clicks]); return m
    })

    /* ----- Learning ----- */
    s.get('/preferences', async req => rules(q, req.brand.id))
    s.delete('/preferences', async req => { await q('delete from preference_rules where brand_id=$1', [req.brand.id]); return { ok: true } })
    s.delete('/preferences/:id', async req => { await q('delete from preference_rules where brand_id=$1 and id=$2', [req.brand.id, P(req)]); return { ok: true } })

    /* ----- Workspace ----- */
    s.get('/workspace', async req => {
      const B = req.brand.id, k = await loadKit(q, B), [accounts, up, fail] = await Promise.all([q('select platform,status,handle,expires_at from platform_accounts where brand_id=$1', [B]), q("select s.id,s.run_at,s.platform,s.error,p.title,p.id post_id,v.preview_url from schedules s join posts p on p.id=s.post_id join variants v on v.id=s.variant_id where s.brand_id=$1 and s.state='scheduled' order by run_at limit 3", [B]), q("select s.state,s.error,p.title,p.id from posts p join lateral (select state,error from schedules where post_id=p.id order by created_at desc limit 1) s on true where p.brand_id=$1 and (s.state='failed' or (s.state in ('scheduled','cancelled') and s.error is not null and p.status<>'published'))", [B])])
      const undoc = k.elements.filter(e => e.state !== 'deprecated' && (!e.function || !e.why)), cu = k.colors.filter(c => c.state === 'approved' && (!c.role || !c.why)), nofile = k.elements.filter(e => e.category === 'logo' && !e.file_url), blocked = k.styles.filter(x => x.origin === 'custom' && x.blocked_reason && !x.archived), att: { text: string; why: string; to: string; action: string }[] = []
      if (!k.version) att.push({ text: 'لا هوية معتمدة بعد', why: 'الاستوديو يحتاج لوجو ولوناً أساسياً وخطاً', to: 'extract', action: 'أضف الهوية' })
      for (const f of fail) att.push({ text: `${f.error === DUE ? 'حان وقت النشر' : f.state === 'failed' ? 'فشل نشر' : f.state === 'cancelled' ? 'عاد إلى المعاينة' : 'موعد متوقف'}: ${f.title || 'منشور'}`, why: f.error, to: `studio/${f.id}/5`, action: f.error === DUE ? 'شاركه' : 'افتحه' })
      for (const a of accounts) if (a.status === 'expired' || (a.expires_at && new Date(a.expires_at) < new Date())) att.push({ text: `انتهت صلاحية ${PLATFORMS[a.platform as Platform].name}`, why: 'المواعيد المجدولة تبقى ولا تُلغى', to: 'publish/accounts', action: 'أعد الربط' })
      if (cu.length) att.push({ text: `${cu.length} ألوان بلا دور أو سبب موثّق`, why: cu.map(c => c.name).join('، '), to: 'library?tab=colors', action: 'وثّقها' })
      if (undoc.length) att.push({ text: `${undoc.length} عناصر مكتبة بلا دور موثّق`, why: undoc.slice(0, 3).map(e => e.name).join('، '), to: 'library?undoc=1', action: 'وثّقها' })
      if (nofile.length) att.push({ text: `${nofile.length} نسخ لوجو بلا ملف`, why: nofile.map(e => e.name).join('، ') + ' لا تظهر في الاستوديو', to: 'identity?tab=logos', action: 'ارفع الملف' })
      for (const b of blocked) att.push({ text: `نمط محجوب: ${b.name}`, why: b.blocked_reason!, to: `styles/${b.id}/edit`, action: 'عدّله' })
      return { version: k.version, counts: { colors: k.colors.filter(c => c.state === 'approved').length, fonts: k.fonts.length, elements: k.elements.length, undocumented: undoc.length + cu.length, styles: k.styles.filter(x => x.allowed).length, accounts: accounts.filter(a => a.status === 'connected').length }, attention: att, upcoming: up.map(u => ({ ...u, local: localParts(new Date(u.run_at), req.brand.timezone).slice(0, 16) })) }
    })
    s.get('/search', async req => {
      const t = String((req.query as any).q ?? '').trim().slice(0, 80); if (t.length < 2) return []; const has = (...x: (string | undefined)[]) => x.some(v => v?.toLowerCase().includes(t.toLowerCase())), k = await loadKit(q, req.brand.id)
      const posts = await q("select id,title from posts where brand_id=$1 and position(lower($2) in lower(title||' '||caption))>0 order by updated_at desc limit 8", [req.brand.id, t])
      return [...k.elements.filter(e => has(e.name, e.function, ...e.tags)).slice(0, 8).map(e => ({ type: 'عنصر', name: e.name, to: `library/${e.id}` })), ...k.colors.filter(c => has(c.name, c.hex, c.role)).slice(0, 6).map(c => ({ type: 'لون', name: `${c.name} ${c.hex}`, to: `library?tab=colors&c=${c.key}` })), ...k.styles.filter(x => !x.archived && has(x.name, x.name_en)).slice(0, 6).map(x => ({ type: 'نمط', name: `${x.name} — ${x.name_en}`, to: `styles/${x.id}` })), ...posts.map(p => ({ type: 'منشور', name: p.title || 'بلا عنوان', to: `studio/${p.id}` }))]
    })
  }, { prefix: '/api/brands/:b' })

  app.get('/public/:f', async (req, res) => { const l = engine.links.get(String((req.params as any).f).replace(/\.jpg$/, '')); if (!l || l.until < Date.now()) throw notFound(); return res.header('Content-Type', 'image/jpeg').header('Cross-Origin-Resource-Policy', 'cross-origin').send(l.data) })
  if (existsSync(web)) {
    await app.register(fstatic, { root: resolve(web), wildcard: true, setHeaders: (r: any, p: string) => { r.header('Cache-Control', /[\\/]assets[\\/]/.test(p) ? 'public, max-age=31536000, immutable' : /[\\/]fonts[\\/]/.test(p) ? 'public, max-age=604800' : 'no-cache') } })
  }
  app.setNotFoundHandler((req, res) => { if (req.method === 'GET' && !/^\/(api|public|assets)\//.test(req.url) && existsSync(web)) return res.header('Cache-Control', 'no-cache').type('text/html').send(createReadStream(join(web, 'index.html'))); return res.code(404).send({ error: 'المسار غير موجود.' }) })
  return { app, engine, files }
}
const sorted = (v: any): any => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v)
