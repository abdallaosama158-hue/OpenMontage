import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { design, restack } from '../../../shared/checks'
import { contentOf, missingFor } from '../../../shared/compose'
import { GOALS, PLATFORMS, RATIOS, TEMPLATES } from '../../../shared/constants'
import { layoutText } from '../../../shared/render'
import { suggestions } from '../../../shared/suggest'
import type { PhotoRef, Ratio, Style, Template } from '../../../shared/types'
import { type D, type Draft, useDraft } from '../draft'
import { lang, tr } from '../tr/lang'
import { ago, analyzePhoto, api, docUrls, env, type Kit, loadImg, mod, place, useB, useKit, usePhone, useReady } from '../lib'
import { Btn, Chips, DesignCanvas, Empty, Extra, Fail, IconBtn, LinkBtn, Note, Pick, ResumeUploads, Sheet, Sk, Text, useAct, useSay, useUpload } from '../ui'
import { GoalForm, lacks } from './posts'
import { StyleThumb } from './thumb'
import { Editor } from './editor'
import { Final, Published } from './final'

/** Four steps for the user. The free editor (4) is a side door from the third, not a stop on the way. */
const STEPS: [number, string][] = [[1, 'الفكرة'], [2, 'الصورة'], [3, 'الشكل'], [5, 'النشر']]
const nameOf = (n: number) => STEPS.find(x => x[0] === n)?.[1] ?? 'الشكل'
export interface Rules { cold: boolean; rules: { kind: string; context: string; value: string; rule_text: string }[] }
export const wordsOf = (r?: Rules) => { const x = r?.rules.find(r => r.kind === 'words'); return x ? (x.value.split('-').map(Number) as [number, number]) : null }
const photoOf = (d: Draft): PhotoRef | null => (d.no_photo ? null : d.photos[d.photo] ?? null)
const read = (p?: PhotoRef | null) => !!p && (p.analysis.confidence >= 0.6 || !!p.analysis.confirmed)
export const words = (d: Draft, r?: Rules) => { const c = contentOf(d.canvas); return c.headline || c.sub || c.cta || d.canvas ? c : suggestions(d.goal, d.title || (lang() === 'en' ? 'Our latest' : ''), d.tone, wordsOf(r))[0] }
/** Re-lay the same words and photo under a style, template or size. The brand's rules come from the kit, not from here. */
export const build = (d: Draft, kit: Kit, style: Style, template: Template, ratio: Ratio, r?: Rules) => design({ ratio, style, template, kit, content: words(d, r), photo: photoOf(d), env })

