import { QueryClient, useQuery } from '@tanstack/react-query'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { lang } from './tr/lang'
import { b64, type Bridge, CHUNK } from '../../phone/bridge'
import { dist, toHex, lum } from '../../shared/color'
import { BUILTIN_FONTS, LIMITS } from '../../shared/constants'
import type { Env } from '../../shared/render'
import type { BrandFont, BrandKit, CanvasDoc, PaletteColor, PhotoAnalysis } from '../../shared/types'

export class ApiError extends Error { constructor(public status: number, message: string, public data: any = {}) { super(message) } get offline() { return this.status === 0 } }
export async function api<T = any>(method: string, url: string, body?: unknown, o: { raw?: boolean; signal?: AbortSignal; keepalive?: boolean } = {}): Promise<T> {
  let r: Response
  const bin = body instanceof Blob
  try { r = await send('/api' + url, { method, signal: o.signal, keepalive: o.keepalive, credentials: 'same-origin', headers: { 'X-Picky': '1', ...(body !== undefined ? { 'Content-Type': bin ? (body.type === 'application/zip' ? body.type : 'application/octet-stream') : 'application/json' } : {}) }, body: body === undefined ? undefined : bin ? body : JSON.stringify(body) }) } catch (e: any) { if (e.name === 'AbortError') throw e; throw new ApiError(0, 'لا اتصال بالخادم. تحقق من الشبكة ثم أعد المحاولة.') }
  if (o.raw && r.ok) return r as T
  const j = await r.json().catch(() => null)
  if (!r.ok) { if (r.status === 401 && !['/login', '/recover', '/setup'].includes(url)) dispatchEvent(new Event('picky:out')); throw new ApiError(r.status, j?.error ?? 'تعذّر إكمال الطلب. أعد المحاولة.', j ?? {}) }
  return j
}
export const qc = new QueryClient({ defaultOptions: { queries: { networkMode: 'always', refetchOnReconnect: 'always', staleTime: 5_000, retry: (n, e: any) => (e.status === 0 || e.status >= 500) && n < 2, refetchOnWindowFocus: true }, mutations: { networkMode: 'always' } } })
addEventListener('online', () => void qc.refetchQueries({ type: 'active' }))
/** All brand data lives under ['b', brand]; nothing is ever cached without its brand. */
export const useB = <T = any>(b: string | undefined, path: string, o: { every?: number; enabled?: boolean } = {}) => useQuery<T, ApiError>({ queryKey: ['b', b, path], queryFn: ({ signal }) => api('GET', `/brands/${b}${path}`, undefined, { signal }), enabled: !!b && o.enabled !== false, refetchInterval: o.every })
export const refresh = (b: string) => qc.invalidateQueries({ queryKey: ['b', b] })
export interface Kit extends BrandKit { version: any; brand: any }
export const useKit = (b: string | undefined) => useB<Kit>(b, '/kit')

