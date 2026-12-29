// 画面側の入口。1刻みごとに操作を送って自分を進め、描くたびに、その間をつないで見せる。
import { WEAPONS } from '#shared/hands.ts'
import { Boxes } from '#shared/boxes.ts'
import { readLand } from '#shared/land.ts'
import { TICK } from '#shared/protocol.ts'
import { likeApp } from './app.ts'
import { connect } from './connect.ts'
import { Controls } from './controls.ts'
import { Eye } from './eye.ts'
import { Hud } from './hud.ts'
import { loadModels } from './models.ts'
import { Recoil } from './recoil.ts'
import { Session } from './session.ts'
import { View } from './view.ts'

likeApp(() => session.status === 'lost' && !session.refused)

const BEAT = 1000 / TICK
const clock = { now: () => performance.now(), later: (run: () => void, wait: number) => { setTimeout(run, wait) } }
const query = new URLSearchParams(location.search)
const canvas = document.querySelector('canvas')!

const [file, models] = await Promise.all([fetch(new URL('../../../assets/island.bin', import.meta.url)), loadModels(WEAPONS.map(w => w.id))])
const land = readLand(new Uint8Array(await new Response(file.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()))
const place = { height: land.height, boxes: new Boxes() }
const controls = new Controls(canvas), view = new View(canvas, land, place, models), eye = new Eye(), recoil = new Recoil()
const hud = new Hud(view.icons, slot => controls.pick(slot))
const session = new Session(connect(query, clock, import.meta.env.DEV), clock, place)

// 自動の検査 (tools/browser.mjs) と、?debug の数字が読む所
const facts = document.documentElement.dataset
if (query.has('debug')) facts.debug = ''

let due = clock.now(), last = due, awake = false, buttons = 0, fired = 0, hit = 0
function frame() {
  const now = clock.now()
  if (session.me && !awake) { awake = true; controls.yaw = session.me.yaw }
  if (now - due > 250) due = now      // 隠れていた間のぶんは送らない
  for (; due <= now; due += BEAT) {
    eye.before(session.me)
    const wish = controls.read(), shot = session.act(wish)
    buttons = wish.buttons
    if (shot) { view.fire(shot, session.id, true); recoil.add(shot, now); fired++ }
    eye.after(session.me)
  }
  const dt = Math.min(.1, (now - last) / 1000)
  controls.kick(...recoil.step(dt))
  eye.update(session, 1 - (due - now) / BEAT, dt)
  last = now
  const others = session.others.at(now), { me } = session
  for (const s of session.shots(now)) view.fire(s.shot, s.id, false)
  for (const h of session.hits.splice(0)) { hud.hit(h.zone, h.dead); hit++ }
  for (const h of session.hurts.splice(0)) hud.hurt(h.yaw, now)
  if (me) {
    view.draw(eye, controls, me, buttons, others, dt)
    controls.slow = view.zoom
    hud.update(me, controls.yaw, now)
    facts.hp = String(me.hp)
    facts.gun = `${me.hands.slot} ${me.hands.ammo.join(' ')} ${fired} ${hit}`
  }
  facts.link = session.status
  facts.rtt = session.rtt.toFixed(0)
  facts.people = String(others.length + 1)
  facts.slip = session.worst.toFixed(3)
  if (me) facts.at = `${me.x.toFixed(2)} ${me.y.toFixed(2)} ${me.z.toFixed(2)} ${eye.y.toFixed(2)}`
  requestAnimationFrame(frame)
}
frame()
