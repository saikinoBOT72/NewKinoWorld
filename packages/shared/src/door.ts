// 扉と、両開きの2枚扉の動き。閉じた形と開いた形の当たり、どちらへ開くか、開け閉めできるか。長さの単位は m。
import table from '#content/pieces.json' with { type: 'json' }
import { crosses, type Box, type Boxes, type Point } from './boxes.ts'

// 開き方。0 = 閉じている、1 = 表 (手前) へ、2 = 裏 (奥) へ
export const SWING = [0, -Math.PI / 2, Math.PI / 2]
const ONE = [-.52, .55] as const, TWO = [-1.05, 1.07] as const, TALL = 2.2, THICK = .1, LONG = 1.04, FAR = .12      // ちょうつがいの横の位置と開口の幅の半分 (1枚と2枚)、開口の高さ、厚みの半分、扉1枚の幅、開いた扉が壁から出始める所

// 境目の真ん中 (x y z) と向きから、ちょうつがいの位置と当たりの箱。two = 2枚扉で、位置は左の扉、箱は開けば2つ
export function hang({ x, y, z }: Point, turn: number, open: number, two = false): { x: number; z: number; boxes: Box[] } {
  const c = [1, 0, -1, 0][turn]!, s = [0, 1, 0, -1][turn]!, way = open === 1 ? 1 : -1
  const [hinge, wide] = two ? TWO : ONE, all = open ? (two ? [hinge, -hinge] : [hinge]).map(h => [[h - THICK, way * FAR], [h + THICK, way * LONG]] as const) : [[[-wide, -THICK], [wide, THICK]] as const]
  const boxes = all.map((ends): Box => {
    const spots = ends.map(([u, v]) => [x + u * c + v * s, z - u * s + v * c] as const), xs = spots.map(p => p[0]), zs = spots.map(p => p[1])
    return { low: [Math.min(...xs), y, Math.min(...zs)], high: [Math.max(...xs), y + TALL, Math.max(...zs)] }
  })
  return { x: x + hinge * c, z: z - hinge * s, boxes }
}
// 左の扉から見た、右の扉のちょうつがいと開き方。左右が逆に回る
export function mateOf({ x, z, turn, open }: { x: number; z: number; turn: number; open: number }) {
  const a = turn * Math.PI / 2
  return { x: x - 2 * TWO[0] * Math.cos(a), z: z + 2 * TWO[0] * Math.sin(a), open: [0, 2, 1][open]! }
}

// ちょうつがいから見た、錠の真ん中
export const bolt = ({ x, y, z, turn, open }: Point & { turn: number; open: number }): Point => {
  const a = turn * Math.PI / 2 + SWING[open]!, [far, up] = table.lock.at as [number, number]
  return { x: x + far * Math.cos(a), y: y + up, z: z - far * Math.sin(a) }
}

// 次の開き方。開けるときは、開ける人から遠い方へ。人に当たる方へは動かず、どちらもだめなら null
export function swung(mid: Point, turn: number, open: number, me: Point, people: Point[], boxes: Boxes, two = false): number | null {
  const all = (n: number) => hang(mid, turn, n, two).boxes, free = (n: number) => !all(n).some(b => people.some(p => crosses(b, p)))
  if (open) return free(0) ? 0 : null
  const front = (me.x - mid.x) * [0, 1, 0, -1][turn]! + (me.z - mid.z) * [1, 0, -1, 0][turn]! > 0, ways = (front ? [2, 1] : [1, 2]).filter(free)
  return ways.find(n => !all(n).some(b => boxes.meets(b, o => !o.of))) ?? ways[0] ?? null      // 箱や家具に当たらない方を先に
}
