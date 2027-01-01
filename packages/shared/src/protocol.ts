// 通信の形。変えたら VERSION を1つ上げる。
import { Reader, Writer } from './bytes.ts'
import type { Work } from './craft.ts'
import type { Cast } from './fish.ts'
import { INK } from './ink.ts'
import { BAG, BELT, wornBy, type Slot } from './items.ts'
import type { Loose } from './loose.ts'
import type { Outfit } from './outfit.ts'
import { hpOf, leftOf, type Cell, type Raised } from './piece.ts'
import type { Spot } from './station.ts'
import { LASTS } from './wear.ts'

export const VERSION = 70
export const TICK = 30        // サーバーの1秒の刻み
export const SEND = 20        // 状態を1秒に送る回数
export const SIGHT = 300      // 人が見える距離 (m)。画質に関係なく全員同じ
export const REPEAT = 8       // 取りこぼしに備え、まだ届いていない操作を重ねて送る数

// 128以上は「最新だけでよい」(link.ts)
export const KIND = { hello: 1, welcome: 2, refuse: 3, hit: 4, hurt: 5, move: 6, bag: 7, drop: 8, take: 9, loose: 10, gone: 11, got: 12, open: 13, store: 14, craft: 15, stop: 16, works: 17, nodes: 18, spot: 19, grabs: 20, build: 21, light: 22, raze: 23, built: 24, pick: 25, raise: 26, raised: 27, rework: 28, swing: 29, lock: 30, ask: 31, enlist: 32, mine: 33, beds: 34, wake: 35, learn: 36, mend: 37, ink: 38, flask: 39, tend: 40, empty: 41, casts: 42, tie: 43, wires: 44, input: 128, state: 129, shot: 130 } as const
export const REFUSE = { version: 1, full: 2, taken: 3 } as const
export const BUTTON = { run: 1, jump: 2, crouch: 4, fire: 8, aim: 16, reload: 32 } as const

// 1刻みぶんの操作。right と ahead は -1〜1、向きはラジアン (yaw 0 が -Z、左回りが正)
export interface Step { right: number; ahead: number; yaw: number; pitch: number; buttons: number }
// slot = 手に持つマス (1〜)、seen = その時に見ていた、ほかの人の刻み (WRAP で一回りする)
export interface Input extends Step { slot: number; seen: number }
export interface Look { x: number; y: number; z: number; yaw: number; pitch: number; crouch: boolean; ground: boolean }
export interface Body extends Look { vx: number; vy: number; vz: number }
// 手の状態。時間は刻み。belt は手元のマスの中身、draw は弓の引きか、道具を振り始めてからか、たいまつが燃えた刻み、heat は撃ち続けた乱れ、want は早めに押した引き金
export interface Hands { slot: number; belt: Slot[]; wait: number; reload: number; draw: number; heat: number; want: number; held: boolean }
// 体の様子。bleed = 血で、これから減る体力
export interface Vital { hp: number; food: number; water: number; bleed: number }
export interface Me extends Body, Vital { hands: Hands }
// weapon = 手に見える物の番号 (items.ts の HELD_OF)。aim = 狙っているか、道具を振っているか、食べているか、灯りが点いている
// 足の運び (pose.ts)。step = 1周のうちのどこか、pace = 速さ (m/s)、way = 進む向き (右が正)、low = しゃがみぐあい、air = 浮きぐあい、swing = 道具を振るか食べるかの途中 (0 = していない)
export interface Gait { step: number; pace: number; way: number; low: number; air: number; swing: number }
// hat と wear は、見える頭と服 (outfit.ts)
export interface Person extends Look, Gait, Outfit { id: number; weapon: number; aim: boolean }
// 1回撃った弾のもと。ここから全部の弾が決まる (shot.ts)。spread は度、power は弓の引き (0〜1)
export interface Shot { weapon: number; seed: number; x: number; y: number; z: number; yaw: number; pitch: number; spread: number; power: number }
// ack = サーバーがどの操作まで進めたか。me はその時の自分、people はほかの人
export interface State { tick: number; ack: number; me: Me; people: Person[] }

