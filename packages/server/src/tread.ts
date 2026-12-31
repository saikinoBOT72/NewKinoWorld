// 踏み板。人が乗っている間と、降りてから少しの間だけ入る。
import body from '#content/body.json' with { type: 'json' }
import type { Point } from '#shared/boxes.ts'
import { ticks } from '#shared/hands.ts'
import type { Station } from '#shared/station.ts'
import type { Fire } from './burn.ts'

const HOLD = ticks(1), SINK = .05, RISE = .15      // 降りてから切れるまでの刻み、足が板の上とみなす幅 (下と上。m)

// 足が板に乗っているか。縁に立てる所までを、乗ったとみなす
const on = ({ low, high }: Station['outer'], { x, y, z }: Point) => x > low[0] - body.foot && x < high[0] + body.foot && z > low[2] - body.foot && z < high[2] + body.foot && y > high[1] - SINK && y < high[1] + RISE

// 1刻み進める。入るか切れるかしたら true。left = 切れるまでの刻み
export function tread(s: Station, fire: Fire, people: Point[]): boolean {
  fire.left = people.some(p => on(s.outer, p)) ? HOLD : Math.max(0, fire.left - 1)
  const was = s.lit
  s.lit = fire.left > 0
  return s.lit !== was
}
