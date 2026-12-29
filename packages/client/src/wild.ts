// 木と岩を描く。同じ形はまとめて1回で描き、見える物だけ、遠いほど軽い形にする。
import { Box3, DynamicDrawUsage, Frustum, Group, InstancedMesh, Matrix4, Sphere, type Material, type PerspectiveCamera } from 'three'
import type { Thing } from '#shared/settle.ts'
import type { Shape } from './shapes.ts'

const TINY = 1      // 半径がこれより小さく見える物は描かない (画素)

interface One { ball: Sphere; matrix: Matrix4; error: number[]; lods: InstancedMesh[] }

export class Wild {
  group = new Group()
  #all: One[] = []
  #meshes: InstancedMesh[] = []
  #view = new Frustum()

  constructor(things: Thing[], shapes: Record<string, Shape>, material: Material) {
    for (const [name, { lods, error }] of Object.entries(shapes)) {
      const mine = things.filter(t => t.model === name)
      if (!mine.length) continue
      const meshes = lods.map(g => {
        const m = new InstancedMesh(g, material, mine.length)
        m.instanceMatrix.setUsage(DynamicDrawUsage)
        m.frustumCulled = m.matrixAutoUpdate = false
        return m
      })
      this.#meshes.push(...meshes)
      this.group.add(...meshes)
      lods[0]!.computeBoundingBox()
      const ball = new Box3().copy(lods[0]!.boundingBox!).getBoundingSphere(new Sphere())
      for (const t of mine) {
        const matrix = new Matrix4().makeRotationY(t.turn * Math.PI / 2).setPosition(t.x, t.y, t.z)
        this.#all.push({ ball: ball.clone().applyMatrix4(matrix), matrix, error, lods: meshes })
      }
    }
  }

  // scale = 1mが1m先で何画素か、sloppy = 何画素の形のずれまで許すか
  update(camera: PerspectiveCamera, scale: number, sloppy: number) {
    camera.updateMatrixWorld()
    this.#view.setFromProjectionMatrix(SCREEN.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const m of this.#meshes) m.count = 0
    for (const { ball, matrix, error, lods } of this.#all) {
      const far = Math.max(1, ball.center.distanceTo(camera.position) - ball.radius)
      if (ball.radius * scale < TINY * far || !this.#view.intersectsSphere(ball)) continue
      let n = 0
      while (n < error.length && error[n]! * scale <= sloppy * far) n++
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
