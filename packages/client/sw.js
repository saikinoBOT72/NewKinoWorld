// 端末に残す係 (Service Worker)。組み立てのとき、vite.config.ts が FILES に全部のファイル名を入れる。
const FILES = [], STORE = 'files'
const PAGE = new URL('./', location).href, ALL = new Set(FILES.map(f => new URL(f, location).href)), SLOW = 3000      // これより遅ければ、残した物で開く (ミリ秒)

// 変わった物だけ取り直す。名前に中身の印が付いているので、同じ名前なら同じ中身
addEventListener('install', e => e.waitUntil((async () => {
  const store = await caches.open(STORE), have = new Set((await store.keys()).map(r => r.url))
  await store.addAll([...ALL].filter(u => !u.includes('/assets/') || !have.has(u)))
  await store.add(new Request(PAGE, { cache: 'reload' }))
  await skipWaiting()
})()))

addEventListener('activate', e => e.waitUntil((async () => {
  const store = await caches.open(STORE)
  for (const r of await store.keys()) if (r.url !== PAGE && !ALL.has(r.url)) await store.delete(r)
  await clients.claim()
})()))

addEventListener('fetch', e => {
  const url = e.request.url.split(/[?#]/)[0]
  if (e.request.method !== 'GET') return
  if (url === PAGE) e.respondWith(page(e.request))
  else if (ALL.has(url)) e.respondWith(caches.match(url).then(r => r ?? fetch(e.request)))
})

// ページは新しい物が先。つながらないか遅ければ、残した物
async function page(request) {
  const old = await caches.match(PAGE)
  if (!old) return fetch(request)
  return Promise.race([fetch(request).then(r => r.ok ? r : old, () => old), new Promise(done => setTimeout(done, SLOW, old))])
}
