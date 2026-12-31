// 石油のくみ上げ機の動く所。動いている間、おもりが回り、つなぎ棒が腕を押し引きして、首と棒が上下する。動きは #shared/jack.ts。止まるときも、少しずつ。
import { Group, type Material, type Mesh } from 'three'
import { swing, type Dot } from '#shared/jack.ts'
import type { Station } from '#shared/station.ts'
import { moving, spin, type Part, type Turn } from './moving.ts'

export const ARMS = /^(Beam|Crank|Rod|Pitman)(_LOD\d)?$/      // 遠くの形の名前には、_LOD1 が付く
const RATE = 1, EASE = 1.5      // おもりの回る速さ (1秒のラジアン)、速さが半分ほど近づくまで (秒)

const dot = ({ position: p }: Mesh): Dot => [-p.z, p.y]      // 横から見た面での、回る中心

export class Jack {
  group = new Group()
  #turns: Map<number, Turn>
  #parts: Part[]

  constructor(near: Group, far: Group, material: Material, black: Material, turns: Map<number, Turn>) {
    this.#turns = turns
    this.#parts = moving(near, far, ARMS, material, black, this.group)
  }
  // lod = 細かさの段
  update(s: Station, _way: number, now: number, lod: number, seen: boolean) {
    const turn = spin(this.#turns, s.id, s.lit ? RATE : 0, EASE, now), rest = (name: string) => dot(this.#parts.find(p => p.name === name)!.lods[0]!)
    this.group.visible = seen
    if (!seen) return
    const pivot = rest('Beam'), rod = rest('Rod'), { beam, end, link, lift } = swing(rest('Crank'), pivot, rest('Pitman'), pivot[0] - rod[0], turn)
    for (const { name, mesh, lods } of this.#parts) {
      mesh.geometry = lods[lod]!.geometry
      if (name === 'Rod') mesh.position.y = rod[1] + lift; else mesh.rotation.x = name === 'Crank' ? turn : name === 'Beam' ? beam : link
      if (name === 'Pitman') mesh.position.set(mesh.position.x, end[1], -end[0])
    }
  }
}
