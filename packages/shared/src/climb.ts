// はしごをつかむ、登る、降りる。体の向きは問わず、はしごへ向かって進めば登り、離れる方へ進めば降りる。足もとを見て進んでも降りる。跳べば放す。
import body from '#content/body.json' with { type: 'json' }
import type { Boxes } from './boxes.ts'
import { BUTTON, type Body, type Step } from './protocol.ts'

const R = body.radius, GRIP = .35, TOUCH = .15, HAND = 1, GAP = .06      // つかめる遠さ (空中と、床の上)、手の高さ、はしごと体のすき間 (m)
const LEAN = .3, FACE = .5, DOWN = -50 * Math.PI / 180, PULL = 8, SNUG = 2      // 登り降りとみなす、はしごの方へ進む強さ、床からつかむときの強さ、足もとを見ているとみなす角度、真ん中へ寄る速さと、その上限

// vx と vz = 横の速さ、up = この刻みで登る高さ、free = 横へは、いつもの歩き
export interface Climb { vx: number; vz: number; up: number; free: boolean }

export function climb(b: Body, i: Step, boxes: Boxes, dt: number): Climb | null {
  if (i.buttons & BUTTON.jump) return null
  const c = Math.cos(i.yaw), s = Math.sin(i.yaw), dx = i.right * c - i.ahead * s, dz = -i.right * s - i.ahead * c
  for (const { low, high, climb: way } of boxes.near(b.x, b.z, R + GRIP, b.y, b.y + HAND)) {
    if (!way) continue
    const [nx, nz] = way, mx = (low[0] + high[0]) / 2, mz = (low[2] + high[2]) / 2, thick = Math.abs(nx) * (high[0] - low[0]) / 2 + Math.abs(nz) * (high[2] - low[2]) / 2
    const gap = (mx - b.x) * nx + (mz - b.z) * nz - thick, side = (mx - b.x) * nz - (mz - b.z) * nx, into = dx * nx + dz * nz, looks = i.pitch < DOWN && i.ahead > LEAN
    if (gap <= 0 || b.ground && (into < FACE || looks || gap > R + TOUCH || Math.abs(side) > R)) continue
    const go = looks ? -1 : into > LEAN ? 1 : into < -LEAN ? -1 : 0, room = high[1] - .002 - b.y, up = Math.min(go * body.speed.climb * dt, Math.max(0, room))
    // 上の床へ出るときと、横へだけ進むときは、歩く
    if (go > 0 && room < body.stepUp || !go && Math.hypot(dx, dz) > LEAN) return { vx: 0, vz: 0, up, free: true }
    const pull = (v: number) => Math.max(-SNUG, Math.min(SNUG, v * PULL)), near = pull(gap - R - GAP), over = pull(side)
    return { vx: near * nx + over * nz, vz: near * nz - over * nx, up, free: false }
  }
  return null
}
