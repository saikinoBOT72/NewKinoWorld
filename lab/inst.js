// 描く方式A: 同じ形ごとに1回の呼び出し。見える物の位置だけを毎回つめ直す。
import * as THREE from 'three'

export function instanced(pools, material, main, shadow) {
  const all = []
  for (const p of pools) p.slots = [main, shadow].map(group => p.model.lods.map((g, n) => {
    if (!g.index.count || (group === shadow && !n)) return null
    const m = new THREE.InstancedMesh(g, material, p.items.length)
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    m.frustumCulled = m.matrixAutoUpdate = false
    m.receiveShadow = group === main
    m.castShadow = group === shadow
    group.add(m)
    all.push(m)
    return m
  }))
  return {
    begin() { for (const m of all) m.count = 0 },
    put(p, lod, i, cast) {
      const m = p.slots[+cast][lod]
      if (m) p.items[i].matrix.toArray(m.instanceMatrix.array, m.count++ * 16)
    },
    end() {
      for (const m of all) {
        m.visible = m.count > 0
        if (!m.visible) continue
        m.instanceMatrix.clearUpdateRanges()
        m.instanceMatrix.addUpdateRange(0, m.count * 16)
        m.instanceMatrix.needsUpdate = true
      }
    },
    tris: (p, cast) => p.slots[+cast].reduce((n, m) => n + (m ? m.count * m.geometry.index.count / 3 : 0), 0),
    dispose() { for (const m of all) m.dispose() },
  }
}
