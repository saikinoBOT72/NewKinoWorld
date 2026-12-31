// 人の姿勢。足の運び、しゃがみ、構えから、15本の骨の向きを決める。画面の体と、弾の当たり (shot.ts) が同じこれを使う。
// 向きはモデルの軸 (前が +Z、上が +Y、右手が -X)。骨の寸法は assets/person.json (変換が書く)。
import arms from '#content/weapons.json' with { type: 'json' }
import person from '#assets/person.json' with { type: 'json' }
import models from '#assets/models.json' with { type: 'json' }
import { TOOLS } from './hands.ts'
import { USES } from './items.ts'
import { TICK, type Body, type Gait, type Person } from './protocol.ts'

type V = [number, number, number]
export type Turn = [number, number, number, number]
export interface Part { up: string | null; joint: V; zone: number; low: number; high: number; wide: number; deep: number; at: [number, number]; lean: [number, number] }
export const BONES = Object.keys(person), PARTS = Object.values(person) as unknown as Part[]
const no = (name: string) => BONES.indexOf(name), UP = PARTS.map(p => p.up ? no(p.up) : -1)
const HIPS = no('Hips'), CHEST = no('Chest'), HEAD = no('Head')
const [R, L] = ['R', 'L'].map(s => ({ upper: no(`UpperArm_${s}`), fore: no(`Forearm_${s}`), hand: no(`Hand_${s}`), thigh: no(`Thigh_${s}`), shin: no(`Shin_${s}`), foot: no(`Foot_${s}`), side: s === 'R' ? -1 : 1 })) as [Limb, Limb]
interface Limb { upper: number; fore: number; hand: number; thigh: number; shin: number; foot: number; side: number }

// ---- 足の運び。サーバーが1刻みに1回進め、ほかの人へ送る
export const newGait = (): Gait => ({ step: 0, pace: 0, way: 0, low: 0, air: 0, swing: 0 })
const LEG = .72, TURN = Math.PI * 2, BACK = 1.8      // 脚の長さ (m)、これより後ろ向き (ラジアン) なら後ずさり
const reach = (pace: number) => .85 * (1 - Math.exp(-pace / 3))      // 脚を振る角度
const near = (from: number, to: number, k: number) => Math.abs(to - from) < .01 ? to : from + (to - from) * k

export function stride(g: Gait, { vx, vz, yaw, crouch, ground }: Body) {
  const c = Math.cos(yaw), s = Math.sin(yaw), speed = Math.hypot(vx, vz), go = speed > .15 ? Math.atan2(vx * c - vz * s, -vx * s - vz * c) : 0, back = Math.abs(go) > BACK
  g.pace = near(g.pace, speed, .35)
  g.way = near(g.way, back ? go - Math.sign(go) * Math.PI : go, .3)
  g.low = near(g.low, +crouch, .35)
  g.air = near(g.air, +!ground, .35)
  // 1歩の長さは振る角度から決まるので、足がすべらない
  if (g.pace) g.step = (g.step + (back ? -1 : 1) * g.pace / TICK / (4 * LEG * Math.sin(reach(g.pace))) + 1) % 1
}

// ---- 向きの計算
const mul = (a: Turn, b: Turn): Turn => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
const undo = (q: Turn): Turn => [-q[0], -q[1], -q[2], q[3]]
export function spin([x, y, z, w]: Turn, v: V): V {
  const a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0])
  return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]
}
const nod = (a: number): Turn => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)], yawed = (a: number): Turn => [0, Math.sin(a / 2), 0, Math.cos(a / 2)]
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], times = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a: V) => times(a, 1 / (Math.hypot(...a) || 1))
// a の向きを b の向きへ (どちらも長さ1)
function between(a: V, b: V): Turn {
  const w = 1 + dot(a, b), q: Turn = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0], w], n = Math.hypot(...q)
  return n < 1e-6 ? [1, 0, 0, 0] : [q[0] / n, q[1] / n, q[2] / n, w / n]
}

// ---- 持ち方。gun = 両手で前へ、bow = 左手で持って右手で引く、one = 右手だけ
interface Hold { two: V | null; bow: V | null; tool: boolean; use: boolean; tilt: number; level: boolean }
const sockets = (id: string) => (models.models as unknown as Record<string, { sockets: Record<string, V> }>)[id]!.sockets
const NONE = arms.list.length + TOOLS.length + USES.length
function holdOf(n: number): Hold | null {
  if (n < 0) return null
  const gun = arms.list[n], tool = TOOLS[n - arms.list.length], use = !gun && !tool && n < NONE, all = gun ? sockets(gun.id) : {}
  return { two: all.Socket_LeftHand ?? null, bow: all.Socket_RightHand ?? null, tool: !!tool, use, tilt: tool?.rod ? .25 : 0, level: n === NONE }      // NONE 番 = たいまつ。いつも立てて持つ
}
const HOLDS = new Map<number, Hold | null>()
const PALM: V = [0, -.1, .01], AROUND = yawed(Math.PI)      // 手の関節から、にぎる所まで。持つ物は前が -Z なので、後ろへ向ける
const ease = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k) }
// 道具を振る角度。振り上げて、4割の所で当たり、戻る
const chop = (t: number) => t ? .7 * ease(t / .16) - 1.9 * ease((t - .16) / .22) + 1.2 * ease((t - .5) / .5) : 0

export interface Pose { turns: Turn[]; hips: V; held: { at: V; turn: Turn } | null; spots: V[]; ways: Turn[] }      // turns = 親から見た向き、spots と ways = 体の原点から見た関節の場所と向き