export function Studio() {
  const { b, post } = useParams(); return <StudioFor key={post} b={b!} id={post!} />
}
function StudioFor({ b, id }: { b: string; id: string }) {
  const { step } = useParams(), [sp] = useSearchParams(), nav = useNavigate(), say = useSay(), kit = useKit(b), rules = useB<Rules>(b, '/preferences'), s = useDraft(b, id, say), d = s.d, [saved, setSaved] = useState(false), ready = useReady(kit.data, [...(d?.photos.map(p => p.url) ?? []), ...docUrls(d?.canvas)])
  const ph = d && photoOf(d), max = !d ? 1 : !(d.no_photo || read(ph)) ? 2 : !d.canvas ? 3 : 5, want = Math.min(5, Math.max(1, +(step ?? d?.step ?? 1) || 1)), at = Math.min(want, max)
  const go = async (n: number) => { if (d && d.step !== n) s.update({ step: n }); nav(`/b/${b}/studio/${id}/${n}${sp.size ? `?${sp}` : ''}`); scrollTo(0, 0); if (await s.flush()) void s.preview() }
  const next = () => {
    if (!d || !kit.data) return
    // A changed photo or size re-lays the design instead of leaving a stale one behind.
    if (d.canvas && at < 3) { const p = photoOf(d), c = d.canvas, st = kit.data.styles.find(x => x.id === c.style_id); if (st && (c.ratio !== d.ratio || (p?.url ?? null) !== (c.photo?.url ?? null) || JSON.stringify(p?.analysis) !== JSON.stringify(c.photo?.analysis ?? undefined)) && !(c.template === 'type' && c.ratio === d.ratio)) s.update({ canvas: build(d, kit.data, st, p ? (c.template === 'type' ? st.definition.params.templates.find(t => t !== 'type') ?? 'type' : c.template) : 'type', d.ratio, rules.data) }) }
    void go(at < 3 ? at + 1 : 5)
  }
  useEffect(() => { document.title = `${d?.title || tr('منشور')} — ${tr('بيكي ستوديو')}` }, [d?.title])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (!mod(e)) return; const x = e.key.toLowerCase(); if (x === 's') { e.preventDefault(); void s.flush() } if (at === 4 && x === 'z') { e.preventDefault(); e.shiftKey ? s.redo() : s.undo() } if (e.key === 'Enter' && at < 5 && at < max) { e.preventDefault(); next() } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) })
  if (s.error) return <div className="p-6 flex flex-col gap-4 items-start"><Fail e={s.error} retry={s.load} /><LinkBtn to={`/b/${b}`}>كل المنشورات</LinkBtn></div>
  if (kit.error) return <div className="p-6"><Fail e={kit.error} retry={() => kit.refetch()} /></div>
  if (!d || !s.view || !kit.data) return <div className="p-6 max-w-[1120px] mx-auto"><Sk n={3} h={160} /></div>
  if (['published', 'publishing'].includes(s.view.post.status)) return ready ? <Published b={b} id={id} s={s} kit={kit.data} /> : <div className="p-6"><Sk n={2} h={300} /></div>
  const need = lacks(kit.data); if (need.length) return <div className="p-6"><h1 className="mb-4">أكمل مكتبتك أولاً</h1><Empty action={<LinkBtn v={1} to={`/b/${b}/${need[0][1]}`}>أكملها الآن</LinkBtn>}>الاستوديو يرسم من مكتبة البراند وحدها، وينقصها: {need.map(n => n[0]).join('، ')}. مسودتك محفوظة.</Empty></div>
  if (s.local) return <div className="p-4 md:p-6 max-w-[640px] mx-auto flex flex-col gap-4"><h1>استئناف المسودة</h1><p>على هذا الجهاز نسخة أحدث لم تصل إلى الخادم ({ago(new Date(s.local.at))}). لم نستبدل شيئاً.</p><div className="flex flex-wrap gap-2"><Btn v={1} onClick={() => s.resume(true)}>استأنف المسودة</Btn><Btn onClick={() => s.resume(false)}>ابقَ على نسخة الخادم</Btn></div>{ready && s.local.data.canvas && <DesignCanvas doc={s.local.data.canvas} w={320} className="max-w-[320px] border border-line" label="نسخة الجهاز" />}</div>
  const st = { saved: 'محفوظ', saving: 'جارٍ الحفظ', offline: 'غير محفوظ — لا اتصال', refused: 'غير محفوظ' }[s.status], style = kit.data.styles.find(x => x.id === d.canvas?.style_id), why = at === 1 && d.goal === 'custom' && !d.goal_name?.trim() ? 'اكتب اسم الهدف.' : at === 2 && max < 3 ? (d.photos.length ? 'المس مكان المنتج في الصورة أولاً.' : 'اختر صورة، أو اختر «بلا صورة».') : at === 3 && !d.canvas ? 'اختر شكلاً.' : null
  return <div className={`flex flex-col ${at === 4 ? 'lg:h-[calc(100dvh-56px)]' : ''}`}>
    <div className="border-b border-line px-4 md:px-6 pt-2"><div className="mx-auto w-full max-w-[1120px] flex items-end gap-2"><ol className="flex-1 grid grid-cols-4 gap-1.5 max-w-[560px]" aria-label="خطوات المنشور">{STEPS.map(([n, name]) => { const past = at >= n, here = at === n || (n === 3 && at === 4); return <li key={n}><button disabled={n > max} aria-current={here ? 'step' : undefined} onClick={() => go(n)} className="w-full min-h-11 flex flex-col justify-end gap-1.5 text-[13px] md:text-[14px] text-dim aria-[current]:text-ink aria-[current]:font-bold disabled:text-stone">{name}<span className="block h-1 bg-line overflow-hidden rounded-full"><span className={`block h-full bg-ink bar ${past ? 'full' : ''}`} /></span></button></li> })}</ol><span className="ms-auto flex items-center flex-none pb-0.5"><span role="status" className={s.status === 'saved' ? 'dim text-[12px] hidden sm:block' : 'badge'} title={s.why}>{st}</span><IconBtn n="more" label="النسخ المحفوظة" onClick={() => setSaved(true)} /></span></div></div>
    {(s.status === 'refused' || s.other) && <div className="px-4 md:px-6 pt-3 flex flex-col gap-2">{s.status === 'refused' && <Note action={at === 4 && s.canUndo ? <Btn onClick={s.undo}>تراجع</Btn> : undefined}>{s.why} تعديلك باقٍ على هذا الجهاز.</Note>}{s.other && <Note>هذا المنشور مفتوح على جهاز آخر: <bdi>{s.other.device}</bdi>، آخر نشاط {ago(s.other.last_seen)}.</Note>}</div>}
    <div key={at} className={at === 4 ? 'flex-1 min-h-0' : 'mx-auto w-full max-w-[1120px] p-4 md:p-6 flex flex-col gap-6 screen'}>
      {at === 1 && <><h1>ما فكرة المنشور؟</h1><GoalForm b={b} v={d} set={p => s.update(p as Partial<Draft>)} /></>}
      {at === 2 && <Photo b={b} s={s} d={d} kit={kit.data} />}
      {at === 3 && (ready && !rules.isPending ? <Look b={b} s={s} d={d} kit={kit.data} rules={rules.data} first={sp.get('style')} go={go} /> : <><h1>اختر الشكل</h1><Sk n={2} h={300} grid="grid sm:grid-cols-2 gap-3" /></>)}
      {at === 4 && d.canvas && (ready ? <Editor b={b} s={s} d={d} kit={kit.data} rules={rules.data} go={go} /> : <div className="p-6 grid place-items-center"><div className="w-full max-w-[420px]">{s.view.variant.preview_url ? <img src={s.view.variant.preview_url} alt="" className="w-full" /> : <Sk n={1} h={420} />}</div></div>)}
      {at === 5 && d.canvas && (ready ? <Final b={b} id={id} s={s} d={d} kit={kit.data} rules={rules.data} go={go} /> : <Sk n={2} h={300} />)}</div>
    {at < 5 && <div className={`sticky z-20 bottom-0 bg-bone border-t border-line px-4 md:px-6 py-2 pb-[calc(8px+env(safe-area-inset-bottom))] ${at === 4 ? 'hidden lg:block' : ''}`}><div className="mx-auto w-full max-w-[1120px] flex items-start justify-between gap-3">{at > 1 ? <Btn v={3} onClick={() => go(at - 1)}>رجوع</Btn> : <span />}<Btn v={1} className="flex-1 sm:flex-none sm:min-w-48" why={why} onClick={next}>التالي: {nameOf(at < 3 ? at + 1 : 5)}</Btn></div></div>}
    {saved && <Copies b={b} id={id} s={s} close={() => setSaved(false)} />}
  </div>
}
function Copies({ b, id, s, close }: { b: string; id: string; s: D; close: () => void }) {
  const a = useAct(), say = useSay()
  return <Sheet title="النسخ المحفوظة" onClose={close}>{s.view!.copies.length ? <div className="rows">{s.view!.copies.map(c => <div key={c.id} className="py-3 flex items-center gap-3">{c.preview_url ? <img src={c.preview_url} alt="" className="w-16 border border-line" /> : <span className="w-16 h-20 bg-strip" />}<div className="flex-1"><b className="font-medium" dir="auto">{c.device ?? 'جهاز'}</b><div className="dim">{ago(c.saved_at)}</div></div><Btn busy={a.busy} onClick={() => a.run(async () => { await s.flush(); await api('POST', `/brands/${b}/posts/${id}/copies/${c.id}/restore`); await s.load(); say('أصبحت هذه النسخة هي الحالية، والسابقة محفوظة هنا.'); close() })}>اجعلها الحالية</Btn></div>)}</div> : <p className="dim">لا نسخ أخرى. تظهر هنا نسخة إضافية حين يُعدَّل المنشور على جهازين في الوقت نفسه.</p>}<Fail e={a.error} /></Sheet>
}

