import { useState } from 'react'
import { api, qc } from '../lib'
import { Btn, Fail, Text, useAct } from '../ui'
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
export function Gate({ setup }: { setup: boolean }) {
  const [mode, setMode] = useState<'login' | 'recover'>('login'), [name, setName] = useState(''), [pw, setPw] = useState(''), [code, setCode] = useState(''), [rec, setRec] = useState(''), [kept, setKept] = useState(false), a = useAct()
  const enter = () => qc.invalidateQueries({ queryKey: ['state'] })
  const submit = (e: React.FormEvent) => { e.preventDefault(); a.run(async () => { if (!setup) setRec((await api('POST', '/setup', { name, password: pw, tz })).recovery); else if (mode === 'recover') setRec((await api('POST', '/recover', { code, password: pw })).recovery); else { await api('POST', '/login', { password: pw, tz }); await enter() } }) }
  return <main className="min-h-dvh grid place-items-center p-4"><div className="w-full max-w-[400px] flex flex-col gap-6"><img src="/logo.png" alt="بيكي ستوديو" className="sting h-24 self-start object-contain" />
    {rec ? <><h1>احفظ رمز الاستعادة</h1><p>هذا الرمز هو الطريق الوحيد للدخول إن نسيت كلمة المرور. يظهر مرة واحدة فقط.</p><code dir="ltr" className="card font-ui text-[17px] font-semibold break-all select-all text-center">{rec}</code><label className="flex items-center gap-3 min-h-11"><input type="checkbox" className="size-5 accent-ink" checked={kept} onChange={e => setKept(e.target.checked)} />حفظته في مكان آمن</label><Btn v={1} why={kept ? null : 'أكّد أنك حفظت الرمز.'} className="w-full" onClick={enter}>ادخل</Btn></>
      : <form onSubmit={submit} className="flex flex-col gap-4"><div><h1>{!setup ? 'أهلاً بك في بيكي ستوديو' : mode === 'login' ? 'تسجيل الدخول' : 'استعادة الدخول'}</h1><p className="dim">{!setup ? 'حساب واحد لك وحدك، على كل أجهزتك.' : mode === 'login' ? 'حسابك نفسه على كل جهاز.' : 'اكتب رمز الاستعادة وكلمة مرور جديدة. تُنهى كل الجلسات المفتوحة.'}</p></div>
        {!setup && <Text label="اسمك" value={name} on={setName} autoComplete="name" autoFocus hint="يظهر في سجل التغييرات." />}
        {setup && mode === 'recover' && <Text label="رمز الاستعادة" value={code} on={setCode} dir="ltr" autoFocus />}
        <Text label={setup && mode === 'login' ? 'كلمة المرور' : 'كلمة مرور جديدة'} type="password" value={pw} on={setPw} dir="ltr" autoComplete={setup && mode === 'login' ? 'current-password' : 'new-password'} autoFocus={setup && mode === 'login'} hint={setup && mode === 'login' ? undefined : '10 أحرف على الأقل.'} />
        <Fail e={a.error} /><Btn v={1} type="submit" busy={a.busy} className="w-full">{!setup ? 'أنشئ الحساب' : mode === 'login' ? 'ادخل' : 'غيّر كلمة المرور'}</Btn>
        {setup && <Btn v={3} onClick={() => { setMode(mode === 'login' ? 'recover' : 'login'); a.clear() }}>{mode === 'login' ? 'نسيت كلمة المرور؟' : 'رجوع إلى الدخول'}</Btn>}</form>}
  </div></main>
}
