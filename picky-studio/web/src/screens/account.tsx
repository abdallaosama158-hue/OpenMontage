import { useState } from 'react'
import { api, PHONE_APP, qc } from '../lib'
import { Btn, Fail, Pick, Text, useAct, useSay } from '../ui'
import { LangChips, restore } from './brands'
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
/** On the phone there is no account to make: the phone's own lock protects it. A name is enough. */
function Hello() {
  const [name, setName] = useState(''), a = useAct(), say = useSay(), begin = (picky: boolean) => api('POST', '/setup', { name: name.trim() || 'أنا', password: crypto.randomUUID(), tz, picky }), enter = () => qc.invalidateQueries({ queryKey: ['state'] })
  return <main className="min-h-dvh grid place-items-center p-6"><form className="w-full max-w-[400px] flex flex-col gap-6 stagger" onSubmit={e => { e.preventDefault(); a.run(async () => { await begin(true); await enter() }) }}><img src="/logo.png" alt="بيكي ستوديو" className="logo sting h-28 self-start object-contain" /><div><h1>أهلاً بك في بيكي ستوديو</h1><p className="dim">صمّم منشورك في أربع خطوات. كل شيء يعمل على تلفونك، بلا إنترنت وبلا اشتراك.</p></div><Text label="اسمك" opt value={name} on={setName} autoComplete="name" /><Fail e={a.error} /><Btn v={1} type="submit" busy={a.busy} className="w-full">ابدأ</Btn><Pick accept=".zip,application/zip" v={3} disabled={a.busy} on={f => a.run(async () => { await begin(false); try { const r = await restore(f[0]); say(`عادت البراندات: ${r.brands.join('، ')}.`) } catch (e: any) { say(e.message) } await enter() })}>عندي نسخة احتياطية</Pick><LangChips /></form></main>
}
export function Gate(p: { setup: boolean }) { return PHONE_APP ? <Hello /> : <Door {...p} /> }
function Door({ setup }: { setup: boolean }) {
  const [mode, setMode] = useState<'login' | 'recover'>('login'), [name, setName] = useState(''), [pw, setPw] = useState(''), [code, setCode] = useState(''), [rec, setRec] = useState(''), [kept, setKept] = useState(false), a = useAct()
  const enter = () => qc.invalidateQueries({ queryKey: ['state'] })
  const submit = (e: React.FormEvent) => { e.preventDefault(); a.run(async () => { if (!setup) setRec((await api('POST', '/setup', { name, password: pw, tz })).recovery); else if (mode === 'recover') setRec((await api('POST', '/recover', { code, password: pw })).recovery); else { await api('POST', '/login', { password: pw, tz }); await enter() } }) }
  return <main className="min-h-dvh grid place-items-center p-4"><div className="w-full max-w-[400px] flex flex-col gap-6"><img src="/logo.png" alt="بيكي ستوديو" className="logo sting h-24 self-start object-contain" />
    {rec ? <><h1>احفظ رمز الاستعادة</h1><p>هذا الرمز هو الطريق الوحيد للدخول إن نسيت كلمة المرور. يظهر مرة واحدة فقط.</p><code dir="ltr" className="card font-ui text-[17px] font-semibold break-all select-all text-center">{rec}</code><label className="flex items-center gap-3 min-h-11"><input type="checkbox" className="size-5 accent-ink" checked={kept} onChange={e => setKept(e.target.checked)} />حفظته في مكان آمن</label><Btn v={1} why={kept ? null : 'أكّد أنك حفظت الرمز.'} className="w-full" onClick={enter}>ادخل</Btn></>
      : <form onSubmit={submit} className="flex flex-col gap-4"><div><h1>{!setup ? 'أهلاً بك في بيكي ستوديو' : mode === 'login' ? 'تسجيل الدخول' : 'استعادة الدخول'}</h1><p className="dim">{!setup ? 'حساب واحد لك وحدك، على كل أجهزتك.' : mode === 'login' ? 'حسابك نفسه على كل جهاز.' : 'اكتب رمز الاستعادة وكلمة مرور جديدة. تُنهى كل الجلسات المفتوحة.'}</p></div>
        {!setup && <Text label="اسمك" value={name} on={setName} autoComplete="name" autoFocus hint="يظهر في سجل التغييرات." />}
        {setup && mode === 'recover' && <Text label="رمز الاستعادة" value={code} on={setCode} dir="ltr" autoFocus />}
        <Text label={setup && mode === 'login' ? 'كلمة المرور' : 'كلمة مرور جديدة'} type="password" value={pw} on={setPw} dir="ltr" autoComplete={setup && mode === 'login' ? 'current-password' : 'new-password'} autoFocus={setup && mode === 'login'} hint={setup && mode === 'login' ? undefined : '10 أحرف على الأقل.'} />
        <Fail e={a.error} /><Btn v={1} type="submit" busy={a.busy} className="w-full">{!setup ? 'أنشئ الحساب' : mode === 'login' ? 'ادخل' : 'غيّر كلمة المرور'}</Btn>
        {setup && <Btn v={3} onClick={() => { setMode(mode === 'login' ? 'recover' : 'login'); a.clear() }}>{mode === 'login' ? 'نسيت كلمة المرور؟' : 'رجوع إلى الدخول'}</Btn>}</form>}
  </div></main>
}
