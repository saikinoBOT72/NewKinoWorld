// 上へ巻く扉 (車庫の扉)。閉じているときの幕の当たりと、幕と錠の高さ。枠は、壁2枚ぶんの部品。長さの単位は m。
import type { Box, Point } from './boxes.ts'

// leaf = 幕のモデル、top = 幕を巻き取る軸の高さ、mouth = 口の幅と高さ、lock = 口の真ん中から見た、錠の横、高さ、手前
export interface Lift { leaf: string; top: number; mouth: number[]; lock: number[] }
export const ROLLED = .05      // 巻き上げたときに残る、幕の高さの割合
const THICK = .1      // 幕の当たりの、厚みの半分

// 口の下の真ん中 (x y z) と向きから、閉じた幕の当たり
export function curtain({ mouth: [w, h] }: Lift, { x, y, z }: Point, turn: number): Box {
  const [a, b] = turn % 2 ? [THICK, w! / 2] : [w! / 2, THICK]
  return { low: [x - a, y, z - b], high: [x + a, y + h!, z + b] }
}
// part = どれだけ巻いたか (0〜1) のときの、幕の高さの割合
export const rolled = (part: number) => 1 - part * (1 - ROLLED)
// 錠の真ん中。幕といっしょに上がる
export function latch({ top, lock: [far, up, out] }: Lift, { x, y, z }: Point, turn: number, part: number): Point {
  const c = [1, 0, -1, 0][turn]!, s = [0, 1, 0, -1][turn]!
  return { x: x + far! * c + out! * s, y: y + top - (top - up!) * rolled(part), z: z - far! * s + out! * c }
}