export const WRAP = 4096
const FINE = 65536 / WRAP
const TURN = Math.PI * 2
const yawOut = (v: number) => Math.round((v / TURN - Math.floor(v / TURN)) * 65536) & 65535
const yawIn = (v: number) => v / 65536 * TURN
const part = (v: number, max: number) => Math.round(Math.max(-1, Math.min(1, v)) * max)

export const kindOf = (data: Uint8Array) => data[0]

// key = 端末に置いた鍵 (16進の32文字)。空なら、出たあと覚えておかない。look = 始めに選んだ格好
const KEY = 16
export function packHello(key = '', { hat, wear }: Outfit = { hat: 0, wear: 0 }) {
  const w = new Writer().u8(KIND.hello).u16(VERSION).u8(hat << 4 | wear)
  for (let n = 0; n < KEY; n++) w.u8(parseInt(key.slice(n * 2, n * 2 + 2), 16) || 0)
  return w.done()
}
// 版がちがえば、鍵は読まない
export function readHello(data: Uint8Array): { version: number; key: string; look: Outfit } {
  const r = new Reader(data)
  r.u8()
  const version = r.u16(), bits = version === VERSION ? r.u8() : 0, key = version === VERSION ? Array.from({ length: KEY }, () => r.u8().toString(16).padStart(2, '0')).join('') : ''
  return { version, key: /[^0]/.test(key) ? key : '', look: { hat: bits >> 4, wear: bits & 15 } }
}

export const packWelcome = (id: number) => new Writer().u8(KIND.welcome).u16(id).done()
export const readWelcome = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { id: r.u16() } }

export const packRefuse = (reason: number) => new Writer().u8(KIND.refuse).u8(reason).done()
export const readRefuse = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { reason: r.u8() } }

// seq = 最後の操作の番号。inputs は古い順
export function packInputs(seq: number, inputs: Input[]) {
  const w = new Writer().u8(KIND.input).u32(seq).u8(inputs.length)
  for (const i of inputs)
    w.i8(part(i.right, 127)).i8(part(i.ahead, 127)).u16(yawOut(i.yaw)).i16(part(i.pitch / (Math.PI / 2), 32767)).u8(i.buttons).u8(i.slot).u16(Math.floor(i.seen * FINE) & 65535)
  return w.done()
}
export function readInputs(data: Uint8Array): { seq: number; inputs: Input[] } {
  const r = new Reader(data)
  r.u8()
  const seq = r.u32(), count = Math.min(r.u8(), REPEAT), inputs: Input[] = []
  for (let n = 0; n < count; n++)
    inputs.push({ right: Math.max(-1, r.i8() / 127), ahead: Math.max(-1, r.i8() / 127), yaw: yawIn(r.u16()), pitch: Math.max(-1, r.i16() / 32767) * Math.PI / 2, buttons: r.u8(), slot: r.u8(), seen: r.u16() / FINE })
  return { seq, inputs }
}

const putLook = (w: Writer, p: Look, more = 0) =>
  w.f32(p.x).f32(p.y).f32(p.z).u16(yawOut(p.yaw)).i8(part(p.pitch / (Math.PI / 2), 127)).u8(+p.crouch | +p.ground << 1 | more << 2)
function takeLook(r: Reader): Look & { more: number } {
  const x = r.f32(), y = r.f32(), z = r.f32(), yaw = yawIn(r.u16()), pitch = r.i8() / 127 * Math.PI / 2, bits = r.u8()
  return { x, y, z, yaw, pitch, crouch: (bits & 1) !== 0, ground: (bits & 2) !== 0, more: bits >> 2 }
}

const putGait = (w: Writer, g: Gait) => w.u8(Math.floor(g.step * 256) & 255).u8(Math.min(255, Math.round(g.pace * 20))).i8(part(g.way / Math.PI, 127)).u8(Math.round(g.low * 15) | Math.round(g.air * 15) << 4).u8(Math.ceil(Math.min(1, g.swing) * 255))
function takeGait(r: Reader): Gait {
  const step = r.u8() / 256, pace = r.u8() / 20, way = r.i8() / 127 * Math.PI, bits = r.u8()
  return { step, pace, way, low: (bits & 15) / 15, air: (bits >> 4) / 15, swing: r.u8() / 255 }
}

