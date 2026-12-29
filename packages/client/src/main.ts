// 画面側の入口。1刻みごとに操作を送って自分を進め、描くたびに、その間をつないで見せる。
import { Boxes } from '#shared/boxes.ts'
import { readLand } from '#shared/land.ts'
import { TICK } from '#shared/protocol.ts'
import { connect } from './connect.ts'
import { Controls } from './controls.ts'
import { Eye } from './eye.ts'
import { Session } from './session.ts'
import { View } from './view.ts'

const BEAT = 1000 / TICK
const clock = { now: () => performance.now(), later: (run: () => void, wait: number) => { setTimeout(run, wait) } }
const query = new URLSearchParams(location.search)
const canvas = document.querySelector('canvas')!

const file = await fetch(new URL('../../../assets/island.bin', import.meta.url))
const land = readLand(new Uint8Array(await new Response(file.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()))
const controls = new Controls(canvas), view = new View(canvas, land), eye = new Eye()
const session = new Session(connect(query, clock, import.meta.env.DEV), clock, { height: land.height, boxes: new Boxes() })

// 自動の検査 (tools/browser.mjs) と、?debug の数字が読む所
const facts = document.documentElement.dataset
if (query.has('debug')) facts.debug = ''

let due = clock.now(), last = due, awake = false
function frame() {
  const now = clock.now()
  if (session.me && !awake) { awake = true; controls.yaw = session.me.yaw }
  if (now - due > 250) due = now      // 隠れていた間のぶんは送らない
  for (; due <= now; due += BEAT) {
    eye.before(session.me)
    session.act(controls.read())
    eye.after(session.me)
  }
  eye.update(session, 1 - (due - now) / BEAT, (now - last) / 1000)
  last = now
  const others = session.others.at(now), { me } = session
  if (me) view.draw(eye, controls, others)
  facts.link = session.status
  facts.rtt = session.rtt.toFixed(0)
  facts.people = String(others.length + 1)
  facts.slip = session.worst.toFixed(3)
  if (me) facts.at = `${me.x.toFixed(2)} ${me.y.toFixed(2)} ${me.z.toFixed(2)} ${eye.y.toFixed(2)}`
  requestAnimationFrame(frame)
}
frame()