/* ---------- Step 2 ---------- */
function Photo({ b, s, d, kit }: { b: string; s: D; d: Draft; kit: Kit }) {
  const up = useUpload(b, 'photo'), [local, setLocal] = useState(''), [err, setErr] = useState(''), phone = usePhone(), say = useSay(), p = d.photos[d.photo], a = p?.analysis, ref = useRef(d); ref.current = s.d!
  const add = async (files: File[]) => { setErr(''); for (const f of files.slice(0, 10 - d.photos.length)) { const u = URL.createObjectURL(f); setLocal(u); const r = await up.send(f); URL.revokeObjectURL(u); setLocal(''); if (!r) return
    try { await loadImg(r.url) } catch (e: any) { return setErr(e.message) }
    const im = env.image(r.url) as HTMLImageElement, n: PhotoRef = { url: r.url, w: r.w, h: r.h, analysis: analyzePhoto(im, kit.colors) }, c = ref.current; s.update({ photos: [...c.photos, n], photo: c.photos.length ? c.photo : 0, no_photo: false }) } }
  const patch = (x: Partial<PhotoRef>) => s.update({ photos: d.photos.map((q, i) => (i === d.photo ? { ...q, ...x } : q)) }), zones = a ? ([['top', 'أعلى'], ['bottom', 'أسفل'], ['right', 'يمين'], ['left', 'يسار']] as const).filter(z => a.space[z[0]] >= 0.08).sort((x, y) => a.space[y[0]] - a.space[x[0]]) : [], pct = (v: number) => `${Math.round(v * 100)}%`
  const has = d.photos.length > 0
  const buttons = <div className="flex flex-wrap gap-2">{phone && <Pick accept="image/*" capture icon="camera" on={add} disabled={up.busy} v={has || d.no_photo ? 2 : 1}>صوّر الآن</Pick>}<Pick accept="image/png,image/jpeg,image/webp" multiple on={add} disabled={up.busy} v={has || phone || d.no_photo ? 2 : 1}>{has ? 'أضف صورة' : 'اختر من الصور'}</Pick><Btn aria-pressed={d.no_photo} icon={d.no_photo ? 'check' : undefined} onClick={() => s.update({ no_photo: !d.no_photo })}>بلا صورة</Btn></div>
  return <><div><h1>اختر صورة</h1><p className="dim">صورة واحدة واضحة تكفي. ويمكنك أن تكمل بالنص وحده.</p></div><ResumeUploads b={b} kind="photo" />{buttons}{up.view}{err && <Note>{err}</Note>}
    {local && <div className="relative max-w-[420px]"><img src={local} alt="مصغّرة قبل الرفع" className="w-full opacity-70 border border-line" /></div>}
    {d.no_photo ? <Note>سنصمّم بالنص وحده. {has ? 'صورك باقية إن غيّرت رأيك.' : ''}</Note> : !p ? !local && <Empty>لا صورة بعد.</Empty> : <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] items-start in"><div className="flex flex-col gap-3">
      {read(p) ? <p>النص لن يغطي ما داخل الدائرة. إن لم تكن على المنتج، فالمس مكانه.</p> : <Note>المس مكان المنتج في الصورة، حتى لا يغطيه النص.</Note>}
      <button type="button" className="relative self-start block border border-line cursor-crosshair" aria-label="حدد مكان المنتج على الصورة" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); if (!e.clientX && !e.clientY) return; patch({ analysis: { ...a!, confirmed: true, focus: { x: +((e.clientX - r.left) / r.width).toFixed(3), y: +((e.clientY - r.top) / r.height).toFixed(3) } } }) }}><img src={p.url} alt="الصورة الأساسية" className="block max-h-[52dvh] max-w-full" />
        <span className={`absolute size-14 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bone outline outline-2 outline-ink focus-dot ${read(p) ? '' : 'pulse'}`} style={{ left: pct(a!.focus.x), top: pct(a!.focus.y) }} /></button>
      {d.photos.length > 1 && <div className="hs">{d.photos.map((x, i) => <button key={x.url} aria-pressed={i === d.photo} aria-label={`اجعل الصورة ${i + 1} أساسية`} onClick={() => s.update({ photo: i })} className="border-2 border-transparent aria-pressed:border-ink"><img src={x.url} alt="" className="h-20" /></button>)}</div>}</div>
      <Extra title="تفاصيل الصورة"><div className="card rows !py-0"><div className="py-2 flex justify-between gap-3"><span className="dim">مكان المنتج</span><span>{place(a!.focus)}</span></div><div className="py-2 flex justify-between gap-3"><span className="dim">الثقة في القراءة</span><span>{a!.confirmed ? 'أكّدتها أنت' : a!.confidence.toFixed(2)}</span></div><div className="py-2 flex justify-between gap-3"><span className="dim">فراغ يصلح للنص</span><span>{zones.length ? zones.map(z => `${pct(a!.space[z[0]])} ${z[1]}`).join('، ') : 'لا فراغ ظاهر'}</span></div><div className="py-2 flex justify-between gap-3"><span className="dim">ألوان قريبة من لوحتك</span><span dir="auto">{a!.near.join('، ') || 'لا شيء'}</span></div></div>
        <Text label="ما في الصورة" opt value={a!.subject} on={v => patch({ analysis: { ...a!, subject: v } })} maxLength={120} placeholder="كوب قهوة" /><label className="flex items-center gap-3 min-h-11"><input type="checkbox" className="size-5 accent-ink" checked={!!p.ready} onChange={e => patch({ ready: e.target.checked })} /><span>المنتج معزول بلا خلفية</span></label><Btn v={3} className="self-start" icon="trash" onClick={() => { const keep = { photos: d.photos, photo: d.photo }; s.update({ photos: d.photos.filter((_, i) => i !== d.photo), photo: 0 }); say('أُزيلت الصورة من المنشور.', () => s.update(keep)) }}>أزل هذه الصورة</Btn></Extra></div>}</>
}

