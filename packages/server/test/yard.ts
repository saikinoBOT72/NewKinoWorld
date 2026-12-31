// 建てる試験の土台。部品を置く庭と、人が入った世界。
import { Boxes } from '#shared/boxes.ts'
import { Frame } from '#shared/frame.ts'
import { BAG, BELT, make } from '#shared/items.ts'
import { DEV_LAG, lagged } from '#shared/lag.ts'
import { linkPair } from '#shared/link.ts'
import { GRADES, JOBS, PIECES, type Cell, type Raised } from '#shared/piece.ts'
import { TICK } from '#shared/protocol.ts'
import { runLoop } from '#server/loop.ts'
import { World } from '#server/world.ts'
import { Session } from '../../client/src/session.ts'
import { FakeClock, seeded } from '../../shared/test/fake.ts'

export const K = (id: string) => PIECES.findIndex(p => p.id === id)
export const cell = (i: number, h: number, j: number, turn = 0): Cell => ({ i, h, j, turn })
export const man = (x: number, y: number, z: number, yaw = 0, pitch = 0) => ({ x, y, z, yaw, pitch, crouch: false })

export function yard(height: (x: number, z: number) => number = () => 1) {
  const place = { height, boxes: new Boxes() }, frame = new Frame(place)
  let id = 0
  // 手の長さを気にせず、決まりだけを見て置く
  const put = (kind: string, at: Cell, grade = 0) => {
    const ok = frame.free(K(kind), at, man((at.i + 1) / 2, at.h / 2, (at.j + 1) / 2), [], 9)
    if (ok) frame.add({ ...at, id: ++id, kind: K(kind), grade, hp: GRADES[grade]!.hp, open: 0, lock: 0 })
    return !!ok
  }
  return { place, frame, put }
}

export function start(people: number, wood = 1000, belt: string[] = [], height: (x: number, z: number) => number = () => 1, random = Math.random) {
  const clock = new FakeClock(), ground = () => ({ height, boxes: new Boxes() }), world = new World(ground(), [0, 0], random)
  runLoop(() => world.step(), clock)
  const join = (n: number) => { const [a, b] = linkPair(clock); world.join(b); return new Session(lagged(a, DEV_LAG, clock, seeded(n)), clock, ground()) }
  const all = Array.from({ length: people }, (_, n) => join(n + 1))
  clock.advance(1000)
  world.people.forEach((p, n) => { Object.assign(p, { x: n * 4, z: 0, told: false }); p.hands.belt = Array.from({ length: BELT }, (_, k) => belt[k] ? make(belt[k]) : null); p.bag = Array.from({ length: BAG }, (_, k) => k || n ? null : make('wood', wood)) })
  const wait = (n = 15, more = {}) => { for (; n > 0; n--) { for (const s of all) if (s.me) s.act({ right: 0, ahead: 0, yaw: 0, pitch: -.7, buttons: 0, slot: 1, ...more }); clock.advance(1000 / TICK) } }
  wait()
  return { clock, world, all, join, wait }
}
// who 番目の人が、手元の右の端にハンマーを出して、施設を外す
export function fold(world: World, s: Session, id: number, wait: (n?: number, more?: { slot: number }) => void, who = 0) {
  const { hands } = world.people[who]!, had = hands.belt[BELT - 1]!
  hands.belt[BELT - 1] = make('tool_framing_hammer')
  wait(15, { slot: BELT }); s.raze(id); wait(15, { slot: BELT })
  hands.belt[BELT - 1] = had
  wait()
}
export const flat = (all: Raised[]) => all.map(({ id, kind, grade, hp, i, h, j, turn }) => [id, kind, grade, Math.round(hp / GRADES[grade]!.hp * 100), i, h, j, turn])
export const J = (id: string) => JOBS.indexOf(id)
