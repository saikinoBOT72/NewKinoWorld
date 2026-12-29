// 画面側の入口。1刻みごとに操作を送り、描くたびにいちばん新しい状態を見せる。
import { TICK } from '#shared/protocol.ts'
import { connect } from './connect.ts'
import { Controls } from './controls.ts'
import { Session } from './session.ts'
import { View } from './view.ts'

const clock = { now: () => performance.now(), later: (run: () => void, wait: number) => { setTimeout(run, wait) } }
const query = new URLSearchParams(location.search)
const canvas = document.querySelector('canvas')!
const controls = new Controls(canvas), view = new View(canvas)
const session = new Session(connect(query, clock, import.meta.env.DEV), clock)

// 自動の検査 (tools/browser.mjs) と、?debug の数字が読む所
const facts = document.documentElement.dataset
if (query.has('debug')) facts.debug = ''

let due = clock.now()
function frame() {
  const now = clock.now()
  if (now - due > 250) due = now      // 隠れていた間のぶんは送らない
  for (; due <= now; due += 1000 / TICK) session.act(controls.read())
  view.draw(session.state, session.id, controls.yaw, controls.pitch)
  const me = session.me
  facts.link = session.status
  facts.rtt = session.rtt.toFixed(0)
  facts.people = String(session.state.people.length)
  if (me) facts.at = `${me.x.toFixed(2)} ${me.z.toFixed(2)}`
  requestAnimationFrame(frame)
}
frame()
