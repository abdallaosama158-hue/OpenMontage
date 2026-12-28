import { createCanvas, loadImage } from '@napi-rs/canvas'
import { strToU8, zipSync } from 'fflate'
import { GOALS, PLATFORMS, RATIOS } from '../shared/constants'
import { checkDoc, design, paletteHexes } from '../shared/checks'
import { contentOf } from '../shared/compose'
import { accentShare, render } from '../shared/render'
import type { CanvasDoc, CheckResult, Goal, Platform, Ratio } from '../shared/types'
import type { Db, Q } from './db'
import type { Files } from './files'
import { loadKit } from './kit'
import { learn, learnTime } from './learning'
import { audit, bad, Err, J, localParts, notFound, token, unseal } from './lib'
import { type Fetch, publish } from './platforms'

const CODE: Record<Platform, string> = { instagram: 'ig', facebook: 'fb', linkedin: 'li', x: 'x', tiktok: 'tt' }
export async function current(q: Q, brand: string, id: string) {
  const [post] = await q('select * from posts where brand_id=$1 and id=$2', [brand, id]); if (!post) throw notFound('المنشور غير موجود.')
  const [variant] = await q('select * from variants where brand_id=$1 and post_id=$2 and is_current', [brand, id])
  return { post, variant }
}
export const DUE = 'حان الموعد. شاركه بضغطة.'
export interface Rendered { name: string; mime: string; data: Buffer; checks: CheckResult[]; ratio: Ratio }

export class Engine {
  /** One-time public links, only so Instagram can fetch the image it was asked to publish. */
  public links = new Map<string, { data: Buffer; until: number }>()
  constructor(private db: Db, private files: Files, private key: Buffer, private fetcher: Fetch = fetch, private publicUrl = process.env.PUBLIC_URL ?? '', private local = false) {}

