// 描く方式B: 全部の形を1つの入れ物に入れ、1回の呼び出し (multi draw) で描く。動く物と動かない物で2つ。
import * as THREE from 'three'

export function batched(pools, material, main, shadow) {
  const sets = [false, true].map(moves => set(pools.filter(p => !!p.moves === moves), material, moves))
  for (const s of sets) { main.add(s.mesh); shadow.add(s.twin) }
  const of = p => sets[+!!p.moves]
  return {
    begin() { for (const s of sets) for (const l of s.lists) l.count = 0 },
    put(p, lod, i, cast) {
      const { start, count } = p.ids[lod], l = of(p).lists[+cast]
      if (!count) return
      l.starts[l.count] = start; l.counts[l.count] = count; l.which[l.count++] = p.first + i
      p.used[+cast] += count / 3
    },
    end() {
      for (const p of pools) { p.shown = p.used; p.used = [0, 0]; if (p.moves) p.items.forEach((item, i) => of(p).mesh.setMatrixAt(p.first + i, item.matrix)) }
      for (const s of sets) { s.mesh.visible = s.lists[0].count > 0; s.twin.visible = s.lists[1].count > 0 }
    },
    tris: (p, cast) => p.shown[+cast],
    dispose() { for (const s of sets) s.mesh.dispose() },
  }
}

function set(pools, material) {
  const items = pools.reduce((n, p) => n + p.items.length, 0), shapes = pools.flatMap(p => p.model.lods)
  const mesh = new THREE.BatchedMesh(items, shapes.reduce((n, g) => n + g.attributes.position.count, 0), shapes.reduce((n, g) => n + g.index.count, 0), material)
  const bytes = mesh.geometry.index?.array.BYTES_PER_ELEMENT
  let first = 0
  for (const p of pools) {
    const geometry = p.model.lods.map(g => g.index.count ? mesh.addGeometry(g) : -1)
    p.first = first
    p.used = [0, 0]
    for (const item of p.items) mesh.setMatrixAt(mesh.addInstance(geometry[0]), item.matrix)
    first += p.items.length
    p.ids = geometry.map(id => id < 0 ? { count: 0 } : mesh.getGeometryRangeAt(id))
  }
  const size = bytes ?? mesh.geometry.index.array.BYTES_PER_ELEMENT
  for (const p of pools) for (const r of p.ids) r.start *= size
  const lists = [0, 1].map(() => ({ count: 0, starts: new Int32Array(items), counts: new Int32Array(items), which: new Uint32Array(items) }))

  // three.js の選び方のかわりに、draw.js が選んだ一覧をそのまま使う
  const use = (m, l) => {
    m._multiDrawStarts = l.starts; m._multiDrawCounts = l.counts; m._multiDrawCount = l.count; m._multiDrawBytesPerElement = size
    m._indirectTexture.image.data.set(l.which.subarray(0, l.count))
    m._indirectTexture.needsUpdate = true
  }
  const twin = new THREE.BatchedMesh(items, 3, 3, material)      // 影用。形と位置は本体と同じ物を使う
  twin.geometry = mesh.geometry
  twin._matricesTexture = mesh._matricesTexture
  for (const [n, m] of [mesh, twin].entries()) {
    m._updateDrawParameters = () => use(m, lists[n])
    m.frustumCulled = false
    m.receiveShadow = !n
    m.castShadow = !!n
  }
  return { mesh, twin, lists }
}
