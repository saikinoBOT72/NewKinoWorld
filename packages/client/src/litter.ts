// 落ちている物と、刺さった矢を描く。武器と道具と灯りは横に寝かせ、魚は横に、服はあお向けに倒し、ほかは立てて、地面の傾きに合わせる。落としたては、上から落ちてくる。
import { type BufferGeometry, Group, Matrix4, Mesh, Quaternion, Vector3, type Material, type Object3D } from 'three'
import { ITEMS, LAMP_OF, TOOL_OF, WEAPON_OF, isLaid, isLock } from '#shared/items.ts'
import { ahead, type Loose } from '#shared/loose.ts'
import type { Place } from '#shared/move.ts'
import type { Model } from './models.ts'
import { merge } from './shapes.ts'

const BIG = 1.5, LONG = .45, SMALL = .5, PICKED = .3, HIGH = 1, PULL = 9, ROLL = 1.4, SPIN = 2.4      // 材料を大きく見せる倍率、大きくしてよい長さ (m)、施設を縮めた長さ (m)、摘んだ物を縮めた長さ (m)、落ち始める高さ (m)、落ちる速さ、落ちながらの傾き、番号ごとの向き
const LATE = 150      // ほかの人の矢は遅れて見えるので、刺さるまで隠す (ミリ秒)
const CLOSE = 5, TINY = .003, STEP = .25, OFF = .05      // 細かい形で見せる距離 (m)、描かない小ささ (1m先での m)、傾きを調べる幅、地面の上とみなすずれ

interface One { mesh: Mesh; lods: BufferGeometry[]; lie: Quaternion; born: number; radius: number }

export class Litter {
  group = new Group()
  #shapes: BufferGeometry[][]      // 物の番号ごと
  #arrow: BufferGeometry[]
  #all = new Map<Loose, One>()
  #material: Material
  #place: Place

  // modelOf = 物の番号のモデル。手の武器に使う前に作る (場所を動かされるため)
  constructor(modelOf: (item: number) => Model | undefined, arrow: Object3D, material: Material, place: Place) {
    arrow.updateMatrixWorld(true)
    this.#arrow = [merge(arrow, 0)]
    this.#arrow[0]!.computeBoundingSphere()
    this.#material = material
    this.#place = place
    this.#shapes = ITEMS.map((_, n) => { const m = modelOf(n); m?.near.updateMatrixWorld(true); m?.far.updateMatrixWorld(true); return m ? [m.near, m.far].map((g, lod) => settle(merge(g, lod), WEAPON_OF[n]! >= 0 || TOOL_OF[n]! >= 0 || LAMP_OF[n]! >= 0, isLaid(n) && !isLock(n) ? SMALL : ITEMS[n]!.model?.startsWith('nature_') ? PICKED : 0, ITEMS[n]!.wear === 'body' ? BACK : ITEMS[n]!.flat && ALONG)) : [] })
  }

  update(things: Iterable<Loose>, eye: Vector3, now: number) {
    const here = new Set(things)
    for (const [l, { mesh }] of this.#all) if (!here.has(l)) { this.group.remove(mesh); this.#all.delete(l) }
    for (const l of here) {
      const o = this.#all.get(l) ?? this.#add(l, now)
      if (!o) continue
      const { mesh } = o, t = (now - o.born) / 1000, up = l.stuck ? 0 : Math.max(0, HIGH - PULL / 2 * t * t), far = eye.distanceTo(mesh.position.set(l.x, l.y + up, l.z))
      mesh.quaternion.copy(o.lie)
      if (up) mesh.rotateX(up * ROLL)
      mesh.geometry = o.lods[far < CLOSE ? 0 : 1] ?? o.lods[0]!
      mesh.visible = o.radius > TINY * far && !(l.stuck && now - o.born < LATE)
    }
  }

  #add(l: Loose, now: number) {
    const lods = l.stuck ? this.#arrow : this.#shapes[l.item]!
    if (!lods[0]) return null
    const mesh = new Mesh(lods[0], this.#material), { height } = this.#place, lie = new Quaternion()
    if (l.stuck) lie.setFromUnitVectors(AHEAD, WAY.copy(ahead(l.stuck)))
    else if (Math.abs(l.y - height(l.x, l.z)) < OFF) lie.setFromUnitVectors(UP, WAY.set(height(l.x - STEP, l.z) - height(l.x + STEP, l.z), STEP * 2, height(l.x, l.z - STEP) - height(l.x, l.z + STEP)).normalize())
    if (!l.stuck) lie.multiply(TURN.setFromAxisAngle(UP, l.id * SPIN))
    mesh.receiveShadow = true
    this.group.add(mesh)
    const o = { mesh, lods, lie, born: l.fresh ? now : -Infinity, radius: lods[0].boundingSphere!.radius }
    this.#all.set(l, o)
    return o
  }
}
const ALONG = new Vector3(.8, 0, .6), BACK = new Vector3(-1, 0, 0), UP = new Vector3(0, 1, 0), AHEAD = new Vector3(0, 0, -1), WAY = new Vector3(), TURN = new Quaternion()

// 真ん中を原点に、底を0にそろえる
function settle(g: BufferGeometry, weapon: boolean, small: number, flat?: Vector3 | false) {
  if (flat) g.applyMatrix4(new Matrix4().makeRotationAxis(flat, Math.PI / 2))
  g.computeBoundingBox()
  const { x, y, z } = g.boundingBox!.getSize(new Vector3()), long = Math.max(x, y, z), big = small ? small / long : Math.max(1, Math.min(BIG, LONG / long))
  if (weapon) g.applyMatrix4(new Matrix4().makeRotationZ(Math.PI / 2)); else g.scale(big, big, big)
  g.computeBoundingBox()
  const { min, max } = g.boundingBox!
  g.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2)
  g.computeBoundingSphere()
  return g
}
