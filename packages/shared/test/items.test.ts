// 物の表と、マスの動かし方の試験。物は増えも減りもしない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import info from '#assets/models.json' with { type: 'json' }
import { WEAPONS } from '#shared/hands.ts'
import { ALL, BELT, HOLD, ITEMS, WEAPON_OF, across, fits, halfTo, make, newSlots, pull, put, shift, type Slot } from '#shared/items.ts'
import { seeded } from './fake.ts'

const row = (...s: Slot[]) => [...s, ...Array<Slot>(ALL - s.length).fill(null)]
const counts = (slots: Slot[], n: number) => slots.slice(0, n).map(s => s?.count ?? 0)

test('物の表: 名前は重ならず、武器は全部入っていて、通信に収まる', () => {
  assert.equal(new Set(ITEMS.map(i => i.id)).size, ITEMS.length)
  assert.ok(ITEMS.length < 240 && ITEMS.every(i => i.stack >= 1 && i.stack <= 65535))
  for (const i of ITEMS) if (i.id !== 'fat' && !i.wear) assert.ok((i.model ?? i.id) in info.models, `${i.id} のモデルが無い`)      // 脂はまだモデルが無い。着る物は person.glb の中
  WEAPONS.forEach((w, n) => assert.equal(ITEMS[WEAPON_OF.indexOf(n)]?.id, w.id))
  assert.deepEqual(newSlots().slice(0, 4).map(s => s && ITEMS[s.item]!.id), ['gun_hunting_bow', 'gun_pipe_shotgun', 'gun_semi_rifle', 'tool_rock'])
})

test('置く、足す、分ける、入れかえる', () => {
  const s = row(make('wood', 900), make('wood', 300), make('stone', 5), make('gun_semi_rifle'), make('gun_semi_rifle'))
  assert.ok(shift(s, 1, 0, 300)); assert.deepEqual(counts(s, 2), [1000, 200], 'あふれた分は残る')
  assert.ok(!shift(s, 1, 0, 200), 'いっぱい')
  assert.ok(shift(s, 0, 9, 400)); assert.deepEqual([s[0]!.count, s[9]!.count], [600, 400])
  assert.ok(!shift(s, 0, 2, 100), '一部だけでは入れかえない')
  assert.ok(shift(s, 0, 2, 999)); assert.deepEqual(counts(s, 3), [5, 200, 600])
  s[3]!.load = 3
  assert.ok(shift(s, 3, 4, 1)); assert.deepEqual([s[3]!.load, s[4]!.load], [16, 3], '銃は重ならず、弾ごと入れかわる')
  for (const [from, to, count] of [[5, 6, 1], [0, 0, 1], [0, ALL, 1], [99, 0, 1], [0, 6, 0]]) assert.ok(!shift(s, from!, to!, count!), `${from} ${to} ${count}`)
})

test('手元へ、分けるの行き先', () => {
  const s = row(make('gun_semi_rifle'), make('wood', 10))
  assert.equal(across(s, 0), BELT)
  s[8] = make('wood', 990)
  assert.equal(across(s, 1), 8, '同じ物に足す')
  assert.equal(across(s, 8), 1)
  assert.deepEqual([across(s, 5), across(s, -1), halfTo(s, 0), halfTo(s, -1), halfTo(s, 1)], [-1, -1, -1, -1, BELT])
  assert.equal(halfTo(s.map(x => x ?? make('stone')), 1), -1)
})

test('でたらめに5千回動かしても、増えも減りもしない', () => {
  const s = row(make('wood', 900), make('wood', 700), make('stone', 40), make('fuel', 500), make('gun_semi_rifle'), make('gun_hunting_bow')), random = seeded(3)
  const sum = () => ITEMS.map((_, item) => s.reduce((n, x) => n + (x?.item === item ? x.count : 0), 0)), before = sum()
  for (let n = 0; n < 5000; n++) shift(s, Math.floor(random() * 34), Math.floor(random() * 34), Math.floor(random() * 1200))
  assert.deepEqual(sum(), before)
  assert.ok(s.length === ALL && s.every(x => !x || x.count >= 1 && x.count <= ITEMS[x.item]!.stack))
})

test('拾う: 同じ物に足し、武器は手元、ほかはかばんから入り、あふれた分は残る', () => {
  const s = row(make('gun_semi_rifle'), make('wood', 990))
  assert.equal(put(s, { ...make('gun_semi_rifle'), load: 3 }), 0); assert.equal(s[2]!.load, 3)
  assert.equal(put(s, make('wood', 30)), 0); assert.deepEqual([s[1]!.count, s[BELT]!.count], [1000, 20])
  const full = s.map(x => x ?? make('stone', 1000))
  assert.ok(fits(full, make('wood').item) && !fits(full, make('stone').item) && !fits(full, make('gun_semi_rifle').item))
  assert.equal(put(full, make('wood', 1000)), 20)
  assert.deepEqual([pull(full, 1, 300)?.count, full[1]!.count, pull(full, 1, 5000)?.count, full[1], pull(full, 1, 1), pull(full, 99, 1), pull(full, 0, 0)], [300, 700, 700, null, null, null, null])
})

test('着るマス: 着る物だけが、合う方に入る。拾った物は入らない', () => {
  const hat = make('cloth'), coat = make('leather'), wood = make('wood', 5)
  ITEMS[hat.item]!.wear = 'head'; ITEMS[coat.item]!.wear = 'body'
  try {
    const s = row(hat, coat, wood)
    assert.ok(!shift(s, 2, HOLD, 5) && !shift(s, 0, HOLD + 1, 1) && !shift(s, 1, HOLD, 1), 'ちがう物は入らない')
    assert.deepEqual([across(s, 0), across(s, 1)], [HOLD, HOLD + 1])
    assert.ok(shift(s, 0, HOLD, 1) && shift(s, 1, HOLD + 1, 1)); assert.deepEqual([s[HOLD]?.item, s[HOLD + 1]?.item], [hat.item, coat.item])
    assert.ok(!shift(s, HOLD, 2, 1), '着られない物とは入れかわらない')
    assert.equal(across(s, HOLD), BELT)
    const full = row(...Array.from({ length: HOLD }, () => make('stone', 1000)))
    assert.ok(!fits(full, wood.item)); assert.equal(put(full, wood), 5)
  } finally { delete ITEMS[hat.item]!.wear; delete ITEMS[coat.item]!.wear }
})
