// 木と岩を描く。同じ形はまとめて1回で描き、見える物だけ、遠いほど軽い形にする。
import { Box3, type BufferGeometry, DoubleSide, DynamicDrawUsage, Frustum, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Sphere, type Material, type PerspectiveCamera } from 'three'
import type { Thing } from '#shared/settle.ts'
import type { Shape } from './shapes.ts'

const TINY = .0016      // 半径がこれより小さく見える物は描かない (1m先での m)

interface One { ball: Sphere; matrix: Matrix4; error: number[]; lods: InstancedMesh[]; dark: InstancedMesh }

export class Wild {
  group = new Group()
  #all: One[] = []
  #meshes: InstancedMesh[] = []
  #darks: { mesh: InstancedMesh; lods: BufferGeometry[]; error: number[] }[] = []      // 影だけの形
  #view = new Frustum()

  constructor(things: Thing[], shapes: Record<string, Shape>, fresh: Material, old: Material) {
    const black = new MeshBasicMaterial({ side: DoubleSide })
    for (const [name, { lods, error }] of Object.entries(shapes)) {
      const mine = things.filter(t => t.model === name)
      if (!mine.length) continue
      const meshes = lods.map(g => {
        const m = new InstancedMesh(g, name.startsWith('nature_conifer') ? fresh : old, mine.length)      // 立っている木の葉は汚さない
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
        this.#all.push({ ball: ball.clone().applyMatrix4(matrix), matrix, error, lods: meshes, dark })
      }
    }
  }

  // 影を落とす物を選び直す。rough = 影の形に許すずれ (m)
  shade(rough: number, inside: (ball: Sphere) => boolean) {
    for (const { mesh, lods, error } of this.#darks) { mesh.count = 0; mesh.geometry = lods[error.filter(e => e <= rough).length]! }
    for (const { ball, matrix, dark } of this.#all) if (inside(ball)) dark.setMatrixAt(dark.count++, matrix)
    for (const { mesh: m } of this.#darks) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true }
  }

  // sloppy = 1m先で何mの形のずれまで許すか、zoom = 狙って狭めた分
  update(camera: PerspectiveCamera, sloppy: number, zoom: number) {
    camera.updateMatrixWorld()
    this.#view.setFromProjectionMatrix(SCREEN.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const m of this.#meshes) m.count = 0
    for (const { ball, matrix, error, lods } of this.#all) {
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
const SCREEN = new Matrix4()
