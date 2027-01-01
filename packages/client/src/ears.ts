// 音の聞こえ方の計算。距離での弱まり、壁の向こう、屋内のぐあい、岸の場所。鳴らすのは mixer.ts。
import type { Point } from '#shared/boxes.ts'
import type { Node } from '#shared/gather.ts'
import type { Place } from '#shared/move.ts'
import { enter, type Box } from '#shared/boxes.ts'
import { waterAt } from '#shared/water.ts'

const EDGE = .7, SKIN = .3      // 聞こえなくなる距離のこの割合から、静かに消す。音の出る物と壁が同じ所とみなす幅 (m)
const SIDES = 12, ACROSS = 8, ABOVE = 14      // 屋内かを見る、横の線の数と長さ、上への長さ (m)
const SPREAD = [0, 6, 14, 24, 38, 56, 80, 115, 160]      // 岸を探す距離 (m)
export const COMPASS = 16      // 岸を探す向きの数

// near まではそのまま、そこから距離に反比例し、far で0
export function loudness(d: number, near: number, far: number) {
  const t = Math.max(0, Math.min(1, (d / far - EDGE) / (1 - EDGE)))
  return near / Math.max(near, d) * (1 - t * t * (3 - 2 * t))
}
// 空気が高い音をけずる (Hz)。遠いほどこもる
export const airy = (d: number) => Math.max(1400, 20000 / (1 + d / 45))

// 間に壁があるか。own = 音を出している物の箱
export function hidden(eye: Point, at: Point, { boxes }: Pick<Place, 'boxes'>, own?: Box) {
  const d = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z)
  if (d < SKIN * 2) return false
  const end = Math.min(own ? enter(eye, at, own) : Infinity, 1 - SKIN / d)
  return boxes.ray(eye, at) < end - .01 / d
}

// 屋内のぐあい (0〜1)。under = 真上にある箱 (屋根)。屋根だけの所は、少しだけこもる
export function shelter(eye: Point, { boxes }: Pick<Place, 'boxes'>): { closed: number; under: Box | null } {
  const up = { ...eye, y: eye.y + ABOVE }, hit = boxes.ray(eye, up)
  if (hit > 1) return { closed: 0, under: null }
  let walls = 0, tops = 0
  for (let n = 0; n < SIDES; n++) {
    const a = n / SIDES * Math.PI * 2, x = eye.x + Math.sin(a) * ACROSS, z = eye.z + Math.cos(a) * ACROSS
    walls += +(boxes.ray(eye, { x, y: eye.y, z }) <= 1)
    if (n % 3 === 0) tops += +(boxes.ray(eye, { x, y: eye.y + ACROSS, z }) <= 1)
  }
  return { closed: .15 + .25 * tops / 4 + .6 * (walls / SIDES) ** 1.5, under: boxes.under(eye, up, eye) }
}

// turn 番目の向きで、海まで何mか。無ければ Infinity。池は数えない
export function seaward({ x, z }: { x: number; z: number }, turn: number, { height }: Pick<Place, 'height'>) {
  const a = turn / COMPASS * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), wet = (d: number) => { const u = x + s * d, v = z + c * d; return !waterAt(u, v) && height(u, v) < 0 }
  for (let n = 0; n < SPREAD.length; n++) if (wet(SPREAD[n]!)) {
    let low = SPREAD[n - 1] ?? 0, high = SPREAD[n]!
    for (let k = 0; k < 4 && n; k++) { const mid = (low + high) / 2; if (wet(mid)) high = mid; else low = mid }
    return high
  }
  return Infinity
}

// まわりの木の多さ (0〜1)
export function woods({ x, z }: { x: number; z: number }, trees: Node[]) {
  let sum = 0
  for (const { stages, stage } of trees) { const t = stages[stage]; if (!t) continue; const d = Math.hypot(t.x - x, t.z - z); if (d < 24) sum += 1 - d / 24 }
  return 1 - Math.exp(-sum / 3)
}
