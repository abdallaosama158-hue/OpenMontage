import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PLATFORMS } from '../../../shared/constants'
import { PHONE_APP, useB, when } from '../lib'
import { Btn, Fail, Icon, LinkBtn, Mark, Note, Page, Site, Sk } from '../ui'
import { elementsN, lastBackup } from './brands'
import { PostGrid } from './posts'
export const Thumb = ({ url, className = '' }: { url: string | null; className?: string }) => <div className={`bg-strip border border-line rounded grid place-items-center overflow-hidden ${className}`}>{url ? <img src={url} alt="" loading="lazy" className="w-full h-full object-contain" /> : <span className="dim text-center p-1">بلا تصميم بعد</span>}</div>
export const PostTitle = (p: any): string => p.title || p.headline || 'منشور بلا عنوان'
export function Workspace() {
  const { b } = useParams(), brand = useB(b, ''), w = useB(b, '/workspace', { every: 30_000 }), p = useB<any[]>(b, '/posts', { every: 30_000 }), nav = useNavigate(), [t, set] = useState(''), up = w.data?.upcoming ?? [], posts = p.data ?? []
  // Only what blocks a post belongs here. Documentation reminders wait behind the bell.
  const att = (w.data?.attention ?? []).filter((x: any) => /^(studio|publish|extract)/.test(x.to)), old = PHONE_APP && posts.length > 2 && !(Date.now() - Date.parse(lastBackup() ?? '') < 14 * 864e5)
  useEffect(() => { try { localStorage.setItem('picky:brand', b!) } catch { /* private mode */ } }, [b])
  return <Page title={brand.data?.name ?? 'الرئيسية'} mark={brand.data && <Mark b={brand.data} s={48} />}><div className="flex flex-col gap-8 stagger">
    <form className="hero flex flex-col gap-4" onSubmit={e => { e.preventDefault(); nav(`studio/new${t.trim() ? `?t=${encodeURIComponent(t.trim())}` : ''}`) }}><h2>ماذا ستنشر اليوم؟</h2><div className="flex flex-col sm:flex-row gap-2"><input className="field" value={t} onChange={e => set(e.target.value)} maxLength={120} placeholder="قهوة الصباح" aria-label="عمّ المنشور؟" /><Btn v={2} type="submit" className="!bg-paper !text-night !border-paper">ابدأ المنشور</Btn></div></form>
    <Fail e={w.error ?? p.error} retry={() => { w.refetch(); p.refetch() }} />
    {att.length > 0 && <section className="flex flex-col gap-2"><h2>يحتاج انتباهك</h2><div className="card rows !py-0">{att.slice(0, 3).map((x: any, i: number) => <div key={i} className="py-3 flex flex-wrap items-center justify-between gap-3"><div className="flex-1 min-w-[180px]"><b className="font-medium">{x.text}</b><div className="dim">{x.why}</div></div><LinkBtn to={x.to}>{x.action}</LinkBtn></div>)}</div></section>}
    {old && <Note action={<LinkBtn to="/settings">احفظ نسخة</LinkBtn>}>عملك محفوظ على هذا التلفون وحده. احفظ نسخة احتياطية.</Note>}
    {up.length > 0 && <section className="flex flex-col gap-2"><h2>المواعيد القادمة</h2><div className="card rows !py-0">{up.map((u: any) => <Link key={u.id} to={`studio/${u.post_id}/5`} className="py-3 flex gap-3 items-center tap"><Thumb url={u.preview_url} className="size-12 flex-none" /><div className="flex-1"><b className="font-medium">{u.title || 'منشور'}</b><div className="dim flex items-center gap-1.5"><Site n={u.platform} s={14} />{PLATFORMS[u.platform as 'x'].name} · {when(u.local)}</div></div><Icon n="fwd" /></Link>)}</div></section>}
    <section className="flex flex-col gap-3"><h2>منشوراتك</h2>{p.isPending ? <Sk n={4} h={220} grid="grid grid-cols-2 md:grid-cols-4 gap-3" /> : posts.length ? <PostGrid b={b!} posts={posts} /> : <p className="dim">لا منشور بعد. اكتب فكرتك في الأعلى، ونجهّز لك التصميم.</p>}</section></div>
  </Page>
}
export function Hub() {
  const { b } = useParams(), w = useB(b, '/workspace'), brand = useB(b, ''), c = w.data?.counts, undoc = c?.undocumented
  const group = (t: string, l: [string, string, string, string][]) => <section className="flex flex-col gap-2"><h2>{t}</h2><div className="card rows !py-0 !px-0">{l.map(x => <Link key={x[0]} to={x[0].startsWith('/') ? x[0] : `/b/${b}/${x[0]}`} className="min-h-16 px-4 flex items-center gap-4 tap hover:bg-strip"><Icon n={x[1]} s={22} /><span className="flex-1 py-2"><b className="font-medium">{x[2]}</b><span className="dim block">{x[3]}</span></span><Icon n="fwd" s={16} /></Link>)}</div></section>
  return <Page title="البراند" mark={brand.data && <Mark b={brand.data} s={48} />} sub={brand.data && <bdi>{brand.data.name}</bdi>}><div className="grid gap-8 lg:grid-cols-2 items-start stagger">
    {group('شكل البراند', [['identity', 'drop', 'الألوان واللوجو والخط', w.data ? (w.data.version ? 'معتمدة، وكل تصميم يلتزم بها' : 'أضفها لتبدأ التصميم') : '…'], ['styles', 'styles', 'الأشكال', c ? `${c.styles} مسموحة من 26 شكلاً` : '…'], ['library', 'library', 'العناصر', c ? `${elementsN(c.elements)}${undoc ? `، ${undoc} بلا وصف` : ''}` : '…'], ['references', 'refs', 'صور الإلهام', 'صور تعجبك لتقارن بها']])}
    <div className="flex flex-col gap-8">{group('المتابعة', [['insights', 'insights', 'النتائج', 'هل حقّق كل منشور غرضه؟'], ['preferences', 'heart', 'ما تعلّمه التطبيق', 'اختياراتك المتكررة'], ...(PHONE_APP ? [] : [['publish/accounts', 'publish', 'الحسابات المربوطة', 'للنشر المباشر'] as [string, string, string, string]])])}
      {group('التطبيق', [['/brands', 'grid', 'كل البراندات', 'بدّل البراند أو أضف غيره'], ['/settings', 'user', 'الإعدادات والنسخ الاحتياطي', 'احفظ عملك واسترجعه']])}</div></div></Page>
}
