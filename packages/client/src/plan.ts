// 施設を置く所に、その形を白い半透明で見せる。置けない所では赤い。
import { type BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial } from 'three'
import type { Station } from '#shared/station.ts'

const WHITE = 0xffffff, RED = 0xff4a36, CLEAR = .6, SOFT = .45      // 濃さ、影の側の明るさ

export class Plan {
  group = new Group()
  #shapes: BufferGeometry[]
  // 先に奥行きだけを描き、重なった面が濃くならないようにする
  #depth = new Mesh(undefined, new MeshBasicMaterial({ colorWrite: false, side: DoubleSide }))
  #skin = new MeshLambertMaterial({ transparent: true, opacity: CLEAR, side: DoubleSide, depthWrite: false })
  #look = new Mesh(undefined, this.#skin)

  // shapes = 施設の種類ごとの形
  constructor(shapes: BufferGeometry[]) {
    this.#shapes = shapes
    this.#depth.renderOrder = 1      // ほかの物の後
    this.#look.renderOrder = 2
    this.#depth.material.transparent = true
    this.group.add(this.#depth, this.#look)
    this.group.visible = false
  }

  show(s: { station: Station; ok: boolean } | null) {
    this.group.visible = !!s
    if (!s) return
    const { station: { x, y, z, turn, kind }, ok } = s
    this.#depth.geometry = this.#look.geometry = this.#shapes[kind]!
    this.group.position.set(x, y, z)
    this.group.rotation.y = turn * Math.PI / 2
    this.#skin.color.set(ok ? WHITE : RED)
    this.#skin.emissive.set(ok ? WHITE : RED).multiplyScalar(SOFT)
  }
}
