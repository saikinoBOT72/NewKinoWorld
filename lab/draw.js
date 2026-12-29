// まとめ描き。何を、どの細かさで描くかを毎回選び、描く方式 (inst.js か batch.js) に渡す。
// lump = 遠くの家を1つの塊にする。外から使うのは main / shadow / update / count / dispose だけ。
import * as THREE from 'three'
import { batched } from './batch.js'
import { instanced } from './inst.js'
import { ERROR, lumpOf } from './lump.js'

export function makeDraw(models, material, items, { way = 'instanced', lump = true } = {}) {
  const main = new THREE.Group(), shadow = new THREE.Group(), pools = new Map()
  for (const item of items) {
    if (!pools.has(item.name)) pools.set(item.name, { model: models[item.name], items: [] })
    pools.get(item.name).items.push(item)
  }
  for (const p of pools.values()) {
    p.ball = new Float32Array(p.items.length * 4)
    p.items.forEach((item, i) => place(p, i, item.matrix))
    p.moves = p.items[0].moves
    p.grass = p.items[0].far === 'grass'
    p.last = p.model.lods.length - 1
  }
  const back = { instanced, batched }[way]([...pools.values()], material, main, shadow)
  const lumps = lump ? Map.groupBy(items.filter(i => i.house !== undefined), i => i.house) : new Map(), houses = []
  for (const [id, list] of lumps) houses[id] = lumpOf(list, models, material, main, shadow)
  shadow.visible = false

  const frustum = new THREE.Frustum(), view = new THREE.Matrix4()
  return {
    main, shadow,
    // scale = 1mが1m先で何画素か、sloppy = 何画素のずれまで許すか
    update(camera, sun, { scale, sloppy, grass }) {
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      const f = planes(frustum), c = camera.position, least = (scale / 1.5) ** 2
      for (const h of houses) {
        const { center: o, radius: r } = h.ball
        h.whole = h.box.distanceToPoint(c) > ERROR * scale / sloppy
        h.mesh.visible = h.whole && inside(f, o.x, o.y, o.z, r)
        h.cast.visible = !!sun && h.whole && sun.covers(o.x, o.y, o.z, r)
      }
      back.begin()
      for (const p of pools.values()) {
        const near = p.model.error.map(e => (e * scale / sloppy) ** 2), b = p.ball, far = p.grass ? grass ** 2 : Infinity
        for (let i = 0; i < p.items.length; i++) {
          const k = i * 4, item = p.items[i], house = houses[item.house]
          if (p.moves) place(p, i, item.matrix)
          const x = b[k], y = b[k + 1], z = b[k + 2], r = b[k + 3]
          const d = (x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2
          let lod = 0
          while (lod < p.last && d >= near[lod]) lod++
          if (!house?.whole && d < far && r * r * least > d && inside(f, x, y, z, r)) back.put(p, lod, i, false)      // 1.5画素より小さい物は描かない
          // 影は形がおおまかでよいので、1段軽くする (木は2段)。遠い家は塊の影、近い家は部品のいちばん軽い形 (塊だと部屋に光がもれる)
          if (sun && !p.grass && !(house?.whole && item.lumped) && sun.covers(x, y, z, r)) back.put(p, item.lumped ? p.last : Math.min(p.last, Math.max(p.last - 1, lod + 1)), i, true)
        }
      }
      back.end(!!sun)
    },
    // 種類ごとの三角形の数 (影は別)
    count() {
      const out = {}, add = (key, n) => { out[key] = (out[key] ?? 0) + n }
      for (const p of pools.values()) { add(p.items[0].name.split('_')[0], back.tris(p, false)); add('影', back.tris(p, true)) }
      for (const h of houses) { add('塊', h.mesh.visible ? h.mesh.geometry.index.count / 3 : 0); add('影', h.cast.visible ? h.cast.geometry.index.count / 3 : 0) }
      return out
    },
    dispose() { back.dispose(); for (const h of houses) { h.mesh.geometry.dispose(); h.cast.geometry.dispose() } },
  }
}

const at = new THREE.Vector3()
function place(p, i, matrix) {
  const ball = p.model.lods[0].boundingSphere
  at.copy(ball.center).applyMatrix4(matrix)
  p.ball.set([at.x, at.y, at.z, ball.radius * matrix.getMaxScaleOnAxis()], i * 4)
}

const planes = f => f.planes.map(p => [p.normal.x, p.normal.y, p.normal.z, p.constant])
function inside(f, x, y, z, r) {
  for (const p of f) if (p[0] * x + p[1] * y + p[2] * z + p[3] < -r) return false
  return true
}
