// 扉と、両開きと門の2枚扉の動き。閉じた形と開いた形の当たり、どちらへ開くか、開け閉めできるか。長さの単位は m。
import table from '#content/pieces.json' with { type: 'json' }
import { crosses, type Box, type Boxes, type Point } from './boxes.ts'

// 開き方。0 = 閉じている、1 = 表 (手前) へ、2 = 裏 (奥) へ
export const SWING = [0, -Math.PI / 2, Math.PI / 2]
// hinge back = 左のちょうつがいの、横と手前の位置、wide tall = 開口の幅の半分と高さ、long = 扉1枚の幅、two = 2枚か
export interface Leaf { hinge: number; back: number; wide: number; tall: number; long: number; two: boolean }
export interface Wings extends Omit<Leaf, 'two'> { leaves: string[]; lock: number[] }      // 門の扉。leaves = 左と右のモデル、lock = 左のちょうつがいから見た、錠の横、高さ、手前
export const ONE: Leaf = { hinge: -.52, back: 0, wide: .55, tall: 2.2, long: 1.04, two: false }, TWO: Leaf = { ...ONE, hinge: -1.05, wide: 1.07, two: true }
const THICK = .1, FAR = .12      // 厚みの半分、開いた扉が壁から出始める所

// 境目の真ん中 (x y z) と向きから、ちょうつがいの位置と当たりの箱。2枚扉なら、位置は左の扉、箱は開けば2つ
export function hang({ x, y, z }: Point, turn: number, open: number, { hinge, back, wide, tall, long, two }: Leaf): { x: number; z: number; boxes: Box[] } {
  const c = [1, 0, -1, 0][turn]!, s = [0, 1, 0, -1][turn]!, way = open === 1 ? 1 : -1
  const all = open ? (two ? [hinge, -hinge] : [hinge]).map(h => [[h - THICK, way * FAR], [h + THICK, way * long]] as const) : [[[-wide, -THICK], [wide, THICK]] as const]
  const boxes = all.map((ends): Box => {
    const spots = ends.map(([u, v]) => [x + u * c + v * s, z - u * s + v * c] as const), xs = spots.map(p => p[0]), zs = spots.map(p => p[1])
    return { low: [Math.min(...xs), y, Math.min(...zs)], high: [Math.max(...xs), y + tall, Math.max(...zs)] }
  })
  return { x: x + hinge * c + back * s, z: z - hinge * s + back * c, boxes }
}
// 左の扉から見た、右の扉のちょうつがいと開き方。左右が逆に回る
export function mateOf({ x, z, turn, open }: { x: number; z: number; turn: number; open: number }, { hinge }: { hinge: number } = TWO) {
  const a = turn * Math.PI / 2
  return { x: x - 2 * hinge * Math.cos(a), z: z + 2 * hinge * Math.sin(a), open: [0, 2, 1][open]! }
}

// ちょうつがいから見た、錠の真ん中
export const bolt = ({ x, y, z, turn, open }: Point & { turn: number; open: number }, lock = table.lock.at): Point => {
  const a = turn * Math.PI / 2 + SWING[open]!, [far, up, out = 0] = lock as [number, number, number?]
  return { x: x + far * Math.cos(a) + out * Math.sin(a), y: y + up, z: z - far * Math.sin(a) + out * Math.cos(a) }
}

// 次の開き方。開けるときは、開ける人から遠い方へ。人に当たる方へは動かず、どちらもだめなら null
export function swung(mid: Point, turn: number, open: number, me: Point, people: Point[], boxes: Boxes, leaf: Leaf): number | null {
  const all = (n: number) => hang(mid, turn, n, leaf).boxes, free = (n: number) => !all(n).some(b => people.some(p => crosses(b, p)))
  if (open) return free(0) ? 0 : null
  const front = (me.x - mid.x) * [0, 1, 0, -1][turn]! + (me.z - mid.z) * [1, 0, -1, 0][turn]! > 0, ways = (front ? [2, 1] : [1, 2]).filter(free)
  return ways.find(n => !all(n).some(b => boxes.meets(b, o => !o.of))) ?? ways[0] ?? null      // 箱や家具に当たらない方を先に
}
