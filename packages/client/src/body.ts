// ほかの人の体。骨で曲がる頭と手、着せ替える服、頭の物。姿勢は pose.ts が決める。1人につき描くのは3回 (と持っている物)。
import { Bone, Group, Mesh, SkinnedMesh, Sphere, Vector3, type Material, type Object3D } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { ITEMS } from '#shared/items.ts'
import { HATS, LOOKS, WEARS, type Outfit } from '#shared/outfit.ts'
import { BONES, type Pose } from '#shared/pose.ts'
import { loader, type Model } from './models.ts'

// 番号から、モデルの部品の名前。着る物は、物の名前と同じ
const nameOf = (n: number, kind: string, all: string[]) => n < LOOKS ? `${kind}_${all[n]}` : `${kind}_${ITEMS[n - LOOKS]!.id}`
const ALL = new Sphere(new Vector3(0, .9, 0), 1.4)      // どの姿勢でも体が入る球 (見えない人は描かない)

export async function loadBody(material: Material): Promise<Object3D> {
  const { scene } = await loader.loadAsync(new URL('../../../assets/models/person.glb', import.meta.url).href)
  scene.traverse(o => { if (o instanceof Mesh) { o.material = material; o.receiveShadow = true } })
  return scene
}
// 着る物の、絵と、落ちている時の形。頭はかぶる形のまま、服はズボンの無い形 (Item_○○) で、体からは外す
export function gearOf(body: Object3D): [string, Model][] {
  return ITEMS.filter(i => i.wear).map(({ id, wear }) => {
    const part = body.getObjectByName(`${wear === 'head' ? 'Hat' : 'Item'}_${id}`) as Mesh, one = () => new Group().add(new Mesh(part.geometry, part.material))
    if (wear === 'body') part.removeFromParent()
    return [id, { near: one(), far: one(), parts: {} }]
  })
}

export class Figure {
  root = new Group()
  hand = new Group()      // 持っている物。前が -Z
  #bones: Bone[]
  #parts = new Map<string, { part: Object3D; on: Object3D }>()      // 着せ替えの部品と、付ける所
  #worn: Object3D[] = []
  #look = ''

  constructor(from: Object3D) {
    const turned = new Group(), body = clone(from)
    this.#bones = BONES.map(n => body.getObjectByName(n) as Bone)
    body.traverse(o => { if (o instanceof SkinnedMesh) o.boundingSphere = ALL; if (/^(Hat|Wear)_/.test(o.name)) this.#parts.set(o.name, { part: o, on: o.parent! }) })
    for (const { part } of this.#parts.values()) part.removeFromParent()
    turned.rotation.y = Math.PI      // モデルの前は +Z、ゲームの前は -Z
    turned.add(body, this.hand)
    this.root.add(turned)
  }

  // 頭と服を着せる。替わっていなければ何もしない
  dress({ hat, wear }: Outfit) {
    const look = `${hat} ${wear}`
    if (look === this.#look) return
    this.#look = look
    for (const o of this.#worn) o.removeFromParent()
    this.#worn = [nameOf(hat, 'Hat', HATS), nameOf(wear, 'Wear', WEARS)].flatMap(n => { const p = this.#parts.get(n); p?.on.add(p.part); return p?.part ?? [] })
  }

  set({ turns, hips, held }: Pose) {
    this.#bones.forEach((b, n) => b.quaternion.fromArray(turns[n]!))
    this.#bones[BONES.indexOf('Hips')]!.position.fromArray(hips)
    if (held) { this.hand.position.fromArray(held.at); this.hand.quaternion.fromArray(held.turn) }
  }
}
