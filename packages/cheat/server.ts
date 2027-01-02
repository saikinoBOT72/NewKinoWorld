// チートのサーバー側。1人用の入口 (worker.ts) だけが、world.join のあとに呼ぶ。つなぎ目に割りこみ、頼みを聞いて、その人をじかに書きかえる。
import { swap } from '#shared/hands.ts'
import { ALL, BELT, ITEMS, make, put, type Slot } from '#shared/items.ts'
import type { Link } from '#shared/link.ts'
import { newBody, type Place } from '#shared/move.ts'
import { KIND, kindOf, packGot, readWelcome } from '#shared/protocol.ts'
import type { Man } from '#server/men.ts'
import type { World } from '#server/world.ts'
import { cheat } from './hook.ts'
import { CHEAT, HALF, SKIES, deep, fly, read, type Ask } from './kit.ts'

export function allow(link: Link, world: World, place: Place) {
  const { send, onData } = link
  let id = 0
  cheat.fly = fly
  link.send = data => { if (kindOf(data) === KIND.welcome) id = readWelcome(data).id; send.call(link, data) }
  link.onData = data => {
    if (kindOf(data) !== CHEAT) return onData.call(link, data)
    const ask = read(data), man = world.people.find(p => p.id === id)
    if (ask.act === 'air') Object.assign(cheat, { shift: ask.shift, sky: SKIES[ask.sky]?.[1] })
    else if (man && man.hp > 0) grant(man, ask, link, place)
  }
}

// 立つ所。木や屋根の上になるなら、近くの地面を探し、無ければ、その上。海に立つ床なら、その上
const NEAR = 10, LOW = 1, STEP = .6, SPREAD = 2.4      // 探す広さ (m)、地面とみなす高さ (m)、探す細かさ
function stand(x: number, z: number, place: Place) {
  const first = newBody(x, z, place)
  for (let n = 0, far = 0; far <= NEAR; far = Math.sqrt(++n) * STEP) {
    const b = newBody(x + Math.cos(n * SPREAD) * far, z + Math.sin(n * SPREAD) * far, place), ground = place.height(b.x, b.z)
    if (b.y - ground < LOW && !deep(ground)) return b
    if (!n && deep(ground)) break
  }
  return first
}

function grant(man: Man, a: Exclude<Ask, { act: 'air' }>, link: Link, place: Place) {
  const slots = [...man.hands.belt, ...man.bag], held = man.hands.slot - 1, was = slots[held]?.item
  if (a.act === 'warp') {
    // 深い海なら、水の上 (画面が、飛ぶ印を付けて続ける)
    if (!(Math.max(Math.abs(a.x), Math.abs(a.z)) <= HALF)) return
    const { yaw, pitch } = man, to = stand(a.x, a.z, place)
    Object.assign(man, to, { yaw, pitch, y: deep(to.y) ? 1 : to.y })
  } else if (a.act === 'give') {
    const item = ITEMS[a.item], count = Math.min(a.count, item?.stack ?? 0)
    if (!count) return
    const left = put(slots, { ...make(item!.id, count), ...item!.holds && { load: item!.holds } })
    if (left === count) return
    keep(man, slots, slots[held]?.item !== was)
    link.send(packGot(a.item, count - left))
  } else if (slots[a.from]) {
    slots[a.from] = null
    keep(man, slots, a.from === held)
  }
}

function keep(man: Man, slots: Slot[], swapped: boolean) {
  man.hands.belt = slots.slice(0, BELT)
  man.bag = slots.slice(BELT, ALL)
  man.told = false
  if (swapped) swap(man.hands)
}
