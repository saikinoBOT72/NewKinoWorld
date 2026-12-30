// はしごと床の戸。床1枚の代わりの部品で、丸いふたの当たりと傾き、はしごの当たり、錠の真ん中。長さの単位は m。
import type { Box, Point } from './boxes.ts'

// leaf = ふたのモデル。数はどれも、部品の底の真ん中からで、向き0のとき。hinge = 軸の高さと奥行、shut と open = ふたの当たり、rungs = はしごの当たり (小さい角、大きい角)、lock = 軸から見た、錠の横、高さ、先
export interface Lid { leaf: string; hinge: number[]; shut: number[]; open: number[]; rungs: number[]; lock: number[] }
export const TILT = 82 * Math.PI / 180      // 開いたふたの傾き
export const flat = (part: number) => part * TILT - Math.PI / 2      // ふたの上に寝かせた錠の傾き

const cos = [1, 0, -1, 0], sin = [0, 1, 0, -1]
const spin = ({ x, z }: Point, turn: number, u: number, v: number) => [x + u * cos[turn]! + v * sin[turn]!, z - u * sin[turn]! + v * cos[turn]!] as const
function boxAt([a, b, c, d, e, f]: number[], at: Point, turn: number): Box {
  const [p, q] = [spin(at, turn, a!, c!), spin(at, turn, d!, f!)]
  return { low: [Math.min(p[0], q[0]), at.y + b!, Math.min(p[1], q[1])], high: [Math.max(p[0], q[0]), at.y + e!, Math.max(p[1], q[1])] }
}

export const lidBox = (lid: Lid, at: Point, turn: number, open: boolean) => boxAt(open ? lid.open : lid.shut, at, turn)
// climb = 登る人が向かう方。はしごは、奥 (-Z) にある
export const rungs = (lid: Lid, at: Point, turn: number): Box => ({ ...boxAt(lid.rungs, at, turn), climb: [-sin[turn]! + 0, -cos[turn]! + 0] })
// 軸の真ん中
export function hinge({ hinge: [up, back] }: Lid, at: Point, turn: number): Point {
  const [x, z] = spin(at, turn, 0, back!)
  return { x, y: at.y + up!, z }
}
// 錠の真ん中。part = どれだけ開いたか (0〜1)
export function clasp(lid: Lid, at: Point, turn: number, part: number): Point {
  const [far, up, long] = lid.lock as [number, number, number], c = Math.cos(part * TILT), s = Math.sin(part * TILT), [x, z] = spin(at, turn, far, lid.hinge[1]! - long * c + up * s)
  return { x, y: at.y + lid.hinge[0]! + up * c + long * s, z }
}
