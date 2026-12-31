// ほかの人の姿。体 (body.ts) と、持っている武器か道具か灯り。
import { Group, Vector3, type Object3D } from 'three'
import { TOOLS, WEAPONS } from '#shared/hands.ts'
import type { Cast } from '#shared/fish.ts'
import { pose } from '#shared/pose.ts'
import type { Person } from '#shared/protocol.ts'
import { Figure } from './body.ts'
import { lampIn } from './carried.ts'
import { light } from './glow.ts'
import type { Model } from './models.ts'

const HUNG = /^(Hook|Float)/      // 釣りざおから下がる部品

interface Look { figure: Figure; weapon: number }

export class People {
  group = new Group()
  #models: Model[]
  #body: Object3D
  #all = new Map<number, Look>()

  constructor(models: Model[], body: Object3D) { this.#models = models; this.#body = body }

  update(people: Person[], casts: Cast[] = []) {
    for (const [id, { figure }] of this.#all) if (!people.some(p => p.id === id)) { this.group.remove(figure.root); this.#all.delete(id) }
    for (const p of people) {
      const { figure } = this.#look(p), { root, hand } = figure, thing = hand.children[0]
      root.position.set(p.x, p.y, p.z)
      root.rotation.y = p.yaw
      figure.dress(p)
      figure.set(pose(p))
      if (thing && lampIn(p.weapon)) light(thing, p.aim, performance.now(), p.id)
      if (TOOLS[p.weapon - WEAPONS.length]?.rod) for (const o of thing?.children ?? []) if (HUNG.test(o.name)) o.visible = !casts.some(c => c.id === p.id)
    }
  }

  // その人の釣りざおの先
  tip(id: number): Vector3 | null {
    const f = this.#all.get(id)?.figure, hook = f?.hand.children[0]?.children.find(o => o.name.startsWith('Hook'))
    if (!f || !hook) return null
    f.root.updateMatrixWorld(true)
    return hook.getWorldPosition(new Vector3())
  }

  #look(p: Person) {
    let l = this.#all.get(p.id)
    if (!l) {
      l = { figure: new Figure(this.#body), weapon: -1 }
      this.group.add(l.figure.root)
      this.#all.set(p.id, l)
    }
    if (l.weapon !== p.weapon) {
      l.weapon = p.weapon
      l.figure.hand.clear()
      const thing: Object3D | undefined = this.#models[p.weapon]?.far
      if (thing) l.figure.hand.add(thing.clone())
    }
    return l
  }
}
