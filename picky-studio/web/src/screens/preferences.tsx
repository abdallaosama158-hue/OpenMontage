import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, count, refresh, useB } from '../lib'
import { Btn, Empty, Fail, Note, Page, Sk, useAct, useSay } from '../ui'
export function Preferences() {
  const { b } = useParams(), q = useB(b, '/preferences'), a = useAct(), say = useSay(), [all, setAll] = useState(false), n = (c: number) => count(c, 'منشور واحد', 'منشورين', 'منشورات', 'منشوراً')
  const row = (r: any) => <div key={r.id} className="py-3 flex items-center justify-between gap-3"><div><b className="font-medium">{r.rule_text}</b><div className="dim">{`من ${n(r.source_count)}`} · يظهر في {r.applies_to}</div></div><Btn v={3} onClick={() => a.run(async () => { await api('DELETE', `/brands/${b}/preferences/${r.id}`); await refresh(b!) })}>احذف</Btn></div>
  return <Page title="ملف التفضيلات" sub="كل ما استنتجه التطبيق عن هذا البراند من أفعالك. يغيّر ترتيب الاقتراحات فقط، ولا يغيّر الهوية."><Fail e={q.error ?? a.error} />{!q.data ? q.isPending && <Sk n={3} h={64} /> : <>{q.data.cold && <Note>لم نتعلّم شيئاً بعد: أُنهي {q.data.finished} من 3 منشورات مطلوبة قبل أول قاعدة.</Note>}{q.data.rules.length ? <div className="card rows !py-0">{q.data.rules.map(row)}</div> : !q.data.cold && <Empty>لا قواعد. القاعدة تحتاج 3 إشارات متسقة على الأقل.</Empty>}
    {q.data.notes.length > 0 && <section className="flex flex-col gap-2"><h2>ملاحظات لم تصبح قواعد</h2><p className="dim">لا تؤثر في أي اقتراح، وتُحذف تلقائياً بعد 30 يوماً.</p><div className="card rows !py-0">{q.data.notes.map(row)}</div></section>}
    {q.data.rules.length + q.data.notes.length > 0 && (all ? <Note action={<Btn busy={a.busy} onClick={() => a.run(async () => { await api('DELETE', `/brands/${b}/preferences`); await refresh(b!); setAll(false); say('عادت الاقتراحات إلى الافتراضي.') })}>احذف كل ما تعلّمه</Btn>}>ستُحذف {q.data.rules.length} قواعد و{q.data.notes.length} ملاحظات نهائياً، وتعود الاقتراحات إلى الافتراضي.</Note> : <Btn className="self-start" onClick={() => setAll(true)}>احذف كل ما تعلّمه التطبيق</Btn>)}</>}</Page>
}
