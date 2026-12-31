// 風車の、塔の上で動く所。頭は風の来る方を向き、羽根は電気が出ている間、強いほど速く回る。止まるときも、少しずつ。
import { Group, type Material } from 'three'
import type { Station } from '#shared/station.ts'
import { moving, spin, type Part, type Turn } from './moving.ts'

export const TOP = /^(Head|Blades)(_LOD\d)?$/      // 遠くの形の名前には、_LOD1 が付く
const BLADES = 'Blades', RATE = .7, EASE = 1.2      // 羽根の部品の名前、強さの1段で回る速さ (1秒のラジアン)、速さが半分ほど近づくまで (秒)

export class Mill {
  group = new Group()
  #turns: Map<number, Turn>
  #parts: Part[]

  // turns = 施設ごとの向き
  constructor(near: Group, far: Group, material: Material, black: Material, turns: Map<number, Turn>) {
    this.#turns = turns
    this.#parts = moving(near, far, TOP, material, black, this.group)
  }
  // way = 風の来る向き、lod = 細かさの段
  update(s: Station, way: number, now: number, lod: number, seen: boolean) {
    const angle = spin(this.#turns, s.id, s.lit ? s.level * RATE : 0, EASE, now)
    this.group.visible = seen
    this.group.rotation.y = way - s.turn * Math.PI / 2
    for (const { name, mesh, lods } of this.#parts) { mesh.geometry = lods[lod]!.geometry; if (name === BLADES) mesh.rotation.z = -angle }
  }
}
