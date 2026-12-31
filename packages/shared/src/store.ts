// 物を入れる箱。目の線が当たるか、手が届くか。サーバーと画面が同じこれを使う。
import table from '#content/items.json' with { type: 'json' }
import { enter, type Boxes, type Point } from './boxes.ts'
import { REACH } from './loose.ts'
import type { Place } from './move.ts'
import type { Thing } from './settle.ts'
import { wall } from './shot.ts'

export interface Store extends Thing { id: number; stock?: Stock; room?: number }      // 番号は1から。room = モデルで決まらないときの、マスの数
export type Stock = Record<string, number> | string      // 始めの中身か、漁る箱の種類 (content/loot.json)

export const roomOf = (model: string) => (table.stores as Record<string, number>)[model] ?? 0      // マスの数
export const roomFor = ({ room, model }: Store) => room ?? roomOf(model)
// 空になった漁る箱を、消すか戻す。変わったら true
export function setOff(s: Store, off: boolean, boxes: Boxes) {
  if (!!s.off === off) return false
  s.off = off
  for (const b of s.boxes) if (off) boxes.drop(b); else boxes.add(b)
  return true
}
const TOP = .05, SAME = .02      // 狙う点の、上の面からの深さ (m)、壁と箱が同じ所とみなす幅 (m)

// 線 a→b が、物の箱に最初に当たる所
export const first = (a: Point, b: Point, { boxes }: Thing) => boxes.reduce((t, box) => Math.min(t, enter(a, b, box)), Infinity)

// 目から、いちばん近い所まで (m)
export function gap(eye: Point, s: Thing) {
  const { low, high } = s.outer, clamp = (v: number, k: 0 | 1 | 2) => Math.max(low[k], Math.min(high[k], v))
  return Math.hypot(clamp(eye.x, 0) - eye.x, clamp(eye.y, 1) - eye.y, clamp(eye.z, 2) - eye.z)
}

// 目から届き、間に壁が無い。more = 通信の遅れに備えて広げる分
export function openable(eye: Point, s: Thing, place: Place, more = 0) {
  if (s.off || gap(eye, s) > REACH + more) return false
  const { low, high } = s.outer
  const to = { x: (low[0] + high[0]) / 2, y: high[1] - TOP, z: (low[2] + high[2]) / 2 }, far = Math.hypot(to.x - eye.x, to.y - eye.y, to.z - eye.z)
  return wall(eye, to, place) >= enter(eye, to, s.outer) - SAME / far
}

// 見ている線が最初に当たる、届く箱。本当の形に当たらなければ、全体を囲む箱で見る (低いたき火も狙いやすい)
export function faced<T extends Thing>(eye: Point, { yaw, pitch }: { yaw: number; pitch: number }, all: T[], place: Place, more = 0): T | null {
  const long = REACH + more, c = Math.cos(pitch) * long, to = { x: eye.x - Math.sin(yaw) * c, y: eye.y + Math.sin(pitch) * long, z: eye.z - Math.cos(yaw) * c }, stop = wall(eye, to, place) + SAME / long
  for (const meet of [(o: T) => first(eye, to, o), (o: T) => enter(eye, to, o.outer)]) {
    let s: T | null = null, best = 1
    for (const o of all) if (!o.off) { const t = meet(o); if (s ? t < best : t <= 1) { s = o; best = t } }
    if (s && stop >= best && openable(eye, s, place, more)) return s
  }
  return null
}
