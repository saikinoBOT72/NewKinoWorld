// 当たり判定の箱。家の部品の箱を世界の向きに直して集め、足もとの高さと、通れるかを答える。
import * as THREE from 'three'

const CELL = 3, EDGE = .02      // 探す升目の広さ、触れただけでは当たりにしない幅

export class Boxes {
  #map = new Map()

  // hits[名前] = [[中心xyz, 大きさxyz], …]
  add(items, hits) {
    const box = new THREE.Box3(), o = new THREE.Vector3(), s = new THREE.Vector3()
    for (const { name, matrix } of items) for (const h of hits[name] ?? []) {
      box.setFromCenterAndSize(o.fromArray(h), s.fromArray(h, 3)).applyMatrix4(matrix)
      const b = [...box.min.toArray(), ...box.max.toArray()]
      for (let i = Math.floor(b[0] / CELL); i <= b[3] / CELL; i++) for (let j = Math.floor(b[2] / CELL); j <= b[5] / CELL; j++) {
        const key = `${i},${j}`
        if (!this.#map.has(key)) this.#map.set(key, [])
        this.#map.get(key).push(b)
      }
    }
  }

  *#near(x, z, r) {
    for (let i = Math.floor((x - r) / CELL); i <= (x + r) / CELL; i++) for (let j = Math.floor((z - r) / CELL); j <= (z + r) / CELL; j++)
      for (const b of this.#map.get(`${i},${j}`) ?? []) if (b[0] < x + r - EDGE && b[3] > x - r + EDGE && b[2] < z + r - EDGE && b[5] > z - r + EDGE) yield b
  }
  // 高さ top までに上がれる、いちばん高い面
  floor(x, z, r, top) {
    let y = -Infinity
    for (const b of this.#near(x, z, r)) if (b[4] <= top + .001) y = Math.max(y, b[4])
    return y
  }
  blocked(x, z, r, low, high) {
    for (const b of this.#near(x, z, r)) if (b[4] > low + .001 && b[1] < high - .001) return true
    return false
  }
}