export const useOnline = () => useSyncExternalStore(f => { addEventListener('online', f); addEventListener('offline', f); return () => { removeEventListener('online', f); removeEventListener('offline', f) } }, () => navigator.onLine)
export const useMedia = (q: string) => useSyncExternalStore(f => { const m = matchMedia(q); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, () => matchMedia(q).matches)
export const usePhone = () => useMedia('(max-width: 767px)')
export const mod = (e: KeyboardEvent | React.KeyboardEvent) => e.metaKey || e.ctrlKey
export function ago(d: string | Date | null) {
  if (d && lang() === 'en') { const s = (Date.now() - new Date(d).getTime()) / 1000, [v, u] = s < 60 ? [0, ''] : s < 3600 ? [Math.floor(s / 60), 'minute'] : s < 86400 ? [Math.floor(s / 3600), 'hour'] : [Math.floor(s / 86400), 'day']; return v ? `${v} ${u}${v > 1 ? 's' : ''} ago` : 'just now' }
  if (!d) return '—'; const s = (Date.now() - new Date(d).getTime()) / 1000, n = (v: number, one: string, two: string, few: string, many: string) => (v === 1 ? `منذ ${one}` : v === 2 ? `منذ ${two}` : `منذ ${v} ${v <= 10 ? few : many}`)
  if (s < 60) return 'الآن'; if (s < 3600) return n(Math.floor(s / 60), 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة'); if (s < 86400) return n(Math.floor(s / 3600), 'ساعة', 'ساعتين', 'ساعات', 'ساعة'); return n(Math.floor(s / 86400), 'يوم', 'يومين', 'أيام', 'يوماً')
}
export const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
export const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
export const when = (local: string) => `${+local.slice(8, 10)} ${MONTHS[+local.slice(5, 7) - 1]}، ${local.slice(11, 16)}`
export const count = (n: number, one: string, two: string, few: string, many: string) => (n === 1 ? one : n === 2 ? two : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? few : many}`)
/** Current wall-clock time in a time zone, as YYYY-MM-DDTHH:mm. */
/** A moment, as the clock shows it in the brand's own zone. */
export const inZone = (iso: string, tz: string) => nowIn(tz, (Date.parse(iso) - Date.now()) / 60000)
export const nowIn = (tz: string, plusMin = 0) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(Date.now() + plusMin * 60000).map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}` }

/* ---------- Resumable upload ---------- */
export interface Progress { done: number; total: number; left: number | null; note: string }
const wait = (ms: number, s?: AbortSignal) => new Promise<void>((ok, no) => { const t = setTimeout(ok, ms); s?.addEventListener('abort', () => { clearTimeout(t); no(new DOMException('', 'AbortError')) }) })
const back = (s?: AbortSignal) => (navigator.onLine ? Promise.resolve() : new Promise<void>((ok, no) => { addEventListener('online', () => ok(), { once: true }); s?.addEventListener('abort', () => no(new DOMException('', 'AbortError'))) }))
export async function upload(b: string, kind: 'photo' | 'reference' | 'logo' | 'element' | 'font' | 'pdf', file: File, on?: (p: Progress) => void, signal?: AbortSignal): Promise<{ url: string; w: number; h: number; bytes: number }> {
  const fp = `${file.name}|${file.size}|${file.lastModified}`, base = `/brands/${b}/uploads`
  const u = await api('POST', base, { name: file.name, kind, size: file.size, checksum: fp }, { signal }); let done: number = u.done, fails = 0
  const mbs = (n: number) => (n / 1048576).toFixed(n < 10485760 ? 1 : 0), t0 = performance.now(), from = done
  let note = done ? `استُئنف من ${mbs(done)} ميجابايت، لا من البداية.` : ''
  const say = () => on?.({ done, total: file.size, left: done > from ? Math.ceil(((performance.now() - t0) / (done - from)) * (file.size - done) / 1000) : null, note })
  say()
  while (done < file.size) {
    try { done = (await api('PUT', `${base}/${u.id}?offset=${done}`, file.slice(done, done + LIMITS.chunk), { signal })).done; fails = 0; note = ''; say() } catch (e: any) {
      if (e instanceof ApiError && e.status === 409 && typeof e.data.done === 'number') { done = e.data.done; continue }
      if (!(e instanceof ApiError) || (e.status > 0 && e.status < 500)) throw e
      if (!navigator.onLine || document.hidden) { note = navigator.onLine ? 'توقّف الرفع لأن الشاشة أُغلقت.' : 'توقف الرفع: لا اتصال. سيُستأنف عند عودة الشبكة.'; say(); await back(signal) } else if (++fails > 3) throw new ApiError(0, `توقف الرفع عند ${mbs(done)} ميجابايت. اختر الملف نفسه لنستأنف من هناك، لا من البداية.`)
      await wait(800 * 2 ** fails, signal); const s = await api('GET', `${base}/${u.id}`, undefined, { signal }).catch(() => null); if (s) { done = s.done; note = `استُئنف من ${mbs(done)} ميجابايت، لا من البداية.` } say()
    }
  }
  return api('POST', `${base}/${u.id}/finish`, undefined, { signal })
}

/* ---------- Drawing environment ---------- */
const images = new Map<string, HTMLImageElement>(), loading = new Map<string, Promise<void>>(), faces = new Map<string, Promise<unknown>>()
export const loadImg = (url: string) => { if (!loading.has(url)) loading.set(url, new Promise<void>((ok, no) => { const i = new Image(); i.onload = () => { images.set(url, i); ok() }; i.onerror = () => { loading.delete(url); no(new Error('تعذّر تحميل ملف مستخدم في التصميم.')) }; i.src = url })); return loading.get(url)! }
export const env: Env = { canvas: (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }, image: u => images.get(u), path: d => new Path2D(d) }
export function loadFonts(fonts: BrandFont[]) {
  const jobs: Promise<unknown>[] = []
  for (const f of fonts) {
    const b = BUILTIN_FONTS.find(x => x.family === f.family && f.file_url?.startsWith('builtin:'))
    for (const w of b?.weights ?? []) { const k = `${w} 20px "${f.family}"`; if (!faces.has(k)) faces.set(k, document.fonts.load(k, 'بيكي Aa1').catch(() => {})); jobs.push(faces.get(k)!) }
    if (!b && f.file_url) { if (!faces.has(f.id)) faces.set(f.id, new FontFace(`pf-${f.id}`, `url(${f.file_url})`).load().then(x => document.fonts.add(x)).catch(() => {})); jobs.push(faces.get(f.id)!) }
  }
  if (!faces.has('fb')) faces.set('fb', document.fonts.load('400 20px "Noto Sans Arabic"', 'ب')); jobs.push(faces.get('fb')!)
  return Promise.all(jobs)
}
/** Resolves true once every approved font, logo and element file (plus extras) can be drawn. */
export function useReady(kit: Kit | undefined, extra: (string | null | undefined)[] = []) {
  const urls = [...(kit?.elements.map(e => e.file_url) ?? []), ...extra].filter((x): x is string => !!x), key = urls.join() + (kit?.fonts.map(f => f.id).join() ?? ''), [ok, set] = useState('')
  useEffect(() => { if (!kit) return; let live = true; Promise.all([loadFonts(kit.fonts), ...urls.map(u => loadImg(u).catch(() => {}))]).then(() => live && set(key)); return () => { live = false } }, [key, !!kit])
  return !!kit && ok === key
}
export const docUrls = (d: CanvasDoc | null | undefined) => (d ? [d.photo?.url, d.logo?.src, ...d.elements.map(e => e.src)] : [])

/* ---------- Reading a photo: structure, never taste ---------- */
export function analyzePhoto(img: HTMLImageElement, palette: PaletteColor[]): PhotoAnalysis {
  const N = 96, w = img.width >= img.height ? N : Math.round((N * img.width) / img.height), h = img.width >= img.height ? Math.round((N * img.height) / img.width) : N
  const c = env.canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data
  const at = (i: number, j: number) => (j * w + i) * 4; let br = 0, bg = 0, bb = 0, n = 0
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (i < 3 || j < 3 || i >= w - 3 || j >= h - 3) { const k = at(i, j); br += d[k]; bg += d[k + 1]; bb += d[k + 2]; n++ }
  br /= n; bg /= n; bb /= n
  const s = new Float32Array(w * h); let sum = 0
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const k = at(i, j), L = (q: number) => 0.3 * d[q] + 0.59 * d[q + 1] + 0.11 * d[q + 2]; const edge = Math.abs(L(at(i + 1, j)) - L(at(i - 1, j))) + Math.abs(L(at(i, j + 1)) - L(at(i, j - 1))), diff = Math.hypot(d[k] - br, d[k + 1] - bg, d[k + 2] - bb); const v = edge * 0.9 + Math.max(0, diff - 24) * 0.6; s[j * w + i] = v; sum += v }
  const mean = sum / (w * h), cut = mean * 1.4; let mx = 0, my = 0, m = 0
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = s[j * w + i]; if (v > cut) { mx += i * v; my += j * v; m += v } }
  const fx = m ? mx / m : w / 2, fy = m ? my / m : h / 2; let near = 0, spread = 0
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = s[j * w + i]; if (v > cut) { const r = Math.hypot(i - fx, j - fy); spread += r * v; if (r < Math.min(w, h) * 0.33) near += v } }
  // Scattered detail means a crowded photo, so confidence drops and the app asks instead of guessing.
  const tight = m ? near / m : 0, sp = m ? spread / m / Math.max(w, h) : 1, confidence = Math.max(0.05, Math.min(0.97, tight * 0.75 + Math.max(0, 0.3 - sp) * 1.1))
  const quiet = Math.max(9, mean * 0.75), row = (j: number) => { let t = 0; for (let i = 0; i < w; i++) t += s[j * w + i]; return t / w }, col = (i: number) => { let t = 0; for (let j = 0; j < h; j++) t += s[j * w + i]; return t / h }
  const run = (len: number, f: (k: number) => number, rev: boolean) => { let k = 1; while (k < len - 1 && f(rev ? len - 1 - k : k) < quiet) k++; return k <= 2 ? 0 : k / len }
  const bins = new Map<string, number>(); for (let k = 0; k < d.length; k += 16) { const q = toHex(d[k] & 0xf0 | 8, d[k + 1] & 0xf0 | 8, d[k + 2] & 0xf0 | 8); bins.set(q, (bins.get(q) ?? 0) + 1) }
  const top = [...bins].sort((a, b) => b[1] - a[1]).slice(0, 12).map(b => b[0])
  const r2 = (v: number) => Math.round(v * 100) / 100
  return { focus: { x: r2(fx / w), y: r2(fy / h) }, confidence: r2(confidence), subject: '', space: { top: r2(run(h, row, false)), bottom: r2(run(h, row, true)), left: r2(run(w, col, false)), right: r2(run(w, col, true)) }, near: palette.filter(p => p.state === 'approved' && top.some(t => dist(t, p.hex) < 60)).map(p => p.name) }
}
export const place = (f: { x: number; y: number }) => `${f.y < 0.38 ? 'أعلى' : f.y > 0.62 ? 'أسفل' : 'وسط'} ${f.x < 0.38 ? 'اليسار' : f.x > 0.62 ? 'اليمين' : 'الإطار'}`
export function readLook(img: HTMLImageElement) {
  const c = env.canvas(64, 64), x = c.getContext('2d'); x.drawImage(img, 0, 0, 64, 64); const d = x.getImageData(0, 0, 64, 64).data, L: number[] = []; let sat = 0
  for (let i = 0; i < d.length; i += 4) { L.push(lum(d[i], d[i + 1], d[i + 2])); const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); sat += mx ? (mx - mn) / mx : 0 }
  const s = [...L].sort((a, b) => a - b), a = analyzePhoto(img, []), third = [0, 1, 2].map(t => { let v = 0; for (let j = 0; j < 64; j++) for (let i = Math.floor(t * 21.3); i < (t + 1) * 21.3; i++) if (i) v += Math.abs(L[j * 64 + i] - L[j * 64 + i - 1]); return v }), edge = third.reduce((p, q) => p + q, 0) / 4096
  return { median: s[2048], range: s[3890] - s[205], sat: sat / 4096, edge, third, empty: Math.max(a.space.top, a.space.bottom, a.space.left, a.space.right), analysis: a }
}

