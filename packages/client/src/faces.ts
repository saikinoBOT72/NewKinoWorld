// 丸いメニューの絵。建てる部品は箱を重ねて、仕事は線で描く。
import { BUILT, JOBS, PIECES } from '#shared/piece.ts'

const ICON = 31      // 絵の大きさ
export type Face = (middle: number[]) => string      // 真ん中から、svg の中身
type Solid = [number, number, number, number, number, number, number?]

// 建てる部品。箱を奥から順に重ねる。[西、下、北、東、上、南、北の端を持ち上げる高さ]
const PARTS: Record<string, Solid[]> = {
  base: [[-2.6, 0, -2.6, -1.8, 1.6, -1.8], [1.8, 0, -2.6, 2.6, 1.6, -1.8], [-2.6, 0, 1.8, -1.8, 1.6, 2.6], [1.8, 0, 1.8, 2.6, 1.6, 2.6], [-2.6, 1.6, -2.6, 2.6, 2.8, 2.6]],
  wall: [[-3, 0, -.5, -2.2, 6, .5], ...[.3, 1.7, 3.1, 4.500].map((y): Solid => [-2.2, y, -.2, 2.2, y + 1.3, .2]), [2.2, 0, -.5, 3, 6, .5]],
  doorway: [[-3, 0, -.5, -1.8, 4.8, .5], [1.8, 0, -.5, 3, 4.8, .5], [-3, 4.8, -.5, 3, 6, .5]],
  gateway: [[-5, 0, -.5, -3.9, 4.8, .5], [3.9, 0, -.5, 5, 4.8, .5], [-5, 4.8, -.5, 5, 6, .5]],
  doors: [-3.500, .1].flatMap((x): Solid[] => [[x, 0, -.25, x + 3.4, 5.4, .25], [x, .7, .25, x + 3.4, 1.3, .5], [x, 4.1, .25, x + 3.4, 4.7, .5]]),
  window: [[-3, 0, -.5, 3, 2, .5], [-3, 2, -.5, -1.4, 4.4, .5], [1.4, 2, -.5, 3, 4.4, .5], [-3, 4.4, -.5, 3, 6, .5]],
  floor: [-2.6, -1.3, 0, 1.3].map(z => [-2.6, 0, z, 2.6, .5, z + 1.3]),
  stairs: [4, 3, 2, 1, 0].map(n => [-1.6, 0, 1.6 - n * 1.05, 1.6, (n + 1) * 1.05, 2.65 - n * 1.05]),
  roof: [-2.6, -.87, .86].map(x => [x, 0, -2.6, x + 1.73, .5, 2.6, 3]),
  door: [[-1.7, 0, -.25, 1.7, 5.4, .25], [-1.7, .7, .25, 1.7, 1.3, .5], [-1.7, 4.1, .25, 1.7, 4.7, .5], [.9, 2.4, .25, 1.3, 3.2, .7]],
}
const flat = (x: number, y: number, z: number) => [(x - z) * .8, (x + z) * .36 - y * .95] as const
// 見える3つの面。上、東、南
const faces = ([a, b, c, d, e, f, up = 0]: Solid) => [
  [flat(a, e + up, c), flat(d, e + up, c), flat(d, e, f), flat(a, e, f)],
  [flat(d, b + up, c), flat(d, e + up, c), flat(d, e, f), flat(d, b, f)],
  [flat(a, b, f), flat(d, b, f), flat(d, e, f), flat(a, e, f)],
]
const solid = (solids: Solid[]) => ([cx, cy]: number[]) => {
  const all = solids.map(faces), dots = all.flat(2), xs = dots.map(d => d[0]), ys = dots.map(d => d[1])
  const x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2, k = ICON / Math.max(Math.max(...xs) - x, Math.max(...ys) - y) / 2
  return all.map(f => `<path class="art" d="${f.map(p => `M${p.map(([u, v]) => `${(cx! + (u - x) * k).toFixed(1)} ${(cy! + (v - y) * k).toFixed(1)}`).join('L')}Z`).join('')}"/>`).join('')
}

// 建てた物にする仕事。24×24の線
const LINES: Record<string, string> = {
  wood: 'M3 4h18v4H3zM3 10h18v4H3zM3 16h18v4H3zM8 4v4M16 10v4M7 16v4',
  stone: 'M3 4h18v16H3zM3 9.300h18M3 14.700h18M10 4v5.300M16 9.300v5.400M7 9.300v5.400M12 14.700V20',
  scrap: 'M3 4h18v16H3zM8 4v16M12 4v16M16 4v16M3 11h18',
  metal: 'M3 4h18v16H3zM3 12h18M6 7v1.500M18 7v1.500M6 15.500V17M18 15.500V17',
  raze: 'M3 20V4h7l-2 5 4 3-3 4 1 4zM14 20l1-4 3-1 3 5zM15 8l3-3M17 11l4-1',
  turn: 'M20 12a8 8 0 1 1-3-6.200M17.500 1.500V6.200H12.800',
  mend: 'M14 7a4.500 4.500 0 0 1 6-4l-3 3 1 2 2 1 3-3a4.500 4.500 0 0 1-6 5.500L8.500 20a2.500 2.500 0 0 1-3.500-3.500L14 10z',
}
const lines = (d: string): Face => ([x, y]) => `<path class="art line" transform="translate(${x! - ICON / 2} ${y! - ICON / 2}) scale(${ICON / 24})" d="${d}"/>`

export const PART_FACES = BUILT.map(k => PIECES[k]!).map(p => solid(PARTS[p.id]!))
export const JOB_FACES = JOBS.map(j => lines(LINES[j]!))
// 置いた施設を、開ける、外す
export const SITE_FACES = ['M7 12V7a3 3 0 0 1 6 0v5M13 10a2 2 0 0 1 4 0v3M17 12a2 2 0 0 1 4 0v4q0 6-6 6h-2q-4 0-6-4l-3-5a2 2 0 0 1 3-2l2 2', 'M12 14V3M7 7.500L12 3l5 4.500M4 12v9h16v-9'].map(lines)