// 傷む物だけ、傷みの4バイトが付く
function putSlot(w: Writer, s: Slot) {
  if (!s) return w.u8(0)
  w.u8(s.item + 1).u16(s.count).u8(s.load)
  return LASTS[s.item] ? w.u16(s.used ?? 0).u16(s.lost ?? 0) : w
}
function takeSlot(r: Reader): Slot {
  const item = r.u8() - 1
  return item < 0 ? null : { item, count: r.u16(), load: r.u8(), ...LASTS[item] && wornBy({ used: r.u16(), lost: r.u16() }) }
}
const takeSlots = (r: Reader, length: number) => Array.from({ length }, () => takeSlot(r))

// 自分に約63〜87バイト、ほかの人は1人26バイト
export function packState({ tick, ack, me, people }: State) {
  const w = new Writer().u8(KIND.state).u32(tick).u32(ack)
  putLook(w, me).f32(me.vx).f32(me.vy).f32(me.vz).u8(me.hp).u8(Math.ceil(me.food)).u8(Math.ceil(me.water)).u8(me.bleed)
  const { hands: h } = me
  w.u8(h.slot | +h.held << 7).u8(h.wait).u8(h.reload).u8(h.draw).u8(h.heat).u8(h.want)
  for (const s of h.belt) putSlot(w, s)
  w.u8(people.length)
  for (const p of people) putGait(putLook(w.u16(p.id), p, +p.aim).u8(p.weapon + 1).u8(p.hat).u8(p.wear), p)
  return w.done()
}
export function readState(data: Uint8Array): State {
  const r = new Reader(data)
  r.u8()
  const tick = r.u32(), ack = r.u32(), { more: _, ...look } = takeLook(r), speed = { vx: r.f32(), vy: r.f32(), vz: r.f32() }, vital: Vital = { hp: r.u8(), food: r.u8(), water: r.u8(), bleed: r.u8() }, bits = r.u8()
  const hands: Hands = { slot: bits & 127, held: bits > 127, wait: r.u8(), reload: r.u8(), draw: r.u8(), heat: r.u8(), want: r.u8(), belt: takeSlots(r, BELT) }
  const people: Person[] = []
  for (let count = r.u8(); count > 0; count--) {
    const id = r.u16(), { more, ...p } = takeLook(r)
    people.push({ id, ...p, aim: more > 0, weapon: r.u8() - 1, hat: r.u8(), wear: r.u8(), ...takeGait(r) })
  }
  return { tick, ack, me: { ...look, ...speed, ...vital, hands }, people }
}

// 海に出ている浮きの全部。変わるたびに送る
export function packCasts(all: Cast[]) {
  const w = new Writer().u8(KIND.casts).u8(all.length)
  for (const c of all) w.u16(c.id).f32(c.x).f32(c.z).u8(+c.bite)
  return w.done()
}
export const readCasts = (data: Uint8Array): Cast[] => { const r = new Reader(data); r.u8(); return Array.from({ length: r.u8() }, () => ({ id: r.u16(), x: r.f32(), z: r.f32(), bite: r.u8() > 0 })) }

// ほかの人が撃った
export const packShot = (tick: number, id: number, s: Shot) => new Writer().u8(KIND.shot).u32(tick).u16(id)
  .u8(s.weapon).u16(s.seed).f32(s.x).f32(s.y).f32(s.z).u16(yawOut(s.yaw)).i16(part(s.pitch / (Math.PI / 2), 32767)).u16(s.spread * 1000).u8(s.power * 255).done()
export function readShot(data: Uint8Array): { tick: number; id: number; shot: Shot } {
  const r = new Reader(data)
  r.u8()
  return { tick: r.u32(), id: r.u16(), shot: { weapon: r.u8(), seed: r.u16(), x: r.f32(), y: r.f32(), z: r.f32(), yaw: yawIn(r.u16()), pitch: r.i16() / 32767 * Math.PI / 2, spread: r.u16() / 1000, power: r.u8() / 255 } }
}

