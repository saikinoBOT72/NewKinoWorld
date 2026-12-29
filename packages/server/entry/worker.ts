// 1人用の入口。ブラウザの裏側 (Web Worker) でサーバーを動かす。
import type { Link } from '#shared/link.ts'
import { runLoop } from '#server/loop.ts'
import { World } from '#server/world.ts'

const world = new World()
const link: Link = {
  send: data => postMessage(data),
  close: () => { postMessage(null); close() },
  onData() {},
  onClose() {},
}
addEventListener('message', (e: MessageEvent<Uint8Array>) => link.onData(e.data))
world.join(link)
runLoop(() => world.step(), { now: () => performance.now(), later: (run, wait) => { setTimeout(run, wait) } })
