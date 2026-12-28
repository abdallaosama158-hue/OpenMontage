import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { Component, type ReactNode, StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useNavigationType, useLocation } from 'react-router-dom'
import './index.css'
import { initLook, useLook } from './tr/lang'
import { api, PHONE_APP, qc, setSend } from './lib'
import { Btn, Fail, Sk, ToastHost } from './ui'
import { Shell } from './shell'
import { Gate } from './screens/account'
import { Brands, Devices, Landing, NewBrand, Settings } from './screens/brands'
import { Extract } from './screens/extract'
import { Hub, Workspace } from './screens/workspace'
import { Library } from './screens/library'
import { Identity } from './screens/identity'
import { References } from './screens/references'
import { Styles, StyleDetail } from './screens/styles'
import { StyleEditor } from './screens/styleEditor'
import { NewPost } from './screens/posts'
import { Studio } from './screens/studio'
import { Accounts, Publish } from './screens/publish'
import { Insights } from './screens/insights'
import { Preferences } from './screens/preferences'

class Catch extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  render() { return this.state.bad ? <div className="p-6 flex flex-col gap-4 items-start"><h1>توقفت هذه الشاشة</h1><p>عملك المحفوظ على الجهاز لم يُمس. أعد فتح الشاشة لتكمل.</p><Btn v={1} onClick={() => location.reload()}>أعد الفتح</Btn></div> : this.props.children }
}
function Root() {
  const s = useQuery<{ setup: boolean; user: string | null }>({ queryKey: ['state'], queryFn: () => api('GET', '/state'), staleTime: 60_000 }), loc = useLocation(), nav = useNavigationType()
  useEffect(() => { const out = () => { qc.setQueryData(['state'], (o: any) => (o ? { ...o, user: null } : o)); qc.removeQueries({ predicate: q => q.queryKey[0] !== 'state' }) }; addEventListener('picky:out', out); return () => removeEventListener('picky:out', out) }, [])
  useEffect(() => { if (nav !== 'POP') scrollTo(0, 0) }, [loc.pathname])
  if (s.isPending) return <div className="p-6 max-w-[1120px] mx-auto"><Sk n={3} /></div>
  if (!s.data) return <div className="p-6"><Fail e={s.error} retry={() => s.refetch()} /></div>
  if (!s.data.user) return <Gate setup={s.data.setup} />
  return <Shell user={s.data.user}><Catch key={loc.pathname.split('/').slice(0, 4).join('/')}><Outlet /></Catch></Shell>
}
const Splash = ({ bad }: { bad?: boolean }) => <main className="min-h-dvh grid place-items-center p-6 text-center"><div className="flex flex-col items-center gap-6"><img src="/logo.png" alt="بيكي ستوديو" className={`logo h-32 object-contain ${bad ? '' : 'sting'}`} />{bad ? <><p className="max-w-[36ch]">لم يفتح الاستوديو. عملك محفوظ على التلفون. أغلق التطبيق وافتحه من جديد، وتأكد أن مساحة التلفون غير ممتلئة.</p><Btn v={1} onClick={() => location.reload()}>أعد المحاولة</Btn></> : <><span className="loading" aria-hidden /><p className="dim" role="status">نجهّز الاستوديو…</p></>}</div></main>
const router = createBrowserRouter([{ element: <Root />, children: [
  { path: '/', element: <Landing /> }, { path: '/brands', element: <Brands /> }, { path: '/new', element: <NewBrand /> }, { path: '/devices', element: <Devices /> }, { path: '/settings', element: <Settings /> },
  { path: '/b/:b', children: [
    { index: true, element: <Workspace /> }, { path: 'extract', element: <Extract /> }, { path: 'brand', element: <Hub /> },
    { path: 'library', element: <Library /> }, { path: 'library/:id', element: <Library /> }, { path: 'identity', element: <Identity /> }, { path: 'references', element: <References /> },
    { path: 'styles', element: <Styles /> }, { path: 'styles/new', element: <StyleEditor /> }, { path: 'styles/:id', element: <StyleDetail /> }, { path: 'styles/:id/edit', element: <StyleEditor /> },
    { path: 'studio', element: <Navigate to=".." relative="path" replace /> }, { path: 'studio/new', element: <NewPost /> }, { path: 'studio/:post', element: <Studio /> }, { path: 'studio/:post/:step', element: <Studio /> },
    { path: 'publish', element: <Publish /> }, { path: 'publish/accounts', element: <Accounts /> }, { path: 'insights', element: <Insights /> }, { path: 'preferences', element: <Preferences /> },
  ] }, { path: '*', element: <Navigate to="/" replace /> },
] }])
const root = createRoot(document.getElementById('root')!)
/** A new language redraws everything; the page and the work on it stay where they are. */
const App = () => { const l = useLook().slice(0, 2); return <QueryClientProvider client={qc}><ToastHost key={l}><RouterProvider router={router} /></ToastHost></QueryClientProvider> }
const show = () => root.render(<StrictMode><App /></StrictMode>)
await initLook()
if (import.meta.env.VITE_PHONE) {
  // The back button closes an open sheet first, then goes back a screen.
  ;(window as any).pickyGo = (to: string) => void router.navigate(to)
  ;(window as any).pickyBack = () => { const d = [...document.querySelectorAll('dialog[open]')].pop(); if (d) d.dispatchEvent(new Event('cancel', { cancelable: true })); return !!d }
  root.render(<Splash />)
  import('../../phone/local').then(m => m.start()).then(p => { setSend(p.fetch); show() }).catch(e => { console.error('boot', e); root.render(<Splash bad />) })
} else {
  show()
  if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').then(r => r.addEventListener('updatefound', () => { if (navigator.serviceWorker.controller) dispatchEvent(new Event('picky:update')) })).catch(() => {}))
}
