// 建てた部品と、扉の錠と、自動で付く柱を描く。同じ形はまとめて1回で描き、見える物だけ、遠いほど軽い形にする。
import { Box3, type BufferGeometry, DoubleSide, DynamicDrawUsage, Frustum, Group, InstancedMesh, type Material, Matrix4, MeshBasicMaterial, type PerspectiveCamera, Sphere } from 'three'
import pieces from '#content/pieces.json' with { type: 'json' }
import { SWING } from '#shared/door.ts'
import type { Frame } from '#shared/frame.ts'
import { CODE_LOCK, ITEMS, KEY_LOCK } from '#shared/items.ts'
import { lockItem, type Piece } from '#shared/piece.ts'
import type { Post } from '#shared/posts.ts'
import type { Shape } from './shapes.ts'

const LOCKS = [CODE_LOCK, KEY_LOCK].map(n => ITEMS[n]!.model!)
const ROOM = 64, TINY = .004, FAST = 11, STILL = .01      // 始めに空けておく数、描かない小ささ (1m先での m)、扉の速さ、止まったとみなす角度
interface Kind { shape: Shape; ball: Sphere; room: number; lods: InstancedMesh[]; dark: InstancedMesh | null }      // room = 今の入れ物に入る数、dark = 影だけの形
interface One { key: number; piece: Piece | Post & { turn?: undefined; open?: undefined }; kind: Kind; angle: number; matrix: Matrix4; ball: Sphere }      // key = 部品の番号で、錠なら負、柱なら場所、angle = 今の扉の開き

export class Homes {
  group = new Group()
  #kinds = new Map<string, Kind>()
  #all = new Map<number, One>()
  #had: object | null = null
  #moving = new Set<One>()      // 動いている扉
  #last = 0
  #view = new Frustum()
  #material: Material
  #black = new MeshBasicMaterial({ side: DoubleSide })

  constructor(shapes: Record<string, Shape>, material: Material) {
    this.#material = material
    for (const [name, shape] of Object.entries(shapes)) {
      if (!name.startsWith('building_') && !LOCKS.includes(name)) continue
      const box = new Box3().setFromBufferAttribute(shape.lods[0]!.attributes.position as never)
      this.#kinds.set(name, { shape, ball: box.getBoundingSphere(new Sphere()), room: 0, lods: [], dark: null })
    }
  }

  // 変わっているか、扉が動き終われば true (影を描き直す)。raised = 部品の様子の版 (session.ts)
  sync(frame: Frame, raised: object): boolean {
    const still = this.#swing()
    if (raised === this.#had) return still
    this.#had = raised
    const was = this.#all, count = new Map<Kind, number>()
    this.#all = new Map()
    const list: [number, string, One['piece']][] = [...frame.posts.all].map(([key, p]) => [key, p.name, p])
    for (const p of frame.all) { list.push([p.id, p.model, p]); if (p.lock) list.push([-p.id, ITEMS[lockItem(p.lock)]!.model!, p]) }
    for (const [key, model, piece] of list) {
      const kind = this.#kinds.get(model)!, old = was.get(key) ?? was.get(-key)      // 付けたばかりの錠は、扉の今の開きに合わせる
      count.set(kind, (count.get(kind) ?? 0) + 1)
      if (old?.piece === piece && old.key === key) { this.#all.set(key, old); continue }
      const goal = SWING[piece.open ?? 0]!, one = { key, piece, kind, angle: old && old.piece.turn === piece.turn ? old.angle : goal, matrix: new Matrix4(), ball: new Sphere() }
      pose(one)
      this.#all.set(key, one)
      if (one.angle !== goal) this.#moving.add(one)
    }
    for (const o of this.#moving) if (this.#all.get(o.key) !== o) this.#moving.delete(o)
    for (const [kind, n] of count) if (n > kind.room) this.#grow(kind, n)
    return true
  }

  // 扉を少しずつ動かす。どれかが止まれば true
  #swing() {
    const now = performance.now(), k = 1 - Math.exp(-FAST * Math.min(.1, (now - this.#last) / 1000))
    let still = false
    this.#last = now
    for (const o of this.#moving) {
      const goal = SWING[o.piece.open ?? 0]!
      o.angle += (goal - o.angle) * k
      if (Math.abs(goal - o.angle) < STILL) { o.angle = goal; this.#moving.delete(o); still = true }
      pose(o)
    }
    return still
  }

  // 入れ物を大きくする
  #grow(kind: Kind, need: number) {
    for (const m of [...kind.lods, ...kind.dark ? [kind.dark] : []]) { this.group.remove(m); m.dispose() }
    kind.room = Math.max(ROOM, need * 2)
    const make = (g: BufferGeometry, material: Material) => {
      const m = new InstancedMesh(g, material, kind.room)
      m.frustumCulled = m.matrixAutoUpdate = false
      m.count = 0
      m.instanceMatrix.setUsage(DynamicDrawUsage)
      this.group.add(m)
      return m
    }
    kind.lods = kind.shape.lods.map(g => { const m = make(g, this.#material); m.receiveShadow = true; return m })
    kind.dark = make(kind.shape.lods[0]!, this.#black)
    kind.dark.castShadow = true
    kind.dark.layers.set(1)
  }

  // 影を落とす物を選び直す。rough = 影の形に許すずれ (m)
  shade(rough: number, inside: (ball: Sphere) => boolean) {
    const kinds = [...this.#kinds.values()]
    for (const { dark, shape: { lods, error } } of kinds) if (dark) { dark.count = 0; dark.geometry = lods[error.filter(e => e <= rough).length]! }
    for (const { kind: { dark }, ball, matrix } of this.#all.values()) if (inside(ball)) dark!.setMatrixAt(dark!.count++, matrix)
    for (const { dark } of kinds) if (dark) { dark.visible = dark.count > 0; dark.instanceMatrix.needsUpdate = true }
  }

  // sloppy = 1m先で何mの形のずれまで許すか、zoom = 狙って狭めた分
  update(camera: PerspectiveCamera, sloppy: number, zoom: number) {
    if (!this.group.children.length) return
    camera.updateMatrixWorld()
    this.#view.setFromProjectionMatrix(SCREEN.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const kinds = [...this.#kinds.values()]
    for (const { lods } of kinds) for (const m of lods) m.count = 0
    for (const { kind: { shape: { error }, lods }, ball, matrix } of this.#all.values()) {
      const far = Math.max(1, ball.center.distanceTo(camera.position) - ball.radius)
      if (ball.radius < TINY * zoom * far || !this.#view.intersectsSphere(ball)) continue
      let n = 0
      while (n < error.length && error[n]! <= sloppy * far) n++
      const m = lods[n]!
      matrix.toArray(m.instanceMatrix.array, m.count++ * 16)
    }
    for (const { lods } of kinds) for (const m of lods) {
      m.visible = m.count > 0
      if (!m.visible) continue
      m.instanceMatrix.clearUpdateRanges()
      m.instanceMatrix.addUpdateRange(0, m.count * 16)
      m.instanceMatrix.needsUpdate = true
    }
  }
}
const SCREEN = new Matrix4(), BOLT = new Matrix4().makeTranslation(pieces.lock.at[0]!, pieces.lock.at[1]!, 0)
function pose({ key, piece: { x, y, z, turn = 0 }, kind, angle, matrix, ball }: One) {
  matrix.makeRotationY(turn * Math.PI / 2 + angle).setPosition(x, y, z)
  if (key < 0) matrix.multiply(BOLT)
  ball.copy(kind.ball).applyMatrix4(matrix)
}
