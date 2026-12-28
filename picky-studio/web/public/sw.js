// Caches the shell only. Data always comes from the server; a new version waits until every tab is closed.
const C = 'picky-shell-1'
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(['/', '/logo.png', '/icon-192.png']))))
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.startsWith('/public/')) return
  const put = r => { if (r.ok) { const c = r.clone(); caches.open(C).then(x => x.put(e.request.mode === 'navigate' ? '/' : e.request, c)) } return r }
  if (e.request.mode === 'navigate') return e.respondWith(fetch(e.request).then(put).catch(() => caches.match('/')))
  if (/^\/(assets|fonts)\/|\.png$/.test(u.pathname)) e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(put)))
})
