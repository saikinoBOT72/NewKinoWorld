// 1人用の入口。ブラウザの裏側 (Web Worker) でサーバーを動かす。
import island from '#content/island.json' with { type: 'json' }
import { readLand } from '#shared/land.ts'
import type { Link } from '#shared/link.ts'
import { placeOf } from '#shared/wild.ts'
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
  const spawn = island.start.spawns[0] as [number, number], world = new World(placeOf(land), spawn)
  const clock = { now: () => performance.now(), later: (run: () => void, wait: number) => { setTimeout(run, wait) } }
  addBots(world, clock, spawn)
  await new Promise<void>(done => clock.later(done, 0))      // 相手が先に入る。順番で目覚める所が決まるので、いつも同じ所になる
  world.join(link)
  runLoop(() => world.step(), clock)
}
// 読めなければ、つながらなかったことにする
ready.catch(link.close)
