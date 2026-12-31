// 1人用の相手。ふつうの人と同じ通信で入り、目覚める所の先を行ったり来たりする。撃ってはこない。倒れると、浜で起きる。
import type { Clock } from '#shared/clock.ts'
import { linkPair } from '#shared/link.ts'
import { BUTTON, KIND, REPEAT, kindOf, packHello, packInputs, packWake, readState } from '#shared/protocol.ts'
import type { World } from './world.ts'

// 目覚める所からの距離、横のずれ、行き来する幅 (m)
const POSTS = [[12, -3, 0], [30, 4, 4], [70, -6, 10]] as const
const SWING = 90, NEAR = .3, FAR = 6      // 向きを変える刻み、着いたとみなす距離、これより遠ければ走る

export function addBots(world: World, clock: Clock, [x, z]: [number, number]) {
  const size = Math.hypot(x, z), dx = -x / size, dz = -z / size
  for (const [far, side, wide] of POSTS) {
    const [mine, theirs] = linkPair(clock)
    let last = 0, seq = 0
    world.join(theirs)
    mine.onData = data => {
      if (kindOf(data) !== KIND.state) return
      const { tick, me } = readState(data), count = Math.min(REPEAT, last ? tick - last : 1), off = side + (Math.floor(tick / SWING) % 2 ? wide : -wide)
      last = tick
      if (me.hp <= 0) mine.send(packWake(0))
      const gx = x + dx * far - dz * off - me.x, gz = z + dz * far + dx * off - me.z, left = Math.hypot(gx, gz), go = left > NEAR ? 1 / left : 0
      const yaw = Math.atan2(me.x - x, me.z - z), c = Math.cos(yaw), s = Math.sin(yaw)      // いつも目覚める所を向く
      const input = { right: (gx * c - gz * s) * go, ahead: (-gx * s - gz * c) * go, yaw, pitch: 0, buttons: left > FAR + wide * 2 ? BUTTON.run : 0, slot: 3, seen: 0 }
      mine.send(packInputs(seq += count, Array(count).fill(input)))
    }
    mine.send(packHello('', { hat: far % 16, wear: far % 16 }))
  }
}
