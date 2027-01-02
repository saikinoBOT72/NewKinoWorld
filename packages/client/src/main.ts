// 画面側の入口。1刻みごとに操作を送って自分を進め、描くたびに、その間をつないで見せる。
import { Cheat } from '#cheat/client.ts'
import island from '#content/island.json' with { type: 'json' }
import kit from '#content/tools.json' with { type: 'json' }
import { hour } from '#shared/day.ts'
import { CLEAR, sky } from '#shared/sky.ts'
import { baitOf, castAt, hasRod } from '#shared/fish.ts'
import { reached, ripeBy, type Ripe } from '#shared/gather.ts'
import { TOOLS, WEAPONS, lands, toolOf } from '#shared/hands.ts'
import { ALL, CODE_LOCK, ITEMS, KEY_LOCK, LAMP_OF, SPARE, USES, fits, have } from '#shared/items.ts'
import { isGuard, struck, takes } from '#shared/guard.ts'
import { LAMPS, lampOf, litOf } from '#shared/lamp.ts'
import { readLand } from '#shared/land.ts'
import { ahead, aimed, eyeOf, type Loose } from '#shared/loose.ts'
import { BUILT, GRADES, PIECES, fullOf, leftOf, priceOf, seenHp, type Piece } from '#shared/piece.ts'
import { ASK, BUTTON, REFUSE, TICK, type Me } from '#shared/protocol.ts'
import { wall } from '#shared/shot.ts'
import { FALLEN, KINDS, benchBy, gridOf, isBed, isCell, isLamp, isSign, isStation, isSwitch, isTub, isPlot, kindOf, modelOf, toughOf, wakeYaw, type Kind, type Station } from '#shared/station.ts'
import { faced, roomFor, type Store } from '#shared/store.ts'
import { CROPS, chore } from '#shared/plot.ts'
import { hasWire, isPlug } from '#shared/wire.ts'
import { blow } from '#shared/wind.ts'
import { suits, wants, waterBy, type Source } from '#shared/salt.ts'
import { dry, room } from '#shared/use.ts'
import { broken } from '#shared/wear.ts'
import { placeOf } from '#shared/wild.ts'
import { Adorn } from './adorn.ts'
import { arrange } from './arrange.ts'
import { before, likeApp } from './app.ts'
import { Atlas } from './atlas.ts'
import { Bag } from './bag.ts'
import { Bangs } from './bangs.ts'
import { Casts, floatOf } from './casts.ts'
import { Chart } from './chart.ts'
import { connect, keyFor, saved, type Mode } from './connect.ts'
import { Controls } from './controls.ts'
import { Craft, type Way } from './craft.ts'
import { Cues } from './cues.ts'
import { EVENING, setHour } from './day.ts'
import { Dial } from './dial.ts'
import { Eye } from './eye.ts'
import { PART_FACES } from './faces.ts'
import { Feet } from './feet.ts'
import { doused, glowOf, kindle } from './glow.ts'
import { makeGrain } from './grain.ts'
import { Handle, idle } from './handle.ts'
import { Homes } from './homes.ts'
import { Hud } from './hud.ts'
import { painter } from './lines.ts'
import { Litter } from './litter.ts'
import { Mason } from './mason.ts'
import { Menu, press } from './menu.ts'
import { Mixer } from './mixer.ts'
import { Nature } from './nature.ts'
import { gearOf, loadBody } from './body.ts'
import { Dress } from './dress.ts'
import { loadMaterial, loadModels, shaftOf } from './models.ts'
import { SOURCES, heapName, nodeName, storeName } from './names.ts'
import { Queue } from './queue.ts'
import { Recoil } from './recoil.ts'
import { Repair } from './repair.ts'
import { Session } from './session.ts'
import { onSettings, settings } from './settings.ts'
import { loadShapes, merge } from './shapes.ts'
import { Sites } from './sites.ts'
import { Sketch } from './sketch.ts'
import { Stats } from './stats.ts'
import { Upkeep } from './upkeep.ts'
import { View } from './view.ts'
import { weather } from './weather.ts'
import { Wheel } from './wheel.ts'
import { Wild } from './wild.ts'
import { Wiring } from './wiring.ts'

