// 1軒の家を、遠くから見る1つの塊にする。上、横、下 (足の間) へ線を飛ばし、外から見えない面を捨てる。
import * as THREE from 'three'
import { shape } from './models.js'

export const ERROR = .085      // 遠くの形のずれ (m)
const CELL = .25, IN = .15
const DIRS = [[0, 1, 0]]
for (let a = 0; a < 8; a++) for (const e of [-.55, 0, .55]) DIRS.push([Math.cos(a * Math.PI / 4) * Math.cos(e), Math.sin(e), Math.sin(a * Math.PI / 4) * Math.cos(e)])

export function lumpOf(items, models, material, main, shadow) {
  const { all, cast, box } = build(items, models)
  const mesh = new THREE.Mesh(all, material), shade = new THREE.Mesh(cast, material)
  mesh.receiveShadow = shade.castShadow = true
  for (const m of [mesh, shade]) m.frustumCulled = m.matrixAutoUpdate = false
  main.add(mesh); shadow.add(shade)
  return { mesh, cast: shade, box, ball: box.getBoundingSphere(new THREE.Sphere()) }
}

function build(items, models) {
  const faces = [], p = new THREE.Vector3(), box = new THREE.Box3()
  for (const item of items) {
    const g = models[item.name].lods[2], { position, normal, uv } = g.attributes, solid = item.name.startsWith('building')
    item.lumped = true
    for (let i = 0; i < g.index.count; i += 3) {
      const ids = [0, 1, 2].map(k => g.index.getX(i + k)), pos = ids.map(v => p.fromBufferAttribute(position, v).applyMatrix4(item.matrix).toArray())
      faces.push({ solid, pos, n: p.fromBufferAttribute(normal, ids[0]).transformDirection(item.matrix).toArray(), uv: ids.flatMap(v => [uv.array[v * 2], uv.array[v * 2 + 1]]) })
      for (const v of pos) box.expandByPoint(p.fromArray(v))
    }
  }
  const lo = box.min.toArray().map(v => Math.floor(v / CELL) - 2), size = box.max.toArray().map((v, k) => Math.ceil(v / CELL) + 2 - lo[k])
  const full = new Uint8Array(size[0] * size[1] * size[2])
  const cell = (x, y, z) => {
    const i = Math.floor(x / CELL) - lo[0], j = Math.floor(y / CELL) - lo[1], k = Math.floor(z / CELL) - lo[2]
    return i < 0 || j < 0 || k < 0 || i >= size[0] || j >= size[1] || k >= size[2] ? -1 : (k * size[1] + j) * size[0] + i
  }
  for (const { solid, pos: [a, b, c] } of faces) {
    if (!solid) continue
    const n = Math.ceil(Math.max(gap(a, b), gap(b, c), gap(c, a)) / .2)
    for (let s = 0; s <= n; s++) for (let t = 0; s + t <= n; t++) full[cell(...a.map((v, k) => v + (b[k] - v) * s / n + (c[k] - v) * t / n))] = 1
  }
  // 面のすぐ前の升目は、柱や飾りが少しかかっていても通す。止めると、柱の横の壁が消える
  const seen = ({ pos: [a, b, c], n }) => {
    const o = a.map((v, k) => (v + b[k] + c[k]) / 3 + n[k] * (CELL + .01))
    return DIRS.some(d => {
      if (d[0] * n[0] + d[1] * n[1] + d[2] * n[2] < .15) return false
      for (let s = 0; ; s += .2) {
        const at = cell(o[0] + d[0] * s, o[1] + d[1] * s, o[2] + d[2] * s)
        if (at < 0) return true
        if (full[at] && s > CELL) return false
      }
    })
  }
  const out = faces.filter(seen)
  // 影用は少し内へ寄せる。へこんだ所に、にせの影が付かないように
  return { all: join(out, 0), cast: join(out.filter(f => f.solid), IN), box }
}
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

function join(faces, inset) {
  const pos = [], normal = [], uv = [], index = [], made = new Map()
  for (const { pos: q, n, uv: t } of faces) for (let k = 0; k < 3; k++) {
    const v = q[k].map((c, j) => c - n[j] * inset), key = `${v.map(c => Math.round(c * 500))},${t[k * 2]},${t[k * 2 + 1]},${n.map(c => Math.round(c * 9))}`
    if (!made.has(key)) { made.set(key, pos.length / 3); pos.push(...v); normal.push(...n.map(c => c * 127), 0); uv.push(t[k * 2], t[k * 2 + 1]) }
    index.push(made.get(key))
  }
  return shape(new Float32Array(pos), new Int8Array(normal), new Uint16Array(uv), new (pos.length / 3 > 65535 ? Uint32Array : Uint16Array)(index))
}
