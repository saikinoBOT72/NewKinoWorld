// 風車の、塔の上で動く所。頭は風の来る方を向き、羽根は電気が出ている間、強いほど速く回る。止まるときも、少しずつ。
import { Group, Mesh, type Material } from 'three'
import type { Station } from '#shared/station.ts'

export const TOP = /^(Head|Blades)(_LOD\d)?$/      // 遠くの形の名前には、_LOD1 が付く
const BLADES = 'Blades', RATE = .7, EASE = 1.2      // 羽根の部品の名前、強さの1段で回る速さ (1秒のラジアン)、速さが半分ほど近づくまで (秒)
interface Turn { angle: number; speed: number; at: number }

export class Mill {
  group = new Group()
  #turns: Map<number, Turn>
  #parts: { name: string; mesh: Mesh; lods: Mesh[] }[]

  // turns = 風車ごとの羽根の向き。作り直しても続くように、外で持つ
  constructor(near: Group, far: Group, material: Material, black: Material, turns: Map<number, Turn>) {
    this.#turns = turns
    const pick = (g: Group) => g.children.filter((o): o is Mesh => o instanceof Mesh && TOP.test(o.name)), light = pick(far)
    this.#parts = pick(near).map(o => {
      const mesh = o.clone(), rough = light.find(l => l.name.startsWith(o.name)) ?? o, dark = new Mesh(rough.geometry, black)
      mesh.material = material
      mesh.receiveShadow = dark.castShadow = true
      dark.layers.set(1)      // 影だけの形 (sun.ts)
      mesh.add(dark)
      this.group.add(mesh)
      return { name: o.name, mesh, lods: [o, rough] }
    })
  }
  // way = 風の来る向き、lod = 細かさの段
  update(s: Station, way: number, now: number, lod: number, seen: boolean) {
    const t = this.#turns.get(s.id) ?? { angle: s.id, speed: 0, at: now }, dt = Math.min(1, (now - t.at) / 1000)
    t.speed += ((s.lit ? s.level * RATE : 0) - t.speed) * (1 - Math.exp(-dt / EASE))
    t.angle = (t.angle + t.speed * dt) % (Math.PI * 2)
    t.at = now
    this.#turns.set(s.id, t)
    this.group.visible = seen
    this.group.rotation.y = way - s.turn * Math.PI / 2
    for (const { name, mesh, lods } of this.#parts) { mesh.geometry = lods[lod]!.geometry; if (name === BLADES) mesh.rotation.z = -t.angle }
  }
}