let mode: Mode | null = null, session: Session | null = null
likeApp(() => mode, saved)
onSettings(() => document.body.style.setProperty('--size', String(settings.size)))

const BEAT = 1000 / TICK, HIGH = 5, SWAY = .5, NARROW = .12, LAID = 1100      // 始めの画面の、目の高さ (m) と、見回す幅 (ラジアン)。箱を見ているときに拾える幅 (m)。倒れてから、地図を出すまで (ミリ秒)
const clock = { now: () => performance.now(), later: (run: () => void, wait: number) => { setTimeout(run, wait) } }
const query = new URLSearchParams(location.search)
const canvas = document.querySelector('canvas')!

const [file, material, shapes] = await Promise.all([fetch(new URL('../../../assets/island.bin', import.meta.url)), loadMaterial(), loadShapes()])
const held = [...WEAPONS.map(w => w.id), ...TOOLS.map(t => t.model ?? t.id)], names = [...held, ...ITEMS.flatMap(i => i.model ?? []), modelOf(KINDS[FALLEN]!), ...CROPS.flatMap(c => c.models), ...KINDS.filter(k => k.sign).map(modelOf).filter(m => !ITEMS.some(i => i.model === m))], [person, all] = await Promise.all([loadBody(material), loadModels(names, material.clone())]), gear = gearOf(person), models = all.slice(0, held.length), goods = [...all.slice(held.length), ...gear.map(g => g[1])]      // 光の数が違う場面 (手の武器と道具) と、材質を分ける
names.push(...gear.map(g => g[0])); all.push(...gear.map(g => g[1]))
const land = readLand(new Uint8Array(await new Response(file.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()))
const place = placeOf(land), [homeX, homeZ] = island.start.spawns[0] as [number, number]
const glows = glowOf(material), lights = LAMPS.map(l => all[names.indexOf(l.id)]!)
for (const m of lights) kindle(m, glows)
const litter = new Litter(n => LAMP_OF[n]! < 0 ? all[names.indexOf(ITEMS[n]!.model ?? ITEMS[n]!.id)] : doused(lights[LAMP_OF[n]!]!), shaftOf(models[0]!), material, place)
const old = weather(material, makeGrain()), sites = new Sites(id => all[names.indexOf(id)]!, old, material)
const controls = new Controls(canvas), view = new View(canvas, land, place, models, goods, USES.map(n => all[names.indexOf(ITEMS[n]!.model!)]!), lights, person, new Adorn(land, place, shapes, material, old), new Wild([...place.things, ...place.nodes.flatMap(n => n.stages.slice(1))], shapes, material, old), litter, sites, new Homes(shapes, old), new Casts(floatOf(all[names.indexOf('tool_branch_rod')]!), old)), recoil = new Recoil(), stats = new Stats()
const pictures = view.icons.map(c => c.toDataURL()), art = ITEMS.map(i => pictures[names.indexOf(i.model ?? i.id)] ?? '')
const hud = new Hud(art, slot => { if (controls.active) controls.pick(slot) }), bag = new Bag(art, hud.belt, (from, to, count) => session?.move(from, to, count), (from, count) => session?.drop(from, count))
const craft = new Craft(art, (recipe, times) => session?.craft(recipe, times), recipe => session?.learn(recipe), from => session?.mend(from)), queue = new Queue(art, id => session?.stop(id)), upkeep = new Upkeep(art, place)
const dress = new Dress(person), menu = new Menu(canvas, { start, leave, show(scene) { controls.active = scene === 'play'; if (!controls.active) controls.stop(); if (scene !== 'bag') { bag.close(); session?.shut() } else craft.open() } })
controls.onBag = () => { opened = null; menu.go('bag') }
controls.onMap = () => { if (session?.me && mode && session.me.hp > 0) { atlas.open(session.me, mode); menu.go('atlas') } }
const dial = new Dial(art, { send: (id, code) => session?.code(id, code), away: id => session?.unfix(id), spare: id => session?.spare(id) })
const sketch = new Sketch((id, ink) => session?.draw(id, ink))
arrange(() => menu.go('settings'))
const mason = new Mason(place, sites.shapes, PIECES.map(p => p.item ? merge(all[names.indexOf(ITEMS.find(i => i.id === p.item)!.model!)]!.near, 0) : shapes[p.models[0]!]!.lods[0]!), [CODE_LOCK, KEY_LOCK].map(n => shapes[ITEMS[n]!.model!]!.lods[0]!), model => shapes[model]!.lods[0]!), wheel = new Wheel('parts', PART_FACES, 0, { pick(n) { mason.kind = BUILT[n]! }, shut() { controls.aim(false) } }), repair = new Repair(art, model => shapes[model]!.lods[0]!, place.stores)
controls.onWide = () => { if (session?.me && toolOf(session.me.hands)?.build) document.querySelector('#pad .wide')!.classList.toggle('on', mason.wide = !mason.wide) }
const handle = new Handle(place.stores, open)
controls.onTurn = (x, y) => wheel.steer(x, y) || repair.wheel.steer(x, y) || handle.wheel.steer(x, y)
const paint = painter(land, place.things), atlas = new Atlas(paint, place, land.half)
const cheat = new Cheat({ art, place, menu, atlas })      // チート
const chart = new Chart(paint, place, { x: homeX, z: homeZ }, id => session?.wake(id))
let target: Loose | Ripe | null = null, store: Store | null = null, door: Piece | null = null, atLock = false, water: Source | null = null, castable = false      // 見ている、拾える物か摘める物と、開けられる箱と、扉と、その錠と、見ている水と、浮きを投げられるか
const wiring = new Wiring(), mixer = new Mixer(place), nature = new Nature(mixer, place), cues = new Cues(mixer, place), feet = new Feet(mixer, place, land), bangs = new Bangs(mixer, at => feet.touched(at))
view.ears = bangs
let opened: Station | null = null      // 開けている施設
controls.onUse = () => { if (target) { if ('node' in target) session?.pick(target.node.id); else session?.take(target.id) } else if (store) { if (!session?.me || !handle.begin(store, session.me, controls.holds('use'))) open(store) } else if (door && atLock) session?.touch(door.id); else if (door && !repair.target) session?.swing(door.id); else if (water && session?.me && wants(water, session.me)) session.flask(0); else repair.begin(controls.holds('use')) }
// 管理箱は、1回目で登録し (名前の「未登録」が消える)、次から開く。人の寝袋は開かない。ランタンは点けるか消し、スイッチは入れるか切る。看板は、そこを建ててよい人だけがかく。おけは、水筒にくむか飲む。ハンマーを持っていれば、開けるか外すかを選ぶ (handle.ts)。食卓や灯りなど、開けても何も無い物は、そのときだけ狙える (電池の残りは、いつも名前と出る)。電線の束を持っていれば、発電機と発電板と灯りと水くみと炉はつなぐ。畑は、採る、まく、注ぐのどれか。釜は、手の水筒が使えるなら注ぐかくみ、ほかは開く
function open(s: Store) {
  if (session?.me && hasWire(session.me.hands) && isPlug(s)) { if (!wiring.press(s, place.stores, session)) hud.deny(); return }
  if (idle(s) || isSign(s) && !takes(s, place.stores, session!.mine)) return hud.deny()
  if (isSign(s)) { sketch.open(s.id, gridOf(s), session!.inks.get(s.id)); return menu.go('sketch') }
  if (isPlot(s)) return chore(s, session!.me!.hands, eye, controls) ? session!.tend(s.id) : hud.deny()
  if (isTub(s) && !(s.level && room(session!.me!, 1))) return hud.deny()      // 空か、もう飲めない
  if (isStation(s) && suits(s, session!.me!.hands)) return session!.flask(s.id)
  if (isLamp(s) || isSwitch(s) || isTub(s)) return session?.light(s.id)
  if (isBed(s) && !session?.beds.some(b => b.id === s.id)) return hud.deny()
  if (isGuard(s) && !session?.mine.has(s.id)) return session?.enlist(s.id)
  opened = isStation(s) && s.kind !== FALLEN ? s : null
  if (roomFor(s)) { session?.open(s.id); cues.open() } else menu.go('bag')      // 中身の無い施設は作業台と研究台と修理台
}
// 開けた施設の印。火か解体機か発電機を動かす、登録を消す
const light = document.querySelector<HTMLButtonElement>('#bag .light')!, clear = document.querySelector<HTMLButtonElement>('#bag .clear')!
press(clear, () => { if (opened && menu.scene === 'bag') session?.enlist(opened.id, true) })
press(light, () => { if (opened) session?.light(opened.id) })
function site(session: Session) {
  const guard = isGuard(opened)
  opened = place.stores.filter(isStation).find(s => s.id === opened?.id) ?? null      // 火が替わると、別の物になる。片付けられたら無い
  if (guard && (!opened || !session.mine.has(opened.id) || !session.store.length)) { opened = null; menu.shut() }      // 壊されたか、登録が消えた
  document.body.toggleAttribute('data-station', !!opened)
  document.body.toggleAttribute('data-guard', isGuard(opened))
  if (opened && isGuard(opened)) upkeep.update(opened, session.store, session.raised)
  const { melt, draw, crush, power, well, compost, trap, study, mend } = opened ? kindOf(opened) : {} as Partial<Kind>, way: Way = study ? 'learn' : mend ? 'mend' : 'make'
  document.body.dataset.way = way
  document.body.dataset.run = crush ? 'crush' : well ? 'well' : power ? 'power' : compost ? 'rot' : trap ? 'trap' : melt === undefined || draw ? '' : 'fire'      // 火か、解体機か、石油のくみ上げ機か、発電機か、堆肥箱か、かごか、動かせない
  light.classList.toggle('on', !!opened?.lit)
  return way
}
press(document.querySelector<HTMLElement>('#open')!, controls.onBag)
press(document.querySelector<HTMLElement>('#where')!, controls.onMap)

// 自動の検査 (tools/browser.mjs) と、FPSなどの表示が読む所
const facts = document.documentElement.dataset

let eye = new Eye(), due = 0, last = clock.now(), awake = false, buttons = 0, fired = 0, hit = 0, fell = 0      // fell = 倒れた時刻
function start(next: Mode) {
  mode = next
  const link = connect(next, query, clock, import.meta.env.DEV)
  cheat.begin(next, link)      // チート
  session = new Session(link, clock, place, keyFor(next), dress.look)
  eye = new Eye()
  awake = false
  fell = 0
  menu.busy(true)
}
function leave() {
  const was = session
  mode = session = null
  menu.busy(false)
  was?.leave()
}

// 遊んでいて切れたら、同じ遊び方で1回つなぎ直す。入れなければ、始めの画面に戻る
function lost({ refused }: Session) {
  if (awake && mode && !refused) return start(mode)
  leave()
  menu.go('start', refused === REFUSE.full ? '満員です' : refused === REFUSE.taken ? '別の画面で開きました' : refused === REFUSE.version ? '新しい版があります。開き直してください' : 'つながりません')
}

// 倒れたら地図を出し、起きたら遊びに戻って、寝袋の足の方か島の真ん中を向く
function down(session: Session, me: Me, now: number) {
  if (me.hp > 0) {
    if (!fell) return
    fell = 0
    const bed = place.stores.find(s => s.id === chart.rose)
    controls.begin(bed ? wakeYaw(bed) : Math.atan2(me.x, me.z))
    if (menu.scene === 'map') menu.shut()
    return
  }
  fell ||= now
  if (now - fell > LAID && ['play', 'bag', 'atlas'].includes(menu.scene)) { chart.open(me, session.beds, now); menu.go('map') }
  if (menu.scene === 'map') chart.update(session.beds, now)
}

function play(session: Session, now: number, dt: number) {
  if (session.me && !awake) {
    awake = true
    controls.begin(session.me.yaw)
    menu.busy(false)
    if (menu.scene === 'start') menu.go('play')
  }
  if (now - due > 250) due = now      // 隠れていた間のぶんは送らない
  for (; due <= now; due += BEAT) {
    eye.before(session.me)
    const wish = controls.read()
    cheat.step(wish, session)      // チート
    const shot = session.act(wish)
    const pushed = wish.buttons & ~buttons
    buttons = wish.buttons
    mason.press(pushed)
    if (pushed & BUTTON.fire && session.me && (broken(session.me.hands.belt[session.me.hands.slot - 1]) || dry(session.me.hands))) hud.deny()      // 壊れているか、水筒が空
    if (pushed & BUTTON.fire && session.me && hasWire(session.me.hands) && isPlug(store)) open(store)
    if (pushed & BUTTON.fire && session.me && hasRod(session.me.hands) && !castable && !session.casts.some(c => c.id === session.id)) hud.deny()      // 届く海か、えさが無い
    if (session.me && lands(session.me)) {      // かけらは、返事を待たずに出す
      const f = reached(eyeOf(session.me), session.me, place)
      if (f) { view.chip(f.at, f.node.kind.by, 5); cues.strike(f.at, f.node.kind.by, toolOf(session.me.hands)!.kind, now) }
      else {
        const s = session.frame.seen(session.me, kit.reach), d = ahead(session.me), a = eyeOf(session.me), b = { x: a.x + d.x * kit.reach, y: a.y + d.y * kit.reach, z: a.z + d.z * kit.reach }, at = s?.at ?? struck(a, b, wall(a, b, place), place.stores)?.at
        if (at) { view.chip(at, s && s.piece.grade > 1 ? 'rock' : 'wood', 5); cues.strike(at, s ? GRADES[s.piece.grade]!.id : 'wood', toolOf(session.me.hands)!.kind, now) }
      }
    }
    if (shot) { view.fire(shot, session.id, true); bangs.fire(shot, session.id, true); recoil.add(shot, now); fired++ }
    eye.after(session.me)
    if (session.me) { feet.own(session.me); bangs.own(session.me.hands, (pushed & BUTTON.fire) !== 0) }
  }
  controls.kick(...recoil.step(dt))
  eye.update(session, 1 - (due - now) / BEAT, dt)
  const others = session.others.at(now), { me } = session
  bangs.hear(eye)
  for (const s of session.shots(now)) { view.fire(s.shot, s.id, false); bangs.fire(s.shot, s.id, false) }
  for (const h of session.hits.splice(0)) { hud.hit(h.zone, h.dead); bangs.struck(h.zone); hit++ }
  for (const h of session.hurts.splice(0)) { hud.hurt(h.yaw, now); bangs.hurt() }
  for (const g of session.gots.splice(0)) { hud.got(g.item, g.count, now); cues.got(now) }
  for (const s of session.spots.splice(0)) { view.spot.show(s.at); if (s.good) { hud.hit(0, false); cues.good() } }
  for (const c of session.changes.splice(0)) { view.change(c.node, c.yaw); cues.change(c.node) }
  for (const p of session.swings.splice(0)) cues.swing(p)
  cues.people(others, now)
  feet.people(others)
  cues.hum(eye, place.stores)
  for (const s of session.boxes.splice(0)) view.vanish(s)
  if (session.store.length && menu.scene === 'play') menu.go('bag')
  for (const { id, ask } of session.asks.splice(0)) {
    if (menu.scene === 'code' && ask === ASK.wrong) dial.wrong()
    if (menu.scene === 'code' && ask === ASK.done) menu.shut()
    if (menu.scene === 'play' && (ask === ASK.enter || ask === ASK.choose || ask === ASK.keys)) { dial.open(id, ask, have(session.slots.slice(0, ALL), SPARE.item)); menu.go('code') }
    if (ask === ASK.need || ask === ASK.wrong) cues.locked(session.frame.get(id) ?? null)
    if (ask === ASK.need) hud.deny()
  }
  if (menu.scene === 'code' && me && me.hp <= 0) menu.shut()
  if (menu.scene === 'sketch' && (!me || me.hp <= 0 || !place.stores.some(s => s.id === sketch.id))) menu.shut()      // 倒れたか、看板が無くなった
  if (me) down(session, me, now)
  const look = me && me.hp > 0 && menu.scene === 'play'
  const man = look ? { ...me, yaw: controls.yaw, pitch: controls.pitch } : null, { item, count } = priceOf(mason.kind, 0)
  repair.look(man, others, session, controls.holds('use')); handle.look(man, session, controls.holds('use'))
  const turning = repair.wheel.open || handle.wheel.open
  wheel.show(man && toolOf(man.hands)?.build && (buttons & BUTTON.aim) > 0 && !turning ? { on: BUILT.indexOf(mason.kind), image: art[item]!, cost: count, have: have(session.slots.slice(0, ALL), item) } : null)
  mason.look(man, others, session, wheel.open || turning)
  view.build(place.stores, session.built, session.frame, session.raised, session.wires)
  view.signs.sync(place.stores, session.built, session.inks)
  store = look ? faced(eye, controls, place.stores, place) : null
  const gauge = isCell(store) ? storeName(store, session.mine) : '', hammer = !!me && !!toolOf(me.hands)?.build
  if (store && idle(store) && !(isPlug(store) && me && hasWire(me.hands)) && !hammer) store = null
  view.hint(wiring.look(man, store, place.stores, session))
  target = look ? aimed(eye, controls, [...session.loose.values(), ...ripeBy(eye, place.nodes)], place, store ? NARROW : undefined) : null      // 箱の前の物は、まっすぐ見たときだけ
  door = man && !target && !store ? session.frame.door(man) : null
  atLock = !!man && !!door && !repair.wheel.open && session.frame.bolted(man, door)
  water = look && !target && !store && !door ? waterBy(eye, controls, place) : null
  const sips = !!water && wants(water, me!)
  const cast = session.casts.find(c => c.id === session.id)
  castable = !!look && !cast && hasRod(me.hands) && baitOf(session.slots.slice(0, ALL)) >= 0 && !!castAt(me, controls, place)
  const { planned } = mason
  view.plan.show(planned ?? repair.shown ?? (door && atLock ? mason.bolted(door) : null))
  const hewn = man && !target && !store && !door ? reached(eyeOf(man), man, place) : null      // 道具の届く木と岩
  const tough = hammer && isStation(store) ? toughOf(store)?.hp : 0, wood = store ? null : repair.target
  if (tough) hud.life(seenHp((store as Station).left, tough), tough); else if (wood) { const full = fullOf(wood.kind, wood.grade); hud.life(seenHp(leftOf(wood), full), full) } else hud.life()
  hud.reach(!!target || !!store || !!door || !!repair.target || sips, !target || fits(session.slots, target.item), target ? 'node' in target ? nodeName(target.node) : heapName(target) : store ? storeName(store, session.mine) : gauge || (hewn ? nodeName(hewn.node) : water ? SOURCES[water] : ''), !!target || !!store || !!door || !!repair.target || sips || castable || !!cast?.bite)
  hud.bite(!!cast?.bite)
  if (me) {
    view.draw(eye, controls, me, buttons, others, session.loose.values(), session.casts, session.id, dt)
    controls.slow = view.zoom * (1 + (settings.aimTurn - 1) * view.aim)
    const mine = session.slots.slice(0, ALL)
    hud.update(me, mine, controls.yaw, now)
    if (menu.scene === 'bag') { bag.update(session.slots, session.grabs, session.grabbed - now, !opened || takes(opened, place.stores, session.mine)); const way = site(session); if (!session.store.length) craft.update(mine, benchBy(me, place.stores), session, way) }
    if (menu.scene === 'atlas') { atlas.update(me, controls.yaw, session.beds); facts.atlas = `${atlas.marks.list.map(m => m.join(',')).join(' ')};${atlas.view.scale.toFixed(3)}` }
    queue.update(session.works, session.ready, now)
    facts.works = session.works.map(w => `${w.recipe}:${w.left}`).join(' ')
    facts.known = [...session.known].join(' ')
    facts.grabs = session.grabs.join(' ')
    facts.bag = session.slots.map(s => s ? `${s.item}:${s.count}` : '').join(' ')
    facts.worn = session.slots.flatMap((s, n) => s?.used || s?.lost ? `${n}:${s.used ?? 0}:${s.lost ?? 0}` : []).join(' ')
    facts.box = `${session.store.length} ${store?.id ?? ''}`
    facts.sites = place.stores.filter(isStation).map(s => `${s.kind}:${+s.lit}`).join(' ')
    facts.wires = session.wires.map(w => w.join(':')).join(' ')
    facts.mine = [...session.mine].join(' ')
    facts.beds = session.beds.map(b => `${b.id}:${Math.max(0, Math.ceil((b.ready - now) / 1000))}`).join(' ')
    facts.plan = planned ? `${+planned.ok} ${planned.at.turn} ${1 + (planned.more?.length ?? 0)} ${planned.at.x} ${planned.at.z}` : ''
    facts.built = `${session.frame.size} ${PIECES[mason.kind]!.id} ${+wheel.open}`
    facts.job = `${+repair.wheel.open} ${repair.picked} ${repair.target ? `${PIECES[repair.target.kind]!.id} ${GRADES[repair.target.grade]!.id} ${repair.target.hp.toFixed(1)}` : ''}`
    facts.door = door ? String(door.open) : ''
    facts.lock = door ? `${door.lock} ${+atLock}` : ''
    facts.loose = `${session.loose.size} ${!target ? '' : 'node' in target ? `n${target.node.id}` : target.id}`
    facts.look = `${controls.yaw.toFixed(2)} ${controls.pitch.toFixed(2)}`
    facts.hp = `${me.hp} ${me.food} ${me.water} ${me.bleed}`
    facts.fish = `${cast ? 1 + +cast.bite : 0} ${+castable}`
    facts.lamp = lampOf(me.hands) ? String(+litOf(me.hands)) : ''
    facts.gun = `${me.hands.slot} ${me.hands.belt.flatMap(s => s ? s.load : []).join(' ')} ${fired} ${hit}`
    facts.at = `${me.x.toFixed(2)} ${me.y.toFixed(2)} ${me.z.toFixed(2)} ${eye.y.toFixed(2)}`
  }
  facts.load = view.load
  facts.rtt = session.rtt.toFixed(0)
  facts.people = String(others.length + 1)
  facts.slip = session.worst.toFixed(3)
}

function frame() {
  requestAnimationFrame(frame)
  const now = clock.now()
  if (settings.frames && now - last < 1000 / settings.frames - 3) return      // 画面の書きかえは少しずれるので、3ミリ秒早くてもよい
  const dt = Math.min(.1, (now - last) / 1000)
  last = now
  if (session?.status === 'lost') lost(session)
  const tick = session?.me && session.others.seen(now)
  const wind = tick ? blow(tick) : { force: 3, way: 0 }, time = tick ? hour(tick) : EVENING, air = tick ? sky(tick) : CLEAR
  if (tick) sites.way = wind.way
  setHour(time, air)
  if (session) play(session, now, dt)
  if (!session || !session.me && menu.scene === 'start') { view.scenery(homeX, land.height(homeX, homeZ) + HIGH, homeZ, Math.atan2(homeX, homeZ) + Math.sin(now / 9000) * SWAY); view.over(dress) }
  const high = land.height(homeX, homeZ) + HIGH, out = !session?.me
  nature.update(out ? { x: homeX, y: high, z: homeZ, yaw: Math.atan2(homeX, homeZ), pitch: 0 } : { x: eye.x, y: eye.y, z: eye.z, yaw: controls.yaw, pitch: controls.pitch }, { ...air, force: wind.force, ...time }, dt)
  facts.sound = mixer.state
  facts.link = session?.status ?? 'off'
  stats.frame(now, menu.scene === 'play', () => {
    const [calls, triangles] = view.load.split(' ')
    return [`往復 ${facts.rtt}ms  ${facts.people}人`, `描画 ${calls}回  三角形 ${(Number(triangles) / 1e4).toFixed(1)}万`, `画素 ${canvas.width}×${canvas.height}`, `場所 ${facts.at?.split(' ').slice(0, 3).map(v => Math.round(Number(v))).join(' ')}`]
  })
}
menu.go('start')
const again = before()
if (again === 'alone' || again === 'online') start(again)
frame()
