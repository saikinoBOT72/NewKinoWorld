// 施設や部品を置く所に、その形を白い半透明で見せる。置けない所では赤い。
import { DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial } from 'three'
import { SWING } from '#shared/door.ts'
import type { Planned } from './mason.ts'

const WHITE = 0xffffff, RED = 0xff4a36, CLEAR = .6, SOFT = .45      // 濃さ、影の側の明るさ
const NEARER = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }      // 建てた物に重ねても、ちらつかない

export class Plan {
  group = new Group()
  // 先に奥行きだけを描き、重なった面が濃くならないようにする
  #depth = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide, transparent: true, ...NEARER })
  #skin = new MeshLambertMaterial({ transparent: true, opacity: CLEAR, side: DoubleSide, depthWrite: false, ...NEARER })
  #meshes: [Mesh, Mesh][] = []      // 1枚ごとの、奥行きと見た目

  constructor() { this.group.visible = false }

  show(s: Planned | null) {
    this.group.visible = !!s
    if (!s) return
    const { shape, at, more = [], ok } = s, all = [at, ...more]
    while (this.#meshes.length < all.length) this.#add()
    this.#meshes.forEach((pair, n) => {
      const spot = all[n]
      for (const mesh of pair) {
        mesh.visible = !!spot
        if (!spot) continue
        mesh.geometry = spot.shape ?? shape
        mesh.position.set(spot.x, spot.y, spot.z)
        mesh.rotation.set(spot.tilt ?? 0, spot.turn * Math.PI / 2 + SWING[spot.open ?? 0]!, 0, 'YXZ')
      }
    })
    this.#skin.color.set(ok ? WHITE : RED)
    this.#skin.emissive.set(ok ? WHITE : RED).multiplyScalar(SOFT)
  }
  #add() {
    const pair: [Mesh, Mesh] = [new Mesh(undefined, this.#depth), new Mesh(undefined, this.#skin)]
    pair.forEach((mesh, n) => { mesh.renderOrder = n + 1 })      // ほかの物の後
    this.#meshes.push(pair)
    this.group.add(...pair)
  }
}
