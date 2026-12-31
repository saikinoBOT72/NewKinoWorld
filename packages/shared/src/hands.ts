// 手に持つ武器の扱い。持ちかえ、引き金、装填。サーバーと画面の先読みが同じこれを使う。数字は content/weapons.json と tools.json。
import body from '#content/body.json' with { type: 'json' }
import arms from '#content/weapons.json' with { type: 'json' }
import kit from '#content/tools.json' with { type: 'json' }
import { AMMO_OF, BELT, HELD_OF, TOOL_OF, WEAPON_OF, have, newSlots, take, type Slot } from './items.ts'
import { lampOf, shine } from './lamp.ts'
import { move, type Place } from './move.ts'
import { BUTTON, TICK, type Hands, type Input, type Me, type Shot } from './protocol.ts'
import { use, useOf } from './use.ts'
import { broken, wear } from './wear.ts'

export interface Weapon {
  id: string; ammo: string; clip: number; wait: number; reload: number; swap: number; draw: { least: number; full: number } | null
  speed: number; life: number; pellets: number; damage: number; kind: string; zones: number[]; far: number[]
  spread: { hip: number; aim: number; move: number; air: number; heat: number; crouch: number }
  recoil: { up: number; side: number[]; back: number }; fov: number
}
export interface Tool { id: string; model?: string; wait: number; strike: number; damage: number; kind: string; build: boolean; rod: boolean; wire: boolean }      // build = 建てる道具、rod = 釣りざお、wire = 電線の束。どれも採れない
export const WEAPONS: Weapon[] = arms.list
export const TOOLS: Tool[] = kit.list.map(t => ({ build: false, rod: false, wire: false, ...t }))
export const ticks = (seconds: number) => Math.max(1, Math.round(seconds * TICK))
// 持っている武器の番号。武器でなければ-1
export const weaponOf = ({ belt, slot }: Hands) => WEAPON_OF[belt[slot - 1]?.item ?? -1] ?? -1
export const toolOf = ({ belt, slot }: Hands): Tool | undefined => TOOLS[TOOL_OF[belt[slot - 1]?.item ?? -1] ?? -1]
// 手に見える物の番号 (HELD_OF)
export const heldOf = ({ belt, slot }: Hands) => HELD_OF[belt[slot - 1]?.item ?? -1] ?? -1
// 振った道具が、ちょうど今の刻みで当たる。act のすぐ後に聞く
export const lands = ({ hp, hands }: Me) => { const t = toolOf(hands); return hp > 0 && t && !t.build && !t.rod && !t.wire && hands.draw === ticks(t.strike) ? t : null }
// 釣りざおを、ちょうど今の刻みで振りきった
export const flicks = ({ hp, hands }: Me) => { const t = toolOf(hands); return hp > 0 && !!t?.rod && hands.draw === ticks(t.strike) }

const BARE = .3      // 武器でない物に持ちかえる秒
const EARLY = 4, HOT = 40, SHOT_HEAT = 9      // 早めに押せる刻み、乱れの上限、1発で増える乱れ (1刻みに1減る)

export const newHands = (belt: Slot[] = newSlots().slice(0, BELT)): Hands => ({ slot: 1, belt, wait: 0, reload: 0, draw: 0, heat: 0, want: 0, held: false })

// 持っている物が替わった。引きかけ、装填の途中はやり直し
export function swap(h: Hands) {
  h.wait = ticks(WEAPONS[weaponOf(h)]?.swap ?? BARE)
  h.reload = h.draw = h.heat = h.want = 0
}

// 1つの操作で1刻み進める。撃ったら弾のもとを返す。seq = 操作の番号、bag = かばん (装填で弾が減る)
export function act(me: Me, i: Input, place: Place, seq: number, bag: Slot[]): Shot | null {
  if (me.hp <= 0) return null
  move(me, i, place)
  const power = handle(me, i, bag)
  if (!power) return null
  const weapon = weaponOf(me.hands)
  return { weapon, seed: seq & 65535, x: me.x, y: me.y + (me.crouch ? body.crouch : body.stand).eye, z: me.z, yaw: me.yaw, pitch: me.pitch, spread: spread(me, i, WEAPONS[weapon]!), power }
}

// 撃たなければ0、撃ったら強さ (0〜1)
function handle(me: Me, i: Input, bag: Slot[]): number {
  const h = me.hands
  if (i.slot !== h.slot && i.slot >= 1 && i.slot <= BELT) {
    h.slot = i.slot
    swap(h)
  }
  const id = weaponOf(h), ammo = AMMO_OF[id]!, w = WEAPONS[id], gun = h.belt[h.slot - 1], fire = (i.buttons & BUTTON.fire) !== 0, food = useOf(h)
  if (h.heat) h.heat--
  if (fire && !h.held) h.want = EARLY
  else if (h.want && !(fire && food)) h.want--      // 食べ物は、持ちかえている間から押していてもよい
  h.held = fire
  if (h.wait && --h.wait) return 0
  if (broken(gun)) { h.draw = h.reload = h.want = 0; return 0 }      // 壊れていて、使えない
  const lamp = lampOf(h)
  if (lamp) { if (shine(h, lamp)) swap(h); return 0 }
  const tool = toolOf(h)
  if (tool) {      // draw = 振り始めてからの刻み。押している間は振り続けるが、釣りざおは1回ずつ
    if (h.draw) h.draw = h.draw < ticks(tool.wait) ? h.draw + 1 : 0
    if (!h.draw && (fire && !tool.rod || h.want)) { h.draw = 1; h.want = 0 }
    return 0
  }
  if (food) use(me, food, fire)
  if (!w || !gun) return 0
  if (h.reload) {
    if (--h.reload) return 0
    const need = w.clip - gun.load, got = take(bag, ammo, need)
    gun.load += got + take(h.belt, ammo, need - got)
  }
  if ((!gun.load || i.buttons & BUTTON.reload && gun.load < w.clip) && have(bag, ammo) + have(h.belt, ammo)) {
    h.reload = ticks(w.reload)
    h.draw = 0
    return 0
  }
  if (!gun.load) return 0      // 弾が無い
  let power = 1
  if (w.draw) {
    // 押している間に引き、放すと飛ぶ
    const full = ticks(w.draw.full)
    if (fire) { h.draw = Math.min(full, h.draw + 1); return 0 }
    power = h.draw < ticks(w.draw.least) ? 0 : h.draw / full
    h.draw = 0
    if (!power) return 0
  } else if (!fire && !h.want) return 0      // 押している間は撃ち続ける
  h.want = 0
  gun.load--
  wear(gun)
  h.wait = ticks(w.wait)
  h.heat = Math.min(HOT, h.heat + SHOT_HEAT)
  return power
}

// 狙いの乱れ (度)。走る、跳ぶ、撃ち続けると広がり、しゃがむと狭まる
function spread(me: Me, i: Input, { spread: s }: Weapon) {
  const still = i.buttons & BUTTON.aim ? s.aim : s.hip, fast = Math.min(1, Math.hypot(me.vx, me.vz) / body.speed.run)
  return (still + s.move * fast + (me.ground ? 0 : s.air) + s.heat * (me.hands.heat - SHOT_HEAT) / HOT) * (me.crouch ? s.crouch : 1)
}
