// 仮の人。硬い部品15個 (形は9種) を、コードで歩かせる。前は -Z。
import * as THREE from 'three'
import { shape } from './models.js'

// 太さは [横, 奥] を下から上へ。原点は関節 (上の端)。頭と胸と腰だけは下の端
const SHAPES = {
  head: { up: true, h: .3, rings: [[.15, .17], [.2, .22], [.21, .24], [.16, .18]], color: 0xc99a72 },
  chest: { up: true, h: .42, rings: [[.32, .2], [.4, .25], [.42, .25], [.3, .18]], color: 0x6b6a4a },
  hips: { up: true, h: .2, rings: [[.32, .21], [.34, .22], [.32, .2]], color: 0x4a4238 },
  upperarm: { h: .31, rings: [[.1, .1], [.12, .12], [.14, .14]], color: 0x6b6a4a },
  forearm: { h: .28, rings: [[.08, .08], [.1, .1], [.1, .1]], color: 0xc99a72 },
  hand: { h: .13, rings: [[.06, .09], [.09, .11], [.07, .08]], color: 0x3a3029 },
  thigh: { h: .43, rings: [[.14, .14], [.17, .18], [.18, .19]], color: 0x4a4238 },
  shin: { h: .43, rings: [[.1, .11], [.13, .14], [.13, .13]], color: 0x4a4238 },
  foot: { h: .1, rings: [[.11, .28], [.11, .26], [.09, .14]], color: 0x2c2520, forward: .06 },
}
export const PARTS = ['head', 'chest', 'hips', 'upperarm', 'upperarm', 'forearm', 'forearm', 'hand', 'hand', 'thigh', 'thigh', 'shin', 'shin', 'foot', 'foot']

export function personModels(find) {
  const out = {}
  for (const [name, s] of Object.entries(SHAPES))
    out[`person_${name}`] = { lods: [[14, 3], [8, 1], [4, .5]].map(([sides, fine]) => tube(s, sides, fine, find(s.color))), error: [.012, .04] }
  return out
}

function tube({ h, rings, up, forward = 0 }, sides, fine, [u, v]) {
  const steps = fine < 1 ? 1 : (rings.length - 1) * fine, pos = [], normal = [], index = []
  const ring = t => {
    const f = Math.min(t * (rings.length - 1), rings.length - 1.0001), i = Math.floor(f)
    return [0, 1].map(k => THREE.MathUtils.lerp(rings[i][k], rings[i + 1][k], f - i))
  }
  const point = (a, t, size = 1) => {
    const [w, d] = ring(t), c = Math.cos(a), s = Math.sin(a), box = Math.max(Math.abs(c), Math.abs(s)) ** .6      // 角ばった丸
    return new THREE.Vector3(c / box * w / 2 * size, (up ? t : t - 1) * h, s / box * d / 2 * size - forward)
  }
  const face = (...p) => {
    const n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize()
    for (let k = 2; k < p.length; k++) index.push(pos.length / 3, pos.length / 3 + k - 1, pos.length / 3 + k)
    for (const q of p) { pos.push(...q); normal.push(n.x * 127, n.y * 127, n.z * 127, 0) }
  }
  const angle = i => (i + .5) / sides * Math.PI * 2
  for (let i = 0; i < sides; i++) for (let j = 0; j < steps; j++) {
    const a = angle(i), b = angle(i + 1), t0 = j / steps, t1 = (j + 1) / steps
    face(point(a, t0), point(a, t1), point(b, t1), point(b, t0))
  }
  const all = Array.from({ length: sides }, (_, i) => angle(i))
  face(...all.map(a => point(a, 1)).reverse())
  face(...all.map(a => point(a, 0)))
  const uv = new Uint16Array(pos.length / 3 * 2).map((_, i) => (i % 2 ? v : u) * 65535)
  return shape(new Float32Array(pos), new Int8Array(normal), uv, new Uint16Array(index))
}

const M = () => new THREE.Matrix4()
const base = M(), hips = M(), chest = M(), a = M(), b = M(), c = M(), turn = M()
const joint = (out, from, x, y, z, rx, rz = 0) => out.makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z).premultiply(from)

// 15個の部品と銃の置き場を、put(番号, 行列) で渡す。銃は15番
export function pose({ x, y, z, face, speed, phase }, time, put) {
  const w = (time * speed * 1.9 + phase), go = speed ? 1 : 0
  base.makeRotationY(face).setPosition(x, y + .93 + go * .03 * Math.cos(w * 2), z)
  put(2, hips.copy(base))
  put(1, joint(chest, hips, 0, .17, 0, -.06 - go * .08))
  put(0, joint(a, chest, 0, .46, -.01, .06))
  for (const s of [0, 1]) {
    const side = s ? 1 : -1, swing = Math.sin(w + s * Math.PI) * go
    // 腕は銃を構える形
    put(3 + s, joint(a, chest, side * .25, .38, 0, s ? .55 : 1.0, side * -.28))
    put(5 + s, joint(b, a, 0, -.3, 0, s ? 1.35 : .75, side * -.35))
    put(7 + s, joint(c, b, 0, -.27, 0, 0))
    put(9 + s, joint(a, hips, side * .1, .02, 0, swing * .6))
    put(11 + s, joint(b, a, 0, -.42, 0, -Math.max(0, -Math.cos(w + s * Math.PI)) * .9 * go - .04))
    put(13 + s, joint(c, b, 0, -.4, 0, 0))
  }
  put(15, joint(turn, chest, .1, .2, -.38, .06))
}
