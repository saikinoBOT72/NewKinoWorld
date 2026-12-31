// 昼と夜: 1日が60分で回り、光も空もなめらかに変わる。夜は、明かりが無ければほぼ真っ暗。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DAY, NIGHT, hour } from '#shared/day.ts'
import { TICK } from '#shared/protocol.ts'
import { CLEAR, type Sky } from '#shared/sky.ts'
import { CLOUD, EVENING, GLIM, MIST, STARS, TONES, WAY, setHour, skylight, sunlight } from '../src/day.ts'

const sun = sunlight(), sky = skylight(1)
const look = () => [...TONES, ...CLOUD.value, ...GLIM.value, STARS.value, ...sun.color.clone().multiplyScalar(sun.intensity), ...sky.color.clone().multiplyScalar(sky.intensity)]
// 地面に当たる光の、目で見た明るさ (色も入れる)
const seen = ({ r, g, b }: typeof sun.color) => r * .2126 + g * .7152 + b * .0722
const bright = () => sun.intensity * WAY.y * seen(sun.color) + sky.intensity * seen(sky.color)

test('昼45分、夜15分。新しい世界は朝から', () => {
  assert.equal(DAY / TICK / 60, 45)
  assert.equal(NIGHT / TICK / 60, 15)
  assert.deepEqual(hour(0), hour(DAY + NIGHT))
  assert.ok(!hour(0).night && hour(0).way > .05 && hour(0).way < .3)
})

test('1日を通して、色も明るさも急に変わらず、光は地面の下から来ない', () => {
  let was: number[] | null = null, most = 0, night = Infinity, noon = 0, dark = 0
  for (let tick = 0; tick <= DAY + NIGHT; tick += TICK) {
    const h = hour(tick)
    setHour(h)
    const now = look()
    if (was) most = Math.max(most, ...now.map((v, n) => Math.abs(v - was![n]!)))
    was = now
    if (sun.intensity > .01) assert.ok(WAY.y > 0, `${tick}`)
    if (h.night) { night = Math.min(night, bright()); dark = Math.max(dark, bright()) } else noon = Math.max(noon, bright())
  }
  assert.ok(most < .04, `1秒で ${most}`)
  assert.ok(night > 0 && night < noon / 150 && dark < noon / 5, `${night} ${dark} ${noon}`)
})

test('始めの画面は夕方', () => {
  setHour(EVENING)
  assert.ok(WAY.x < 0 && WAY.y > .4 && sun.intensity > 4)
})

test('雨と砂ぼこりは、近くまでかすませ、日の光を弱める。晴れに戻れば、元の色', () => {
  const noon = { night: false, way: .5 }, at = (sky: Sky) => { setHour(noon, sky); return { far: 1 / MIST.value, bright: bright(), colors: look() } }
  const clear = at(CLEAR), rain = at({ rain: 1, dust: 0, wet: 1 }), dust = at({ rain: 0, dust: 1, wet: 0 }), [r, , b] = TONES
  assert.deepEqual([clear.far, rain.far, dust.far].map(Math.round), [75, 50, 26])
  assert.ok(rain.bright < clear.bright * .6 && rain.bright > clear.bright * .15 && dust.bright < clear.bright * .7, `${clear.bright} ${rain.bright} ${dust.bright}`)
  assert.ok(r! > b! * 1.4, '黄土色')
  assert.deepEqual(at(CLEAR).colors, clear.colors)
})
