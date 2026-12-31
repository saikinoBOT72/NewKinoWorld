// 着る物の試験。頭は頭、服は胴と手足を守り、受けると傷み、壊れると守らない。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import table from '#content/armor.json' with { type: 'json' }
import { GUARDS, batter, through } from '#shared/armor.ts'
import { BAG, GRID, ITEMS, make, type Slot } from '#shared/items.ts'
import { WEAPONS } from '#shared/hands.ts'
import type { Link } from '#shared/link.ts'
import { broken } from '#shared/wear.ts'
import { judge } from '#server/judge.ts'
import type { Man } from '#server/men.ts'

const RIFLE = WEAPONS.findIndex(w => w.id === 'gun_semi_rifle'), KINDS = ['cloth', 'wood', 'scrap', 'iron', 'plate', 'steel']
const dressed = (head = '', body = ''): Slot[] => Array(BAG).fill(null).with(GRID, head ? make(head) : null).with(GRID + 1, body ? make(body) : null)
// 続けて撃って、倒れるまでの数
function shots(zone: number, bag: Slot[]) {
  const link = { send() {} } as unknown as Link, me = { id: 2, hp: 100, x: 0, z: 0, bag, bleed: 0, told: true } as unknown as Man, by = { id: 1, hp: 100, x: 1, z: 1 } as unknown as Man
  let n = 0
  for (; me.hp > 0; n++) judge([{ owner: 1, target: 2, weapon: RIFLE, zone, damage: WEAPONS[RIFLE]!.damage * WEAPONS[RIFLE]!.zones[zone]! }], [{ me, link }, { me: by, link }])
  return n
}

test('表の物は全部着られ、着る物は全部表にある。後の組ほど強い', () => {
  assert.deepEqual(table.list.map(a => a.id).sort(), ITEMS.filter(i => i.wear).map(i => i.id).sort())
  for (const part of ['head', 'body']) KINDS.slice(1).forEach((k, n) => assert.ok(GUARDS[make(`${part}_${k}`).item]! > GUARDS[make(`${part}_${KINDS[n]}`).item]!))
})

test('小銃で倒れるまで: 服で4発から6発へ、頭の物で2発から3発へ。鎧で増えるのは2発まで', () => {
  assert.deepEqual([shots(1, dressed()), ...KINDS.map(k => shots(1, dressed('', `body_${k}`)))], [4, 4, 5, 5, 5, 6, 6])
  assert.deepEqual([shots(2, dressed()), ...KINDS.map(k => shots(2, dressed(`head_${k}`)))], [2, 2, 3, 3, 3, 3, 3])
  assert.equal(shots(1, dressed('head_steel')), 4, '頭の物は胴を守らない')
  assert.equal(shots(2, dressed('', 'body_steel')), 2, '服は頭を守らない')
})

test('散弾は1発で1回だけ傷む。当たった所の物だけ傷み、壊れると守らない', () => {
  const bag = dressed('head_wood', 'body_wood'), [head, body] = bag.slice(GRID)
  assert.ok(batter(bag, [1, 1, 0, 1]))
  assert.deepEqual([head!.used, body!.used], [undefined, 1])
  while (!broken(body!)) batter(bag, [0])
  assert.deepEqual([through(bag, 0), through(bag, 1), batter(bag, [1])], [1, 1, false])
  assert.ok(through(bag, 2) < 1)
})