/* ---------- Phone app ---------- */
/** True inside the Android app, where the studio itself runs on the phone. */
export const PHONE_APP: boolean = !!import.meta.env.VITE_PHONE
let send: (url: string, init?: RequestInit) => Promise<Response> = (u, i) => fetch(u, i)
export const setSend = (f: typeof send) => { send = f }
const native = PHONE_APP ? ((globalThis as any).PickyAndroid as Bridge) : null
export const canNotify = () => !native || native.canNotify()
export const askNotify = () => native?.askNotify()
/** Saves to Downloads on the phone and through the browser elsewhere, piece by piece, so size does not matter. */
export async function saveFile(blob: Blob | Response, name: string) {
  if (native) {
    const no = () => new Error('لم نستطع حفظ الملف على التلفون. تحقق من المساحة المتاحة.'); if (!native.saveBegin(name, blob instanceof Blob ? blob.type : blob.headers.get('content-type') ?? 'application/zip')) throw no()
    try { const r = (blob instanceof Blob ? blob.stream() : blob.body!).getReader(); for (;;) { const { done, value } = await r.read(); if (done) break; for (let i = 0; i < value.length; i += CHUNK) if (!native.saveChunk(b64(value.subarray(i, i + CHUNK)))) throw no() } } catch (e) { native.saveEnd(false); throw e }
    if (!native.saveEnd(true)) throw no(); return
  }
  const u = URL.createObjectURL(blob instanceof Blob ? blob : await blob.blob()), l = document.createElement('a'); l.href = u; l.download = name; l.click(); setTimeout(() => URL.revokeObjectURL(u), 10_000)
}
/** Phone app only: puts a file of any size into the share menu (Drive, WhatsApp, mail). */
export async function sendFile(r: Response, name: string): Promise<boolean> {
  const p = `share/${name}`, rd = r.body!.getReader(); let at = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; for (let i = 0; i < value.length; i += CHUNK) { const c = value.subarray(i, i + CHUNK); if (!native!.fsWrite(p, b64(c), at)) throw new Error('لا مساحة كافية على التلفون.'); at += c.length } }
  return native!.share(p, 'application/zip', '', '')
}
/** Hands the finished picture to the platform's own app, with the caption on the clipboard. False: this browser cannot share files. */
export async function shareFile(blob: Blob, name: string, text: string, platform: string): Promise<boolean> {
  if (native) { const u = new Uint8Array(await blob.arrayBuffer()), p = `share/${name}`; for (let i = 0; i < u.length; i += CHUNK) if (!native.fsWrite(p, b64(u.subarray(i, i + CHUNK)), i)) throw new Error('لا مساحة كافية على التلفون.'); return native.share(p, blob.type, text, platform) }
  await navigator.clipboard?.writeText(text).catch(() => {}); const f = new File([blob], name, { type: blob.type }); if (!navigator.canShare?.({ files: [f] })) return false
  try { await navigator.share({ files: [f], text }) } catch (e: any) { if (e.name === 'AbortError') throw e; return false } return true
}
