// 電気の扉開け。1枚の扉の戸口の、扉の上に付く。どの戸口のどちら側に付くか、どの扉を動かすか、腕と溝の鉄がどこを向くか。サーバーと画面が同じこれを使う。長さの単位は m。
import type { Box, Point } from './boxes.ts'
import { ONE, hang } from './door.ts'
import { WAYS } from './mount.ts'
import type { Place } from './move.ts'
import { PIECES, center, type Piece } from './piece.ts'
import { along, wall } from './shot.ts'
import type { Spot, Station } from './station.ts'

const STEP = .25, OUT = .5, UP = 2, HALF = [.5, .25] as const      // 置く刻み、壁の真ん中から施設の真ん中まで、扉の底から施設の底まで、施設の幅と奥行の半分
const SIDE = .3, FRONT = .34, LONG = .54, BASE = Math.atan2(FRONT, Math.sqrt(LONG ** 2 - FRONT ** 2)), SAME = .01      // 腕の軸の、真ん中からちょうつがいの方へと、壁の真ん中から手前への位置。腕の長さと、モデルでの腕の向き (modelsouko の prop_door_opener.py と同じ)
const isWay = (p: Piece) => PIECES[p.kind]!.id === 'doorway', isLeaf = (p: Piece) => PIECES[p.kind]!.shape === 'door'

// その戸口か扉の上の、from のいる側
export function over(p: Piece, from: { x: number; z: number }): Required<Omit<Spot, 'size'>> {
  const { x, y, z } = center(p.kind, p), odd = p.turn % 2 > 0, turn = odd ? from.x > x ? 1 : 3 : from.z > z ? 0 : 2, [nx, nz] = WAYS[turn]!
  return { i: Math.round((x + nx * OUT - HALF[+odd]!) / STEP), j: Math.round((z + nz * OUT - HALF[+!odd]!) / STEP), h: Math.round((y + UP) / STEP), turn }
}
// 線 a→b で見ている戸口か扉の上。どちらでもなければ null
export function above(a: Point, b: Point, place: Place): Required<Omit<Spot, 'size'>> | null {
  const t = wall(a, b, place), p = t <= 1 && place.boxes.ray(a, b) <= t ? place.boxes.under(a, b, along(a, b, t))?.of : null
  return p && (isWay(p) || isLeaf(p)) ? over(p, a) : null
}

const found = (s: Station, { boxes }: Place, ok: (p: Piece) => boolean): Piece | undefined => {
  const [nx, nz] = WAYS[s.turn]!, x = s.x - nx * OUT, z = s.z - nz * OUT
  return boxes.near(x, z, 1, s.y - UP, s.y + 1).map((b: Box) => b.of).find(p => { if (!p || !ok(p)) return false; const c = center(p.kind, p); return p.turn % 2 === s.turn % 2 && Math.hypot(c.x - x, c.z - z, c.y + UP - s.y) < SAME })
}
// 戸口の真上に付いているか
export const hooked = (s: Station, place: Place) => !!found(s, place, isWay)
// 動かす扉
export const doorOf = (s: Station, place: Place) => found(s, place, isLeaf)

// 施設から見た、腕の軸と、扉にかぶせた溝の鉄の、位置 (右と手前) と向き。angle = 扉が閉じた所から回った角度 (door.ts の SWING)。腕の先は、溝の中をすべる。far = ちょうつがいから、腕の先まで
export function limbs(s: Station, p: Piece, angle: number) {
  const mid = center(p.kind, p), pin = hang(mid, p.turn, 0, ONE), side = SIDE / -ONE.hinge, [nx, nz] = WAYS[s.turn]!, way = p.turn * Math.PI / 2 + angle, u = Math.cos(way), v = -Math.sin(way)
  const x = mid.x + nx * FRONT + (pin.x - mid.x) * side, z = mid.z + nz * FRONT + (pin.z - mid.z) * side, a = pin.x - x, b = pin.z - z, k = a * u + b * v, far = Math.sqrt(k * k - a * a - b * b + LONG ** 2) - k
  const own = s.turn * Math.PI / 2, c = Math.cos(own), n = Math.sin(own), put = (x: number, z: number, turn: number) => ({ x: (x - s.x) * c - (z - s.z) * n, z: (x - s.x) * n + (z - s.z) * c, turn: turn - own })
  return { arm: put(x, z, Math.atan2(-(b + far * v), a + far * u) - BASE), rail: put(pin.x, pin.z, way), far }
}
// 扉が無いときの、腕の向き。壁にそう
export const IDLE = -BASE
