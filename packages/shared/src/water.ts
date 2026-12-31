// 水面の高さ。海は0、池は content/island.json の ponds。島を作る道具 (tools/island) とサーバーと画面が同じこれを使う。
import island from '#content/island.json' with { type: 'json' }

export interface Pond { at: number[]; wide: number[]; level: number; deep: number }      // wide = 真ん中から水ぎわまで (東西, 南北)

export const PONDS: Pond[] = island.ponds.list, BANK = 11      // BANK = 池のせいで地面が変わる、水ぎわからの遠さ (m)
const EDGE = 3      // 水ぎわから、水面の高さで考える幅 (m)

// 水ぎわの曲がり。向き → 倍率
const bend = (a: number) => 1 + .1 * Math.sin(a * 2 + .6) + .06 * Math.sin(a * 3 + 2) + .03 * Math.sin(a * 5)
// 水ぎわから外への遠さ (m)。中は負
export function ashore({ at, wide }: Pond, x: number, z: number) {
  const u = (x - at[0]!) / wide[0]!, v = (z - at[1]!) / wide[1]!
  return (Math.hypot(u, v) / bend(Math.atan2(v, u)) - 1) * (wide[0]! + wide[1]!) / 2
}
// 水ぎわの形。n 個の点
export const shoreOf = ({ at, wide }: Pond, n: number) => Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2, r = bend(a); return [at[0]! + Math.cos(a) * r * wide[0]!, at[1]! + Math.sin(a) * r * wide[1]!] as [number, number] })

export const pondAt = (x: number, z: number) => PONDS.find(p => ashore(p, x, z) < EDGE)
export const waterAt = (x: number, z: number) => pondAt(x, z)?.level ?? 0
