// 飛ぶ矢、銃の弾の跡 (trails.ts)、土ぼこり。刺さった矢は、サーバーから届く (litter.ts) までここで見せる。当たりは決めない (決めるのはサーバー)。
import { BoxGeometry, Color, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3, type Object3D } from 'three'
import { WEAPONS } from '#shared/hands.ts'
import type { Point } from '#shared/boxes.ts'
import type { Loose } from '#shared/loose.ts'
import type { Place } from '#shared/move.ts'
import type { Person, Shot } from '#shared/protocol.ts'
import { along, bullets, fly, spent, struck, wall, type Bullet } from '#shared/shot.ts'
import { GLIM } from './day.ts'
import { Trails, type Trail } from './trails.ts'

const MOST = 256, REST = 2, MEET = .3, SAME = .5      // 粒の数、刺さった矢をサーバーの矢と替わるまで残す秒、替わるときに重ねる秒、同じ矢とみなす距離 (m)
const LOOK = 1 / 30                          // 落ちる所を先に調べる刻み (秒)
const PUFF = .35, CHIPS = 5                  // 土ぼこりの秒と粒の数
export const DUST = new Color(0xcdbb95), BARK = new Color(0xb98a5a), STONE = new Color(0x9a948c), RUST = new Color(0x9c5230)      // 土、木くず、石のかけら、さび

// long = 落ちるまでの道のり (m)。銃口からのずれを、そこまで少しずつ減らすと、まっすぐ見える
interface Seen { b: Bullet; long: number; owner: number; off: Vector3; arrow: Object3D | null; trail: Trail | null }
// 弾の音 (bangs.ts)。飛んだ線と、当たった所を知らせる
export interface Ears { pass(from: Point, to: Point, owner: number, speed: number): void; hit(at: Point, owner: number, weapon: number, man: boolean): void }
interface Chip { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; color: Color }

export class Flying {
  group = new Group()
  ears: Ears | null = null
  #place: Place
  #arrow: Object3D
  #seen: Seen[] = []
  #stuck: { arrow: Object3D; age: number; met: number }[] = []
  #chips: Chip[] = []
  #trails = new Trails()
  #dust = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial(), MOST)

  // arrow = 矢の形。先が手前の原点から -Z へ向く
  constructor(place: Place, arrow: Object3D) {
    this.#place = place
    this.#arrow = arrow
    this.#dust.frustumCulled = false
    this.#dust.setColorAt(0, DUST)
    this.#dust.count = 0
    this.group.add(this.#dust, this.#trails.mesh)
  }

  // muzzle = 銃口の、目からのずれ
  add(shot: Shot, owner: number, muzzle: Vector3) {
    const bow = WEAPONS[shot.weapon]!.draw !== null
    for (const b of bullets(shot)) {
      const arrow = bow ? this.#arrow.clone() : null
      if (arrow) this.group.add(arrow)
      this.#seen.push({ b, long: this.#reach(b), owner, off: muzzle.clone(), arrow, trail: bow ? null : this.#trails.start(SPOT.set(b.x, b.y, b.z).add(muzzle)) })
    }
  }

  update(dt: number, people: Person[], loose: Iterable<Loose>) {
    this.#trails.advance(dt)
    this.#seen = this.#seen.filter(({ b, long, owner, off, arrow, trail }) => {
      const from = fly(b, dt), stop = wall(from, b, this.#place)
      const man = Math.min(...people.map(p => p.id === owner ? Infinity : struck(from, b, p)?.t ?? Infinity)), end = Math.min(stop, man)
      FROM.set(b.vx, b.vy, b.vz)
      TURN.setFromUnitVectors(AHEAD, FROM.normalize())
      const at = end <= 1 ? along(from, b, end) : null
      this.ears?.pass(from, at ?? b, owner, Math.hypot(b.vx, b.vy, b.vz))
      if (at) {
        this.ears?.hit(at, owner, b.weapon, man <= stop)
        if (trail) this.#trails.reach(trail, SPOT.set(at.x, at.y, at.z).addScaledVector(off, Math.max(0, 1 - (b.flown - Math.hypot(b.x - at.x, b.y - at.y, b.z - at.z)) / long)))
        if (arrow && man > stop) { arrow.position.set(at.x, at.y, at.z); arrow.quaternion.copy(TURN); this.#stuck.push({ arrow, age: 0, met: 0 }) }
        else if (arrow) this.group.remove(arrow)
        this.puff(at.x, at.y, at.z, arrow ? 2 : CHIPS)
        return false
      }
      if (spent(b)) { if (arrow) this.group.remove(arrow); return false }
      const merge = Math.max(0, 1 - b.flown / long)
      SPOT.set(b.x, b.y, b.z).addScaledVector(off, merge)
      if (arrow) { arrow.position.copy(SPOT); arrow.quaternion.copy(TURN) }
      if (trail) this.#trails.reach(trail, SPOT)
      return true
    })
    this.#trails.draw()
    this.#chips = this.#chips.filter(c => (c.age += dt) < PUFF)
    this.#chips.forEach((c, n) => {
      c.vy -= 9 * dt
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt
      this.#dust.setMatrixAt(n, M.compose(SPOT.set(c.x, c.y, c.z), TURN.identity(), SIZE.setScalar(.07 * (1 - c.age / PUFF))))
      this.#dust.setColorAt(n, c.color)
    })
    this.#dust.count = this.#chips.length
    this.#dust.material.color.copy(GLIM.value)
    this.#dust.instanceMatrix.needsUpdate = this.#dust.instanceColor!.needsUpdate = true
    const real = this.#stuck.length ? [...loose].filter(l => l.stuck) : []
    this.#stuck = this.#stuck.filter(s => {
      if (s.met || real.some(l => s.arrow.position.distanceTo(l) < SAME)) s.met += dt
      if ((s.age += dt) < REST && s.met < MEET) return true
      this.group.remove(s.arrow)
      return false
    })
  }

  // 人に当たらなければ、どこまで飛ぶか
  #reach(bullet: Bullet) {
    const b = { ...bullet }
    while (!spent(b)) {
      const far = b.flown, stop = wall(fly(b, LOOK), b, this.#place)
      if (stop <= 1) return Math.max(1, far + (b.flown - far) * stop)
    }
    return b.flown
  }

  puff(x: number, y: number, z: number, count: number, color = DUST) {
    const side = () => (Math.random() - .5) * 2.4
    for (; count > 0 && this.#chips.length < MOST; count--) this.#chips.push({ x, y, z, vx: side(), vy: 1 + Math.random() * 2, vz: side(), age: 0, color })
  }
}
const AHEAD = new Vector3(0, 0, -1), FROM = new Vector3(), SPOT = new Vector3(), SIZE = new Vector3(), TURN = new Quaternion(), M = new Matrix4()
