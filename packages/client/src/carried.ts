// 人が手に持つ灯りから、まわりを照らす光 (lamps.ts) を出す。たいまつはまわり全部、懐中電灯は見ている向き。
import { Euler, Quaternion, Vector3 } from 'three'
import body from '#content/body.json' with { type: 'json' }
import { ITEMS, HELD_OF, LAMP_OF } from '#shared/items.ts'
import { LAMPS, lampOf, litOf, type Lamp } from '#shared/lamp.ts'
import type { Me, Person } from '#shared/protocol.ts'
import type { Beam, Fire } from './lamps.ts'

// 目から見た光の場所 (右、上、前後)。自分のたいまつは、手の絵が白くとばないよう、炎より少し上
const MINE = { fire: [.3, .3, -.3], beam: [.16, -.14, -.2] }, THEIRS = { fire: [.3, -.2, -.36], beam: [.25, -.55, -.45] }
const NEAR = -1      // 自分の光の番号。人は番号の負、施設は正
const FIRST = Math.min(...ITEMS.flatMap((_, n) => LAMP_OF[n]! < 0 ? [] : HELD_OF[n]! - LAMP_OF[n]!))
// 手に見える物の番号 (HELD_OF) から灯り
export const lampIn = (held: number): Lamp | undefined => LAMPS[held - FIRST]

export function carried(me: Me | null, eye: { x: number; y: number; z: number }, look: { yaw: number; pitch: number }, people: Person[]) {
  const fires: Fire[] = [], beams: Beam[] = []
  const add = (id: number, { reach, power, beam }: Lamp, { x, y, z }: typeof eye, { yaw, pitch }: typeof look, off: typeof MINE) => {
    const spin = TURN.setFromEuler(ANGLE.set(beam ? pitch : 0, yaw, 0)), at = new Vector3(...(beam ? off.beam : off.fire) as [number, number, number]).applyQuaternion(spin).add(SPOT.set(x, y, z))
    if (beam) beams.push({ id, at, reach, power, wide: beam * Math.PI / 180, way: new Vector3(0, 0, -1).applyQuaternion(spin) }); else fires.push({ id, at, reach, power })
  }
  const mine = me && me.hp > 0 && litOf(me.hands) ? lampOf(me.hands) : undefined
  if (mine) add(NEAR, mine, eye, look, MINE)
  for (const p of people) { const lamp = p.aim ? lampIn(p.weapon) : undefined; if (lamp) add(NEAR - p.id, lamp, { x: p.x, y: p.y + (p.crouch ? body.crouch : body.stand).eye, z: p.z }, p, THEIRS) }
  return { fires, beams }
}
const TURN = new Quaternion(), ANGLE = new Euler(0, 0, 0, 'YXZ'), SPOT = new Vector3()
