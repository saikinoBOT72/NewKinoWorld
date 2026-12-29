// 建てた部品を描く。同じ形はまとめて1回で描き、見える物だけ、遠いほど軽い形にする。
import { Box3, type BufferGeometry, DoubleSide, DynamicDrawUsage, Frustum, Group, InstancedMesh, type Material, Matrix4, MeshBasicMaterial, type PerspectiveCamera, Sphere } from 'three'
import type { Frame } from '#shared/frame.ts'
import type { Piece } from '#shared/piece.ts'
import type { Shape } from './shapes.ts'

const ROOM = 64, TINY = .004      // 始めに空けておく数、描かない小ささ (1m先での m)
interface Kind { shape: Shape; ball: Sphere; room: number; lods: InstancedMesh[]; dark: InstancedMesh | null }      // room = 今の入れ物に入る数、dark = 影だけの形
interface One { piece: Piece; kind: Kind; matrix: Matrix4; ball: Sphere }

export class Homes {
  group = new Group()
  #kinds = new Map<string, Kind>()
  #all = new Map<number, One>()
  #had: object | null = null
  #view = new Frustum()
  #material: Material
  #black = new MeshBasicMaterial({ side: DoubleSide })

  constructor(shapes: Record<string, Shape>, material: Material) {
    this.#material = material
    for (const [name, shape] of Object.entries(shapes)) {
      if (!name.startsWith('building_')) continue
      const box = new Box3().setFromBufferAttribute(shape.lods[0]!.attributes.position as never)
      this.#kinds.set(name, { shape, ball: box.getBoundingSphere(new Sphere()), room: 0, lods: [], dark: null })
    }
  }

  // 変わっていれば直して true。raised = 部品の様子の版 (session.ts)
  sync(frame: Frame, raised: object): boolean {
    if (raised === this.#had) return false
    this.#had = raised
    const was = this.#all, count = new Map<Kind, number>()
    this.#all = new Map()
    for (const piece of frame.all) {
      const kind = this.#kinds.get(piece.model)!, old = was.get(piece.id)
      count.set(kind, (count.get(kind) ?? 0) + 1)
      if (old?.piece === piece) { this.#all.set(piece.id, old); continue }
      const matrix = new Matrix4().makeRotationY(piece.turn * Math.PI / 2).setPosition(piece.x, piece.y, piece.z)
      this.#all.set(piece.id, { piece, kind, matrix, ball: kind.ball.clone().applyMatrix4(matrix) })
    }
    for (const [kind, n] of count) if (n > kind.room) this.#grow(kind, n)
    return true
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
const SCREEN = new Matrix4()
