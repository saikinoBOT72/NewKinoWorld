// チートの土台。飛び方と、サーバーへの頼み方。サーバーと画面の先読みが同じこれを使う。1人用だけで効く (みんなで遊ぶサーバーは、差しこみ口の hook.ts のほかは読まない)。
// 完成したら node packages/cheat/remove.mjs で、このフォルダーと、つないだ行 (「チート」の印) が全部消える。
import info from '#assets/island.json' with { type: 'json' }
import body from '#content/body.json' with { type: 'json' }
import { Reader, Writer } from '#shared/bytes.ts'
import type { Place } from '#shared/move.ts'
import { DAY, FIRST, NIGHT } from '#shared/day.ts'
import { BUTTON, TICK, type Body, type Step } from '#shared/protocol.ts'
import { CLEAR, type Sky } from '#shared/sky.ts'

export const CHEAT = 120      // 通信の種類。ふつうのサーバーは知らないので、捨てる
export const FLY = 64, DOWN = 128      // 操作の、空いている印
export const HALF = (info.points - 1) * info.step / 2      // 世界の幅の半分 (m)
const DT = 1 / TICK, SLOW = 12, FAST = 45, EASE = .25, TOP = 400      // 速さ (m/s) と、走る印での速さ、速さが変わる割合、いちばん高い所 (m)

// 足の下の、地面か床
export const under = ({ x, y, z }: { x: number; y: number; z: number }, { height, boxes }: Place) => Math.max(height(x, z), boxes.floor(x, z, body.foot, y + .01))
// 足の着かない海
export const deep = (y: number) => y < -body.wade

// 1刻み飛ぶ。壁と屋根は通り抜け、下りるときだけ、床と地面で止まる。深い海では、水の上まで。飛んでいなければ false
export function fly(b: Body, i: Step, place: Place): boolean {
  if (!(i.buttons & FLY)) return false
  const speed = i.buttons & BUTTON.run ? FAST : SLOW, flat = speed / Math.max(1, Math.hypot(i.right, i.ahead)), c = Math.cos(i.yaw), s = Math.sin(i.yaw)
  const up = (i.buttons & BUTTON.jump ? 1 : 0) - (i.buttons & DOWN ? 1 : 0), edge = (v: number) => Math.max(-HALF, Math.min(HALF, v))
  b.vx += ((i.right * c - i.ahead * s) * flat - b.vx) * EASE
  b.vz += ((-i.right * s - i.ahead * c) * flat - b.vz) * EASE
  b.vy += (up * speed - b.vy) * EASE
  b.x = edge(b.x + b.vx * DT)
  b.z = edge(b.z + b.vz * DT)
  const low = up < 0 ? under(b, place) : place.height(b.x, b.z), floor = deep(low) ? 0 : low, y = b.y + b.vy * DT
  if (y <= floor) b.vy = 0
  b.y = Math.max(floor, Math.min(TOP, y))
  Object.assign(b, { yaw: i.yaw, pitch: i.pitch, crouch: false, ground: false })
  for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz'] as const) b[k] = Math.fround(b[k])      // move.ts と同じ粗さ
  return true
}

// 選べる時刻 (日の出からの刻み) と天気。先頭は、もとのまま
export const TIMES: [string, number][] = [['朝', DAY * .08], ['昼', DAY * .5], ['夕', DAY * .9], ['夜', DAY + NIGHT * .5]]
export const SKIES: [string, Sky | undefined][] = [['もと', undefined], ['晴れ', CLEAR], ['雨', { rain: 1, dust: 0, wet: 1 }], ['砂', { rain: 0, dust: 1, wet: 0 }]]
// tick を、その時刻にするのに進める刻み
export const shiftTo = (time: number, tick: number) => { const all = DAY + NIGHT; return Math.round(((time - tick - FIRST) % all + all) % all) }

// ワープする、物をもらう、マスを空にする、時刻と天気を替える (全部を送る)
export type Ask = { act: 'warp'; x: number; z: number } | { act: 'give'; item: number; count: number } | { act: 'wipe'; from: number } | { act: 'air'; shift: number; sky: number }
export function pack(a: Ask): Uint8Array {
  const w = new Writer().u8(CHEAT)
  return (a.act === 'warp' ? w.u8(0).f32(a.x).f32(a.z) : a.act === 'give' ? w.u8(1).u16(a.item).u16(a.count) : a.act === 'wipe' ? w.u8(2).u8(a.from) : w.u8(3).u32(a.shift).u8(a.sky)).done()
}
export function read(data: Uint8Array): Ask {
  const r = new Reader(data)
  r.u8()
  const act = r.u8()
  return act === 0 ? { act: 'warp', x: r.f32(), z: r.f32() } : act === 1 ? { act: 'give', item: r.u16(), count: r.u16() } : act === 2 ? { act: 'wipe', from: r.u8() } : { act: 'air', shift: r.u32(), sky: r.u8() }
}
