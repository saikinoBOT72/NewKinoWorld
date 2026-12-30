// 見た目のすき間: 本物の形で、段階をばらばらに混ぜた3階建てと屋根を組み、部屋の中から継ぎ目へ線を飛ばす。1本でも外や上下の階へ抜けたら、すき間がある。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { Boxes } from '#shared/boxes.ts'
import { Frame } from '#shared/frame.ts'
import { GRADES, PIECES } from '#shared/piece.ts'
import { seeded } from '../../shared/test/fake.ts'

type V = [number, number, number]
interface Solid { name: string; at: Float32Array; lo: V; hi: V }      // at = 面の角を3つずつ並べた物
const N = 3, FLOORS = 3, W = N * 1.5, RAYS = 1500, NEAR = .03      // 部屋の幅 (枚)、階、部屋の幅 (m)、1つの家の1種類の継ぎ目へ飛ばす数、継ぎ目からのずれ (m)
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }), shapes = new Map<string, number[]>()

async function shape(name: string, lod: number) {
  const key = `${name} ${lod}`, was = shapes.get(key), out: number[] = [], v: V = [0, 0, 0]
  if (was) return was
  for (const node of (await io.readBinary(readFileSync(new URL(`../../../assets/models/${name}.glb`, import.meta.url)))).getRoot().listNodes()) {
    if (Number(node.getName().match(/_LOD(\d)$/)?.[1] ?? 0) !== lod) continue
    const m = node.getWorldMatrix()
    for (const p of node.getMesh()!.listPrimitives()) for (const i of p.getIndices()!.getArray()!) { p.getAttribute('POSITION')!.getElement(i, v); for (let k = 0; k < 3; k++) out.push(m[k]! * v[0] + m[4 + k]! * v[1] + m[8 + k]! * v[2] + m[12 + k]!) }
  }
  shapes.set(key, out)
  return out
}
async function solid(name: string, lod: number, x: number, y: number, z: number, turn = 0): Promise<Solid> {
  const from = await shape(name, lod), at = new Float32Array(from.length), c = [1, 0, -1, 0][turn]!, s = [0, 1, 0, -1][turn]!, lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < at.length; i += 3) {
    at[i] = c * from[i]! + s * from[i + 2]! + x; at[i + 1] = from[i + 1]! + y; at[i + 2] = c * from[i + 2]! - s * from[i]! + z
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, at[i + k]!); hi[k] = Math.max(hi[k]!, at[i + k]!) }
  }
  return { name, at, lo, hi }
}
// 点 o から d へ、far までに面があるか
function stops({ at, lo, hi }: Solid, o: V, d: V, far: number) {
  let from = 0, to = far
  for (let k = 0; k < 3; k++) { const s = (lo[k]! - o[k]!) / d[k]!, t = (hi[k]! - o[k]!) / d[k]!; from = Math.max(from, Math.min(s, t)); to = Math.min(to, Math.max(s, t)) }
  if (from > to) return false
  for (let i = 0; i < at.length; i += 9) {
    const x = at[i]!, y = at[i + 1]!, z = at[i + 2]!, ax = at[i + 3]! - x, ay = at[i + 4]! - y, az = at[i + 5]! - z, bx = at[i + 6]! - x, by = at[i + 7]! - y, bz = at[i + 8]! - z
    const px = d[1] * bz - d[2] * by, py = d[2] * bx - d[0] * bz, pz = d[0] * by - d[1] * bx, size = ax * px + ay * py + az * pz, tx = o[0] - x, ty = o[1] - y, tz = o[2] - z, u = (tx * px + ty * py + tz * pz) / size
    if (!(u >= 0 && u <= 1)) continue
    const qx = ty * az - tz * ay, qy = tz * ax - tx * az, qz = tx * ay - ty * ax, v = (d[0] * qx + d[1] * qy + d[2] * qz) / size, t = (bx * qx + by * qy + bz * qz) / size
    if (v >= 0 && u + v <= 1 && t > 0 && t <= far) return true
  }
  return false
}
function yard(random: () => number) {
  const frame = new Frame({ height: () => 1, boxes: new Boxes() })
  let id = 0
  const add = (name: string, i: number, h: number, j: number, turn = 0) => { const grade = Math.floor(random() * GRADES.length); frame.add({ id: ++id, kind: PIECES.findIndex(p => p.id === name), grade, hp: 1, open: 0, lock: 0, i, h, j, turn }) }
  const solids = async (lod: number) => [...await Promise.all(frame.all.map(p => solid(p.model, lod, p.x, p.y, p.z, p.turn))), ...await Promise.all([...frame.posts.all.values()].map(p => solid(p.name, lod, p.x, p.y, p.z)))]
  return { add, solids }
}
// eye から to の方へ見て、low〜high の箱を出るまでに止まらなければ、抜けた所の名前
function leak(all: Solid[], eye: V, to: V, low: V, high: V) {
  const d = to.map((v, k) => v - eye[k]! || 1e-9) as V, far = Math.min(...d.map((v, k) => ((v > 0 ? high : low)[k]! - eye[k]!) / v))
  return all.some(s => stops(s, eye, d, far)) ? null : all.filter(s => to.every((v, k) => v > s.lo[k]! - .1 && v < s.hi[k]! + .1)).map(s => s.name).join(' と ')
}

