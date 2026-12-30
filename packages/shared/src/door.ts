// 扉の動き。閉じた形と開いた形の当たり、どちらへ開くか、開け閉めできるか。長さの単位は m。
import table from '#content/pieces.json' with { type: 'json' }
import { crosses, type Box, type Boxes, type Point } from './boxes.ts'

// 開き方。0 = 閉じている、1 = 表 (手前) へ、2 = 裏 (奥) へ
export const SWING = [0, -Math.PI / 2, Math.PI / 2]
const HINGE = -.52, WIDE = .55, TALL = 2.2, THICK = .1, LONG = 1.04, FAR = .12      // ちょうつがいの横の位置、開口の幅の半分と高さ、厚みの半分、扉の幅、開いた扉が壁から出始める所

// 境目の真ん中 (x y z) と向きから、ちょうつがいの位置と当たりの箱
export function hang({ x, y, z }: Point, turn: number, open: number): { x: number; z: number; boxes: Box[] } {
  const c = [1, 0, -1, 0][turn]!, s = [0, 1, 0, -1][turn]!, way = open === 1 ? 1 : -1
  const [a, b] = open ? [[HINGE - THICK, way * FAR], [HINGE + THICK, way * LONG]] as const : [[-WIDE, -THICK], [WIDE, THICK]] as const
  const spots = [a, b].map(([u, v]) => [x + u * c + v * s, z - u * s + v * c] as const), xs = spots.map(p => p[0]), zs = spots.map(p => p[1])
  return { x: x + HINGE * c, z: z - HINGE * s, boxes: [{ low: [Math.min(...xs), y, Math.min(...zs)], high: [Math.max(...xs), y + TALL, Math.max(...zs)] }] }
}

// ちょうつがいから見た、錠の真ん中
export const bolt = ({ x, y, z, turn, open }: Point & { turn: number; open: number }): Point => {
  const a = turn * Math.PI / 2 + SWING[open]!, [far, up] = table.lock.at as [number, number]
  return { x: x + far * Math.cos(a), y: y + up, z: z - far * Math.sin(a) }
}

// 次の開き方。開けるときは、開ける人から遠い方へ。人に当たる方へは動かず、どちらもだめなら null
export function swung(mid: Point, turn: number, open: number, me: Point, people: Point[], boxes: Boxes): number | null {
  const box = (n: number) => hang(mid, turn, n).boxes[0]!, free = (n: number) => !people.some(p => crosses(box(n), p))
  if (open) return free(0) ? 0 : null
  const front = (me.x - mid.x) * [0, 1, 0, -1][turn]! + (me.z - mid.z) * [1, 0, -1, 0][turn]! > 0, ways = (front ? [2, 1] : [1, 2]).filter(free)
  return ways.find(n => !boxes.meets(box(n), o => !o.of)) ?? ways[0] ?? null      // 箱や家具に当たらない方を先に
}
