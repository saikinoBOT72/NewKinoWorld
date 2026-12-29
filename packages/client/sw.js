// 端末に残す係 (Service Worker)。組み立てのとき、vite.config.ts が FILES に全部のファイル名を入れる。
const FILES = [], STORE = 'files'
const PAGE = new URL('./', location).href, ALL = new Set(FILES.map(f => new URL(f, location).href))

// 変わった物だけ取り直す。名前に中身の印が付いているので、同じ名前なら同じ中身
addEventListener('install', e => e.waitUntil((async () => {
  const store = await caches.open(STORE), have = new Set((await store.keys()).map(r => r.url))
  await store.addAll([...ALL].filter(u => !u.includes('/assets/') || !have.has(u)))
  // ページと中身の版がそろったときだけ、入れ替える。そろわなければ、次に調べたときにやり直す
  const page = await fetch(PAGE, { cache: 'reload' }), text = await page.clone().text()
  if (!page.ok || (text.match(/assets\/[^"']+/g) ?? []).some(f => !FILES.includes(f))) throw new Error('版がそろっていない')
  await store.put(PAGE, page)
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
  // いつも残した物で開く。新しい版が入ったら、app.ts が読み直す
  if (url === PAGE || ALL.has(url)) e.respondWith(caches.match(url).then(r => r ?? fetch(e.request)))
})
