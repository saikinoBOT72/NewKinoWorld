// 弾の動きと当たり。サーバーの判定と、画面に見える弾が同じこれを使う。
import arms from '#content/weapons.json' with { type: 'json' }
import type { Point } from './boxes.ts'
import { damage } from './damage.ts'
import { WEAPONS } from './hands.ts'
import type { Place } from './move.ts'
import { BONES, PARTS, pose } from './pose.ts'
import type { Person, Shot } from './protocol.ts'
import { spin, type Turn } from './turn.ts'

const G = arms.gravity, PROBE = 1, THICK = .02, DEG = Math.PI / 180      // 地面を調べる間かく (m)、弾の太さ

export interface Bullet extends Point { vx: number; vy: number; vz: number; age: number; flown: number; weapon: number; power: number }

// 番号から決まる乱数。画面とサーバーで、同じ番号なら同じ散り方になる
export function dice(seed: number) {
  return () => {
    seed = seed + 0x6d2b79f5 | 0
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

export function bullets(s: Shot): Bullet[] {
  const w = WEAPONS[s.weapon]!, random = dice(s.seed), speed = w.speed * s.power
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw), p = Math.cos(s.pitch), q = Math.sin(s.pitch)
  return Array.from({ length: w.pellets }, () => {
    const far = Math.tan(Math.sqrt(random()) * s.spread * DEG), turn = random() * Math.PI * 2, r = Math.cos(turn) * far, u = Math.sin(turn) * far
    const x = -n * p + c * r + n * q * u, y = q + p * u, z = -c * p - n * r + c * q * u, k = speed / Math.hypot(x, y, z)
    return { x: s.x, y: s.y, z: s.z, vx: x * k, vy: y * k, vz: z * k, age: 0, flown: 0, weapon: s.weapon, power: s.power }
  })
}

// dt 秒ぶん飛ばし、通った線の始まりを返す
export function fly(b: Bullet, dt: number): Point {
  const from = { x: b.x, y: b.y, z: b.z }
  b.x += b.vx * dt
  b.y += b.vy * dt - G * dt * dt / 2
  b.z += b.vz * dt
  b.vy -= G * dt
  b.age += dt
  b.flown += Math.hypot(b.x - from.x, b.y - from.y, b.z - from.z)
  return from
}
export const spent = (b: Bullet) => b.age > WEAPONS[b.weapon]!.life

export const along = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t })

// 線 a→b が地面か箱に当たる所 (0〜1)。当たらなければ Infinity
export function wall(a: Point, b: Point, { height, boxes }: Place) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / PROBE) || 1, under = (t: number) => { const p = along(a, b, t); return p.y < height(p.x, p.z) }
  for (let n = 1; n <= steps; n++) {
    if (!under(n / steps)) continue
    let low = (n - 1) / steps, high = n / steps
    for (let k = 0; k < 10; k++) { const t = (low + high) / 2; if (under(t)) high = t; else low = t }
    return Math.min(high, boxes.ray(a, b))
  }
  return boxes.ray(a, b)
}

// 線 a→b が人に当たる所と、当たった部分 (手足0、胴1、頭2)。体の15の部分を、その時の姿勢のまま調べる。姿勢の計算は、弾が体のすぐそばを通るときだけ
const ROUND = 1, TALL = 2.1, DEEP = .6      // 調べる太さと高さ (m)。腕を抜けて DEEP の中で胴か頭にも当たるなら、そちらに当たったことにする
export type Mark = Omit<Person, 'id' | 'hat' | 'wear'>
export function struck(a: Point, b: Point, man: Mark): { t: number; zone: number } | null {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, x = a.x - man.x, y = a.y - man.y, z = a.z - man.z
  if (Math.min(y, y + dy) > TALL || Math.max(y, y + dy) < -.3) return null
  const flat = dx * dx + dz * dz, pass = flat ? Math.max(0, Math.min(1, -(x * dx + z * dz) / flat)) : 0
  if ((x + dx * pass) ** 2 + (z + dz * pass) ** 2 > ROUND * ROUND) return null
  // 体の軸へ直す (前が +Z)
  const c = Math.cos(man.yaw), s = Math.sin(man.yaw), from: [number, number, number] = [-(x * c - z * s), y, -(x * s + z * c)], way: [number, number, number] = [-(dx * c - dz * s), dy, -(dx * s + dz * c)]
  const { spots, ways } = pose(man), more = 1 + DEEP / (Math.hypot(dx, dy, dz) || 1), hits: { t: number; zone: number }[] = []
  for (let n = 0; n < BONES.length; n++) {
    const p = spots[n]!, q = ways[n]!, back: Turn = [-q[0], -q[1], -q[2], q[3]], o = spin(back, [from[0] - p[0], from[1] - p[1], from[2] - p[2]]), d = spin(back, way), { zone, low, high, wide, deep, at, lean } = PARTS[n]!
    // だ円の筒を、まっすぐな太さ1の筒に直して数える
    const w = wide + THICK, e = deep + THICK, ux = (d[0] - lean[0] * d[1]) / w, uz = (d[2] - lean[1] * d[1]) / e, px = (o[0] - at[0] - lean[0] * o[1]) / w, pz = (o[2] - at[1] - lean[1] * o[1]) / e
    const A = ux * ux + uz * uz, B = px * ux + pz * uz, C = px * px + pz * pz - 1, D = B * B - A * C
    if (A > 1e-9 ? D < 0 : C > 0) continue
    let near = 0, far = more
    if (A > 1e-9) { const r = Math.sqrt(D); near = Math.max(near, (-B - r) / A); far = Math.min(far, (-B + r) / A) }
    if (Math.abs(d[1]) > 1e-9) { const j = (low - o[1]) / d[1], k = (high - o[1]) / d[1]; near = Math.max(near, Math.min(j, k)); far = Math.min(far, Math.max(j, k)) } else if (o[1] < low || o[1] > high) continue
    if (near <= far) hits.push({ t: near, zone })
  }
  const t = Math.min(...hits.map(h => h.t))
  return t <= 1 ? { t, zone: Math.max(...hits.filter(h => h.t <= t + more - 1).map(h => h.zone)) } : null
}

// 人の減る体力。遠いほど弱い
export const wound = (b: Bullet, zone: number) => strike(b, 'flesh', WEAPONS[b.weapon]!.zones[zone])
// 物の減るHP。by = 適正の表の列
export function strike(b: Bullet, by: string, zone = 1) {
  const w = WEAPONS[b.weapon]!, [near, far, rest] = w.far as [number, number, number], t = Math.max(0, Math.min(1, (b.flown - near) / (far - near)))
  return damage(w, by, zone, b.power, 1 + (rest - 1) * t)
}
