// 通信の形。変えたら VERSION を1つ上げる。
import { Reader, Writer } from './bytes.ts'

export const VERSION = 2
export const TICK = 30        // サーバーの1秒の刻み
export const SEND = 20        // 状態を1秒に送る回数
export const SIGHT = 300      // 人が見える距離 (m)。画質に関係なく全員同じ
export const REPEAT = 8       // 取りこぼしに備え、まだ届いていない操作を重ねて送る数

// 128以上は「最新だけでよい」(link.ts)
export const KIND = { hello: 1, welcome: 2, refuse: 3, input: 128, state: 129 } as const
export const REFUSE = { version: 1, full: 2 } as const
export const BUTTON = { run: 1, jump: 2, crouch: 4 } as const

// 1刻みぶんの操作。right と ahead は -1〜1、向きはラジアン (yaw 0 が -Z、左回りが正)
export interface Input { right: number; ahead: number; yaw: number; pitch: number; buttons: number }
export interface Look { x: number; y: number; z: number; yaw: number; pitch: number; crouch: boolean; ground: boolean }
export interface Body extends Look { vx: number; vy: number; vz: number }
export interface Person extends Look { id: number }
// ack = サーバーがどの操作まで進めたか。me はその時の自分、people はほかの人
export interface State { tick: number; ack: number; me: Body; people: Person[] }

const TURN = Math.PI * 2
const yawOut = (v: number) => Math.round((v / TURN - Math.floor(v / TURN)) * 65536) & 65535
const yawIn = (v: number) => v / 65536 * TURN
const part = (v: number, max: number) => Math.round(Math.max(-1, Math.min(1, v)) * max)

export const kindOf = (data: Uint8Array) => data[0]

export const packHello = () => new Writer().u8(KIND.hello).u16(VERSION).done()
export const readHello = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { version: r.u16() } }

export const packWelcome = (id: number) => new Writer().u8(KIND.welcome).u16(id).done()
export const readWelcome = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { id: r.u16() } }

export const packRefuse = (reason: number) => new Writer().u8(KIND.refuse).u8(reason).done()
export const readRefuse = (data: Uint8Array) => { const r = new Reader(data); r.u8(); return { reason: r.u8() } }

// seq = 最後の操作の番号。inputs は古い順
export function packInputs(seq: number, inputs: Input[]) {
  const w = new Writer().u8(KIND.input).u32(seq).u8(inputs.length)
  for (const i of inputs)
    w.i8(part(i.right, 127)).i8(part(i.ahead, 127)).u16(yawOut(i.yaw)).i16(part(i.pitch / (Math.PI / 2), 32767)).u8(i.buttons)
  return w.done()
}
export function readInputs(data: Uint8Array): { seq: number; inputs: Input[] } {
  const r = new Reader(data)
  r.u8()
  const seq = r.u32(), count = Math.min(r.u8(), REPEAT), inputs: Input[] = []
  for (let n = 0; n < count; n++)
    inputs.push({ right: Math.max(-1, r.i8() / 127), ahead: Math.max(-1, r.i8() / 127), yaw: yawIn(r.u16()), pitch: Math.max(-1, r.i16() / 32767) * Math.PI / 2, buttons: r.u8() })
  return { seq, inputs }
}

const putLook = (w: Writer, p: Look) =>
  w.f32(p.x).f32(p.y).f32(p.z).u16(yawOut(p.yaw)).i8(part(p.pitch / (Math.PI / 2), 127)).u8(+p.crouch | +p.ground << 1)
function takeLook(r: Reader): Look {
  const x = r.f32(), y = r.f32(), z = r.f32(), yaw = yawIn(r.u16()), pitch = r.i8() / 127 * Math.PI / 2, bits = r.u8()
  return { x, y, z, yaw, pitch, crouch: (bits & 1) !== 0, ground: (bits & 2) !== 0 }
}

// 自分に38バイト、ほかの人は1人18バイト
export function packState({ tick, ack, me, people }: State) {
  const w = new Writer().u8(KIND.state).u32(tick).u32(ack)
  putLook(w, me).f32(me.vx).f32(me.vy).f32(me.vz).u8(people.length)
  for (const p of people) putLook(w.u16(p.id), p)
  return w.done()
}
export function readState(data: Uint8Array): State {
  const r = new Reader(data)
  r.u8()
  const tick = r.u32(), ack = r.u32(), me = { ...takeLook(r), vx: r.f32(), vy: r.f32(), vz: r.f32() }, people: Person[] = []
  for (let count = r.u8(); count > 0; count--) people.push({ id: r.u16(), ...takeLook(r) })
  return { tick, ack, me, people }
}
