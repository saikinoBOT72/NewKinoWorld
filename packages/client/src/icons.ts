// マスの絵。モデルを1回だけ描いて、絵にする。武器は横から、材料と、輪になった束は前の斜め上から。
import { AmbientLight, Box3, DirectionalLight, Mesh, OrthographicCamera, Scene, Vector3, WebGLRenderTarget, type Object3D, type WebGLRenderer } from 'three'
import type { Model } from './models.ts'

const SIZE = 168, TILT = .45      // 画素、傾き (ラジアン)
const FRONT = new Vector3(-3, 3, 4), CORNER = new Vector3()      // 材料を見る向き

export function drawIcons(renderer: WebGLRenderer, models: Model[], goods: Model[]): HTMLCanvasElement[] {
  const target = new WebGLRenderTarget(SIZE, SIZE, { samples: 4 }), camera = new OrthographicCamera(-1, 1, 1, -1, .1, 20), data = new Uint8Array(SIZE * SIZE * 4)
  const icons = [...models, ...goods].map(({ near }, n) => {
    const scene = new Scene(), sun = new DirectionalLight(0xffffff, 2.6), home = near.parent
    const shown = near.visible
    near.visible = true
    const box = new Box3().setFromObject(near), mid = box.getCenter(new Vector3()), { x, y, z } = box.getSize(new Vector3())
    const good = n >= models.length || x > z * 2
    if (good) sun.position.set(-2, 4, 3); else sun.position.set(-3, 3, -1)
    scene.add(near, sun, new AmbientLight(0xffffff, 1.6))
    // 銃は先を左上に、弓は立てる
    const tall = y > z
    camera.up.set(0, 1, good || tall ? 0 : TILT)
    camera.position.copy(mid).add(good ? FRONT : new Vector3(-5, tall ? 0 : 1, 0))
    camera.lookAt(mid)
    const half = good ? reach(near, camera) * 1.08 : (tall ? y : z * .86) / 2 * 1.06
    Object.assign(camera, { left: -half, right: half, top: half, bottom: -half })
    camera.updateProjectionMatrix()
    renderer.setRenderTarget(target)
    renderer.setClearColor(0, 0)
    renderer.clear()
    renderer.render(scene, camera)
    renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, data)
    near.visible = shown
    if (home) home.add(near); else near.removeFromParent()
    return paint(data)
  })
  renderer.setRenderTarget(null)
  target.dispose()
  return icons
}

// カメラの真ん中から、いちばん遠い点まで (縦か横)。真ん中も、見える形の真ん中に直す
function reach(near: Object3D, camera: OrthographicCamera) {
  camera.updateMatrixWorld()
  const box = new Box3()
  near.updateMatrixWorld(true)
  near.traverse(o => {
    if (!(o instanceof Mesh)) return
    const at = o.geometry.attributes.position!
    for (let i = 0; i < at.count; i++) box.expandByPoint(CORNER.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse))
  })
  const mid = box.getCenter(new Vector3()), { x, y } = box.getSize(new Vector3())
  camera.position.add(mid.setZ(0).applyQuaternion(camera.quaternion))
  return Math.max(x, y) / 2
}

// 上下を返し、画面の明るさに直す
function paint(data: Uint8Array) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!
  c.width = c.height = SIZE
  const image = g.createImageData(SIZE, SIZE)
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE * 4; i++) {
    const v = data[(SIZE - 1 - j) * SIZE * 4 + i]!
    image.data[j * SIZE * 4 + i] = i % 4 === 3 ? v : (v / 255) ** (1 / 2.2) * 255
  }
  g.putImageData(image, 0, 0)
  return c
}
