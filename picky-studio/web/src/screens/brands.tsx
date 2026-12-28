import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ago, api, count, qc } from '../lib'
import { Btn, Empty, Fail, Icon, IconBtn, LinkBtn, Page, Sheet, Sk, Text, useAct, useSay } from '../ui'
export const elementsN = (n: number) => (n ? count(n, 'عنصر واحد', 'عنصران', 'عناصر', 'عنصراً') : 'لا عناصر')
export const colorsN = (n: number) => (n ? count(n, 'لون واحد', 'لونان', 'ألوان', 'لوناً') : 'لا ألوان')

export function Brands() {
  const q = useQuery<any[]>({ queryKey: ['brands'], queryFn: () => api('GET', '/brands') }), [t, set] = useState(''), [arc, setArc] = useState<any>(null), [typed, setTyped] = useState(''), a = useAct(), nav = useNavigate(), say = useSay(), hold = useRef(0)
  const f = (l: any[]) => (t.trim().length < 2 ? l : l.filter(b => `${b.name} ${b.industry}`.toLowerCase().includes(t.trim().toLowerCase()))), live = f(q.data?.filter(b => !b.archived_at) ?? []), old = q.data?.filter(b => b.archived_at) ?? [], reload = () => qc.invalidateQueries({ queryKey: ['brands'] })
  const grid = 'grid gap-3 md:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5'
  return <Page title="البراندات" sub="اختر البراند الذي ستعمل عليه الآن." action={<div className="flex gap-2 w-full sm:w-72"><input className="field" value={t} onChange={e => set(e.target.value)} placeholder="بحث بالاسم أو النشاط" aria-label="بحث في البراندات" />{t && <IconBtn n="x" label="امسح البحث" onClick={() => set('')} />}</div>}>
    <Fail e={q.error} retry={() => q.refetch()} />
    {q.isPending ? <Sk n={3} h={168} grid={grid} /> : <>
      {q.data && !q.data.length && <Empty action={<LinkBtn to="/new" v={1}>أنشئ أول براند</LinkBtn>}>لا يوجد براند بعد. أنشئ أول براند وارفع دليل هويته.</Empty>}
      {t.trim().length > 1 && !live.length && <p>لا براند باسم أو نشاط يطابق «{t}».</p>}
      <div className={grid}>{live.map(b => { const need = !b.identity ? 'لا هوية معتمدة' : b.undocumented ? `${elementsN(b.undocumented)} بلا توثيق` : ''
        return <div key={b.id} className="card relative !p-0 hover:border-stone in" onPointerDown={e => { if (e.pointerType === 'touch') hold.current = window.setTimeout(() => { setArc(b); setTyped('') }, 650) }} onPointerUp={() => clearTimeout(hold.current)} onPointerMove={() => clearTimeout(hold.current)} onPointerCancel={() => clearTimeout(hold.current)}>
          <Link to={`/b/${b.id}`} className="flex flex-col gap-3 p-4 min-h-24 md:min-h-[168px]"><div className="pe-10"><h2 className="truncate" dir="auto">{b.name}</h2><p className="dim truncate">{b.industry || 'بلا نشاط مكتوب'}</p></div><div className="flex items-center gap-2 text-[14px]"><span className={`size-2 rounded-full flex-none ${need ? 'bg-cobalt' : 'bg-ink'}`} />{need ? <span>تحتاج مراجعة: {need}</span> : 'الهوية معتمدة'}</div><div className="dim mt-auto">المكتبة: {elementsN(b.elements)} · {colorsN(b.colors)}<br />آخر منشور: {b.last_post ? ago(b.last_post) : 'لا منشور بعد'}</div></Link>
          <span className="absolute top-1 end-1"><IconBtn n="more" label={`خيارات ${b.name}`} onClick={() => { setArc(b); setTyped('') }} /></span></div> })}
        {!!q.data?.length && !t && <Link to="/new" className="bg-ink text-bone rounded min-h-24 md:min-h-[168px] p-4 flex flex-col justify-between hover:bg-charcoal"><Icon n="plus" /><span className="font-head font-bold text-[17px]">براند جديد</span></Link>}</div>
      {old.length > 0 && <details className="border-t border-line pt-2"><summary className="min-h-11 flex items-center cursor-pointer font-medium">براندات مؤرشفة ({old.length})</summary><p className="dim mb-2">خرجت من اللوحة ولم تخرج من البيانات.</p><div className="rows">{old.map(b => <div key={b.id} className="flex items-center justify-between py-2 gap-3"><span dir="auto">{b.name}</span><Btn onClick={() => a.run(async () => { await api('POST', `/brands/${b.id}/restore`); reload(); say(`عاد «${b.name}» إلى اللوحة.`) })}>استعد</Btn></div>)}</div></details>}</>}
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
export function Settings() {
  const a = useAct()
  return <Page title="الإعدادات"><section className="card flex flex-col gap-2 items-start"><h2>التطبيق على التلفون</h2><p>افتح هذا الرابط في متصفح التلفون، ثم اختر «إضافة إلى الشاشة الرئيسية». يعمل بالحساب نفسه والبيانات نفسها.</p></section><section className="card flex flex-col gap-3 items-start"><h2>الأجهزة والجلسات</h2><LinkBtn to="/devices" icon="device">اعرض الأجهزة</LinkBtn></section><section className="card flex flex-col gap-3 items-start"><h2>الحساب</h2><p className="dim">لتغيير كلمة المرور: اخرج، ثم اختر «نسيت كلمة المرور؟» واستخدم رمز الاستعادة.</p><Fail e={a.error} /><Btn busy={a.busy} onClick={() => a.run(async () => { await api('POST', '/logout'); dispatchEvent(new Event('picky:out')) })}>اخرج من هذا الجهاز</Btn></section></Page>
}
