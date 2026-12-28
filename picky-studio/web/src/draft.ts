import { useCallback, useEffect, useRef, useState } from 'react'
import type { CanvasDoc, Goal, PhotoRef, Platform, Ratio } from '../../shared/types'
import { api, ApiError, qc } from './lib'

export interface Draft { goal: Goal; goal_name: string | null; goal_metric: string | null; audience: string; platform: Platform; ratio: Ratio; tone: string | null; title: string; planned: string | null; step: number; photos: PhotoRef[]; photo: number; no_photo: boolean; caption: string; hashtags: string; canvas: CanvasDoc | null }
const FIELDS = ['goal', 'goal_name', 'goal_metric', 'audience', 'platform', 'ratio', 'tone', 'title', 'planned', 'step', 'photos', 'photo', 'no_photo', 'caption', 'hashtags'] as const
export interface View { post: any; variant: any; copies: any[]; schedules: any[]; other: { device: string; last_seen: string } | null }
type Status = 'saved' | 'saving' | 'offline' | 'refused'
const stable = (v: any): string => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x))
const toDraft = (v: View): Draft => ({ ...(Object.fromEntries(FIELDS.map(k => [k, v.post[k] ?? null])) as any), canvas: v.variant.canvas ?? null })
const LS = { get: (k: string) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') } catch { return null } }, set: (k: string, v: any) => { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } }, del: (k: string) => { try { localStorage.removeItem(k) } catch { /* private mode */ } } }

/** Every edit reaches this device within 400 ms and the server within 2 s of the last change. There is no save button. */
export function useDraft(b: string, id: string, say: (t: string) => void) {
  const K = `picky:draft:${id}`, H = `picky:hist:${id}`, [, tick] = useState(0), draw = useCallback(() => tick(n => n + 1), [])
  const [view, setView] = useState<View | null>(null), [error, setError] = useState<ApiError | null>(null), [local, setLocal] = useState<{ at: number; data: Draft } | null>(null), [status, setStatus] = useState<Status>('saved'), [why, setWhy] = useState(''), [other, setOther] = useState<View['other']>(null)
  const cur = useRef<Draft | null>(null), rev = useRef(0), ver = useRef(0), saved = useRef(0), running = useRef<Promise<boolean> | null>(null), tl = useRef(0), ts = useRef(0), tries = useRef(0), past = useRef<CanvasDoc[]>([]), next = useRef<CanvasDoc[]>([]), last = useRef({ tag: '', at: 0 }), thumb = useRef(false), alive = useRef(true)
  const writeLocal = useCallback(() => { clearTimeout(tl.current); if (!cur.current) return; if (ver.current !== saved.current) LS.set(K, { at: Date.now(), data: cur.current }); LS.set(H, { of: stable(cur.current.canvas), past: past.current.slice(-50) }) }, [K, H])
  const save = async (keepalive = false): Promise<boolean> => {
    const v = ver.current, data = cur.current!; setStatus('saving')
    try {
      const r = await api('PUT', `/brands/${b}/posts/${id}/draft`, { ...data, base_rev: rev.current }, { keepalive })
      if (r.rev !== rev.current) thumb.current = true
      rev.current = r.rev; saved.current = v; tries.current = 0; setWhy(''); setView(o => o && { ...o, post: { ...o.post, accepted: r.accepted } })
      if (r.conflict) { say('عُدّل المنشور على جهاز آخر. نسختك هي الحالية، والأخرى في «النسخ المحفوظة».'); api('GET', `/brands/${b}/posts/${id}`).then(x => setView(x)).catch(() => {}) }
      if (ver.current === v) { LS.del(K); setStatus('saved') } else plan()
      return true
    } catch (e: any) {
      if (e instanceof ApiError && (e.status === 0 || e.status >= 500)) { setStatus('offline'); if (tries.current++ < 3 && navigator.onLine) ts.current = window.setTimeout(() => void flush(), 1500 * 2 ** tries.current) } else { setStatus('refused'); setWhy(e.message) }
      return false
    }
  }
  const flush = useCallback(async (keepalive = false): Promise<boolean> => { clearTimeout(ts.current); if (!cur.current || ver.current === saved.current) return true; if (running.current) { await running.current; if (ver.current === saved.current) return true } running.current = save(keepalive); try { return await running.current } finally { running.current = null } }, [b, id])
  const plan = () => { clearTimeout(ts.current); ts.current = window.setTimeout(() => void flush(), 2000) }
  const update = useCallback((patch: Partial<Draft>, tag = '') => {
    const c = cur.current; if (!c) return
    if ('canvas' in patch && patch.canvas !== c.canvas) { const now = Date.now(); if (c.canvas && !(tag && tag === last.current.tag && now - last.current.at < 1200)) past.current.push(c.canvas); next.current = []; last.current = { tag, at: now } }
    cur.current = { ...c, ...patch }; ver.current++; tries.current = 0; setStatus(navigator.onLine ? 'saving' : 'offline'); clearTimeout(tl.current); tl.current = window.setTimeout(writeLocal, 400); plan(); draw()
  }, [flush, writeLocal])
  const step = (from: React.RefObject<CanvasDoc[]>, to: React.RefObject<CanvasDoc[]>) => { const c = from.current.pop(); if (!c || !cur.current) return; if (cur.current.canvas) to.current.push(cur.current.canvas); cur.current = { ...cur.current, canvas: c, ratio: c.ratio }; ver.current++; last.current = { tag: '', at: 0 }; setStatus('saving'); clearTimeout(tl.current); tl.current = window.setTimeout(writeLocal, 400); plan(); draw() }
  const adopt = (v: View, d: Draft) => { cur.current = d; rev.current = v.variant.rev; const h = LS.get(H); past.current = h && h.of === stable(d.canvas) ? h.past : []; next.current = []; setOther(v.other); setView(v); setStatus('saved'); draw() }
  const load = useCallback(async () => { setError(null); try { const v: View = await api('GET', `/brands/${b}/posts/${id}`); if (!alive.current) return; const d = toDraft(v), l = LS.get(K); ver.current = saved.current = 0; adopt(v, d); if (l && stable({ ...l.data, step: 0 }) !== stable({ ...d, step: 0 }) && !['published', 'publishing'].includes(v.post.status)) setLocal(l); else { LS.del(K); setLocal(null) } } catch (e: any) { if (alive.current) setError(e) } }, [b, id])
  const preview = useCallback(async () => { if (!thumb.current) return; thumb.current = false; try { await api('POST', `/brands/${b}/posts/${id}/preview`) } catch { thumb.current = true } qc.invalidateQueries({ queryKey: ['b', b] }) }, [b, id])
  useEffect(() => {
    alive.current = true; void load()
    const hide = () => { if (document.visibilityState === 'hidden') { writeLocal(); void flush(true) } }, on = () => { tries.current = 0; void flush() }
    const beat = window.setInterval(async () => { if (document.hidden || !cur.current) return; try { const r = await api('POST', `/brands/${b}/posts/${id}/presence`, { open: true }); if (!alive.current) return; setOther(r.other); if (r.rev > rev.current && ver.current === saved.current && !running.current) { await load(); say('وصل تعديل من جهاز آخر.') } } catch { /* the next beat retries */ } }, 20_000)
    document.addEventListener('visibilitychange', hide); addEventListener('pagehide', writeLocal); addEventListener('online', on)
    return () => { alive.current = false; clearInterval(beat); document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', writeLocal); removeEventListener('online', on); writeLocal(); if (cur.current) void flush().then(preview).then(() => api('POST', `/brands/${b}/posts/${id}/presence`, { open: false }).catch(() => {})) }
  }, [load])
  return { d: cur.current, view, error, load, local, status, why, other, update, flush, preview, undo: () => step(past, next), redo: () => step(next, past), canUndo: past.current.length > 0, canRedo: next.current.length > 0,
    resume: (yes: boolean) => { if (yes && local) { cur.current = { ...local.data }; ver.current++; void flush() } else LS.del(K); setLocal(null); draw() } }
}
export type D = ReturnType<typeof useDraft>
