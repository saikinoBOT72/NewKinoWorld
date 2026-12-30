// 畑。種か肥料を持って使うとまき、水筒を持って使うと注ぎ、実った株は使うと採れる。サーバーと画面が同じこれを使う。作物は content/crops.json、畑は stations.json の plot。
import table from '#content/crops.json' with { type: 'json' }
import type { Point } from './boxes.ts'
import { FLASK, ITEMS } from './items.ts'
import { ahead, type Way } from './loose.ts'
import type { Hands } from './protocol.ts'
import { FULL, isPlot, kindOf, type Station } from './station.ts'

export interface Crop { id: string; seed: string; models: string[]; hours: number; gives: number; seeds: number[] }
export interface Plant { crop: number; age: number }      // age = 育ち (0〜1)。1で実る
export type Row = (Plant | null)[]      // 畑の1株ずつ

export const CROPS: Crop[] = table.list
export const RICH = { ...table.rich, item: ITEMS.findIndex(i => i.id === table.rich.item) }      // 肥料
const STAGES = 3, BITS = 4
const SEEDS = CROPS.map(c => ITEMS.findIndex(i => i.id === c.seed))

// 芽0、途中1、実り2
const stageOf = ({ age }: Plant) => age >= 1 ? 2 : age >= .5 ? 1 : 0
// 1株4ビットにまとめて送る。0は空
export const packRow = (row: Row) => row.reduce((n, p, k) => p ? n | 1 + p.crop * STAGES + stageOf(p) << k * BITS : n, 0)
export function sproutOf({ sprouts }: Station, n: number): { crop: number; stage: number } | null {
  const v = (sprouts >> n * BITS & 15) - 1
  return v < 0 ? null : { crop: Math.floor(v / STAGES), stage: v % STAGES }
}

export type Chore = { do: 'pick' | 'sow'; n: number; crop: number } | { do: 'water' } | { do: 'feed' }
// 今、畑にできること。効き目が残っていなければ手の肥料をまくのが先で、次に実った株を採り、手の種をまくか、水筒の水を注ぐ。株は、見ている線にいちばん近い物。無ければ null
export function chore(s: Station, { belt, slot }: Hands, eye: Point, look: Way): Chore | null {
  const hand = belt[slot - 1]
  if (!isPlot(s)) return null
  if (hand?.item === RICH.item && !s.rich) return { do: 'feed' }
  const crop = hand ? SEEDS.indexOf(hand.item) : -1, all = kindOf(s).plot!.spots.map((_, n) => sproutOf(s, n))
  const ripe = nearest(s, eye, look, n => all[n]?.stage === STAGES - 1), bare = crop < 0 ? -1 : nearest(s, eye, look, n => !all[n])
  if (ripe >= 0) return { do: 'pick', n: ripe, crop: all[ripe]!.crop }
  if (bare >= 0) return { do: 'sow', n: bare, crop }
  return hand?.item === FLASK && hand.load >= 1 && s.level < FULL ? { do: 'water' } : null
}

// 株の場所 (右、上、前) を、島の場所に直す
export function spotAt(s: Station, n: number): Point {
  const [x, y, z] = kindOf(s).plot!.spots[n] as [number, number, number], c = [1, 0, -1, 0][s.turn]!, d = [0, 1, 0, -1][s.turn]!
  return { x: s.x + x * c + z * d, y: s.y + y, z: s.z - x * d + z * c }
}
function nearest(s: Station, eye: Point, look: Way, ok: (n: number) => boolean): number {
  const d = ahead(look)
  let best = -1, least = Infinity
  kindOf(s).plot!.spots.forEach((_, n) => {
    if (!ok(n)) return
    const p = spotAt(s, n), v = { x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z }, t = Math.max(0, v.x * d.x + v.y * d.y + v.z * d.z), far = Math.hypot(v.x - d.x * t, v.y - d.y * t, v.z - d.z * t)
    if (far < least) { best = n; least = far }
  })
  return best
}