// 自分の弾が当たった。zone は content/weapons.json の zones の番号
export const packHit = (zone: number, dead: boolean) => new Writer().u8(KIND.hit).u8(zone).u8(+dead).done()
export const readHit = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { zone: r.u8(), dead: r.u8() > 0 } }
// 撃たれた。yaw は撃った人のいる向き
export const packHurt = (yaw: number, damage: number) => new Writer().u8(KIND.hurt).u16(yawOut(yaw)).u8(Math.min(255, damage)).done()
export const readHurt = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { yaw: yawIn(r.u16()), damage: r.u8() } }

// マスの中身を動かしたい。番号は手元、かばん、開けている箱の順 (items.ts)。箱から出すのは時間がかかる。from と to が同じなら、それをやめる
export const packMove = (from: number, to: number, count: number) => new Writer().u8(KIND.move).u8(from).u8(to).u16(count).done()
export const readMove = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { from: r.u8(), to: r.u8(), count: r.u16() } }
// かばんの中身。変わったときだけ、持ち主に送る。手元は状態に入っている
export function packBag(bag: Slot[]) {
  const w = new Writer().u8(KIND.bag)
  for (const s of bag) putSlot(w, s)
  return w.done()
}
export const readBag = (data: Uint8Array): Slot[] => { const r = new Reader(data); r.u8(); return takeSlots(r, BAG) }

// マスの中身を落としたい、落ちている物を拾いたい
export const packDrop = (from: number, count: number) => new Writer().u8(KIND.drop).u8(from).u16(count).done()
export const readDrop = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { from: r.u8(), count: r.u16() } }
export const packTake = (id: number) => new Writer().u8(KIND.take).u32(id).done()
export const readTake = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { id: r.u32() } }
// 近くに落ちている物。1つ20バイト、刺さった矢は24バイト。同じ番号がまた来たら、数が変わった
export function packLoose(all: Loose[]) {
  const w = new Writer().u8(KIND.loose).u8(all.length)
  for (const l of all) {
    w.u32(l.id).u8(l.item).u16(l.count).f32(l.x).f32(l.y).f32(l.z).u8(+l.fresh | +!!l.stuck << 1)
    if (l.stuck) w.u16(yawOut(l.stuck.yaw)).i16(part(l.stuck.pitch / (Math.PI / 2), 32767))
  }
  return w.done()
}
export function readLoose(data: Uint8Array): Loose[] {
  const r = new Reader(data)
  r.u8()
  return Array.from({ length: r.u8() }, () => {
    const l = { id: r.u32(), item: r.u8(), count: r.u16(), x: r.f32(), y: r.f32(), z: r.f32() }, bits = r.u8()
    return { ...l, fresh: (bits & 1) > 0, stuck: bits & 2 ? { yaw: yawIn(r.u16()), pitch: r.i16() / 32767 * Math.PI / 2 } : null }
  })
}
export function packGone(ids: number[]) {
  const w = new Writer().u8(KIND.gone).u8(ids.length)
  for (const id of ids) w.u32(id)
  return w.done()
}
export const readGone = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return Array.from({ length: r.u8() }, () => r.u32()) }
// 拾えた
export const packGot = (item: number, count: number) => new Writer().u8(KIND.got).u8(item).u16(count).done()
export const readGot = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { item: r.u8(), count: r.u16() } }
// 箱を開けたい。0なら閉じる
export const packOpen = (id: number) => new Writer().u8(KIND.open).u16(id).done()
export const readOpen = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { id: r.u16() } }
// 開けている箱の中身。変わるたびに送る。マスが無ければ、閉じた
export function packStore(id: number, slots: Slot[]) {
  const w = new Writer().u8(KIND.store).u16(id).u8(slots.length)
  for (const s of slots) putSlot(w, s)
  return w.done()
}
export const readStore = (data: Uint8Array): { id: number; slots: Slot[] } => { const r = new Reader(data); r.u8(); return { id: r.u16(), slots: takeSlots(r, r.u8()) } }

