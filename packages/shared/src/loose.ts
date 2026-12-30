// 落ちている物。落ちる所、手が届くか、どれを見ているか。サーバーと画面が同じこれを使う。
import body from '#content/body.json' with { type: 'json' }
import type { Point } from './boxes.ts'
import type { Place } from './move.ts'
import { along, wall } from './shot.ts'

// fresh = 今落とした、stuck = 刺さった矢の飛んできた向き
export interface Way { yaw: number; pitch: number }
export interface Loose extends Point { id: number; item: number; count: number; fresh: boolean; stuck: Way | null }

const THROW = 1.4, SCATTER = .25, SPIN = 2.4, HAND = .25, FOOT = .1      // 前へ落とす距離、重ならないように散らす幅と回す角度、壁から離す幅、置く所の太さ (m)
export const REACH = 2.8, LATE = .8      // 目から届く距離、通信の遅れに備えてサーバーが広げる分 (m)
const LIFT = .15, SHAFT = .35, DEEP = .1, WIDE = .4      // 物の真ん中の高さ、刺さった矢の真ん中までの長さ、刺さった先を調べる深さ、見ている線から外れてよい幅 (m)

export const eyeOf = ({ x, y, z, crouch }: Point & { crouch: boolean }): Point => ({ x, y: y + (crouch ? body.crouch : body.stand).eye, z })

// 目の前の床。壁があれば、その手前。n = 何個目か
export function dropSpot(me: Point & { crouch: boolean; yaw: number }, n: number, place: Place): Point {
  const eye = eyeOf(me), to = { x: me.x - Math.sin(me.yaw) * THROW + Math.cos(n * SPIN) * SCATTER, y: eye.y, z: me.z - Math.cos(me.yaw) * THROW + Math.sin(n * SPIN) * SCATTER }
  const t = wall(eye, to, place), { x, z } = along(eye, to, t > 1 ? 1 : Math.max(0, t - HAND / THROW))
  return { x: Math.fround(x), y: Math.fround(Math.max(place.height(x, z), place.boxes.floor(x, z, FOOT, eye.y))), z: Math.fround(z) }
}

// 向きを長さ1の線にする
export const ahead = ({ yaw, pitch }: Way): Point => ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) })
type Aim = Point & { stuck: Way | null }
const slide = (p: Point, way: Way, far: number) => { const d = ahead(way); return { x: p.x + d.x * far, y: p.y + d.y * far, z: p.z + d.z * far } }
const middle = (l: Aim): Point => l.stuck ? slide(l, l.stuck, -SHAFT) : { x: l.x, y: l.y + LIFT, z: l.z }
// 刺さった先が、まだあるか
export const holds = (p: Point, way: Way, place: Place) => wall(slide(p, way, -DEEP), slide(p, way, DEEP), place) <= 1
// 真下の床
export const under = ({ x, y, z }: Point, place: Place): Point => ({ x, y: Math.fround(Math.max(place.height(x, z), place.boxes.floor(x, z, FOOT, y))), z })

// 壊れた箱の中身が散らばる所。n = 何個目か
export const strewn = ({ x, y, z }: Point, n: number, place: Place): Point => under({ x: Math.fround(x + Math.cos(n * SPIN) * SCATTER), y: y + LIFT, z: Math.fround(z + Math.sin(n * SPIN) * SCATTER) }, place)

// 目から届き、間に壁が無い。more = 通信の遅れに備えて広げる分
export function reachable(eye: Point, l: Aim, place: Place, more = 0) {
  const to = middle(l)
  return Math.hypot(to.x - eye.x, to.y - eye.y, to.z - eye.z) <= REACH + more && wall(eye, to, place) > 1
}

// 見ている線にいちばん近い、届く物
export function aimed<T extends Aim>(eye: Point, look: Way, all: Iterable<T>, place: Place, wide = WIDE): T | null {
  const d = ahead(look), found: { l: T; off: number }[] = []
  for (const l of all) {
    const m = middle(l), x = m.x - eye.x, y = m.y - eye.y, z = m.z - eye.z, far = x * d.x + y * d.y + z * d.z, off = Math.sqrt(Math.max(0, x * x + y * y + z * z - far * far))
    if (far > 0 && far <= REACH && off < wide) found.push({ l, off })
  }
  return found.sort((a, b) => a.off - b.off).find(f => reachable(eye, f.l, place))?.l ?? null
}
