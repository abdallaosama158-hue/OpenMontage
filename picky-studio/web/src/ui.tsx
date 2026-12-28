import { createContext, type ButtonHTMLAttributes, type ReactNode, useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { RATIOS } from '../../shared/constants'
import { contrast } from '../../shared/color'
import { render } from '../../shared/render'
import type { CanvasDoc, PaletteColor } from '../../shared/types'
import { type ApiError, env, type Progress, upload, api, useB } from './lib'

const I: Record<string, string> = {
  home: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6', library: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', styles: 'M4 5h16M4 12h10M4 19h7M17 12l3 3-5 5h-3v-3z', studio: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4', publish: 'M4 5h16v15H4zM4 10h16M9 3v4M15 3v4', insights: 'M5 20v-7M12 20V5M19 20v-10', identity: 'M12 3l8 4v5c0 5-3.500 8-8 9-4.500-1-8-4-8-9V7z', refs: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01',
  more: 'M5 12h.01M12 12h.01M19 12h.01', search: 'M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M16 16l4 4', back: 'M9 6l6 6-6 6', fwd: 'M15 6l-6 6 6 6', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', check: 'M5 12l5 5 9-10', warn: 'M12 4l9 16H3zM12 10v4M12 17h.01', stop: 'M8 3h8l5 5v8l-5 5H8l-5-5V8zM9 9l6 6M15 9l-6 6', info: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 11v5M12 8h.01', bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4', user: 'M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8M4 21c1-5 4-6 8-6s7 1 8 6', device: 'M7 3h10v18H7zM11 18h2', undo: 'M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10', redo: 'M15 7l5 5-5 5M20 12H9a5 5 0 0 0 0 10', camera: 'M4 7h4l2-3h4l2 3h4v13H4zM12 10a3.500 3.500 0 1 0 0 7a3.500 3.500 0 1 0 0-7', text: 'M5 6V4h14v2M12 4v16M9 20h6', drop: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3', heart: 'M12 20S4 15 4 9a4 4 0 0 1 8-1a4 4 0 0 1 8 1c0 6-8 11-8 11', filter: 'M4 6h16M7 12h10M10 18h4', grid: 'M4 4h16v16H4zM4 9.300h16M4 14.700h16M9.300 4v16M14.700 4v16', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', side: 'M4 5h16v14H4zM9 5v14',
}
export const Icon = ({ n, s = 20 }: { n: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={n === 'more' ? 3 : 1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="flex-none"><path d={I[n]} /></svg>

type BP = ButtonHTMLAttributes<HTMLButtonElement> & { v?: 1 | 2 | 3; icon?: string; busy?: boolean; why?: string | null }
/** A disabled button always carries its reason underneath, never an error after the attempt. */
export function Btn({ v = 2, icon, busy, why, children, className = '', disabled, ...p }: BP) {
  const id = useId(), b = <button type="button" {...p} disabled={disabled || busy || !!why} aria-describedby={why ? id : undefined} className={`btn btn-${v} ${className}`}>{icon && <Icon n={icon} s={18} />}{busy ? 'لحظة…' : children}</button>
  return why ? <span className={`inline-flex flex-col gap-1 ${className.includes('w-full') ? 'w-full' : ''}`}>{b}<span id={id} className="dim">{why}</span></span> : b
}
export const IconBtn = ({ n, label, ...p }: { n: string; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" title={label} aria-label={label} {...p} className={`inline-grid place-items-center size-11 lg:size-10 border border-transparent hover:border-stone rounded disabled:text-stone aria-pressed:bg-ink aria-pressed:text-bone ${p.className ?? ''}`}><Icon n={n} /></button>
export const LinkBtn = ({ to, v = 2, icon, children, className = '' }: { to: string; v?: 1 | 2 | 3; icon?: string; children: ReactNode; className?: string }) => <Link to={to} className={`btn btn-${v} ${className}`}>{icon && <Icon n={icon} s={18} />}{children}</Link>

export function Field({ label, hint, error, children, opt }: { label: string; hint?: ReactNode; error?: string | null; opt?: boolean; children: (p: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string; className: string }) => ReactNode }) {
  const id = useId(); return <div className="flex flex-col gap-1"><label htmlFor={id} className="font-medium text-[14px]">{label}{opt && <span className="dim"> (اختياري)</span>}</label>{children({ id, className: 'field', 'aria-invalid': !!error || undefined, 'aria-describedby': error || hint ? id + 'h' : undefined })}{(error || hint) && <span id={id + 'h'} className={error ? 'text-[13px] font-medium' : 'dim'} role={error ? 'alert' : undefined}>{error || hint}</span>}</div>
}
export const Text = ({ label, value, on, hint, error, opt, area, ...p }: { label: string; value: string; on: (v: string) => void; hint?: ReactNode; error?: string | null; opt?: boolean; area?: number } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value'>) => <Field label={label} hint={hint} error={error} opt={opt}>{f => (area ? <textarea {...f} rows={area} value={value} placeholder={p.placeholder} maxLength={p.maxLength} onChange={e => on(e.target.value)} /> : <input {...p} {...f} value={value} onChange={e => on(e.target.value)} />)}</Field>
export const Select = ({ label, value, on, items, hint }: { label: string; value: string; on: (v: string) => void; items: [string, string][]; hint?: string }) => <Field label={label} hint={hint}>{f => <select {...f} value={value} onChange={e => on(e.target.value)}>{items.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>}</Field>
export const Chips = ({ items, value, on, label }: { items: [string, ReactNode][]; value: string | string[]; on: (v: string) => void; label: string }) => <div role="group" aria-label={label} className="flex flex-wrap gap-2">{items.map(([v, n]) => <button type="button" key={v} className="chip" aria-pressed={Array.isArray(value) ? value.includes(v) : value === v} onClick={() => on(v)}>{n}</button>)}</div>
export const toggle = (l: string[], v: string) => (l.includes(v) ? l.filter(x => x !== v) : [...l, v])
export const Tabs = ({ items, value, on }: { items: [string, ReactNode][]; value: string; on: (v: string) => void }) => <div role="tablist" className="hs border-b border-line -mx-4 px-4 md:mx-0 md:px-0">{items.map(([v, n]) => <button key={v} role="tab" aria-selected={value === v} onClick={() => on(v)} className="min-h-11 px-3 border-b-2 border-transparent aria-selected:border-ink aria-selected:font-bold text-[14px] whitespace-nowrap">{n}</button>)}</div>

export const Page = ({ title, action, children, sub, wide }: { title: string; action?: ReactNode; sub?: ReactNode; children: ReactNode; wide?: boolean }) => { useEffect(() => { document.title = `${title} — بيكي ستوديو` }, [title]); return <div className={`mx-auto w-full ${wide ? 'max-w-[1440px]' : 'max-w-[1120px]'} p-4 md:p-6 lg:py-8 flex flex-col gap-6`}><header className="flex flex-wrap items-start justify-between gap-3"><div><h1>{title}</h1>{sub && <p className="dim">{sub}</p>}</div>{action}</header>{children}</div> }
export const Note = ({ children, action }: { children: ReactNode; action?: ReactNode }) => <div className="note flex flex-wrap items-center justify-between gap-3" role="status"><div>{children}</div>{action}</div>
export const Fail = ({ e, retry }: { e: unknown; retry?: () => void }) => (e ? <div ref={n => { if (n && n.getBoundingClientRect().bottom > innerHeight - 60) n.scrollIntoView({ block: 'center' }) }} className="note flex flex-wrap items-center justify-between gap-3" role="alert"><span className="flex gap-2 items-start"><Icon n="warn" />{(e as ApiError).message}</span>{retry && <Btn onClick={retry}>أعد المحاولة</Btn>}</div> : null)
export const Empty = ({ children, action }: { children: ReactNode; action?: ReactNode }) => <div className="card flex flex-col items-start gap-4 py-8 px-6"><p className="max-w-[60ch]">{children}</p>{action}</div>
export const Sk = ({ n = 3, h = 120, grid }: { n?: number; h?: number; grid?: string }) => <div className={grid ?? 'flex flex-col gap-3'} aria-busy aria-label="تحميل">{Array.from({ length: n }, (_, i) => <div key={i} className="bone-sk" style={{ height: h }} />)}</div>
export const Badge = ({ children, warn }: { children: ReactNode; warn?: boolean }) => <span className={`badge ${warn ? 'badge-warn' : ''}`}>{children}</span>

/** One panel at a time: side sheet on desktop, full screen or bottom sheet on a phone. Escape closes, focus returns. */
export function Sheet({ title, onClose, children, foot, full }: { title: string; onClose: () => void; children: ReactNode; foot?: ReactNode; full?: boolean }) {
  const r = useRef<HTMLDialogElement>(null), close = useRef(onClose); close.current = onClose
  useEffect(() => { const d = r.current!, back = document.activeElement as HTMLElement | null; if (!d.open) d.showModal(); return () => { d.close(); back?.focus?.() } }, [])
  return <dialog ref={r} className={`side ${full ? 'full' : ''}`} aria-label={title} onCancel={e => { e.preventDefault(); close.current() }} onClick={e => { if (e.target === r.current) close.current() }}><div className="flex flex-col min-h-full"><div className="sticky top-0 z-10 bg-bone border-b border-line flex items-center justify-between gap-2 ps-4 pe-1 min-h-14"><h2>{title}</h2><IconBtn n="x" label="إغلاق" onClick={onClose} /></div><div className="p-4 flex flex-col gap-4 flex-1">{children}</div>{foot && <div className="sticky bottom-0 bg-bone border-t border-line p-4 flex flex-wrap gap-2">{foot}</div>}</div></dialog>
}
/* A short confirmation at the edge of the screen, with undo for anything undoable. It never covers the work. */
interface T { id: number; text: string; undo?: () => void }
const Toasts = createContext<(text: string, undo?: () => void) => void>(() => {})
export const useSay = () => useContext(Toasts)
export function ToastHost({ children }: { children: ReactNode }) {
  const [t, set] = useState<T | null>(null), timer = useRef(0)
  const say = useCallback((text: string, undo?: () => void) => { clearTimeout(timer.current); set({ id: Date.now(), text, undo }); timer.current = window.setTimeout(() => set(null), 5000) }, [])
  return <Toasts.Provider value={say}>{children}<div aria-live="polite" className="fixed z-50 inset-x-4 md:inset-x-auto md:start-6 bottom-[calc(65px+env(safe-area-inset-bottom))] md:bottom-6 pointer-events-none">{t && <div key={t.id} className="in pointer-events-auto bg-ink text-bone px-4 min-h-11 flex items-center justify-between gap-4 text-[14px]">{t.text}{t.undo && <button className="underline underline-offset-4 min-h-11" onClick={() => { t.undo!(); set(null) }}>تراجع</button>}</div>}</div></Toasts.Provider>
}
export function useAct() {
  const [busy, setBusy] = useState(false), [error, setError] = useState<ApiError | null>(null)
  const run = useCallback(async <R,>(fn: () => Promise<R>): Promise<R | undefined> => { setBusy(true); setError(null); try { return await fn() } catch (e: any) { if (e.name !== 'AbortError') setError(e); return undefined } finally { setBusy(false) } }, [])
  return { busy, error, run, clear: () => setError(null), setError }
}

export function DesignCanvas({ doc, w, className = '', placeholder, label = 'معاينة التصميم' }: { doc: CanvasDoc; w: number; className?: string; placeholder?: boolean; label?: string }) {
  const r = useRef<HTMLCanvasElement>(null), R = RATIOS[doc.ratio]
  useEffect(() => { const c = r.current!, px = Math.min(R.w, Math.round(w * Math.min(2, devicePixelRatio || 1))), s = px / R.w; c.width = px; c.height = Math.round(R.h * s); render(c.getContext('2d')!, doc, env, { scale: s, placeholder }) }, [doc, w, placeholder])
  return <canvas ref={r} role="img" aria-label={label} className={`block w-full ${className}`} style={{ aspectRatio: `${R.w}/${R.h}` }} />
}
export function Swatches({ colors, value, on, bg, block }: { colors: PaletteColor[]; value?: string; on: (hex: string) => void; bg?: string; block?: (c: PaletteColor) => string | null }) {
  return <div className="flex flex-wrap gap-2">{colors.filter(c => c.state === 'approved').map(c => { const no = block?.(c) ?? null; return <button type="button" key={c.key} disabled={!!no} title={no ?? `${c.name} ${c.hex}${bg ? ` — تباين ${contrast(c.hex, bg).toFixed(1)}` : ''}`} aria-label={c.name} aria-pressed={value === c.hex} onClick={() => on(c.hex)} className="size-11 lg:size-9 border border-stone rounded disabled:opacity-30 aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-ink" style={{ background: c.hex }} /> })}</div>
}
const mb = (n: number) => (n / 1048576).toFixed(n < 10485760 ? 1 : 0)
export const Bar = ({ pct, children }: { pct: number; children?: ReactNode }) => <div className="flex flex-col gap-1"><div className="h-1 bg-line" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><div className="h-full bg-ink" style={{ width: `${pct}%`, transition: 'width 250ms' }} /></div><div className="dim">{children}</div></div>

/** File picker + progress + cancel + resume, used by every upload in the app. */
export function useUpload(b: string, kind: Parameters<typeof upload>[1]) {
  const [p, setP] = useState<Progress | null>(null), [name, setName] = useState(''), [error, setError] = useState<ApiError | null>(null), ctl = useRef<AbortController>(null)
  const send = useCallback(async (f: File) => { setError(null); setName(f.name); ctl.current = new AbortController(); try { return await upload(b, kind, f, setP, ctl.current.signal) } catch (e: any) { if (e.name !== 'AbortError') setError(e); return null } finally { setP(null) } }, [b, kind])
  const view = <>{p && <div className="card in flex flex-col gap-2"><Bar pct={(p.done / p.total) * 100}>رفع {mb(p.done)} من {mb(p.total)} ميجابايت{p.left != null && p.left > 1 ? ` — ${p.left} ثانية تقريباً` : ''}{p.note && ` · ${p.note}`}</Bar><div className="flex justify-between items-center"><span className="dim truncate" dir="auto">{name}</span><Btn v={3} onClick={() => ctl.current?.abort()}>إلغاء</Btn></div></div>}<Fail e={error} /></>
  return { send, view, busy: !!p, error }
}
export const Pick = ({ children, accept, on, multiple, capture, v = 2, icon, className = '', disabled }: { children: ReactNode; accept: string; on: (f: File[]) => void; multiple?: boolean; capture?: boolean; v?: 1 | 2 | 3; icon?: string; className?: string; disabled?: boolean }) => <label className={`btn btn-${v} ${className} ${disabled ? 'opacity-50 pointer-events-none' : ''} focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-cobalt`}>{icon && <Icon n={icon} s={18} />}{children}<input type="file" className="sr-only" accept={accept} multiple={multiple} disabled={disabled} {...(capture ? { capture: 'environment' as const } : {})} onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) on(f) }} /></label>
export function ResumeUploads({ b, kind }: { b: string; kind: string }) {
  const q = useB<any[]>(b, '/uploads'), l = q.data?.filter(u => u.kind === kind) ?? []; if (!l.length) return null
  return <Note action={<Btn v={3} onClick={async () => { await Promise.all(l.map(u => api('DELETE', `/brands/${b}/uploads/${u.id}`))); q.refetch() }}>انسَه</Btn>}>استئناف رفع: توقف «<bdi>{l[0].name}</bdi>» عند {mb(l[0].bytes_done)} من {mb(l[0].bytes_total)} ميجابايت. اختر الملف نفسه لنكمل من هناك، لا من البداية.</Note>
}
export const LogoImg = ({ src, dark, className = '', alt }: { src: string | null; dark?: boolean; className?: string; alt: string }) => <div className={`relative grid place-items-center p-3 rounded ${dark ? 'bg-ink' : 'bg-bone'} border border-line ${className}`}>{src ? <img src={src} alt={alt} className="absolute inset-3 w-[calc(100%-24px)] h-[calc(100%-24px)] object-contain" /> : <span className={`text-[12px] ${dark ? 'text-bone' : 'text-dim'}`}>بلا ملف</span>}</div>
