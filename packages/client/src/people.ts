// ほかの人の姿。体の部品ができるまでは、当たり判定と同じ形の筒3つと、持っている武器か道具か灯り。
import { CylinderGeometry, Group, Mesh, MeshLambertMaterial, Vector3, type Object3D } from 'three'
import body from '#content/body.json' with { type: 'json' }
import { TOOLS, WEAPONS } from '#shared/hands.ts'
import type { Cast } from '#shared/fish.ts'
import type { Person } from '#shared/protocol.ts'
import { lampIn } from './carried.ts'
import { light } from './glow.ts'
import type { Model } from './models.ts'

const TUBE = new CylinderGeometry(1, 1, 1, 10).translate(0, .5, 0)
const SKINS = [0x5b5a4c, 0x8b6f4a, 0xc8a27a].map(color => new MeshLambertMaterial({ color, flatShading: true }))      // 足、胴、頭

const HUNG = /^(Hook|Float)/      // 釣りざおから下がる部品

interface Look { root: Group; tubes: Mesh[]; arm: Group; weapon: number }

export class People {
  group = new Group()
  #models: Model[]
  #all = new Map<number, Look>()

  constructor(models: Model[]) { this.#models = models }

  update(people: Person[], casts: Cast[] = []) {
    for (const [id, { root }] of this.#all) if (!people.some(p => p.id === id)) { this.group.remove(root); this.#all.delete(id) }
    for (const p of people) {
      const { root, tubes, arm } = this.#look(p), { parts, eye } = p.crouch ? body.crouch : body.stand
      root.position.set(p.x, p.y, p.z)
      root.rotation.y = p.yaw
      tubes.forEach((t, n) => { const [low, high, r] = parts[n]!; t.position.y = low!; t.scale.set(r!, high! - low!, r!) })
      arm.position.set(.16, eye - (p.aim ? .14 : .32), -.3)
      const tool = TOOLS[p.weapon - WEAPONS.length]      // 道具は、振っている間 aim が立つ
      const lamp = lampIn(p.weapon), hand = arm.children[0]
      if (lamp && hand) light(hand, p.aim, performance.now(), p.id)
      arm.rotation.x = lamp && !lamp.beam ? 0 : p.pitch + (tool?.rod ? .25 : 0) - (tool && p.aim ? .4 - Math.cos(performance.now() / 1000 / tool.wait * Math.PI * 2) * .8 : 0)
      if (tool?.rod) for (const o of hand?.children ?? []) if (HUNG.test(o.name)) o.visible = !casts.some(c => c.id === p.id)
    }
  }

  // その人の釣りざおの先
  tip(id: number): Vector3 | null {
    const l = this.#all.get(id), hook = l?.arm.children[0]?.children.find(o => o.name.startsWith('Hook'))
    if (!l || !hook) return null
    l.root.updateMatrixWorld(true)
    return hook.getWorldPosition(new Vector3())
  }

  #look(p: Person) {
    let l = this.#all.get(p.id)
    if (!l) {
      l = { root: new Group(), tubes: SKINS.map(m => new Mesh(TUBE, m)), arm: new Group(), weapon: -1 }
      l.root.add(...l.tubes, l.arm)
      this.group.add(l.root)
      this.#all.set(p.id, l)
    }
    if (l.weapon !== p.weapon) {
      l.weapon = p.weapon
      l.arm.clear()
      const gun: Object3D | undefined = this.#models[p.weapon]?.far
      if (gun) l.arm.add(gun.clone())
    }
    return l
  }
}
