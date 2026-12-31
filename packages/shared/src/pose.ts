// 人の姿勢。足の運び (gait.ts)、しゃがみ、構えから、15本の骨の向きを決める。画面の体と、弾の当たり (shot.ts) が同じこれを使う。
// 向きはモデルの軸 (前が +Z、上が +Y、右手が -X)。骨の寸法は assets/person.json (変換が書く)。
import arms from '#content/weapons.json' with { type: 'json' }
import person from '#assets/person.json' with { type: 'json' }
import models from '#assets/models.json' with { type: 'json' }
import { beat, type Track } from './gait.ts'
import { TOOLS } from './hands.ts'
import { USES } from './items.ts'
import type { Gait, Person } from './protocol.ts'
import { add, between, dot, ease, mix, mul, nod, roll, spin, sub, times, undo, unit, yawed, type Turn, type V } from './turn.ts'

export interface Part { up: string | null; joint: V; zone: number; low: number; high: number; wide: number; deep: number; at: [number, number]; lean: [number, number] }
export const BONES = Object.keys(person), PARTS = Object.values(person) as unknown as Part[]
const no = (name: string) => BONES.indexOf(name), UP = PARTS.map(p => p.up ? no(p.up) : -1)
const HIPS = no('Hips'), CHEST = no('Chest'), HEAD = no('Head')
const [R, L] = ['R', 'L'].map(s => ({ upper: no(`UpperArm_${s}`), fore: no(`Forearm_${s}`), hand: no(`Hand_${s}`), thigh: no(`Thigh_${s}`), shin: no(`Shin_${s}`), foot: no(`Foot_${s}`), side: s === 'R' ? -1 : 1 })) as [Limb, Limb]
interface Limb { upper: number; fore: number; hand: number; thigh: number; shin: number; foot: number; side: number }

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
// 道具を振る角度。振り上げて、4割の所で当たり、戻る
const chop = (t: number) => t ? .7 * ease(t / .16) - 1.9 * ease((t - .16) / .22) + 1.2 * ease((t - .5) / .5) : 0

export interface Pose { turns: Turn[]; hips: V; held: { at: V; turn: Turn } | null; spots: V[]; ways: Turn[] }      // turns = 親から見た向き、spots と ways = 体の原点から見た関節の場所と向き

const ANKLE = [HIPS, L.thigh, L.shin, L.foot].reduce((y, n) => y + PARTS[n]!.joint[1], 0), WIDE = [L.thigh, L.shin, L.foot].reduce((x, n) => x + PARTS[n]!.joint[0], 0)      // 立ったときの足首の高さと、真ん中からの横のずれ
const BALL = .13, HEEL = .24      // 足首から指の付け根まで、指の付け根からかかとまで (m)
const WRING = .5, TURN = Math.PI * 2      // 腰と胸のねじれの上限 (ラジアン)