/* ---------- Step 3 ---------- */
function Look({ b, s, d, kit, rules, first, go }: { b: string; s: D; d: Draft; kit: Kit; rules?: Rules; first: string | null; go: (n: number) => void }) {
  const photo = photoOf(d), pref = rules?.rules.filter(r => r.kind === 'style' && r.context === d.goal).map(r => r.value) ?? [], sug = GOALS[d.goal].suggest, rank = (x: Style) => (pref.includes(x.id) ? 0 : sug.includes(x.slug) ? 1 + sug.indexOf(x.slug) : 50)
  const styles = useMemo(() => kit.styles.filter(x => x.allowed && !x.archived).sort((x, y) => rank(x) - rank(y)), [kit]), cur = styles.find(x => x.id === d.canvas?.style_id), [turn, setTurn] = useState(1), content = words(d, rules), notify = useSay()
  // "Edited" means moved by hand: the canvas no longer matches what the layout engine would make of the same words.
  const edited = useMemo(() => { if (!d.canvas || !cur) return false; const f = build(d, kit, cur, d.canvas.template, d.canvas.ratio, rules), key = (x: typeof f) => JSON.stringify([x.bg, x.elements, x.logo, x.texts.map(t => [t.x, t.y, t.w, t.size, t.color, t.weight])]); return key(f) !== key(d.canvas) }, [d.canvas])
  const stop = (x: Style) => missingFor(x, kit)?.message ?? (x.definition.needs_ready_photo && photo && !photo.ready ? 'يحتاج صورة منتج معزول بلا خلفية.' : null)
  const tpls = (x: Style) => { const fav = rules?.rules.find(r => r.kind === 'template' && r.context === d.ratio)?.value, l = x.definition.params.templates.filter(t => (photo ? true : t === 'type')); const r = l.length ? l : (['type'] as Template[]); return photo && photo.analysis.space.top + photo.analysis.space.bottom > 0.3 && !fav ? [...r].sort((p, q) => (p === 'space' ? -1 : q === 'space' ? 1 : 0)) : [...r].sort((p, q) => (p === fav ? -1 : q === fav ? 1 : p === 'type' ? 1 : q === 'type' ? -1 : 0)) }
  const use = (x: Style, t?: Template, ratio: Ratio = d.ratio) => { const l = tpls(x), tt = t ?? (d.canvas && l.includes(d.canvas.template) && (photo ? true : d.canvas.template === 'type') ? d.canvas.template : l[0]); s.update({ canvas: build(d, kit, x, tt, ratio, rules), ratio }) ; if (edited) notify('أُعيد ترتيب ما حرّكته بيدك.', s.undo) }
  const say = (p: Partial<typeof content>, tag = '') => { const c = d.canvas; if (!c || !cur) return; const n = { ...content, ...p }; if (!edited) return s.update({ canvas: design({ ratio: c.ratio, style: cur, template: c.template, kit, content: n, photo: c.template === 'type' ? null : photo, env }) }, tag)
    const k = structuredClone(c), g = env.canvas(8, 8).getContext('2d'); for (const [role, v] of Object.entries(p)) { const t = k.texts.find(x => x.role === role); if (!t) continue; const before = layoutText(g, t).box; t.text = v!; restack(k, g, { id: t.id, before }) } s.update({ canvas: k }, tag) }
  const another = () => { const l = suggestions(d.goal, d.title || (lang() === 'en' ? 'Our latest' : ''), d.tone, wordsOf(rules)); say(l[turn % l.length]); setTurn(turn + 1) }
  useEffect(() => { if (!d.canvas) { const x = styles.find(y => y.id === first && !stop(y)) ?? styles.find(y => !stop(y)); if (x) use(x) } }, [])
  if (!styles.length) return <Empty action={<LinkBtn to={`/b/${b}/styles`} v={1}>اختر الأشكال المسموحة</LinkBtn>}>لا شكل مسموح لهذا البراند.</Empty>
  const c = d.canvas, rej = rules?.rules.filter(r => r.kind === 'reject') ?? [], R = RATIOS[d.ratio], tall = R.h >= R.w
  if (!c || !cur) return <Empty>اختر شكلاً من القائمة.</Empty>
  return <><div><h1>اختر الشكل</h1><p className="dim">كل الأشكال من ألوان براندك وخطه.</p></div>
    <div className="grid gap-6 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] items-start">
      <div className="lg:sticky lg:top-[72px] flex justify-center"><div key={cur.id + c.template + c.ratio} className="swap" style={{ width: tall ? `min(100%, calc(48dvh * ${R.w / R.h}))` : '100%', minWidth: tall ? 210 : undefined }}><DesignCanvas doc={c} w={400} className="border border-line w-full" /></div></div>
      <div className="flex flex-col gap-6 min-w-0">
        <section aria-label="الأشكال" className="flex flex-col gap-2"><h2>{cur.name}</h2><div className="hs -mx-4 px-4 lg:mx-0 lg:px-0 pb-2">{styles.map(x => { const no = stop(x); return <button key={x.id} disabled={!!no} title={no ?? x.definition.good_for} aria-pressed={x === cur} onClick={() => use(x)} className={`text-start border-2 border-line bg-card aria-pressed:border-cobalt disabled:opacity-60 flex flex-col tap ${tall ? 'w-[112px] md:w-[132px]' : 'w-[180px]'}`}><StyleThumb kit={kit} style={x} template={x === cur ? c.template : undefined} ratio={d.ratio} content={content} photo={photo} w={tall ? 132 : 180} /><span className="p-1.5 text-[13px] leading-5"><b className="font-medium block truncate">{x.name}</b>{(no || pref.includes(x.id) || sug.includes(x.slug)) && <span className="text-dim block">{no ?? (pref.includes(x.id) ? 'اختيارك المعتاد' : 'مقترح')}</span>}</span></button> })}</div></section>
        <section className="flex flex-col gap-4"><div className="flex items-center justify-between gap-3"><h2>النص على التصميم</h2><Btn icon="again" onClick={another}>اقتراح آخر</Btn></div><Text label="العنوان" area={2} value={content.headline} on={v => say({ headline: v }, 'q-h')} maxLength={200} /><Text label="سطر ثانٍ" opt area={2} value={content.sub} on={v => say({ sub: v }, 'q-s')} maxLength={400} /><Text label="دعوة لفعل شيء" opt value={content.cta} on={v => say({ cta: v }, 'q-c')} maxLength={60} placeholder="اطلب الآن" /></section>
        {rej.length > 0 && <Note>سبق أن رفضت: {rej.map(r => r.value).join('، ')}.</Note>}
        <Extra><section className="flex flex-col gap-2"><span className="font-medium text-[14px]">ترتيب الصورة والنص</span><div className="grid grid-cols-3 sm:grid-cols-4 gap-2">{(photo ? cur.definition.params.templates : (['type'] as Template[])).map(t => <button key={t} aria-pressed={c.template === t} onClick={() => use(cur, t)} className="text-start border-2 border-line bg-card aria-pressed:border-ink flex flex-col tap"><StyleThumb kit={kit} style={cur} template={t} ratio={d.ratio} content={content} photo={photo} w={130} label={TEMPLATES[t].name} /><span className="p-1.5 text-[13px]">{TEMPLATES[t].name}</span></button>)}</div></section>
          <section className="flex flex-col gap-2"><span className="font-medium text-[14px]">المقاس</span><Chips label="المقاس" value={d.ratio} on={r => use(cur, c.template, r as Ratio)} items={PLATFORMS[d.platform].ratios.map(r => [r, <><bdi>{r}</bdi><span className="font-normal">{RATIOS[r].use}</span></>])} /></section>
          <section className="flex flex-col gap-2 items-start"><span className="font-medium text-[14px]">تعديل يدوي</span><p className="dim">حرّك النص بيدك، وغيّر حجمه ولونه، وأضف عناصر.</p><Btn icon="text" onClick={() => go(4)}>افتح المحرر</Btn></section></Extra></div></div></>
}
