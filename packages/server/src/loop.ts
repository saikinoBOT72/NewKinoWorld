// 決まった刻みで世界を進める。遅れたら追いつき、遅れすぎたらあきらめて今から数え直す。
import type { Clock } from '#shared/clock.ts'
import { TICK } from '#shared/protocol.ts'

const GIVE_UP = 250

export function runLoop(step: () => void, clock: Clock) {
  let due = clock.now()
  const beat = () => {
    const now = clock.now()
    if (now - due > GIVE_UP) due = now
    for (; due <= now; due += 1000 / TICK) step()
    clock.later(beat, due - now)
  }
  beat()
}