export function pose({ step, pace, way, low, air, swing, pitch, aim, weapon }: Pick<Person, 'pitch' | 'aim' | 'weapon' | keyof Gait>): Pose {
  if (!HOLDS.has(weapon)) HOLDS.set(weapon, holdOf(weapon))
  const hold = HOLDS.get(weapon)!, two = hold && (hold.two || hold.bow), hit = hold?.tool ? chop(swing) : 0, land = 1 - air
  const { on, run, share, left, right } = beat({ step, pace, way, low }), beatAt = (back: number) => Math.cos((step - back) * TURN) * on * land
  const turns = BONES.map((): Turn => [0, 0, 0, 1]), spots: V[] = [], ways: Turn[] = []
  const place = (n: number) => { const up = UP[n]!; ways[n] = up < 0 ? turns[n]! : mul(ways[up]!, turns[n]!); spots[n] = up < 0 ? hips : add(spots[up]!, spin(ways[up]!, PARTS[n]!.joint)) }
  // 向き world に置く
  const set = (n: number, world: Turn) => { turns[n] = mul(undo(ways[UP[n]!]!), world); place(n) }

  // 横へ動くときは、体ごと進む向きへ向き、顔だけ前に残す。両手で構える物は、銃口を前に保てる所まで。腰はさらに WRING まで先へ回り、残りを足が横へ運ぶ
  const front = beatAt(0), blade = two ? hold.bow ? -.75 : -.45 : 0, face = two ? blade + front * .04 + (aim ? 0 : Math.max(0, -way) * (hold.bow ? .35 : .25)) : -way * .4 + front * .13 * (hold ? .6 : 1) - hit * .12
  const turned = face + Math.max(-WRING, Math.min(WRING, blade * .4 - way * .95 - face)), hipYaw = turned - front * .09, side = way + turned      // side = 腰から見た、進む向きのずれ
  const lean = on * land * (.03 + .03 * pace) * (1 - low), tilt = (k: number) => mul(mul(yawed(-way), nod(lean * k)), yawed(way))
  // 走りは両足が浮く間がいちばん高く、歩きは片足で立つ間がいちばん高い
  const bob = Math.cos((step - share / 2) * 2 * TURN) * on * land * mix(-.012, .028, run) * (1 - .5 * low)
  const hips: V = [beatAt(share / 2) * .016, PARTS[HIPS]!.joint[1] - bob - land * on * (.025 + .035 * run) * (1 - low) - low * (.35 - .05 * on), -.2 * low]
  turns[HIPS] = mul(mul(tilt(.5), nod(.3 * low + .06 * air)), yawed(hipYaw))
  place(HIPS)

  // 脚: 足の通り道から、ひざの曲がりを決める
  const along = spin(yawed(-way), [0, 0, 1]), ahead = spin(yawed(turned), [0, 0, 1]), narrow = 1 + on * land * mix(.4, -.4 * run, Math.cos(side) ** 2)
  const leg = (l: Limb, t: Track, hang: V) => {
    const tip = mix(t.tip * Math.cos(side), hang[2], air), slide = (hang[1] - .02) * land * low * .4 * (1 - on)
    const forward = BALL * (1 - Math.cos(tip)) + ANKLE * Math.sin(tip) + t.over * land * Math.abs(Math.sin(side)) * .14 + .1 * low * (1 - on) + slide      // 横歩きは、運ぶ足が前を通る
    const up = t.up * land + ANKLE * Math.cos(tip) + BALL * Math.sin(tip) + Math.max(0, -Math.sin(tip)) * HEEL + hang[0] * air
    const foot = add(add(spin(yawed(turned), [l.side * WIDE * narrow, up, 0]), times(along, t.go * land)), times(ahead, forward * land + hang[1] * air))
    bend(l.thigh, l.shin, PARTS[l.foot]!.joint, foot, add(ahead, [l.side * .08 * ahead[2], 0, -l.side * .08 * ahead[0]]), mix(.34, .2, low))
    set(l.foot, mul(yawed(turned - side * .25), nod(tip)))
  }
  // 骨 one と two を、two の先 (end) が to に来るように曲げる。関節は pole の側へ出る
  const bend = (one: number, two: number, end: V, to: V, pole: V, least: number) => {
    const up = UP[one]!, from = add(spots[up]!, spin(ways[up]!, PARTS[one]!.joint)), bone = PARTS[two]!.joint, a = Math.hypot(...bone), b = Math.hypot(...end), way = sub(to, from), far = Math.min(a + b - .004, Math.max(least, Math.hypot(...way))), line = unit(way)
    const out = unit(sub(pole, times(line, dot(pole, line)))), along = (a * a - b * b + far * far) / (2 * far), off = Math.sqrt(Math.max(0, a * a - along * along)), joint = add(times(line, along), times(out, off))
    turns[one] = between(unit(bone), unit(spin(undo(ways[up]!), joint))); place(one)
    turns[two] = between(unit(end), unit(spin(undo(ways[one]!), sub(times(line, far), joint)))); place(two)      // ねじらず、1つの向きにだけ曲げる
  }
  leg(L, left, [.2, .16, .25]); leg(R, right, [.07, -.14, .6])

  set(CHEST, mul(mul(tilt(1), nod(.92 * low - pitch * .25 * (1 - low) - hit * .1 + .1 * air)), yawed(face)))
  set(HEAD, nod(-pitch * .8 + .12 * low))
  for (const l of [L, R]) place(l.upper)

  // 何も持たない手は、足と逆に振る。走るほど、ひじを曲げる
  const free = (l: Limb) => {
    const s = front * l.side, big = .14 + .1 * pace, open = .1 + .35 * air
    set(l.upper, mul(mul(mul(yawed(-way * .3 + face * .4), roll(l.side * open)), nod(s * big + on * run * .22 * land - .5 * low - .25 * air)), yawed(-l.side * (.1 + .3 * run * on))))
    turns[l.fore] = nod(-.16 - land * on * (.2 + .85 * run) + s * .12 - .6 * low - .5 * air)
    for (const n of [l.fore, l.hand]) place(n)
  }
  // 手のひらを to へ。ひじは下と外へ曲がる
  const grab = (l: Limb, to: V) => { bend(l.upper, l.fore, add(PARTS[l.hand]!.joint, PALM), to, [l.side * .55, -1, -.25], .12); place(l.hand) }
  if (!hold) { free(L); free(R); return { turns, hips, held: null, spots, ways } }

  const s = times(add(spots[L.upper]!, spots[R.upper]!), .5), eat = hold.use && swing ? Math.min(1, swing * 6) : 0
  const off: V = hold.bow ? aim ? [-.02, .05, .42] : [.04, -.2, .32] : two ? aim ? [-.09, .06, .23] : [-.12, -.17, .19] : hold.level ? [-.3, -.3, .34] : [-.25 + eat * .2, -.24 + Math.max(0, hit) * .4 + eat * .3, .26 - Math.min(0, hit) * .12]
  const held = { at: add(s, off), turn: mul(AROUND, nod(hold.level ? 0 : pitch + hold.tilt + hit - (two && !aim ? .12 : 0))) }, at = (v: V) => add(held.at, spin(held.turn, v))
  if (hold.bow) { grab(L, held.at); grab(R, at(hold.bow)) } else { grab(R, held.at); if (hold.two) grab(L, at(hold.two)); else free(L) }
  return { turns, hips, held, spots, ways }
}
