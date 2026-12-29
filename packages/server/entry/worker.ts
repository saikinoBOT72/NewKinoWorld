// 1人用の入口。ブラウザの裏側 (Web Worker) でサーバーを動かす。
import island from '#content/island.json' with { type: 'json' }
import { Boxes } from '#shared/boxes.ts'
import { readLand } from '#shared/land.ts'
import type { Link } from '#shared/link.ts'
import { addBots } from '#server/bots.ts'
import { runLoop } from '#server/loop.ts'
import { World } from '#server/world.ts'

const link: Link = {
  send: data => postMessage(data),
  close: () => { postMessage(null); close() },
  onData() {},
  onClose() {},
}
const ready = start()
addEventListener('message', async (e: MessageEvent<Uint8Array>) => { await ready; link.onData(e.data) })

async function start() {
  const file = await fetch(new URL('../../../assets/island.bin', import.meta.url))
  const land = readLand(new Uint8Array(await new Response(file.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()))
  const spawn = island.start.spawns[0] as [number, number], world = new World({ height: land.height, boxes: new Boxes() }, spawn)
  const clock = { now: () => performance.now(), later: (run: () => void, wait: number) => { setTimeout(run, wait) } }
  world.join(link)
  addBots(world, clock, spawn)
  runLoop(() => world.step(), clock)
}
// 読めなければ、つながらなかったことにする
ready.catch(link.close)
