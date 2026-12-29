// 弾の動きと当たり。サーバーの判定と、画面に見える弾が同じこれを使う。
import body from '#content/body.json' with { type: 'json' }
import arms from '#content/weapons.json' with { type: 'json' }
import type { Point } from './boxes.ts'
import { damage } from './damage.ts'
import { WEAPONS } from './hands.ts'
import type { Place } from './move.ts'
import type { Shot } from './protocol.ts'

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

// 線 a→b が人に当たる所と、当たった部分 (手足0、胴1、頭2)
export function struck(a: Point, b: Point, man: Point & { crouch: boolean }): { t: number; zone: number } | null {
  let best: { t: number; zone: number } | null = null
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, x = a.x - man.x, y = a.y - man.y, z = a.z - man.z, A = dx * dx + dz * dz, B = x * dx + z * dz
  ;(man.crouch ? body.crouch : body.stand).parts.forEach(([low, high, radius], zone) => {
    const C = x * x + z * z - (radius! + THICK) ** 2, D = B * B - A * C
    if (A ? D < 0 : C > 0) return
    const reach = Math.sqrt(D), up = [(low! - y) / dy, (high! - y) / dy]
    if (!dy && (y < low! || y > high!)) return
    const from = Math.max(0, A ? (-B - reach) / A : 0, dy ? Math.min(...up) : 0), to = Math.min(1, A ? (-B + reach) / A : 1, dy ? Math.max(...up) : 1)
    if (from <= to && (!best || from < best.t)) best = { t: from, zone }
  })
  return best
}

// 人の減る体力。遠いほど弱い
export const wound = (b: Bullet, zone: number) => strike(b, 'flesh', WEAPONS[b.weapon]!.zones[zone])
// 物の減るHP。by = 適正の表の列
export function strike(b: Bullet, by: string, zone = 1) {
  const w = WEAPONS[b.weapon]!, [near, far, rest] = w.far as [number, number, number], t = Math.max(0, Math.min(1, (b.flown - near) / (far - near)))
  return damage(w, by, zone, b.power, 1 + (rest - 1) * t)
}
