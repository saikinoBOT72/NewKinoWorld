// 傷みと修理台の試験。使うと減って、壊れると使えず、直すと戻るが、上限が下がる。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newFire } from '#server/burn.ts'
import { crush } from '#server/crush.ts'
import { packSlots, takeSlots } from '#server/keep.ts'
import { RECIPES } from '#shared/craft.ts'
import { ITEMS, STATION_OF, have, make, put, type Slot } from '#shared/items.ts'
import { BUTTON, TICK } from '#shared/protocol.ts'
import { KINDS, spotFor } from '#shared/station.ts'
import { LASTS, broken, leftOf, mended, mendingOf, topOf, wear } from '#shared/wear.ts'
import { start, yard } from './yard.ts'

const no = (id: string) => ITEMS.findIndex(i => i.id === id), AXE = 'tool_stone_axe', LAST = LASTS[no(AXE)]!, old = (id: string, used: number, lost?: number) => ({ ...make(id), used, ...lost && { lost } })

test('傷む物は、どれも作り方があり、1つずつしか重ならない。石とハンマーは傷まない', () => {
  LASTS.forEach((last, n) => { if (last && !ITEMS[n]!.keep) assert.ok(last < 65536 && ITEMS[n]!.stack === 1 && RECIPES.some(r => r.item === n), ITEMS[n]!.id) })
  assert.deepEqual(['tool_rock', 'tool_framing_hammer', 'wood'].map(id => LASTS[no(id)]), [0, 0, 0])
})

test('直す材料は傷みに合わせて増え、直すたびに上限が2割ずつ下がる。新しい物は直せない', () => {
  assert.equal(mendingOf(make(AXE)), undefined)
  assert.deepEqual(mendingOf(old(AXE, LAST))!.needs.map(n => n.count), [25, 13])
  assert.ok(mendingOf(old(AXE, 1))!.needs.every(n => n.count === 1))
  let s = old(AXE, 0) as ReturnType<typeof mended>
  for (const top of [.8, .64]) {
    while (!broken(s)) wear(s)
    s = mended(s)
    assert.ok(Math.abs(topOf(s) - top) < .01 && leftOf(s) === topOf(s) && !mendingOf(s), `${topOf(s)}`)
  }
})

test('傷みは、重ねる、保存、通信、落とす、で消えない。解体機では残りの分だけ戻る', () => {
  const s = old(AXE, 30, 15), slots: Slot[] = Array(30).fill(null)
  put(slots, s)
  assert.deepEqual([slots[0], takeSlots(JSON.parse(JSON.stringify(packSlots([s]))), 1)[0]], [s, s])
  assert.deepEqual(takeSlots([[AXE, 1, 0]], 1)[0], make(AXE), '前の保存は新しい物')
  const { world, all, wait } = start(1, 0, [AXE]), man = world.people[0]!
  Object.assign(man.hands.belt[0]!, { used: 30, lost: 15 }); wait()
  assert.deepEqual(all[0]!.slots[0], s, '手元')
  all[0]!.move(0, 10, 1); wait()
  assert.deepEqual(all[0]!.slots[10], s, 'かばん')
  all[0]!.drop(10, 1); wait(); all[0]!.take([...all[0]!.loose.keys()][0]!); wait()
  assert.deepEqual(all[0]!.slots[0], s, '拾う')
  const box: Slot[] = [old(AXE, LAST / 2), ...Array(11).fill(null)], f = newFire()
  while (crush(f, box, KINDS.find(k => k.crush)!.crush!).lit);
  assert.deepEqual([box[0], have(box, no('wood')), have(box, no('stone'))], [null, 25, 12])
})

test('撃つと傷み、先読みと合う。壊れると撃てず、弾も込めない', () => {
  const { world, all, wait } = start(1, 0, ['gun_semi_rifle']), man = world.people[0]!, gun = () => man.hands.belt[0]!, last = LASTS[no('gun_semi_rifle')]!
  man.bag[0] = make('rifle_ammo', 50); man.told = false
  gun().used = last - 3; wait(30)
  wait(60, { buttons: BUTTON.fire })
  assert.deepEqual([gun().used, gun().load, broken(gun()), all[0]!.slots[0]!.used], [last, 13, true, last])
  wait(TICK * 4, { buttons: BUTTON.reload })
  assert.deepEqual([gun().load, have(man.bag, no('rifle_ammo'))], [13, 50])
})

test('修理台のそばで、材料を払って直す。遠い、足りない、傷んでいない、でたらめは断る', () => {
  const { world, all, wait } = start(1, 0, ['prop_repair_bench', AXE]), s = all[0]!, man = world.people[0]!
  const bring = (stone: number) => { man.bag[0] = make('wood', 100); man.bag[1] = make('stone', stone); man.told = false; wait() }
  s.build(0, spotFor(STATION_OF[no('prop_repair_bench')]!, s.me!, 0, yard().place)); wait()
  assert.equal(world.builds.length, 1)
  bring(12); man.hands.belt[1]!.used = LAST; s.mend(1); wait()
  assert.equal(man.hands.belt[1]!.used, LAST, '足りない')
  bring(100); man.x += 20; wait(); s.mend(1); wait()
  assert.equal(man.hands.belt[1]!.used, LAST, '遠い')
  man.x -= 20; wait(); s.mend(0); s.mend(6); s.mend(200); s.mend(1); s.mend(1); wait()
  assert.deepEqual([s.slots[1], have(man.bag, no('wood')), have(man.bag, no('stone'))], [{ ...make(AXE), lost: LAST / 5 }, 75, 87])
})

test('傷んだ物を調べてやめても、新しくならない', () => {
  const { world, all, wait } = start(1, 0, ['prop_research_table', 'gun_pipe_shotgun']), s = all[0]!, man = world.people[0]!
  s.build(0, spotFor(STATION_OF[no('prop_research_table')]!, s.me!, 0, yard().place)); wait()
  man.bag[0] = make('scrap', 100); Object.assign(man.hands.belt[1]!, { used: 7, lost: 3 }); man.told = false; wait()
  s.learn(RECIPES.findIndex(r => r.item === no('gun_pipe_shotgun'))); wait()
  assert.equal(s.works.length, 1)
  const kept = JSON.parse(JSON.stringify(man.works.save()))
  man.works.load(kept); wait()
  s.stop(s.works[0]!.id); wait()
  assert.deepEqual(s.slots.find(x => x?.item === no('gun_pipe_shotgun')), { ...make('gun_pipe_shotgun'), load: 0, used: 7, lost: 3 })
})

test('道具は、当たった分だけ傷み、空振りでは傷まない。壊れると振れない', () => {
  const { world, all, wait } = start(1, 0, ['prop_storage_small', AXE]), s = all[0]!, axe = () => world.people[0]!.hands.belt[1]!
  s.build(0, spotFor(STATION_OF[no('prop_storage_small')]!, s.me!, 0, yard().place)); wait()
  const swing = (n: number, pitch: number) => wait(n * TICK, { buttons: BUTTON.fire, slot: 2, pitch })
  swing(3, 1.2)
  assert.equal(axe().used, undefined, '空振り')
  swing(3, -.7)
  assert.ok(axe().used! >= 2 && axe().used! <= 3)
  axe().used = LAST - 1; swing(4, -.7)
  assert.deepEqual([axe().used, s.slots[1]!.used, s.me!.hands.draw], [LAST, LAST, 0])
})
