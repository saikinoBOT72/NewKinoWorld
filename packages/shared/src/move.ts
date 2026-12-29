// 人の動き。1つの操作で1刻み進める。サーバーと画面の先読みが同じこれを使う。いまは平らな地面だけ。
import body from '#content/body.json' with { type: 'json' }
import { BUTTON, TICK, type Body, type Input } from './protocol.ts'

export function move(b: Body, i: Input) {
  b.yaw = i.yaw
  b.pitch = i.pitch
  b.crouch = (i.buttons & BUTTON.crouch) !== 0
  const speed = b.crouch ? body.speed.crouch : i.buttons & BUTTON.run ? body.speed.run : body.speed.walk
  // 斜めでも速くならない
  const far = speed / TICK / Math.max(1, Math.hypot(i.right, i.ahead))
  const c = Math.cos(i.yaw), s = Math.sin(i.yaw)
  b.x += (i.right * c - i.ahead * s) * far
  b.z += (-i.right * s - i.ahead * c) * far
}
