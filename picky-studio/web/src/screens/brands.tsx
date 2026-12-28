import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ago, api, count, PHONE_APP, qc, saveFile, sendFile } from '../lib'
import { Btn, Chips, Empty, Fail, Icon, IconBtn, LinkBtn, Mark, Page, Pick, Sheet, Sk, Text, useAct, useSay } from '../ui'
import { type Lang, lang, setLook, type Theme, theme, useLook } from '../tr/lang'
export const elementsN = (n: number) => (n ? count(n, 'عنصر واحد', 'عنصران', 'عناصر', 'عنصراً') : 'لا عناصر')
export const colorsN = (n: number) => (n ? count(n, 'لون واحد', 'لونان', 'ألوان', 'لوناً') : 'لا ألوان')

/** With one brand there is nothing to choose, so the app opens on it. With several it reopens the last one. */
export function Landing() {
  const q = useQuery<any[]>({ queryKey: ['brands'], queryFn: () => api('GET', '/brands') }), live = q.data?.filter(b => !b.archived_at) ?? []; let last: string | null = null; try { last = localStorage.getItem('picky:brand') } catch { /* private mode */ }
  if (q.isPending) return <Page title="بيكي ستوديو"><Sk n={3} /></Page>
  const b = live.find(x => x.id === last) ?? (live.length === 1 ? live[0] : null); return b ? <Navigate to={`/b/${b.id}`} replace /> : <Brands />
}
export function Brands() {
  const q = useQuery<any[]>({ queryKey: ['brands'], queryFn: () => api('GET', '/brands') }), [t, set] = useState(''), [arc, setArc] = useState<any>(null), [typed, setTyped] = useState(''), a = useAct(), nav = useNavigate(), say = useSay(), hold = useRef(0)
  const f = (l: any[]) => (t.trim().length < 2 ? l : l.filter(b => `${b.name} ${b.industry}`.toLowerCase().includes(t.trim().toLowerCase()))), live = f(q.data?.filter(b => !b.archived_at) ?? []), old = q.data?.filter(b => b.archived_at) ?? [], reload = () => qc.invalidateQueries({ queryKey: ['brands'] })
  const grid = 'grid gap-3 md:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5'
  return <Page title="البراندات" sub="اختر البراند الذي ستعمل عليه الآن." action={<div className="flex gap-2 w-full sm:w-72"><input className="field" value={t} onChange={e => set(e.target.value)} placeholder="بحث بالاسم أو النشاط" aria-label="بحث في البراندات" />{t && <IconBtn n="x" label="امسح البحث" onClick={() => set('')} />}</div>}>
    <Fail e={q.error} retry={() => q.refetch()} />
    {q.isPending ? <Sk n={3} h={168} grid={grid} /> : <>
      {q.data && !q.data.length && <Empty action={<LinkBtn to="/new" v={1}>أنشئ أول براند</LinkBtn>}>لا يوجد براند بعد. أنشئ أول براند وارفع دليل هويته.</Empty>}
      {t.trim().length > 1 && !live.length && <p>لا براند باسم أو نشاط يطابق «{t}».</p>}
      <div className={`${grid} stagger`}>{live.map(b => { const need = !b.identity ? 'لا هوية معتمدة' : b.undocumented ? `${elementsN(b.undocumented)} بلا توثيق` : ''
        return <div key={b.id} className="card relative !p-0 hover:border-stone in" onPointerDown={e => { if (e.pointerType === 'touch') hold.current = window.setTimeout(() => { setArc(b); setTyped('') }, 650) }} onPointerUp={() => clearTimeout(hold.current)} onPointerMove={() => clearTimeout(hold.current)} onPointerCancel={() => clearTimeout(hold.current)}>
          <Link to={`/b/${b.id}`} className="flex flex-col gap-3 p-4 min-h-24 md:min-h-[168px]"><div className="pe-10 flex items-center gap-3"><Mark b={b} s={56} /><div className="min-w-0"><h2 className="line-clamp-2" dir="auto">{b.name}</h2><p className="dim truncate">{b.industry || 'بلا نشاط مكتوب'}</p></div></div><div className="flex items-center gap-2 text-[14px]"><span className={`size-2 rounded-full flex-none ${need ? 'bg-cobalt' : 'bg-ink'}`} />{need ? <span>تحتاج مراجعة: {need}</span> : 'الهوية معتمدة'}</div><div className="dim mt-auto">المكتبة: {elementsN(b.elements)} · {colorsN(b.colors)}<br />آخر منشور: {b.last_post ? ago(b.last_post) : 'لا منشور بعد'}</div></Link>
          <span className="absolute top-1 end-1"><IconBtn n="more" label={`خيارات ${b.name}`} onClick={() => { setArc(b); setTyped('') }} /></span></div> })}
        {!!q.data?.length && !t && <Link to="/new" className="bg-ink text-bone rounded min-h-24 md:min-h-[168px] p-4 flex flex-col justify-between hover:bg-charcoal"><Icon n="plus" /><span className="font-head font-bold text-[17px]">براند جديد</span></Link>}</div>
      {old.length > 0 && <details className="border-t border-line pt-2"><summary className="min-h-11 flex items-center cursor-pointer font-medium">براندات مؤرشفة ({old.length})</summary><p className="dim mb-2">خرجت من اللوحة ولم تخرج من البيانات.</p><div className="rows">{old.map(b => <div key={b.id} className="flex items-center justify-between py-2 gap-3"><span className="flex items-center gap-3"><Mark b={b} /><span dir="auto">{b.name}</span></span><Btn onClick={() => a.run(async () => { await api('POST', `/brands/${b.id}/restore`); reload(); say(`عاد «${b.name}» إلى اللوحة.`) })}>استعد</Btn></div>)}</div></details>}</>}
    {arc && <Sheet title={arc.name} onClose={() => { setArc(null); a.clear() }} foot={<Btn why={typed.trim() === arc.name ? null : 'اكتب الاسم كما هو.'} busy={a.busy} onClick={() => a.run(async () => { await api('POST', `/brands/${arc.id}/archive`, { name: typed }); setArc(null); reload(); say(`أُرشف «${arc.name}».`) })}>أرشف «{arc.name}»</Btn>}><Btn icon="identity" className="self-start" onClick={() => nav(`/b/${arc.id}/identity`)}>عدّل بيانات البيزنس</Btn><p>الأرشفة تُخرج «{arc.name}» من اللوحة وتوقف مواعيده المجدولة. لا يُحذف شيء، ويمكنك استعادته من «براندات مؤرشفة».</p><Text label={`اكتب «${arc.name}» للتأكيد`} value={typed} on={setTyped} /><Fail e={a.error} /></Sheet>}
  </Page>
}
export function NewBrand() {
  const [f, set] = useState({ name: '', industry: '', audience: '', markets: '', tone: '' }), a = useAct(), nav = useNavigate(), T = (k: keyof typeof f, label: string, ph: string, opt = true) => <Text label={label} value={f[k]} on={v => set({ ...f, [k]: v })} placeholder={ph} opt={opt} />
  return <Page title="براند جديد" sub="1 من 3 — الأساس"><form className="max-w-[560px] flex flex-col gap-4" onSubmit={e => { e.preventDefault(); a.run(async () => { const r = await api('POST', '/brands', { ...f, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' }); qc.invalidateQueries({ queryKey: ['brands'] }); nav(`/b/${r.id}/extract`, { replace: true }) }) }}>
    {T('name', 'اسم البراند', 'مثال: بيكي', false)}{T('industry', 'النشاط', 'قهوة، أزياء، تدريب')}{T('audience', 'الجمهور', 'من تخاطب؟')}{T('markets', 'الأسواق', 'المدن أو الدول')}{T('tone', 'نبرة الصوت', 'هادية، مباشرة، ودّية')}
    <Fail e={a.error} /><Btn v={1} type="submit" busy={a.busy} className="w-full sm:w-auto sm:self-start" why={f.name.trim() ? null : 'اكتب اسم البراند أولاً.'}>التالي: دليل الهوية</Btn></form></Page>
}
export function Devices() {
  const q = useQuery<any[]>({ queryKey: ['sessions'], queryFn: () => api('GET', '/sessions'), refetchInterval: 30_000 }), [end, setEnd] = useState<any>(null), [pw, setPw] = useState(''), a = useAct(), say = useSay()
  return <Page title="الأجهزة" sub="كل جهاز دخل بحسابك. المدينة تقريبية، من توقيت الجهاز."><Fail e={q.error} retry={() => q.refetch()} />{q.isPending ? <Sk n={2} h={72} /> : <div className="card rows !py-0">{q.data?.map(s => <div key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-3"><div><b dir="auto">{s.device}</b>{s.city && <span className="dim"> · {s.city}</span>}<div className="dim">آخر نشاط: {ago(s.last_seen)}{s.current ? ' · هذه الجلسة' : s.open_post ? ` · يعمل على «${s.open_title || 'منشور'}»` : ''}</div></div>{!s.current && <Btn onClick={() => { setEnd(s); setPw(''); a.clear() }}>أنهِ الجلسة</Btn>}</div>)}</div>}
    {end && <Sheet title="إنهاء جلسة" onClose={() => setEnd(null)} foot={<Btn busy={a.busy} why={pw ? null : 'اكتب كلمة المرور.'} onClick={() => a.run(async () => { await api('POST', `/sessions/${end.id}/revoke`, { password: pw }); setEnd(null); q.refetch(); say('أُنهيت الجلسة.') })}>أنهِ جلسة {end.device}</Btn>}><p>سيخرج «{end.device}» من الحساب فوراً، ويتوقف أي رفع جارٍ عليه.</p><Text label="كلمة المرور" type="password" dir="ltr" value={pw} on={setPw} autoComplete="current-password" /><Fail e={a.error} /></Sheet>}</Page>
}
const LAST = 'picky:backup'
export const lastBackup = () => { try { return localStorage.getItem(LAST) } catch { return null } }
export function Backup() {
  const a = useAct(), say = useSay(), nav = useNavigate(), [f, setF] = useState<File | null>(null), last = lastBackup(), mark = () => { try { localStorage.setItem(LAST, new Date().toISOString()) } catch { /* private mode */ } }
  const make = () => api<any>('GET', '/backup', undefined, { raw: true }) as Promise<Response>, name = () => `picky-backup-${new Date().toISOString().slice(0, 10)}.zip`
  return <section className="card flex flex-col gap-3 items-start"><h2>النسخة الاحتياطية</h2><p>ملف واحد فيه كل برانداتك وصورك ومنشوراتك. احفظه خارج هذا الجهاز، على Google Drive مثلاً.</p><p className="dim">{last ? `آخر نسخة: ${ago(last)}` : 'لم تحفظ نسخة بعد.'}</p><Fail e={a.error} />
    <div className="flex flex-wrap gap-2">{PHONE_APP && <Btn v={1} busy={a.busy} onClick={() => a.run(async () => { if (await sendFile(await make(), name())) mark() })}>أرسلها إلى Drive</Btn>}<Btn v={PHONE_APP ? 2 : 1} busy={a.busy} onClick={() => a.run(async () => { await saveFile(await make(), name()); mark(); say(PHONE_APP ? 'حُفظت في التنزيلات، مجلد Picky.' : 'نزلت النسخة الاحتياطية.') })}>{PHONE_APP ? 'احفظها على التلفون' : 'نزّل نسخة'}</Btn><Pick accept=".zip,application/zip" disabled={a.busy} on={x => setF(x[0])}>استرجع نسخة</Pick></div>
    {f && <Sheet title="استرجاع نسخة" onClose={() => setF(null)} foot={<Btn v={1} busy={a.busy} onClick={() => a.run(async () => { const r = await restore(f); setF(null); say(`عادت البراندات: ${r.brands.join('، ')}.`); nav('/brands') })}>استرجعها</Btn>}><p>كل براند موجود في «<bdi>{f.name}</bdi>» يعود كما كان وقت حفظ النسخة، ويحل محل نسخته الحالية هنا. البراندات الأخرى لا تتغيّر.</p><p className="dim">إن عملت على هذه البراندات بعد حفظ النسخة، فاحفظ نسخة جديدة أولاً.</p><Fail e={a.error} /></Sheet>}</section>
}
export async function restore(f: File): Promise<{ brands: string[] }> { const r = await api('POST', '/restore', f.slice(0, f.size, 'application/zip')); try { for (const k of Object.keys(localStorage)) if (/^picky:(draft|hist|brand)/.test(k)) localStorage.removeItem(k) } catch { /* private mode */ } await qc.invalidateQueries({ queryKey: ['brands'] }); qc.removeQueries({ queryKey: ['b'] }); return r }
export const LangChips = () => { useLook(); return <Chips label="اللغة" value={lang()} on={v => void setLook({ lang: v as Lang })} items={[['ar', <bdi key="a">العربية</bdi>], ['en', <bdi key="e">English</bdi>]]} /> }
export function Settings() {
  const a = useAct(); useLook()
  return <Page title="الإعدادات"><section className="card flex flex-col gap-4"><h2>المظهر واللغة</h2><div className="flex flex-col gap-2"><span className="font-medium text-[14px]">الألوان</span><Chips label="الألوان" value={theme()} on={v => void setLook({ theme: v as Theme })} items={[['auto', 'مثل الجهاز'], ['light', 'فاتح'], ['dark', 'داكن']]} /></div><div className="flex flex-col gap-2"><span className="font-medium text-[14px]">اللغة</span><LangChips /></div></section><Backup />{!PHONE_APP && <><section className="card flex flex-col gap-3 items-start"><h2>الأجهزة والجلسات</h2><LinkBtn to="/devices" icon="device">اعرض الأجهزة</LinkBtn></section><section className="card flex flex-col gap-3 items-start"><h2>الحساب</h2><p className="dim">لتغيير كلمة المرور: اخرج، ثم اختر «نسيت كلمة المرور؟» واستخدم رمز الاستعادة.</p><Fail e={a.error} /><Btn busy={a.busy} onClick={() => a.run(async () => { await api('POST', '/logout'); dispatchEvent(new Event('picky:out')) })}>اخرج من هذا الجهاز</Btn></section></>}</Page>
}
