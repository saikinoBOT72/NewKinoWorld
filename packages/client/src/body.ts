// ほかの人の体。骨で曲がる1つの形と、頭の帽子。姿勢は pose.ts が決める。1人につき描くのは2回 (と持っている物)。
import { Bone, Group, Mesh, SkinnedMesh, Sphere, Vector3, type Material, type Object3D } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { BONES, type Pose } from '#shared/pose.ts'
import { loader } from './models.ts'

export const HATS = ['Hat_Knit', 'Hat_Cap', 'Hat_Bucket', 'Hat_Straw']      // 頭に何も装備していないときの帽子
const ALL = new Sphere(new Vector3(0, .9, 0), 1.4)      // どの姿勢でも体が入る球 (見えない人は描かない)

export async function loadBody(material: Material): Promise<Object3D> {
  const { scene } = await loader.loadAsync(new URL('../../../assets/models/person.glb', import.meta.url).href)
  scene.traverse(o => { if (o instanceof Mesh) { o.material = material; o.receiveShadow = true } })
  return scene
}

export class Figure {
  root = new Group()
  hand = new Group()      // 持っている物。前が -Z
  #bones: Bone[]

  constructor(from: Object3D, hat: number) {
    const turned = new Group(), body = clone(from)
    for (const name of HATS) if (name !== HATS[hat % HATS.length]) body.getObjectByName(name)!.removeFromParent()
    this.#bones = BONES.map(n => body.getObjectByName(n) as Bone)
    body.traverse(o => { if (o instanceof SkinnedMesh) o.boundingSphere = ALL })
    turned.rotation.y = Math.PI      // モデルの前は +Z、ゲームの前は -Z
    turned.add(body, this.hand)
    this.root.add(turned)
  }

  set({ turns, hips, held }: Pose) {
    this.#bones.forEach((b, n) => b.quaternion.fromArray(turns[n]!))
    this.#bones[BONES.indexOf('Hips')]!.position.fromArray(hips)
    if (held) { this.hand.position.fromArray(held.at); this.hand.quaternion.fromArray(held.turn) }
  }
}