export function pose({ step, pace, way, low, air, swing, pitch, aim, weapon }: Pick<Person, 'pitch' | 'aim' | 'weapon' | keyof Gait>): Pose {
  if (!HOLDS.has(weapon)) HOLDS.set(weapon, holdOf(weapon))
  const hold = HOLDS.get(weapon)!, two = hold && (hold.two || hold.bow), wide = reach(pace) * (1 - .45 * low), mix = (a: number, b: number, k: number) => a + (b - a) * k
  const turns = BONES.map((): Turn => [0, 0, 0, 1]), hips: V = [0, PARTS[HIPS]!.joint[1], -.27 * low], spots: V[] = [], ways: Turn[] = []
  const place = (n: number) => { const up = UP[n]!; ways[n] = up < 0 ? turns[n]! : mul(ways[up]!, turns[n]!); spots[n] = up < 0 ? hips : add(spots[up]!, spin(ways[up]!, PARTS[n]!.joint)) }

  // 腰は進む向きへ、胸と頭は見ている向きへ
  const twist = two ? (hold.bow ? -.75 : -.55) : wide * Math.sin(step * TURN) * -.25
  turns[HIPS] = yawed(-way * .8 + (two ? twist * .35 : 0))
  place(HIPS)
  let ground = Infinity
  for (const l of [L, R]) {
    const a = (step + (l === L ? 0 : .5)) * TURN, out = wide * Math.sin(a), lift = Math.max(0, Math.cos(a)) * wide
    const thigh = mix(mix(-out - lift * .5 - .03, -1.62 - out * .7 - lift * .2, low), l === L ? -.75 : -.15, air), shin = mix(mix(.06 + lift * 1.7 + wide * .12, 1.72 + lift * .5, low), l === L ? 1.0 : .7, air)
    turns[l.thigh] = nod(thigh); turns[l.shin] = nod(shin); turns[l.foot] = nod(-thigh - shin + lift * .7 + .3 * air)
    for (const n of [l.thigh, l.shin, l.foot]) place(n)
    ground = Math.min(ground, spots[l.foot]![1] + Math.min(0, -lift * .05))
  }
  const rest = [HIPS, L.thigh, L.shin, L.foot].reduce((y, n) => y + PARTS[n]!.joint[1], 0), sink = (rest - ground) * (1 - air)      // 低い方の足が、ちょうど地面につく
  hips[1] += sink
  for (const l of [L, R]) for (const n of [l.thigh, l.shin, l.foot]) spots[n]![1] += sink

  const chest = mul(yawed(twist), nod(1.02 * low + pace * .025 - pitch * .25 * (1 - low)))
  turns[CHEST] = mul(undo(ways[HIPS]!), chest)
  place(CHEST)
  turns[HEAD] = mul(undo(chest), nod(-pitch * .8))
  for (const n of [HEAD, L.upper, R.upper]) place(n)

  // 何も持たない手は、足と逆に振る
  const free = (l: Limb) => {
    const a = (step + (l === L ? 0 : .5)) * TURN
    turns[l.upper] = mul(undo(chest), nod(wide * Math.sin(a) * .9 - .35 * low)); turns[l.fore] = nod(-.12 - wide * .9 - .7 * low)
    for (const n of [l.upper, l.fore, l.hand]) place(n)
  }
  // 手のひらを to へ。ひじは下と外へ曲がる
  const grab = (l: Limb, to: V) => {
    const from = spots[l.upper]!, one = PARTS[l.fore]!.joint, end = add(PARTS[l.hand]!.joint, PALM), a = Math.hypot(...one), b = Math.hypot(...end), way = sub(to, from), far = Math.min(a + b - .004, Math.max(.12, Math.hypot(...way))), line = unit(way)
    const pole: V = [l.side * .55, -1, -.25], bend = unit(sub(pole, times(line, dot(pole, line)))), along = (a * a - b * b + far * far) / (2 * far), off = Math.sqrt(Math.max(0, a * a - along * along)), elbow = add(times(line, along), times(bend, off))
    const w1 = between(unit(one), unit(elbow)), w2 = between(unit(end), unit(sub(times(line, far), elbow)))
    turns[l.upper] = mul(undo(chest), w1); turns[l.fore] = mul(undo(w1), w2)
    for (const n of [l.upper, l.fore, l.hand]) place(n)
  }
  if (!hold) { free(L); free(R); return { turns, hips, held: null, spots, ways } }

  const s = times(add(spots[L.upper]!, spots[R.upper]!), .5), hit = hold.tool ? chop(swing) : 0, eat = hold.use && swing ? Math.min(1, swing * 6) : 0
  const off: V = hold.bow ? aim ? [-.02, .05, .42] : [.04, -.2, .32] : two ? aim ? [-.09, .06, .23] : [-.12, -.17, .19] : hold.level ? [-.3, -.3, .34] : [-.25 + eat * .2, -.24 + Math.max(0, hit) * .4 + eat * .3, .26 - Math.min(0, hit) * .12]
  const held = { at: add(s, off), turn: mul(AROUND, nod(hold.level ? 0 : pitch + hold.tilt + hit - (two && !aim ? .12 : 0))) }, at = (v: V) => add(held.at, spin(held.turn, v))
  if (hold.bow) { grab(L, held.at); grab(R, at(hold.bow)) } else { grab(R, held.at); if (hold.two) grab(L, at(hold.two)); else free(L) }
  return { turns, hips, held, spots, ways }
}
