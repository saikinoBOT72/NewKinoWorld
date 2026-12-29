// 昼と夜: 1日が60分で回り、光も空もなめらかに変わる。夜は、明かりが無ければほぼ真っ暗。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DAY, NIGHT, hour } from '#shared/day.ts'
import { TICK } from '#shared/protocol.ts'
import { CLOUD, EVENING, GLIM, STARS, TONES, WAY, setHour, skylight, sunlight } from '../src/day.ts'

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