test('段階を混ぜて積んでも、床、壁、角の継ぎ目から、外も上下の階も見えない。遠くの形でも同じ', async () => {
  const random = seeded(5), any = (a: number, b: number) => a + random() * (b - a)
  for (let lod = 0; lod < 3; lod++) for (let round = 0; round < 3; round++) {
    const { add, solids } = yard(random), flip = () => random() < .5 ? 2 : 0
    for (let k = 0; k < FLOORS; k++) for (let a = 0; a < N; a++) {
      for (let b = 0; b < N; b++) { if (!k) add('base', a * 3, 1, b * 3); add('floor', a * 3, 7 + k * 6, b * 3) }
      for (const end of [0, N * 3]) { add('wall', a * 3, 2 + k * 6, end, flip()); add('wall', end, 2 + k * 6, a * 3, 1 + flip()) }
    }
    const all = await solids(lod)
    for (let n = 0; n < RAYS; n++) {
      const low = 1 + Math.floor(random() * FLOORS) * 3, off = any(-NEAR, NEAR), seam = (1 + Math.floor(random() * (N - 1))) * 1.5 + off, side = (u: number, y: number): V => [[u, y, 0], [u, y, W], [0, y, u], [W, y, u]][Math.floor(random() * 4)] as V, slab = (y: number): V => random() < .5 ? [seam, y, any(.3, W - .3)] : [any(.3, W - .3), y, seam]
      const targets = { 床: slab(low - .25), 天井: slab(low + 2.75), 壁の継ぎ目: side(seam, any(low, low + 2.5)), 壁の下: side(any(.3, W - .3), low + off), 壁の上: side(any(.3, W - .3), low + 2.5 + off), 角: [random() < .5 ? off : W - off, any(low - .1, low + 2.6), random() < .5 ? off : W + off] as V }
      for (const [what, to] of Object.entries(targets)) assert.equal(leak(all, [any(.5, W - .5), any(low + .3, low + 2.2), any(.5, W - .5)], to, [-.35, low - .55, -.35], [W + .35, low + 3.05, W + .35]), null, `${what} ${to.map(v => v.toFixed(2))} 細かさ ${lod}`)
    }
  }
})

test('屋根の継ぎ目から、空が見えない', async () => {
  const random = seeded(6), any = (a: number, b: number) => a + random() * (b - a)
  for (let lod = 0; lod < 3; lod++) for (let round = 0; round < 3; round++) {
    const { add, solids } = yard(random)
    for (let a = 0; a < N; a++) for (let k = 0; k < 2; k++) add('roof', a * 3, 2 + k * 3, 3 - k * 3, 0)
    const all = await solids(lod)
    for (let n = 0; n < RAYS; n++) {
      const across = n % 2 > 0, x = across ? any(.3, W - .3) : (1 + Math.floor(random() * (N - 1))) * 1.5 + any(-NEAR, NEAR), z = across ? 1.5 + any(-NEAR, NEAR) : any(.4, 2.6), to: V = [x, 1 + 3 - z, z]
      assert.equal(leak(all, [x + any(-.5, .5), to[1] - any(.6, 1), z + any(-.3, .3)], to, [-9, 0, -9], [9, 9, 9]), null, `${to.map(v => v.toFixed(2))} 細かさ ${lod}`)
    }
  }
})
