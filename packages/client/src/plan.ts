// 施設や部品を置く所に、その形を白い半透明で見せる。置けない所では赤い。
import { DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial } from 'three'
import { SWING } from '#shared/door.ts'
import type { Planned } from './mason.ts'

const WHITE = 0xffffff, RED = 0xff4a36, CLEAR = .6, SOFT = .45      // 濃さ、影の側の明るさ
const NEARER = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }      // 建てた物に重ねても、ちらつかない

export class Plan {
  group = new Group()
  // 先に奥行きだけを描き、重なった面が濃くならないようにする
  #depth = new Mesh(undefined, new MeshBasicMaterial({ colorWrite: false, side: DoubleSide, ...NEARER }))
  #skin = new MeshLambertMaterial({ transparent: true, opacity: CLEAR, side: DoubleSide, depthWrite: false, ...NEARER })
  #look = new Mesh(undefined, this.#skin)

  constructor() {
    this.#depth.renderOrder = 1      // ほかの物の後
    this.#look.renderOrder = 2
    this.#depth.material.transparent = true
    this.group.add(this.#depth, this.#look)
    this.group.visible = false
  }

  show(s: Planned | null) {
    this.group.visible = !!s
    if (!s) return
    const { shape, at: { x, y, z, turn, open = 0 }, ok } = s
    this.#depth.geometry = this.#look.geometry = shape
    this.group.position.set(x, y, z)
    this.group.rotation.y = turn * Math.PI / 2 + SWING[open]!
    this.#skin.color.set(ok ? WHITE : RED)
    this.#skin.emissive.set(ok ? WHITE : RED).multiplyScalar(SOFT)
  }
}
