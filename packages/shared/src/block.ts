// まとめて建てる組。1枚から広がる、隣の部品の場所。上から見て2×2枚の広さで、壁と階段は横に2枚。
import { DOWN, PIECES, WIDE, type Cell } from './piece.ts'

const BOTH = [WIDE, -WIDE]

// 広がる向きごとの組。先頭が、元の1枚
export function blocks(kind: number, at: Cell): Cell[][] {
  const { shape, single } = PIECES[kind]!, put = (i: number, j: number, h = 0): Cell => ({ ...at, i: at.i + i, h: at.h + h, j: at.j + j })
  if (single) return []
  if (shape === 'slab') return BOTH.flatMap(i => BOTH.map(j => [at, put(i, 0), put(0, j), put(i, j)]))
  if (shape !== 'roof') return BOTH.map(n => at.turn % 2 ? [at, put(0, n)] : [at, put(n, 0)])
  const [x, z] = DOWN[at.turn]!      // 屋根は、坂の上か下へ1段
  return [1, -1].flatMap(side => [1, -1].map(low => [at, put(z * side, x * side), put(x * low, z * low, -3 * low), put(x * low + z * side, z * low + x * side, -3 * low)]))
}