// 箱から出している途中のマス。wait = 先頭が出るまでの刻み。変わったときだけ送る
export function packGrabs(wait: number, slots: number[]) {
  const w = new Writer().u8(KIND.grabs).u16(wait).u8(slots.length)
  for (const n of slots) w.u8(n)
  return w.done()
}
export const readGrabs = (data: Uint8Array): { wait: number; slots: number[] } => { const r = new Reader(data); r.u8(); return { wait: r.u16(), slots: Array.from({ length: r.u8() }, () => r.u8()) } }

// 作りたい、作るのをやめたい。id は Work の番号
export const packCraft = (recipe: number, times: number) => new Writer().u8(KIND.craft).u8(recipe).u8(times).done()
export const readCraft = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { recipe: r.u8(), times: r.u8() } }
export const packStop = (id: number) => new Writer().u8(KIND.stop).u8(id).done()
export const readStop = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { id: r.u8() } }
// 研究台で調べたい
export const packLearn = (recipe: number) => new Writer().u8(KIND.learn).u8(recipe).done()
export const readLearn = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { recipe: r.u8() } }
// 修理台で直したい。from = 自分のマス
export const packMend = (from: number) => new Writer().u8(KIND.mend).u8(from).done()
export const readMend = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { from: r.u8() } }
// 作っている途中の物と、覚えた作り方。wait = 先頭ができるまでの刻み。変わったときだけ送る
export function packWorks(wait: number, all: Work[], known: Set<number>) {
  const w = new Writer().u8(KIND.works).u16(wait).u8(all.length)
  for (const { id, recipe, left, learn } of all) w.u8(id).u8(recipe).u8(left | +!!learn << 7)
  w.u8(known.size)
  for (const n of known) w.u8(n)
  return w.done()
}
export function readWorks(data: Uint8Array): { wait: number; all: Work[]; known: Set<number> } {
  const r = new Reader(data)
  r.u8()
  return { wait: r.u16(), all: Array.from({ length: r.u8() }, () => { const id = r.u8(), recipe = r.u8(), bits = r.u8(); return { id, recipe, left: bits & 127, learn: bits > 127 } }), known: new Set(Array.from({ length: r.u8() }, () => r.u8())) }
}

// 採れる物の、減った段 (gather.ts)。all = 入ったときに送る全部で、書いていない物は減っていない。yaw = 最後に叩いた向き
export interface Change { id: number; stage: number; yaw: number }
export function packNodes(all: boolean, list: Change[]) {
  const w = new Writer().u8(KIND.nodes).u8(+all).u16(list.length)
  for (const { id, stage, yaw } of list) w.u16(id).u8(stage).u16(yawOut(yaw))
  return w.done()
}
export function readNodes(data: Uint8Array): { all: boolean; list: Change[] } {
  const r = new Reader(data)
  r.u8()
  return { all: r.u8() > 0, list: Array.from({ length: r.u16() }, () => ({ id: r.u16(), stage: r.u8(), yaw: yawIn(r.u16()) })) }
}
// 空になって消えた (off) か、戻った漁る箱。all = 入ったときに送る全部で、書いていない箱はある
export interface Empty { id: number; off: boolean }
export function packEmpty(all: boolean, list: Empty[]) {
  const w = new Writer().u8(KIND.empty).u8(+all).u16(list.length)
  for (const { id, off } of list) w.u16(id).u8(+off)
  return w.done()
}
export const readEmpty = (data: Uint8Array): { all: boolean; list: Empty[] } => { const r = new Reader(data); r.u8(); return { all: r.u8() > 0, list: Array.from({ length: r.u16() }, () => ({ id: r.u16(), off: r.u8() > 0 })) } }
// 叩いた人に、次に光る所を知らせる。good = 今、光る所に当たった。at が null なら光を消す
export function packSpot(good: boolean, at: { x: number; y: number; z: number } | null) {
  const w = new Writer().u8(KIND.spot).u8(+good | (at ? 2 : 0))
  return (at ? w.f32(at.x).f32(at.y).f32(at.z) : w).done()
}
export function readSpot(data: Uint8Array) {
  const r = new Reader(data)
  r.u8()
  const bits = r.u8()
  return { good: (bits & 1) > 0, at: bits & 2 ? { x: r.f32(), y: r.f32(), z: r.f32() } : null }
}

