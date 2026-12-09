// Opens the saved copy at once (also with no internet). The page itself checks for a newer version and replaces the copy.
const C = 'parian-job-app';
const CORE = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(C).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.endsWith('/version.json') || u.searchParams.has('fresh')) return;   // always from the internet
  const key = r.mode === 'navigate' ? './' : r;
  if (/\/(refs|img|assets|sounds)\//.test(u.pathname)) {   // pictures and sounds (separate files, names with ?v=<hash>): from the internet the first time, then from the saved copy (also offline)
    e.respondWith(caches.open(C).then(c => c.match(r).then(m => m || fetch(r).then(res => { if (res.ok) c.put(r, res.clone()); return res; }))));
    return;
  }
  e.respondWith(caches.open(C).then(c => c.match(key)).then(m => m || fetch(r)));
});
