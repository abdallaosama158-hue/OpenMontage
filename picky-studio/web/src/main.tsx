import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { Component, type ReactNode, StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useNavigationType, useLocation } from 'react-router-dom'
import './index.css'
import { api, qc } from './lib'
import { Btn, Fail, Sk, ToastHost } from './ui'
import { Shell } from './shell'
import { Gate } from './screens/account'
import { Brands, Devices, NewBrand, Settings } from './screens/brands'
import { Extract } from './screens/extract'
import { More, Workspace } from './screens/workspace'
import { Library } from './screens/library'
import { Identity } from './screens/identity'
import { References } from './screens/references'
import { Styles, StyleDetail } from './screens/styles'
import { StyleEditor } from './screens/styleEditor'
import { NewPost, Posts } from './screens/posts'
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
const router = createBrowserRouter([{ element: <Root />, children: [
  { path: '/', element: <Brands /> }, { path: '/new', element: <NewBrand /> }, { path: '/devices', element: <Devices /> }, { path: '/settings', element: <Settings /> },
  { path: '/b/:b', children: [
    { index: true, element: <Workspace /> }, { path: 'extract', element: <Extract /> }, { path: 'more', element: <More /> },
    { path: 'library', element: <Library /> }, { path: 'library/:id', element: <Library /> }, { path: 'identity', element: <Identity /> }, { path: 'references', element: <References /> },
    { path: 'styles', element: <Styles /> }, { path: 'styles/new', element: <StyleEditor /> }, { path: 'styles/:id', element: <StyleDetail /> }, { path: 'styles/:id/edit', element: <StyleEditor /> },
    { path: 'studio', element: <Posts /> }, { path: 'studio/new', element: <NewPost /> }, { path: 'studio/:post', element: <Studio /> }, { path: 'studio/:post/:step', element: <Studio /> },
    { path: 'publish', element: <Publish /> }, { path: 'publish/accounts', element: <Accounts /> }, { path: 'insights', element: <Insights /> }, { path: 'preferences', element: <Preferences /> },
  ] }, { path: '*', element: <Navigate to="/" replace /> },
] }])
createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={qc}><ToastHost><RouterProvider router={router} /></ToastHost></QueryClientProvider></StrictMode>)
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').then(r => r.addEventListener('updatefound', () => { if (navigator.serviceWorker.controller) dispatchEvent(new Event('picky:update')) })).catch(() => {}))