  async kitFor(brand: string, post: any, variant: any) { const k = await loadKit(this.db.q, brand, post.status === 'draft' ? null : variant?.identity_version_id); this.files.registerFonts(brand, k.fonts); return k }
  async check(brand: string, id: string) {
    const { post, variant } = await current(this.db.q, brand, id); if (!variant?.canvas) throw bad('لا تصميم بعد. أكمل الخطوة 3 أولاً.')
    const kit = await this.kitFor(brand, post, variant), env = await this.files.env(brand, [variant.canvas])
    return { post, variant, kit, env, ...checkDoc(variant.canvas, kit, env, post.platform) }
  }
  /** Layer 3. Hard failures produce no file at all; warnings need a recorded yes, one at a time. */
  async produce(brand: string, id: string, o: { ratios?: Ratio[]; format?: 'auto' | 'png' | 'jpg' } = {}): Promise<{ files: Rendered[]; post: any; variant: any; brand: any }> {
    const { post, variant, kit, env, results } = await this.check(brand, id)
    this.gate(results, post.accepted)
    const [b] = await this.db.q('select * from brands where id=$1', [brand]), doc: CanvasDoc = variant.canvas, files: Rendered[] = []
    const style = kit.styles.find(s => s.id === doc.style_id)!
    for (const ratio of [...new Set(o.ratios?.length ? o.ratios : [doc.ratio])]) {
      const d = ratio === doc.ratio ? doc : design({ ratio, style, template: doc.template, kit, content: contentOf(doc), photo: doc.photo ? strip(doc.photo) : null, env })
      const checks = ratio === doc.ratio ? results : checkDoc(d, kit, env, post.platform).results
      const stop = checks.find(c => c.verdict === 'stop'); if (stop) throw bad(`مقاس ${ratio}: ${stop.title}. ${stop.detail}`, { rule: stop.id })
      const R = RATIOS[ratio], c = createCanvas(R.w, R.h); render(c.getContext('2d'), d, env)
      const jpg = o.format === 'jpg' || (o.format !== 'png' && !!d.photo && d.photo.w * d.photo.h > R.w * R.h * 0.35), data = await (jpg ? c.encode('jpeg', 92) : c.encode('png'))
      await this.verifyFile(data, R, d, paletteHexes(kit), kit.colors.find(x => x.group === 'accent' && x.state === 'approved')?.hex, post.accepted)
      const date = localParts(new Date(), b.timezone).slice(0, 10)
      files.push({ name: `${b.slug}_${CODE[post.platform as Platform]}_${ratio.replace(':', 'x')}_${date}_v${variant.rev}.${jpg ? 'jpg' : 'png'}`, mime: jpg ? 'image/jpeg' : 'image/png', data, checks, ratio })
    }
    return { files, post, variant, brand: b }
  }
  gate(results: CheckResult[], accepted: any[]) {
    const stop = results.find(r => r.verdict === 'stop'); if (stop) throw bad(`${stop.title}: ${stop.detail}`, { rule: stop.id, results })
    const open = results.filter(r => r.verdict === 'warn' && !accepted.some(a => a.id === r.id)); if (open.length) throw bad(`تحذير لم يُحسم: ${open[0].title}. ${open[0].detail}`, { rule: open[0].id, results })
  }
  /** Re-reads the finished file itself: size, flat background colour, accent share. */
  private async verifyFile(data: Buffer, R: { w: number; h: number }, d: CanvasDoc, pal: string[], accent: string | undefined, accepted: any[]) {
    const img = await loadImage(data); if (img.width !== R.w || img.height !== R.h) throw bad('الملف الناتج بمقاس خاطئ. لم يُصدَّر شيء.')
    if (!pal.includes(d.bg)) throw bad('خلفية الملف الناتج خارج اللوحة. لم يُصدَّر شيء.')
    if (accent && !d.photo) { const c = createCanvas(R.w / 4, R.h / 4), x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height); const p = accentShare(x.getImageData(0, 0, c.width, c.height).data as any, accent); if (p > 5.5 && !accepted.some(a => a.id === 'accent')) throw bad(`التمييز في الملف الناتج ${p.toFixed(1)}%، والسقف 5%.`, { rule: 'accent' }) }
  }
  package(p: { files: Rendered[]; post: any; brand: any }) {
    const g = GOALS[p.post.goal as Goal], txt = `البراند: ${p.brand.name}\nالهدف: ${p.post.goal_name || g.name}\nالمنصة: ${PLATFORMS[p.post.platform as Platform].name}\n\n${p.post.caption}\n\n${p.post.hashtags}\n`
    const base = p.files[0].name.replace(/\.\w+$/, '')
    return { name: `${base}.zip`, data: Buffer.from(zipSync({ ...Object.fromEntries(p.files.map(f => [f.name, new Uint8Array(f.data)])), [`${base}.txt`]: strToU8('\uFEFF' + txt) }, { level: 0 })) }
  }
  async finalize(brand: string, post: any, variant: any, at?: Date) {
    const q = this.db.q, kit = await loadKit(q, brand), [b] = await q('select timezone from brands where id=$1', [brand])
    if (!post.finalized) { await learn(q, post, variant.canvas, kit.styles.find(s => s.id === variant.style_id)?.name_en ?? '', new Map(kit.elements.map(e => [e.id, e.name]))); await q('update posts set finalized=true where brand_id=$1 and id=$2', [brand, post.id]) }
    if (at) await learnTime(q, post, at, b.timezone)
  }
  /** Sends one due schedule. Never moves to "published" without the platform saying so. */
  async run(id: string) {
    const q = this.db.q
    const [s] = await q("update schedules set state='publishing', error=null where id=$1 and state='scheduled' returning *", [id]); if (!s) return
    const B = s.brand_id, set = async (state: string, error: string | null, post = state) => { await q('update schedules set state=$2, error=$3 where id=$1', [id, state, error]); await q('update posts set status=$3, updated_at=now() where brand_id=$1 and id=$2', [B, s.post_id, post]) }
    try {
      await q("update posts set status='publishing' where brand_id=$1 and id=$2", [B, s.post_id])
      const [acc] = await q('select * from platform_accounts where brand_id=$1 and platform=$2', [B, s.platform]), name = PLATFORMS[s.platform as Platform].name
      if (!acc) return void (await set('scheduled', `${name} غير مربوط. اربط الحساب أو انشر يدوياً.`))
      if (acc.status === 'expired' || (acc.expires_at && new Date(acc.expires_at) < new Date())) return void (await set('scheduled', `انتهت صلاحية ${name}. أعد الربط ثم أعد المحاولة.`))
      let out; try { out = await this.produce(B, s.post_id) } catch (e) { if (e instanceof Err) return void (await set('cancelled', e.message, 'draft')); throw e }
      const { post, files } = out, f = files[0], pr = PLATFORMS[s.platform as Platform]
      if (!pr.ratios.includes(f.ratio)) return void (await set('failed', `المقاس ${f.ratio} غير مدعوم على ${pr.name}. الأقرب ${pr.ratios[0]}.`))
      const text = [post.caption, post.hashtags].filter(Boolean).join('\n\n')
      let image = f.data, mime = f.mime
      if (s.platform === 'instagram' && mime === 'image/png') { const i = await loadImage(image), c = createCanvas(i.width, i.height); c.getContext('2d').drawImage(i, 0, 0); image = await c.encode('jpeg', 95); mime = 'image/jpeg' }
      let publicUrl = null
      if (s.platform === 'instagram' && this.publicUrl) { const t = token(); this.links.set(t, { data: image, until: Date.now() + 600_000 }); publicUrl = `${this.publicUrl.replace(/\/$/, '')}/public/${t}.jpg` }
      try {
        const sent = await publish(this.fetcher, { platform: s.platform, external_id: acc.external_id, token: unseal(this.key, acc.token_enc) }, { image, mime, text, ratio: f.ratio, publicUrl })
        await q("update schedules set state='published', method='api', account_id=$2, external_id=$3, external_url=$4, published_at=now() where id=$1", [id, acc.id, sent.id, sent.url ?? null])
        await q("update posts set status='published', updated_at=now() where brand_id=$1 and id=$2", [B, s.post_id])
      } catch (e: any) { if (e.expired) await q("update platform_accounts set status='expired', error=$3 where brand_id=$1 and id=$2", [B, acc.id, e.message]); await set('failed', e.message) }
    } catch (e: any) { console.error('publish', id, e); await set('failed', 'خطأ داخلي أثناء النشر. لم يُؤكَّد الإرسال؛ راجع المنصة قبل إعادة المحاولة.') }
  }
  async tick() {
    // On a phone nothing is sent behind the user's back: the due post waits for one tap on share.
    if (this.local) return void (await this.db.q("update schedules set error=$1 where state='scheduled' and run_at <= now() and error is distinct from $1", [DUE]))
    const now = Date.now(); for (const [k, v] of this.links) if (v.until < now) this.links.delete(k)
    const due = await this.db.q("select s.id, s.run_at from schedules s join brands b on b.id=s.brand_id and b.archived_at is null where s.state='scheduled' and s.run_at <= now() order by s.run_at limit 20")
    for (const d of due) {
      // A promise that is an hour late is a decision for the user, not something to fire off silently.
      if (now - new Date(d.run_at).getTime() > 3600_000) await this.db.q("update schedules set error=coalesce(error,'فات الموعد بأكثر من ساعة ولم يُرسل. أعد الجدولة أو انشر الآن.') where id=$1", [d.id])
      else await this.run(d.id)
    }
  }
  async recover() {
    const m = 'توقّف الخادم أثناء النشر. راجع المنصة قبل إعادة المحاولة كي لا يتكرر المنشور.'
    await this.db.q("update posts set status='failed' where id in (select post_id from schedules where state='publishing')"); await this.db.q("update schedules set state='failed', error=$1 where state='publishing'", [m])
  }
}
export const strip = (p: any) => ({ url: p.url, w: p.w, h: p.h, analysis: p.analysis, ...(p.ready ? { ready: true } : {}) })
export { audit, J }
