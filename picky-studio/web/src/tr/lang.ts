import { useSyncExternalStore } from 'react'
/** The app is written in Arabic. English is a dictionary laid over it at the moment text reaches the page. */
export type Lang = 'ar' | 'en'
export type Theme = 'auto' | 'light' | 'dark'
const get = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }, put = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } }
const S = { lang: (get('picky:lang') === 'en' ? 'en' : 'ar') as Lang, theme: (['light', 'dark'].includes(get('picky:theme') ?? '') ? get('picky:theme') : 'auto') as Theme }, subs = new Set<() => void>()
export const lang = () => S.lang
export const theme = () => S.theme
export const useLook = () => useSyncExternalStore(f => (subs.add(f), () => void subs.delete(f)), () => S.lang + S.theme)

let exact = new Map<string, string>(), pats: { re: RegExp; ids: number[]; out: string }[] = [], seen = new Map<string, string>()
const AR = /[\u0600-\u06ff]/, esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
async function load() {
  if (exact.size) return; const { EN } = await import('./en')
  exact = new Map(EN)
  for (const [k, v] of EN) { if (!/\{\d+\}/.test(k)) continue; const lit = k.replace(/\{\d+\}/g, ''); if ((lit.match(/[\u0621-\u064a]/g)?.length ?? 0) < 2) continue; const ids: number[] = []; pats.push({ re: new RegExp('^' + k.split(/(\{\d+\})/).map(p => { const m = /^\{(\d+)\}$/.exec(p); return m ? (ids.push(+m[1]), '([\\s\\S]*?)') : esc(p) }).join('') + '$'), ids, out: v }) }
  const weight = (p: { re: RegExp }) => p.re.source.replace(/\(\[\\s\\S\]\*\?\)|\\/g, '').length; pats.sort((a, b) => weight(b) - weight(a))
}
/** Examples such as "morning coffee" are translated as hints, but not when they are the user's own title. */
export const trHint = (s: string) => (S.lang === 'en' ? exact.get('@' + s) : undefined) ?? tr(s)
/** Whole phrase first, then a phrase with blanks, then piece by piece. Words the user wrote stay as they are. */
export function tr(s: string): string {
  if (S.lang === 'ar' || !AR.test(s)) return s
  const hit = seen.get(s); if (hit !== undefined) return hit
  const [, a, m, z] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s)!, r = a + find(m.replace(/\s+/g, ' ')) + z
  if (seen.size > 4000) seen.clear(); seen.set(s, r); return r
}
function find(s: string): string {
  if (!AR.test(s)) return s
  const e = exact.get(s); if (e !== undefined) return e
  for (const p of pats) { const m = p.re.exec(s); if (m) return p.out.replace(/\{(\d+)\}/g, (_x, n) => find(m[p.ids.indexOf(+n) + 1] ?? '')) }
  for (const [sep, to] of [[' · ', ' · '], ['. ', '. '], ['، ', ', '], [': ', ': '], [' — ', ' — ']] as const) if (s.includes(sep)) return s.split(sep).map(find).join(to)
  const n = /^([\d.,]+[%×]?\s+)(.+)$/.exec(s); if (n) { const w = find(n[2]); if (w !== n[2]) return n[1] + (/^(January|February|March|April|May|June|July|August|September|October|November|December)\b/.test(w) ? w : w[0].toLowerCase() + w.slice(1)) }
  const t = /^(.*[^.؟!:])([.؟!:])$/.exec(s); if (t) { const w = exact.get(t[1]); if (w !== undefined) return w + (t[2] === '؟' ? '?' : t[2]) }
  return s
}
export const isDark = () => S.theme === 'dark' || (S.theme === 'auto' && ((globalThis as any).PickyAndroid?.night?.() ?? matchMedia('(prefers-color-scheme: dark)').matches))
function paint() {
  const h = document.documentElement, dark = isDark(); h.lang = S.lang; h.dir = S.lang === 'en' ? 'ltr' : 'rtl'; h.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#141413' : '#F4F1EA'); (globalThis as any).PickyAndroid?.look?.(dark, S.lang)
}
export async function setLook(p: { lang?: Lang; theme?: Theme }) { if (p.lang === 'en') await load(); Object.assign(S, p); if (p.lang) put('picky:lang', p.lang); if (p.theme) put('picky:theme', p.theme); seen.clear(); paint(); subs.forEach(f => f()); if (p.lang) dispatchEvent(new Event('picky:lang')) }
/** Before the first paint, so nothing flashes in the wrong colour or language. */
export async function initLook() { paint(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paint); addEventListener('picky:back', paint); if (S.lang === 'en') { await load(); seen.clear() } }
