// 1人用の入口。ブラウザの裏側 (Web Worker) でサーバーを動かす。画面から、操作のほかに 'save' (今すぐ保存) と 'bye' (保存して終わる) が届く。
import { allow } from '#cheat/server.ts'
import island from '#content/island.json' with { type: 'json' }
import { readLand } from '#shared/land.ts'
import type { Link } from '#shared/link.ts'
import { REFUSE, packRefuse } from '#shared/protocol.ts'
import { placeOf } from '#shared/wild.ts'
import { addBots } from '#server/bots.ts'
import { Keeper, Newer } from '#server/keep.ts'
import { runLoop } from '#server/loop.ts'
import { World } from '#server/world.ts'
import { Taken, indexedShelf } from './indexed.ts'

const EVERY = 5      // 保存の間かく (秒)。タブは急に消えるので、短くする

const link: Link = {
  send: data => postMessage(data),
  close: () => { postMessage(null); close() },
  onData() {},
  onClose() {},
}
const ready = start()
addEventListener('message', async (e: MessageEvent<Uint8Array | 'save' | 'bye'>) => {
  const keeper = await ready
  if (typeof e.data !== 'string') return link.onData(e.data)
  await keeper?.save().catch(failed)
  if (e.data === 'bye') link.close(); else postMessage('saved')
})

async function start(): Promise<Keeper | null> {
  const file = await fetch(new URL('../../../assets/island.bin', import.meta.url))
  const land = readLand(new Uint8Array(await new Response(file.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()))
  const spawn = island.start.spawns[0] as [number, number], place = placeOf(land), world = new World(place, spawn)
  const clock = { now: () => performance.now(), later: (run: () => void, wait: number) => { setTimeout(run, wait) } }
  const shelf = await indexedShelf().catch(() => null)      // 置けないブラウザ (秘密の窓など) では、残さずに遊ぶ
  const keeper = shelf && await Keeper.open(world, shelf)
  addBots(world, clock, spawn)
  await new Promise<void>(done => clock.later(done, 0))      // 相手が先に入る。順番で目覚める所が決まるので、いつも同じ所になる
  world.join(link)
  allow(link, world, place)      // チート
  runLoop(() => world.step(), clock)
  keeper?.every(EVERY, clock, failed)
  return keeper
}
// 別のタブに替わったら、こちらは終わる。ほかは、次の保存でやり直す
function failed(e: unknown) { if (e instanceof Taken) { link.send(packRefuse(REFUSE.taken)); link.close() } }
// 読めなければ、つながらなかったことにする。前の保存には触らない
ready.catch(e => { if (e instanceof Newer) link.send(packRefuse(REFUSE.version)); link.close() })
