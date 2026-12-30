// 目の動きの試験。階段、しゃがみ、やり直しで、画面ががくっと動かない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Boxes } from '#shared/boxes.ts'
import { move, newBody } from '#shared/move.ts'
import { BUTTON, TICK } from '#shared/protocol.ts'
import { Eye } from '../src/eye.ts'
import type { Session } from '../src/session.ts'

test('階段を走って上り下りしても、目は1コマに7cmより大きく動かない (平均の上りが4.6cm)。しゃがみは11cmまで', () => {
  const boxes = new Boxes(), place = { height: () => 0, boxes }, FRAMES = 4
  for (let n = 0; n < 12; n++) boxes.add({ low: [-5, 0, -9], high: [5, (n + 1) * .25, -2 - n * .25] })
  const session = { me: newBody(0, 0, place), jolt: { x: 0, y: 0, z: 0 } }, eye = new Eye()
  let last = 0, most = 0, duck = 0, high = 0
  for (let n = 0; n < TICK * 5; n++) {
    eye.before(session.me)
    move(session.me, { right: 0, ahead: n < TICK * 1.2 ? 1 : -1, yaw: 0, pitch: 0, buttons: BUTTON.run | (n > TICK * 4 ? BUTTON.crouch : 0) }, place)
    eye.after(session.me)
    if (n === 90) { session.me.z += .5; session.jolt.z = -.5 }      // 平らな所で、50cmのやり直し
    for (let f = 0; f < FRAMES; f++) {
      const z = eye.z
      eye.update(session as unknown as Session, f / FRAMES, 1 / TICK / FRAMES)
      if (n > TICK * 4) duck = Math.max(duck, Math.abs(eye.y - last)); else if (n) most = Math.max(most, Math.abs(eye.y - last))
      if (n) assert.ok(Math.abs(eye.z - z) < .13, `${n}: ${eye.z - z}`)
      last = eye.y
      high = Math.max(high, eye.y)
    }
  }
  assert.ok(high > 4.5, `${high}`)
  assert.ok(most < .07 && duck < .11, `${most} ${duck}`)
})
