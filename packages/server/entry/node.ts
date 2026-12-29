// みんなで遊ぶ入口。Node.js で世界を動かし、画面のファイル (out/client) も配る。
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, sep } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { WebSocketServer } from 'ws'
import island from '#content/island.json' with { type: 'json' }
import { Boxes } from '#shared/boxes.ts'
import { readLand } from '#shared/land.ts'
import { isFresh, type Link } from '#shared/link.ts'
import { runLoop } from '#server/loop.ts'
import { World } from '#server/world.ts'

const ROOT = join(import.meta.dirname, '../../../out/client')
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm', '.woff2': 'font/woff2' }
const CROWDED = 64 * 1024      // 送り残しがこれより多い相手には、最新だけでよい物を送らない

const land = readLand(gunzipSync(await readFile(join(import.meta.dirname, '../../../assets/island.bin'))))
const world = new World({ height: land.height, boxes: new Boxes() }, island.start.spawns[0] as [number, number])

const http = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)
    if (path === '/online') return void res.writeHead(200, { 'cache-control': 'no-store' }).end('yes')      // 「みんなで」を出してよい印 (menu.ts)
    const file = join(ROOT, path === '/' ? 'index.html' : path)
    if (!file.startsWith(ROOT + sep)) throw new Error('outside')
    const body = await readFile(file)
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body)
  } catch { res.writeHead(404).end() }
})

new WebSocketServer({ server: http, path: '/ws', maxPayload: 1024, perMessageDeflate: false }).on('connection', socket => {
  const link: Link = {
    send(data) { if (socket.readyState === socket.OPEN && !(isFresh(data) && socket.bufferedAmount > CROWDED)) socket.send(data) },
    close: () => socket.close(),
    onData() {},
    onClose() {},
  }
  socket.on('message', (data, binary) => binary ? link.onData(data as Buffer) : socket.close())
  socket.on('close', () => link.onClose())
  socket.on('error', () => socket.terminate())
  world.join(link)
})

http.listen(Number(process.env.PORT ?? 8787), () => console.log(`○ http://localhost:${(http.address() as AddressInfo).port}/`))
runLoop(() => world.step(), { now: () => performance.now(), later: (run, wait) => { setTimeout(run, wait) } })