// 木の実やきのこを摘みたい。id = 採れる物の番号
export const packPick = (id: number) => new Writer().u8(KIND.pick).u16(id).done()
// 置きたい (from = 手元のマス、i j = 角、h = 壁に付ける高さ。25cmおき)、火を付けるか消したい、片付けたい
export const packBuild = (from: number, { i, j, turn, h = 0, size = 0 }: Spot) => new Writer().u8(KIND.build).u8(from).i16(i).i16(j).u8(turn | size << 2).i16(h).done()
export const readBuild = (data: Uint8Array) => { const r = new Reader(data); r.u8(); const from = r.u8(), i = r.i16(), j = r.i16(), bits = r.u8(); return { from, i, j, turn: bits & 3, size: bits >> 2, h: r.i16() } }
export const packLight = (id: number) => new Writer().u8(KIND.light).u16(id).done()
// 手の水筒を使う。釜の番号か、海なら0
export const packFlask = (id: number) => new Writer().u8(KIND.flask).u16(id).done()
// 畑の世話 (plot.ts)
export const packTend = (id: number) => new Writer().u8(KIND.tend).u16(id).done()
export const packSwing = (id: number) => new Writer().u8(KIND.swing).u16(id).done()
export const packRaze = (id: number) => new Writer().u8(KIND.raze).u16(id).done()
export const readSite = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { id: r.u16() } }
// 置いてある施設。all = 入ったときに送る全部。あとは、置いた、火か水の高さか株かHPが替わった、無くなった (gone) 物だけ
export interface Built extends Spot { id: number; kind: number; y: number; lit: boolean; level: number; brine: number; sprouts: number; rich: number; left: number; gone: boolean }
export function packBuilt(all: boolean, list: Built[]) {
  const w = new Writer().u8(KIND.built).u8(+all).u16(list.length)
  for (const b of list) w.u16(b.id).u8(b.kind).i16(b.i).i16(b.j).f32(b.y).u8(b.turn | +b.lit << 2 | +b.gone << 3 | b.level << 4).u8(b.brine | b.rich << 4).u16(b.sprouts).u8(b.left)
  return w.done()
}
export function readBuilt(data: Uint8Array): { all: boolean; list: Built[] } {
  const r = new Reader(data)
  r.u8()
  return { all: r.u8() > 0, list: Array.from({ length: r.u16() }, () => { const id = r.u16(), kind = r.u8(), i = r.i16(), j = r.i16(), y = r.f32(), bits = r.u8(), more = r.u8(); return { id, kind, i, j, y, turn: bits & 3, lit: (bits & 4) > 0, gone: (bits & 8) > 0, level: bits >> 4, brine: more & 15, rich: more >> 4, sprouts: r.u16(), left: r.u8() } }) }
}

// 2つの施設を、線でつなぐか外したい
export const packTie = (from: number, to: number) => new Writer().u8(KIND.tie).u16(from).u16(to).done()
export const readTie = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { from: r.u16(), to: r.u16() } }
// つないだ線。all = 入ったときに送る全部。あとは、つないだか外れた (gone) 線だけ
export interface Tie { a: number; b: number; gone: boolean }
export function packWires(all: boolean, list: Tie[]) {
  const w = new Writer().u8(KIND.wires).u8(+all).u16(list.length)
  for (const { a, b, gone } of list) w.u16(a).u16(b).u8(+gone)
  return w.done()
}
export const readWires = (data: Uint8Array): { all: boolean; list: Tie[] } => { const r = new Reader(data); r.u8(); return { all: r.u8() > 0, list: Array.from({ length: r.u16() }, () => ({ a: r.u16(), b: r.u16(), gone: r.u8() > 0 })) } }

