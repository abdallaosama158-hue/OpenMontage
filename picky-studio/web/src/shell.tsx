import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api, mod, PHONE_APP, useB, useOnline } from './lib'
import { tr } from './tr/lang'
import { Empty, Icon, IconBtn, LinkBtn, Mark, Note, Sheet } from './ui'

/** Three places only. Everything about the brand itself lives behind the third one. */
export const SECTIONS = [['', 'الرئيسية', 'home'], ['publish', 'المواعيد', 'publish'], ['brand', 'البراند', 'identity']] as const
const NAMES: Record<string, string> = { publish: 'المواعيد', brand: 'البراند', library: 'العناصر', styles: 'الأشكال', identity: 'الألوان واللوجو والخط', references: 'صور الإلهام', insights: 'النتائج', preferences: 'ما تعلّمه التطبيق', extract: 'دليل الهوية', studio: 'منشور' }
const home = (sec: string) => (sec === '' || sec === 'studio' ? '' : sec === 'publish' ? 'publish' : 'brand')

function Search({ b, close }: { b?: string; close: () => void }) {
  const [t, set] = useState(''), [i, setI] = useState(0), nav = useNavigate(), box = useRef<HTMLInputElement>(null), on = t.trim().length > 1
  const brands = useQuery<any[]>({ queryKey: ['brands'], queryFn: () => api('GET', '/brands') }), r = useB<{ type: string; name: string; to: string }[]>(b, `/search?q=${encodeURIComponent(t.trim())}`, { enabled: on })
  useEffect(() => { box.current?.focus() }, [])
  const list: { type: string; name: string; to: string; brand?: any }[] = on ? [...(brands.data ?? []).filter(x => !x.archived_at && `${x.name} ${x.industry}`.toLowerCase().includes(t.trim().toLowerCase())).map(x => ({ type: 'براند', brand: x, name: x.name, to: `/b/${x.id}` })), ...(r.data ?? []).map(x => ({ ...x, to: `/b/${b}/${x.to}` }))] : []
  const go = (to: string) => { close(); nav(to) }
  return <Sheet title="بحث" onClose={close} full><input ref={box} className="field" placeholder={b ? 'اسم عنصر، كود لون، نمط، منشور' : 'اسم براند'} aria-label="بحث" value={t} onChange={e => { set(e.target.value); setI(0) }} onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(list.length - 1, i + 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(0, i - 1)) } if (e.key === 'Enter' && list[i]) go(list[i].to) }} />
    {!on ? <p className="dim">اكتب حرفين أو أكثر.</p> : !list.length && !r.isFetching ? <p className="dim">لا نتيجة لـ «{t}». جرّب جزءاً من الاسم أو كود اللون.</p> : <div className="rows">{list.map((x, k) => <button key={x.to} onClick={() => go(x.to)} aria-current={k === i || undefined} className="w-full min-h-11 px-2 flex items-center justify-between gap-3 text-start hover:bg-strip aria-[current]:bg-strip"><span className="flex items-center gap-3">{x.brand && <Mark b={x.brand} s={32} />}<span dir="auto">{x.name}</span></span><span className="dim">{x.type}</span></button>)}</div>}</Sheet>
}
export function Shell({ user, children }: { user: string; children: ReactNode }) {
  const { b } = useParams(), loc = useLocation(), nav = useNavigate(), online = useOnline(), [panel, setPanel] = useState<'search' | 'bell' | null>(null), [upd, setUpd] = useState(false)
  const [slim, setSlim] = useState(() => { try { return localStorage.getItem('picky:slim') === '1' } catch { return false } })
  const brand = useB(b, ''), ws = useB(b, '/workspace', { every: 60_000 }), att: any[] = ws.data?.attention ?? []
  useEffect(() => { const k = (e: KeyboardEvent) => { if (mod(e) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPanel('search') } }, u = () => setUpd(true); addEventListener('keydown', k); addEventListener('picky:update', u); return () => { removeEventListener('keydown', k); removeEventListener('picky:update', u) } }, [])
  useEffect(() => setPanel(null), [loc.pathname])
  const base = `/b/${b}`, rest = b ? loc.pathname.slice(base.length + 1) : '', sec = rest.split('/')[0], tab = b ? home(sec) : '', deep = rest.split('/').length > 1
  const up = () => (!b ? nav('/') : sec === 'publish' && deep ? nav(`${base}/brand`) : sec === 'studio' ? nav(base) : deep ? nav(`${base}/${sec}`) : nav(tab === 'brand' && sec !== 'brand' ? `${base}/brand` : base))
  const link = (to: string, n: string, icon: string, on = false) => <Link key={to} to={to} title={n} aria-current={on ? 'page' : undefined} className="flex items-center gap-3 min-h-11 lg:min-h-10 px-3 rounded border border-transparent hover:border-line text-[14px] font-medium aria-[current=page]:bg-ink aria-[current=page]:text-bone"><Icon n={icon} /><span className={slim ? 'hidden' : 'hidden lg:inline'}>{n}</span></Link>
  const studio = sec === 'studio', crumbs = <nav aria-label="المسار" className="flex items-center gap-2 text-[14px] truncate">{b ? <><Link to={base} className="hover:underline underline-offset-4 truncate">{brand.data?.name ?? '…'}</Link>{tab === 'brand' && sec !== 'brand' && <><span className="text-dim">/</span><Link to={`${base}/brand`} className="hover:underline underline-offset-4">البراند</Link></>}{sec && <><span className="text-dim">/</span><span>{NAMES[sec]}</span></>}</> : 'بيكي ستوديو'}</nav>, at = SECTIONS.findIndex(s => s[0] === tab)
  return <div className="md:flex min-h-dvh">
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:top-2 focus:start-2 btn btn-1">إلى المحتوى</a>
    <aside className={`hidden md:flex flex-col gap-1 sticky top-0 h-dvh overflow-y-auto border-e border-line p-2 w-16 flex-none bg-strip ${slim ? '' : 'lg:w-[232px]'}`}>
      <Link to={b ? base : '/'} className="flex items-center gap-3 px-1.5 min-h-12 mb-2" aria-label={b ? brand.data?.name ?? 'الرئيسية' : 'بيكي ستوديو'}>{b ? <Mark b={brand.data} s={36} /> : <img src="/logo.png" alt="" className="logo h-9 w-9 object-contain" />}{!slim && <b className="hidden lg:inline font-head truncate">{b ? <bdi>{tr(brand.data?.name ?? '')}</bdi> : 'بيكي ستوديو'}</b>}</Link>
      <nav aria-label="الأقسام" className="flex flex-col gap-1">{b ? <><Link to={`${base}/studio/new`} title="منشور جديد" className="btn btn-1 mb-2 !px-3 !justify-start"><Icon n="plus" /><span className={slim ? 'hidden' : 'hidden lg:inline'}>منشور جديد</span></Link>{SECTIONS.map(s => link(s[0] ? `${base}/${s[0]}` : base, s[1], s[2], tab === s[0]))}</> : link('/', 'الرئيسية', 'home')}</nav>
      <button className="hidden lg:flex mt-auto items-center gap-3 min-h-10 px-3 text-[14px] text-dim hover:text-ink" aria-label={slim ? 'وسّع الشريط' : 'اطوِ الشريط'} onClick={() => { setSlim(!slim); try { localStorage.setItem('picky:slim', slim ? '0' : '1') } catch { /* private mode */ } }}><Icon n="side" />{!slim && 'اطوِ الشريط'}</button>
    </aside>
    <div className="flex-1 flex flex-col">
      <header className="sticky top-0 z-30 bg-bone border-b border-line h-[calc(44px+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] md:h-14 md:pt-0 flex items-center gap-1 px-1 md:px-6">
        {(!b || sec) && !['/', '/brands'].includes(loc.pathname) && <IconBtn n="back" label="رجوع" className="md:hidden" onClick={up} />}
        <div className="flex-1 md:hidden font-head font-bold flex items-center gap-2 px-2 min-w-0">{b && <Mark b={brand.data} s={28} />}<span className="truncate">{b ? (sec ? NAMES[sec] : brand.data?.name ?? '') : 'بيكي ستوديو'}</span></div>
        <div className="flex-1 hidden md:block">{crumbs}</div>
        <button className="hidden lg:flex items-center gap-2 border border-stone rounded h-9 px-3 text-dim text-[13px] w-56 hover:border-ink" onClick={() => setPanel('search')}><Icon n="search" s={16} /><span className="flex-1 text-start">بحث</span><kbd className="font-ui" dir="ltr">⌘K</kbd></button>
        <IconBtn n="search" label="بحث" className="lg:hidden" onClick={() => setPanel('search')} />
        {b && <span className="relative"><IconBtn n="bell" label={`يحتاج انتباهك: ${att.length}`} onClick={() => setPanel('bell')} />{att.length > 0 && <span className="absolute top-1.5 start-1.5 bg-ink text-bone text-[11px] leading-4 min-w-4 px-1 text-center rounded pointer-events-none">{att.length}</span>}</span>}
        <Link to="/settings" className="hidden md:inline-grid place-items-center size-10 border border-transparent hover:border-stone rounded" title={user} aria-label="الحساب"><Icon n="user" /></Link>
      </header>
      {!online && !PHONE_APP && <div role="status" className="sticky top-[calc(44px+env(safe-area-inset-top))] md:top-14 z-20 bg-linen px-4 py-2 text-[14px]">لا اتصال. عملك محفوظ على الجهاز، وسيُرفع عند عودة الشبكة.</div>}
      {upd && <div className="px-4 pt-3"><Note>إصدار أحدث من التطبيق جاهز، ويُطبَّق عند فتحه في المرة القادمة.</Note></div>}
      <main id="main" className={`flex-1 ${b && !studio ? 'shell-b' : ''}`}><div key={rest.split('/').slice(0, 2).join('/') + (b ?? loc.pathname)} className="screen">{children}</div></main>
    </div>
    {b && !studio && <nav aria-label="الأقسام" className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-bone border-t border-line pb-[env(safe-area-inset-bottom)]"><div className="relative grid grid-cols-4"><span aria-hidden className="absolute -top-px h-0.5 w-1/4 bg-ink start-0 slider" style={{ transform: `translateX(calc(var(--d) * ${100 * (at === 0 ? 0 : at + 1)}%))` }} />{[SECTIONS[0], ['studio/new', 'منشور جديد', 'plus'] as const, SECTIONS[1], SECTIONS[2]].map(s => { const on = s[0] === tab, add = s[0] === 'studio/new'; return <Link key={s[0]} to={s[0] ? `${base}/${s[0]}` : base} aria-current={on ? 'page' : undefined} className={`h-14 flex flex-col items-center justify-center gap-0.5 text-[12px] leading-4 tap ${on || add ? 'font-bold' : 'text-dim'}`}>{add ? <span className="bg-ink text-bone rounded px-3 py-0.5"><Icon n="plus" /></span> : <Icon n={s[2]} />}{s[1]}</Link> })}</div></nav>}
    {panel === 'search' && <Search b={b} close={() => setPanel(null)} />}
    {panel === 'bell' && <Sheet title="يحتاج انتباهك" onClose={() => setPanel(null)}>{att.length ? <div className="rows">{att.map((a, i) => <div key={i} className="py-3 flex flex-col gap-2 items-start"><b>{a.text}</b><span className="dim">{a.why}</span><LinkBtn to={`${base}/${a.to}`}>{a.action}</LinkBtn></div>)}</div> : <Empty>لا شيء ينتظرك الآن.</Empty>}</Sheet>}
  </div>
}
