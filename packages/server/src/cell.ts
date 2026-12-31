// 電池。電気の出入り (wires.ts) を、1刻みごとに足し引きする。空になったら、少したまるまで出さない (灯りが点いたり消えたりしない)。
import { TICK } from '#shared/protocol.ts'
import type { Cell } from '#shared/station.ts'
import type { Fire } from './burn.ts'

const STEP = 5, READY = 10      // 残りを知らせる刻みと、空のあと、また出し始める残り (%)

// left = たまった量 (電気1を1分で1)、melt = 出してよければ1。flow = 入る電気で、出るなら負
export function charge(f: Fire, { most }: Cell, flow = 0) {
  f.left = Math.max(0, Math.min(most, f.left + flow / 60 / TICK))
  if (f.left < 1e-6) f.left = f.melt = 0; else if (f.left / most * 100 >= READY) f.melt = 1
}
// みんなに知らせる残り (%) と、出してよいか。0と100は、ちょうど空と満タンだけ
export function gauge({ left, melt }: Fire, { most }: Cell) {
  const part = left / most * 100
  return { sprouts: part <= 0 ? 0 : part >= 100 ? 100 : Math.max(STEP, Math.min(100 - STEP, Math.round(part / STEP) * STEP)), level: melt ? 1 : 0 }
}
