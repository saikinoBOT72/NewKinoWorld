// 島の地面を描く。近くは細かく、遠くは粗い四角に分け、見えた四角だけ形を作る。
import { Box3, BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial, Vector3 } from 'three'
import type { Land } from '#shared/land.ts'
import { paint } from './paint.ts'

const GRID = 32, TOP = 1024      // 1つの四角は32×32。いちばん大きい四角は1024m

// 四角1つ。error = 粗くしたことによる高さのずれ
interface Tile { i0: number; j0: number; size: number; error: number; low: number; high: number; kids: Tile[]; box: Box3; mesh: Mesh | null }

export class Ground {
  group = new Group()
  #land: Land
  #material: MeshLambertMaterial
  #roots: Tile[] = []
  #shown: Mesh[] = []

  constructor(land: Land, sharp: number) {
    this.#land = land
    this.#material = new MeshLambertMaterial({ map: paint(land, sharp), flatShading: true })
    // 垂れ幕はまっすぐ縦なので、地面と同じ明るさにして目立たなくする
    this.#material.onBeforeCompile = s => {
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        if (!(abs(dot(normal, viewMatrix[1].xyz)) > .01)) normal = viewMatrix[1].xyz;`)
    }
    const size = TOP / land.step
    for (let j = 0; j < land.points - 1; j += size) for (let i = 0; i < land.points - 1; i += size) this.#roots.push(this.#tile(i, j, size))
  }

  // scale = 1mが1m先で何画素か、sloppy = 何画素のずれまで許すか
  update(eye: Vector3, scale: number, sloppy: number) {
    for (const m of this.#shown) m.visible = false
    this.#shown = []
    const walk = (t: Tile) => {
      if (t.kids.length && t.error * scale / Math.max(1, t.box.distanceToPoint(eye)) > sloppy) return t.kids.forEach(walk)
      t.mesh ??= this.#build(t)
      t.mesh.visible = true
      this.#shown.push(t.mesh)
    }
    this.#roots.forEach(walk)
  }

  #tile(i0: number, j0: number, size: number): Tile {
    const { points: N, heights: h, half, step } = this.#land, s = size / GRID, kids: Tile[] = []
    let error = 0, low = Infinity, high = -Infinity
    if (s > 1) {
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) kids.push(this.#tile(i0 + a * size / 2, j0 + b * size / 2, size / 2))
      for (let j = 0; j < size; j += s / 2) for (let i = 0; i < size; i += s / 2) {
        const a = i % s, b = j % s
        if (!a && !b) continue
        const k = (j0 + j) * N + i0 + i, o = (a && b ? N - 1 : a ? 1 : N) * s / 2
        error = Math.max(error, Math.abs(h[k]! - (h[k + o]! + h[k - o]!) / 2))
      }
      for (const k of kids) { error = Math.max(error, k.error); low = Math.min(low, k.low); high = Math.max(high, k.high) }
    } else for (let j = j0; j <= j0 + size; j++) for (let i = i0; i <= i0 + size; i++) { const y = h[j * N + i]!; low = Math.min(low, y); high = Math.max(high, y) }
    const box = new Box3(new Vector3(i0 * step - half, low, j0 * step - half), new Vector3((i0 + size) * step - half, high, (j0 + size) * step - half))
    return { i0, j0, size, error, low, high, kids, box, mesh: null }
  }

  // まわりに垂れ幕を付け、粗さの違う隣とのすき間をかくす
  #build({ i0, j0, size, error }: Tile) {
    const { points: N, heights: h, half, step } = this.#land, s = size / GRID, n = GRID + 1
    const edge: [number, number][] = [], pos: number[] = [], uv: number[] = [], index: number[] = []
    const put = (i: number, j: number, drop: number) => {
      const a = i0 + i * s, b = j0 + j * s
      pos.push(a * step - half, h[b * N + a]! - drop, b * step - half)
      uv.push((a + .5) / N, (b + .5) / N)
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) put(i, j, 0)
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const a = j * n + i; index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1) }
    for (let i = 0; i < GRID; i++) edge.push([i, 0])
    for (let j = 0; j < GRID; j++) edge.push([GRID, j])
    for (let i = GRID; i > 0; i--) edge.push([i, GRID])
    for (let j = GRID; j > 0; j--) edge.push([0, j])
    for (const [i, j] of edge) put(i, j, 1 + error + s * step * .5)
    edge.forEach(([i, j], e) => {
      const next = (e + 1) % edge.length, [x, y] = edge[next]!, a = j * n + i, b = y * n + x, c = n * n + e, d = n * n + next
      index.push(a, b, c, b, d, c)
    })
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    g.setIndex(index)
    g.computeBoundingSphere()
    const mesh = new Mesh(g, this.#material)
    this.group.add(mesh)
    return mesh
  }
}