// 部品を建てたい (piece.ts)
export const packRaise = (kind: number, { i, h, j, turn }: Cell) => new Writer().u8(KIND.raise).u8(kind).i16(i).i16(h).i16(j).u8(turn).done()
export const readRaise = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { kind: r.u8(), i: r.i16(), h: r.i16(), j: r.i16(), turn: r.u8() & 3 } }
// 建てた部品を上げたい、直したい、回したい、壊したい。job = piece.ts の JOBS の番号
export const packRework = (id: number, job: number) => new Writer().u8(KIND.rework).u16(id).u8(job).done()
export const readRework = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { id: r.u16(), job: r.u8() } }
// 錠を付けたい (value = 手元のマス)、触りたい、番号を入れたか決めたい (value = 番号)、外したい、合鍵を作りたい
export const BOLT = { fix: 0, touch: 1, code: 2, take: 3, key: 4 } as const
export const packLock = (id: number, act: number, value = 0) => new Writer().u8(KIND.lock).u16(id).u8(act).u16(value).done()
export const readLock = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { id: r.u16(), act: r.u8(), value: r.u16() } }
// 錠の返事。画面を閉じる、番号を聞く、番号を決めさせる、番号がちがう、合鍵を作るか外すか聞く、鍵が無い
export const ASK = { done: 0, enter: 1, choose: 2, wrong: 3, keys: 4, need: 5 } as const
export const packAsk = (id: number, ask: number) => new Writer().u8(KIND.ask).u16(id).u8(ask).done()
export const readAsk = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { id: r.u16(), ask: r.u8() } }
// 管理箱に登録したいか、全員の登録を消したい (clear)
export const packEnlist = (id: number, clear: boolean) => new Writer().u8(KIND.enlist).u16(id).u8(+clear).done()
export const readEnlist = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { id: r.u16(), clear: r.u8() > 0 } }
// 自分が登録してある管理箱の全部
export function packMine(ids: number[]) {
  const w = new Writer().u8(KIND.mine).u16(ids.length)
  for (const id of ids) w.u16(id)
  return w.done()
}
export const readMine = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return Array.from({ length: r.u16() }, () => r.u16()) }
// 自分の寝袋の全部。left = そこで起きられるまでの刻み
export function packBeds(all: { id: number; left: number }[]) {
  const w = new Writer().u8(KIND.beds).u16(all.length)
  for (const { id, left } of all) w.u16(id).u16(left)
  return w.done()
}
export const readBeds = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return Array.from({ length: r.u16() }, () => ({ id: r.u16(), left: r.u16() })) }
// 倒れた人が、起きたい。id = 寝袋で、0なら浜
export const packWake = (id: number) => new Writer().u8(KIND.wake).u16(id).done()
// 看板の絵。かいた人も、サーバーも、全部を送る
export function packInk(id: number, ink: Uint8Array) {
  const w = new Writer().u8(KIND.ink).u16(id)
  for (const v of ink) w.u8(v)
  return w.done()
}
export const readInk = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { id: r.u16(), ink: Uint8Array.from({ length: INK }, () => r.u8()) } }
// 建てた部品。1枚11バイト。HPは255段。all = 入ったときに送る全部。あとは、建てた、変わった、無くなった (gone) 物だけ
export interface Rise extends Raised { gone: boolean }
export function packRaised(all: boolean, list: Rise[]) {
  const w = new Writer().u8(KIND.raised).u8(+all).u16(list.length)
  for (const p of list) w.u16(p.id).u8(p.kind | p.lock << 6).i16(p.i).i16(p.h).i16(p.j).u8(p.turn | +p.gone << 2 | p.grade << 3 | p.open << 6).u8(leftOf(p))
  return w.done()
}
export function readRaised(data: Uint8Array): { all: boolean; list: Rise[] } {
  const r = new Reader(data)
  r.u8()
  return { all: r.u8() > 0, list: Array.from({ length: r.u16() }, () => { const id = r.u16(), what = r.u8(), i = r.i16(), h = r.i16(), j = r.i16(), bits = r.u8(), grade = bits >> 3 & 7; return { id, kind: what & 63, lock: what >> 6, i, h, j, turn: bits & 3, gone: (bits & 4) > 0, grade, open: bits >> 6, hp: hpOf(what & 63, grade, r.u8()) } }) }
}
