// 木と岩を描く。同じ形はまとめて1回で描き、見える物だけ、遠いほど軽い形にする。
import { Box3, type BufferGeometry, DoubleSide, DynamicDrawUsage, Frustum, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Sphere, type Material, type PerspectiveCamera, Quaternion, Vector3 } from 'three'
import type { Thing } from '#shared/settle.ts'
import type { Shape } from './shapes.ts'
import { sway } from './sway.ts'

const TINY = .0016      // 半径がこれより小さく見える物は描かない (1m先での m)
const DROP = 2.1, LIE = 3.2, SINK = 1.6, DEEP = 1.1      // 木が倒れきる、沈み始める、沈みきるまでの秒、沈む速さ (m/秒)

// 倒れている木。way = 倒れる軸
interface Fall { way: Vector3; age: number; landed: boolean }
interface One { thing: Thing; round: Sphere; fall: Fall | null; ball: Sphere; matrix: Matrix4; error: number[]; lods: InstancedMesh[]; dark: InstancedMesh }

export class Wild {
  group = new Group()
  onLand = (_foot: Vector3, _top: Vector3) => {}      // 倒れた木が地面に着いた
  #all: One[] = []
  #meshes: InstancedMesh[] = []
  #darks: { mesh: InstancedMesh; lods: BufferGeometry[]; error: number[] }[] = []      // 影だけの形
  #view = new Frustum()

  constructor(things: Thing[], shapes: Record<string, Shape>, fresh: Material, old: Material) {
    const black = new MeshBasicMaterial({ side: DoubleSide }), leafy = sway(fresh, 'tree')
    for (const [name, { lods, error }] of Object.entries(shapes)) {
      const mine = things.filter(t => t.model === name)
      if (!mine.length) continue
      const meshes = lods.map(g => {
        const m = new InstancedMesh(g, /^nature_(conifer|bare)/.test(name) ? leafy : old, mine.length)      // 立っている木は風でゆれ、葉は汚さない
        m.instanceMatrix.setUsage(DynamicDrawUsage)
        m.frustumCulled = m.matrixAutoUpdate = false
        m.receiveShadow = true
        return m
      })
      const dark = new InstancedMesh(lods[0]!, black, mine.length)
      dark.frustumCulled = dark.matrixAutoUpdate = false
      dark.castShadow = true
      dark.layers.set(1)
      this.#darks.push({ mesh: dark, lods, error })
      this.#meshes.push(...meshes)
      this.group.add(...meshes, dark)
      lods[0]!.computeBoundingBox()
      const ball = new Box3().copy(lods[0]!.boundingBox!).getBoundingSphere(new Sphere())
      for (const t of mine) {
        const matrix = new Matrix4().makeRotationY(t.turn * Math.PI / 2).setPosition(t.x, t.y, t.z)
        this.#all.push({ thing: t, round: ball, fall: null, ball: ball.clone().applyMatrix4(matrix), matrix, error, lods: meshes, dark })
      }
    }
  }

  // 影を落とす物を選び直す。rough = 影の形に許すずれ (m)
  shade(rough: number, inside: (ball: Sphere) => boolean) {
    for (const { mesh, lods, error } of this.#darks) { mesh.count = 0; mesh.geometry = lods[error.filter(e => e <= rough).length]! }
    for (const { thing, ball, matrix, dark } of this.#all) if (!thing.off && inside(ball)) dark.setMatrixAt(dark.count++, matrix)
    for (const { mesh: m } of this.#darks) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true }
  }

  // 木を、yaw の向きへ倒す
  fell(thing: Thing, yaw: number) {
    const o = this.#all.find(o => o.thing === thing)
    if (o) o.fall = { way: new Vector3(-Math.cos(yaw), 0, Math.sin(yaw)), age: 0, landed: false }
  }
  // だんだん速く倒れ、少しはねて、しばらくして地面に沈む
  #topple(o: One, f: Fall, dt: number) {
    const { x, y, z, turn } = o.thing, t = f.age += dt
    const a = t < DROP ? (t / DROP) ** 3 : 1 - Math.abs(Math.sin((t - DROP) * 9)) * .03 * Math.exp(-(t - DROP) * 5)
    TURN.setFromAxisAngle(f.way, a * Math.PI * .49)
    o.matrix.compose(FOOT.set(x, y - Math.max(0, t - LIE) * DEEP, z), TURN.multiply(SPIN.setFromAxisAngle(UP, turn * Math.PI / 2)), ONE)
    o.ball.copy(o.round).applyMatrix4(o.matrix)
    if (t >= DROP && !f.landed) { f.landed = true; this.onLand(FOOT, TOP.set(0, o.round.radius * 1.6, 0).applyMatrix4(o.matrix)) }
    if (t < LIE + SINK) return
    o.fall = null
    o.matrix.makeRotationY(turn * Math.PI / 2).setPosition(x, y, z)
    o.ball.copy(o.round).applyMatrix4(o.matrix)
  }

  // sloppy = 1m先で何mの形のずれまで許すか、zoom = 狙って狭めた分
  update(camera: PerspectiveCamera, sloppy: number, zoom: number, dt: number) {
    camera.updateMatrixWorld()
    this.#view.setFromProjectionMatrix(SCREEN.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const m of this.#meshes) m.count = 0
    for (const o of this.#all) {
      if (o.fall) this.#topple(o, o.fall, dt); else if (o.thing.off) continue
      const { ball, matrix, error, lods } = o
      const far = Math.max(1, ball.center.distanceTo(camera.position) - ball.radius)
      if (ball.radius < TINY * zoom * far || !this.#view.intersectsSphere(ball)) continue
      let n = 0
      while (n < error.length && error[n]! <= sloppy * far) n++
      const m = lods[n]!
      matrix.toArray(m.instanceMatrix.array, m.count++ * 16)
    }
    for (const m of this.#meshes) {
      m.visible = m.count > 0
      if (!m.visible) continue
      m.instanceMatrix.clearUpdateRanges()
      m.instanceMatrix.addUpdateRange(0, m.count * 16)
      m.instanceMatrix.needsUpdate = true
    }
  }
}
const SCREEN = new Matrix4(), TURN = new Quaternion(), SPIN = new Quaternion(), UP = new Vector3(0, 1, 0), ONE = new Vector3(1, 1, 1), FOOT = new Vector3(), TOP = new Vector3()
