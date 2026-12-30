// 光る面と炎を、付けたり消したりする。施設の火 (sites.ts) と、手に持つ灯り (gun.ts、people.ts)。
import { Box3, type BufferGeometry, Group, Mesh, Vector3, type MeshLambertMaterial, type Object3D } from 'three'
import { flicker } from './lamps.ts'
import type { Model } from './models.ts'
import { merge } from './shapes.ts'

const FLAME = /^Flame(_|$)/
const PAIRS = new WeakMap<BufferGeometry, { hot: BufferGeometry; cold: BufferGeometry }>()      // 点いた形と消えた形

// 手に持つ灯りを、点け消しできるようにする。炎は、根元を中心にゆらせる形に作り直す
export function kindle({ near, far }: Model, glows: ReturnType<typeof glowOf>) {
  for (const [lod, g] of [near, far].entries()) for (const o of [...g.children]) {
    if (!(o instanceof Mesh)) continue
    if (!FLAME.test(o.name)) { const pair = { hot: o.geometry, cold: chill(o.geometry, glows) }; PAIRS.set(pair.hot, pair); PAIRS.set(pair.cold, pair); continue }
    o.removeFromParent()
    o.updateMatrixWorld(true)
    const shape = merge(o, lod), { min, max } = new Box3().setFromBufferAttribute(shape.attributes.position as never), fire = new Mesh(shape, o.material), root = new Vector3((min.x + max.x) / 2, min.y, (min.z + max.z) / 2)
    shape.translate(-root.x, -root.y, -root.z)
    fire.name = o.name
    fire.position.copy(root)
    g.add(fire)
  }
}
// 点けるか消す。on = 点いている。炎は少しずつゆれる
export function light(g: Object3D, on: boolean, now: number, id: number) {
  for (const o of g.children) {
    if (!(o instanceof Mesh)) continue
    const pair = PAIRS.get(o.geometry)
    if (pair) o.geometry = on ? pair.hot : pair.cold
    if (!FLAME.test(o.name)) continue
    const beat = flicker(now, id)
    o.visible = on
    o.scale.set(2 - beat, 1 + (beat - 1) * 2.5, 2 - beat)
    o.rotation.set(Math.sin(now * .009 + id) * .09, 0, Math.cos(now * .0071 + id) * .09)
  }
}
// 落ちている形。炎は無く、光らない
export function doused({ near, far, parts }: Model): Model {
  const out = (g: Group) => { const c = g.clone(); light(c, false, 0, 0); for (const o of [...c.children]) if (!o.visible) c.remove(o); return c }
  return { near: out(near), far: out(far), parts }
}

// 色見本の、その場所が光るか。下半分が光る色 (models.ts の GLOW)
export function glowOf({ map }: MeshLambertMaterial) {
  const image = map!.image as HTMLImageElement, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!, { width: w, height: h } = image
  c.width = w
  c.height = h
  g.drawImage(image, 0, 0)
  const { data } = g.getImageData(0, 0, w, h)
  const sum = (u: number, v: number) => { const k = (Math.floor(v * h) * w + Math.floor(u * w)) * 4; return data[k]! + data[k + 1]! + data[k + 2]! }
  return { glows: (u: number, v: number) => sum(u, v + .5) > 40, light: sum }
}
// 光る面を、同じモデルのいちばん暗い色に替える
export function chill(from: BufferGeometry, { glows, light }: ReturnType<typeof glowOf>) {
  const g = from.clone(), uv = g.attributes.uv!
  let dark = [0, 0], least = Infinity
  for (let n = 0; n < uv.count; n++) { const u = uv.getX(n), v = uv.getY(n), l = light(u, v); if (l < least && !glows(u, v)) { least = l; dark = [u, v] } }
  for (let n = 0; n < uv.count; n++) if (glows(uv.getX(n), uv.getY(n))) uv.setXY(n, dark[0]!, dark[1]!)
  return g
}
