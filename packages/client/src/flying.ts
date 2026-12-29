// 見える弾、刺さった矢、土ぼこり。当たりは決めない (決めるのはサーバー)。
import { BoxGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3, type Object3D } from 'three'
import { WEAPONS } from '#shared/hands.ts'
import type { Place } from '#shared/move.ts'
import type { Person, Shot } from '#shared/protocol.ts'
import { along, bullets, fly, spent, struck, wall, type Bullet } from '#shared/shot.ts'

const MOST = 256, STUCK = 40, REST = 20      // 光る線と粒の数、残す矢の数、残す秒
const STREAK = .012, MERGE = 12              // 線の長さ (秒ぶん)、銃口から本当の道に合うまでの距離 (m)
const PUFF = .35, CHIPS = 5                  // 土ぼこりの秒と粒の数

interface Seen { b: Bullet; owner: number; off: Vector3; arrow: Object3D | null }
interface Chip { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number }

export class Flying {
  group = new Group()
  #place: Place
  #arrow: Object3D
  #seen: Seen[] = []
  #stuck: { arrow: Object3D; age: number }[] = []
  #chips: Chip[] = []
  #lines = new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, 0, .5), new MeshBasicMaterial({ color: 0xffe9b0 }), MOST)
  #dust = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: 0xcdbb95 }), MOST)

  // arrow = 矢の形。先が手前の原点から -Z へ向く
  constructor(place: Place, arrow: Object3D) {
    this.#place = place
    this.#arrow = arrow
    for (const m of [this.#lines, this.#dust]) { m.frustumCulled = false; m.count = 0; this.group.add(m) }
  }

  // muzzle = 銃口の、目からのずれ
  add(shot: Shot, owner: number, muzzle: Vector3) {
    const bow = WEAPONS[shot.weapon]!.draw !== null
    for (const b of bullets(shot)) {
      const arrow = bow ? this.#arrow.clone() : null
      if (arrow) this.group.add(arrow)
      this.#seen.push({ b, owner, off: muzzle.clone(), arrow })
    }
  }

  update(dt: number, people: Person[]) {
    let lines = 0
    this.#seen = this.#seen.filter(({ b, owner, off, arrow }) => {
      const from = fly(b, dt), stop = wall(from, b, this.#place)
      const man = Math.min(...people.map(p => p.id === owner ? Infinity : struck(from, b, p)?.t ?? Infinity)), end = Math.min(stop, man)
      FROM.set(b.vx, b.vy, b.vz)
      const speed = FROM.length()
      TURN.setFromUnitVectors(AHEAD, FROM.divideScalar(speed))
      if (end <= 1) {
        const at = along(from, b, end)
        if (arrow && man > stop) { arrow.position.set(at.x, at.y, at.z); arrow.quaternion.copy(TURN); this.#stuck.push({ arrow, age: 0 }) }
        else if (arrow) this.group.remove(arrow)
        this.#puff(at.x, at.y, at.z, arrow ? 2 : CHIPS)
        return false
      }
      if (spent(b)) { if (arrow) this.group.remove(arrow); return false }
      const merge = Math.max(0, 1 - b.flown / MERGE)
      SPOT.set(b.x, b.y, b.z).addScaledVector(off, merge)
      if (arrow) { arrow.position.copy(SPOT); arrow.quaternion.copy(TURN) }
      else if (lines < MOST) this.#lines.setMatrixAt(lines++, M.compose(SPOT, TURN, SIZE.set(.02, .02, Math.min(b.flown, speed * STREAK))))
      return true
    })
    this.#lines.count = lines
    this.#lines.instanceMatrix.needsUpdate = true
    this.#chips = this.#chips.filter(c => (c.age += dt) < PUFF)
    this.#chips.forEach((c, n) => {
      c.vy -= 9 * dt
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt
      this.#dust.setMatrixAt(n, M.compose(SPOT.set(c.x, c.y, c.z), TURN.identity(), SIZE.setScalar(.07 * (1 - c.age / PUFF))))
    })
    this.#dust.count = this.#chips.length
    this.#dust.instanceMatrix.needsUpdate = true
    this.#stuck = this.#stuck.filter((s, n) => {
      if ((s.age += dt) < REST && n >= this.#stuck.length - STUCK) return true
      this.group.remove(s.arrow)
      return false
    })
  }

  #puff(x: number, y: number, z: number, count: number) {
    const side = () => (Math.random() - .5) * 2.4
    for (; count > 0 && this.#chips.length < MOST; count--) this.#chips.push({ x, y, z, vx: side(), vy: 1 + Math.random() * 2, vz: side(), age: 0 })
  }
}
const AHEAD = new Vector3(0, 0, -1), FROM = new Vector3(), SPOT = new Vector3(), SIZE = new Vector3(), TURN = new Quaternion(), M = new Matrix4()
