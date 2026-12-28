import type { Platform } from '../shared/types'
/** Real platform calls. Errors are surfaced word for word: the spec forbids softening them. */
export interface Account { platform: Platform; external_id: string; token: string }
export interface Job { image: Buffer; mime: string; text: string; ratio: string; publicUrl: string | null }
export interface Sent { id: string; url?: string }
export type Fetch = typeof fetch
const GRAPH = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION ?? 'v23.0'}`
const LI = { 'LinkedIn-Version': process.env.LINKEDIN_VERSION ?? '202606', 'X-Restli-Protocol-Version': '2.0.0' }

async function call(f: Fetch, url: string, init: RequestInit = {}) {
  let r: Response
  try { r = await f(url, { ...init, signal: AbortSignal.timeout(60_000) }) } catch (e: any) { throw new Error(`تعذّر الوصول إلى المنصة: ${e.cause?.message ?? e.message}`) }
  const t = await r.text(); let j: any = null; try { j = t ? JSON.parse(t) : null } catch { /* not json */ }
  if (!r.ok) { const e: any = new Error(j?.error?.message ?? j?.message ?? j?.detail ?? j?.title ?? (t.slice(0, 300) || `HTTP ${r.status}`)); e.expired = r.status === 401 || j?.error?.code === 190; throw e }
  return { j, r }
}
const auth = (t: string) => ({ Authorization: `Bearer ${t}` })
const enc = encodeURIComponent

export async function verify(f: Fetch, a: Account): Promise<{ name: string }> {
  if (a.platform === 'instagram') { const { j } = await call(f, `${GRAPH}/${enc(a.external_id)}?fields=username`, { headers: auth(a.token) }); return { name: j.username } }
  if (a.platform === 'facebook') { const { j } = await call(f, `${GRAPH}/${enc(a.external_id)}?fields=name`, { headers: auth(a.token) }); return { name: j.name } }
  if (a.platform === 'linkedin') { const { j } = await call(f, 'https://api.linkedin.com/v2/userinfo', { headers: auth(a.token) }); return { name: j.name } }
  if (a.platform === 'x') { const { j } = await call(f, 'https://api.x.com/2/users/me', { headers: auth(a.token) }); return { name: j.data.username } }
  throw new Error('المنصة غير مدعومة في هذا الإصدار.')
}
export async function publish(f: Fetch, a: Account, job: Job): Promise<Sent> {
  const json = (b: unknown, h: Record<string, string> = {}) => ({ method: 'POST', headers: { ...auth(a.token), 'Content-Type': 'application/json', ...h }, body: JSON.stringify(b) })
  const blob = new Blob([new Uint8Array(job.image)], { type: job.mime })
  if (a.platform === 'facebook') {
    const fd = new FormData(); fd.set('source', blob, 'post'); fd.set('message', job.text)
    const { j } = await call(f, `${GRAPH}/${enc(a.external_id)}/photos`, { method: 'POST', headers: auth(a.token), body: fd }); return { id: j.post_id ?? j.id }
  }
  if (a.platform === 'instagram') {
    if (!job.publicUrl) throw new Error('Instagram يقرأ الصورة من رابط عام. اضبط PUBLIC_URL على عنوان التطبيق المنشور.')
    const story = job.ratio === '9:16'
    const { j } = await call(f, `${GRAPH}/${enc(a.external_id)}/media`, json({ image_url: job.publicUrl, ...(story ? { media_type: 'STORIES' } : { caption: job.text }) }))
    for (let i = 0; i < 20; i++) { const s = (await call(f, `${GRAPH}/${enc(j.id)}?fields=status_code,status`, { headers: auth(a.token) })).j; if (s.status_code === 'FINISHED') break; if (s.status_code === 'ERROR' || i === 19) throw new Error(s.status ?? 'لم تنتهِ معالجة الصورة على Instagram.'); await new Promise(r => setTimeout(r, 3000)) }
    const p = (await call(f, `${GRAPH}/${enc(a.external_id)}/media_publish`, json({ creation_id: j.id }))).j; return { id: p.id }
  }
  if (a.platform === 'linkedin') {
    const { j } = await call(f, 'https://api.linkedin.com/rest/images?action=initializeUpload', json({ initializeUploadRequest: { owner: a.external_id } }, LI))
    await call(f, j.value.uploadUrl, { method: 'PUT', headers: auth(a.token), body: blob })
    const { r } = await call(f, 'https://api.linkedin.com/rest/posts', json({ author: a.external_id, commentary: job.text.replace(/[\\|{}@[\]()<>*_~]/g, '\\$&'), visibility: 'PUBLIC', distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] }, content: { media: { id: j.value.image } }, lifecycleState: 'PUBLISHED', isReshareDisabledByAuthor: false }, LI))
    const id = r.headers.get('x-restli-id') ?? ''; return { id, url: id ? `https://www.linkedin.com/feed/update/${id}` : undefined }
  }
  if (a.platform === 'x') {
    const fd = new FormData(); fd.set('media', blob, 'post'); fd.set('media_category', 'tweet_image')
    const m = (await call(f, 'https://api.x.com/2/media/upload', { method: 'POST', headers: auth(a.token), body: fd })).j
    const { j } = await call(f, 'https://api.x.com/2/tweets', json({ text: job.text, media: { media_ids: [m.data?.id ?? m.media_id_string] } })); return { id: j.data.id, url: `https://x.com/i/status/${j.data.id}` }
  }
  throw new Error('المنصة غير مدعومة في هذا الإصدار.')
}
export async function metrics(f: Fetch, a: Account, id: string): Promise<{ reach: number; engagement: number; clicks: number }> {
  const val = (j: any, n: string) => { const v = j.data?.find((d: any) => d.name === n)?.values?.[0]?.value; return typeof v === 'number' ? v : 0 }
  if (a.platform === 'instagram') { const { j } = await call(f, `${GRAPH}/${enc(id)}/insights?metric=reach,total_interactions`, { headers: auth(a.token) }); return { reach: val(j, 'reach'), engagement: val(j, 'total_interactions'), clicks: 0 } }
  if (a.platform === 'facebook') { const { j } = await call(f, `${GRAPH}/${enc(id)}/insights?metric=post_impressions_unique,post_engaged_users,post_clicks`, { headers: auth(a.token) }); return { reach: val(j, 'post_impressions_unique'), engagement: val(j, 'post_engaged_users'), clicks: val(j, 'post_clicks') } }
  if (a.platform === 'x') { const { j } = await call(f, `https://api.x.com/2/tweets/${enc(id)}?tweet.fields=public_metrics`, { headers: auth(a.token) }), m = j.data.public_metrics; return { reach: m.impression_count, engagement: m.like_count + m.reply_count + m.retweet_count + m.quote_count, clicks: 0 } }
  throw new Error('هذه المنصة لا تعطي الأرقام لهذا الإصدار. أدخلها يدوياً.')
}
