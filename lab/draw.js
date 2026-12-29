// まとめ描き (方式A): 同じ形をひとまとめにし、見える物だけを毎回つめ直す。
// ほかの方式と取りかえられるよう、外から使うのは main / shadow / update / count / dispose だけ。
import * as THREE from 'three'

export function instanced(models, material, items) {
  const main = new THREE.Group(), shadow = new THREE.Group(), pools = new Map()
  for (const item of items) {
    if (!pools.has(item.name)) pools.set(item.name, { model: models[item.name], items: [] })
    pools.get(item.name).items.push(item)
  }
  for (const p of pools.values()) {
    const ball = p.model.lods[0].boundingSphere, n = p.items.length
    p.ball = new Float32Array(n * 4)
    p.items.forEach((item, i) => place(p, i, item.matrix, ball))
    p.moves = p.items[0].moves
    p.lods = p.model.lods.map(g => mesh(g, material, n, main))
    p.cast = p.model.lods.slice(1).map(g => mesh(g, material, n, shadow))
    p.grass = p.items[0].far === 'grass'
    for (const m of p.lods) m.receiveShadow = true
    for (const m of p.cast) m.castShadow = true
  }
  shadow.visible = false

  const frustum = new THREE.Frustum(), view = new THREE.Matrix4()
  return {
    main, shadow,
    // scale = 1mが1m先で何画素か、sloppy = 何画素のずれまで許すか
    update(camera, sun, { scale, sloppy, grass }) {
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      const f = planes(frustum), c = camera.position
      for (const p of pools.values()) {
        const near = p.model.error.map(e => (e * scale / sloppy) ** 2), used = [0, 0, 0], cast = [0, 0], b = p.ball
        const least = (scale / 1.5) ** 2, far = p.grass ? grass ** 2 : Infinity
        for (let i = 0; i < p.items.length; i++) {
          const k = i * 4, m = p.items[i].matrix
          if (p.moves) place(p, i, m, p.model.lods[0].boundingSphere)
          const x = b[k], y = b[k + 1], z = b[k + 2], r = b[k + 3]
          const d = (x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2
          if (d < far && r * r * least > d && inside(f, x, y, z, r)) {      // 1.5画素より小さい物は描かない
            const lod = d < near[0] ? 0 : d < near[1] ? 1 : 2
            m.toArray(p.lods[lod].instanceMatrix.array, used[lod]++ * 16)
          }
          if (sun && !p.grass && sun.covers(x, y, z, r)) {
            const lod = d < near[0] ? 0 : 1      // 影は形がおおまかでよいので、1段軽くする
            m.toArray(p.cast[lod].instanceMatrix.array, cast[lod]++ * 16)
          }
        }
        p.lods.forEach((m, n) => fill(m, used[n]))
        if (sun) p.cast.forEach((m, n) => fill(m, cast[n]))
      }
    },
    // 種類ごとの三角形の数 (影は別)
    count() {
      const out = {}
      for (const [name, p] of pools) for (const [key, list] of [[name.split('_')[0], p.lods], ['影', p.cast]])
        out[key] = (out[key] ?? 0) + list.reduce((n, m) => n + (m.visible ? m.count * m.geometry.index.count / 3 : 0), 0)
      return out
    },
    dispose() { for (const m of [...main.children, ...shadow.children]) m.dispose() },
  }
}

function mesh(geometry, material, count, group) {
  const m = new THREE.InstancedMesh(geometry, material, count)
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  m.frustumCulled = m.matrixAutoUpdate = false
  m.empty = !geometry.index.count
  group.add(m)
  return m
}

function fill(m, count) {
  m.count = count
  m.visible = count > 0 && !m.empty
  if (!m.visible) return
  m.instanceMatrix.clearUpdateRanges()
  m.instanceMatrix.addUpdateRange(0, count * 16)
  m.instanceMatrix.needsUpdate = true
}

const at = new THREE.Vector3()
function place(p, i, matrix, ball) {
  at.copy(ball.center).applyMatrix4(matrix)
  p.ball.set([at.x, at.y, at.z, ball.radius * matrix.getMaxScaleOnAxis()], i * 4)
}

const planes = f => f.planes.map(p => [p.normal.x, p.normal.y, p.normal.z, p.constant])
function inside(f, x, y, z, r) {
  for (const p of f) if (p[0] * x + p[1] * y + p[2] * z + p[3] < -r) return false
  return true
}
