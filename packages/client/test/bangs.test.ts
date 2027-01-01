// 銃と弓の音: 遠いと割れる音からひびきへ替わり、装填は部品の順に1回ずつ、弾は当たった物とそばの近さで変わる。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import table from '#content/sounds.json' with { type: 'json' }
import { WEAPONS, ticks } from '#shared/hands.ts'
import { ITEMS } from '#shared/items.ts'
import type { Hands, Shot } from '#shared/protocol.ts'
import { Bangs, type Sound } from '../src/bangs.ts'

const [BOW, PIPE, RIFLE] = [0, 1, 2]
function make(ground = 'dirt') {
  const heard: (Sound & { name: string })[] = [], bangs = new Bangs({ play: (name, o) => { heard.push({ name, ...o }) } }, () => ground)
  return { bangs, heard, names: () => heard.splice(0).map(h => h.name) }
}
const shot = (weapon: number, x: number) => ({ weapon, seed: 1, x, y: 1.6, z: 0, yaw: 0, pitch: 0, spread: 0, power: 1 }) as Shot
const hands = (weapon: number, more: Partial<Hands> & { load?: number } = {}) => ({ slot: 1, belt: [{ item: ITEM[weapon], count: 1, load: more.load ?? 0, wear: 0 }], wait: 0, reload: 0, draw: 0, heat: 0, want: 0, held: false, ...more }) as unknown as Hands

const ITEM = WEAPONS.map(w => ITEMS.findIndex(i => i.id === w.id || i.model === w.id))

test('銃声は、近くで割れ、遠いほどひびきだけになる', () => {
  const { bangs, heard, names } = make()
  bangs.fire(shot(RIFLE, 5), 2, false)
  assert.deepEqual(names(), ['rifle', 'casing'])
  bangs.fire(shot(PIPE, 85), 2, false)
  assert.deepEqual(heard.map(h => [h.name, +h.gain!.toFixed(2)]), [['shotgun', .5], ['shotgun_far', .5]])
  names()
  bangs.fire(shot(RIFLE, 250), 2, false)
  assert.deepEqual(names(), ['rifle_far'])
  bangs.fire(shot(BOW, 30), 2, false)
  assert.deepEqual(names(), ['bow_loose'])
  bangs.fire(shot(RIFLE, 0), 1, true)
  assert.ok(heard.every(h => !h.at))
})

test('装填は、部品の順に1回ずつ。途中でやめれば、そこまで', () => {
  for (const [weapon, want] of [[BOW, ['nock']], [PIPE, ['pipe_open', 'shell_in', 'pipe_shut']], [RIFLE, ['mag_out', 'mag_in', 'bolt']]] as const) {
    const { bangs, names } = make(), all = ticks(WEAPONS[weapon]!.reload)
    for (let r = all; r >= 0; r--) { bangs.own(hands(weapon, { reload: r, load: r ? 0 : 1 }), false); if (r === 9) bangs.own(hands(weapon, { reload: 11 }), false) }      // 9 = サーバーの返事で、少し戻る
    assert.deepEqual(names(), want)
    for (let r = all; r > all * .6; r--) bangs.own(hands(weapon, { reload: r }), false)
    bangs.own(hands(weapon), false)
    bangs.own(hands(weapon, { reload: all }), false)
    assert.deepEqual(names(), want.slice(0, weapon === BOW ? 0 : 1))
  }
})

test('弾が無いとカチリと鳴り、弓は引くときに1回しなる', () => {
  const { bangs, names } = make()
  bangs.own(hands(RIFLE), true)
  bangs.own(hands(RIFLE), false)
  bangs.own(hands(RIFLE, { load: 3 }), true)
  assert.deepEqual(names(), ['click'])
  for (const draw of [0, 1, 2, 3, 0, 1]) bangs.own(hands(BOW, { draw, load: 1 }), draw === 1)
  assert.deepEqual(names(), ['bow_draw', 'bow_draw'])
})

test('そばを通る弾は1回。遠い弾と自分の弾は鳴らない', () => {
  const { bangs, heard, names } = make(), fly = (z: number, owner: number, speed: number) => { for (let x = -30; x < 30; x += 6) bangs.pass({ x, y: 0, z }, { x: x + 6, y: 0, z }, owner, speed) }
  fly(2, 2, 380)
  assert.ok(Math.abs(heard[0]!.at!.x) < .01)
  assert.deepEqual(names(), ['zip'])
  fly(2, 2, 200)
  assert.deepEqual(names(), ['swish'])
  fly(9, 2, 380)
  bangs.fire(shot(RIFLE, 0), 1, true)
  names()
  fly(2, 1, 380)
  assert.deepEqual(names(), [])
})

test('当たった物で変わり、散弾は鳴らしすぎない', () => {
  const at = { x: 3, y: 0, z: 0 }, one = (ground: string, weapon: number) => { const m = make(ground); m.bangs.hit(at, 2, weapon, false); return m.names()[0] }
  assert.deepEqual(['grass', 'stone', 'plank', 'plate', 'wade'].map(g => one(g, RIFLE)), ['slug_dirt', 'slug_stone', 'slug_wood', 'slug_metal', 'slug_water'])
  assert.deepEqual([one('plank', BOW), one('dirt', BOW)], ['arrow_hit', 'slug_dirt'])
  const { bangs, names } = make()
  for (let n = 0; n < 10; n++) bangs.hit(at, 2, PIPE, false)
  assert.equal(names().length, 3)
  bangs.hit(at, 2, RIFLE, true)
  assert.deepEqual(names(), ['flesh'])
})

test('使う名前が、どれも音の表にある', () => {
  const source = readFileSync('packages/client/src/bangs.ts', 'utf8'), names = [...source.matchAll(/'((?:slug|mag|pipe|bow|shell)_\w+|rifle|shotgun|bolt|nock)'/g)].map(m => m[1]!)
  assert.ok(names.length > 15)
  for (const n of [...names, 'rifle_far', 'shotgun_far']) assert.ok(n in table.list, n)
})
