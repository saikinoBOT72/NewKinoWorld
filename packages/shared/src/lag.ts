// わざと遅らせる仕組み。どの Link も包める。開発中はいつもこれを通して遊ぶ。
import type { Clock } from './clock.ts'
import { isFresh, type Link } from './link.ts'

// delay = 往復の遅れ、jitter = 片道ごとのばらつき (ミリ秒)、loss = 取りこぼす割合 (0〜0.5)
export interface Lag { delay: number; jitter: number; loss: number }

export const DEV_LAG: Lag = { delay: 100, jitter: 10, loss: .02 }
const RESEND = 50      // 取りこぼしに気づいて送り直すまで、往復に足す時間

// 「100」「100,2」「100,2,10」= 遅れ、取りこぼし%、ばらつき。0 なら遅らせない
export function parseLag(text: string): Lag | null {
  const [delay = 0, loss = 0, jitter = 0] = text.split(',').map(t => Math.max(0, Number(t) || 0))
  return delay || loss || jitter ? { delay, jitter, loss: Math.min(loss / 100, .5) } : null
}

export function lagged(link: Link, lag: Lag, clock: Clock, random: () => number = Math.random): Link {
  // 片道1本。必ず届ける物は取りこぼしのかわりに遅れ、順番を守る
  const pipe = () => {
    const queue: (() => void)[] = []
    let last = 0
    return (fresh: boolean, run: () => void) => {
      let wait = lag.delay / 2 + random() * lag.jitter
      if (fresh) {
        if (random() >= lag.loss) clock.later(run, wait)
        return
      }
      while (random() < lag.loss) wait += lag.delay + RESEND
      last = Math.max(last, clock.now() + wait)
      queue.push(run)
      clock.later(() => queue.shift()!(), last - clock.now())
    }
  }
  const up = pipe(), down = pipe()
  let open = true
  const outer: Link = {
    send(data) { up(isFresh(data), () => link.send(data)) },
    close() { up(false, () => link.close()) },
    onData() {},
    onClose() {},
  }
  link.onData = data => down(isFresh(data), () => { if (open) outer.onData(data) })
  link.onClose = () => down(false, () => { open = false; outer.onClose() })
  return outer
}
