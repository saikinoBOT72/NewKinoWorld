// 天気: 刻みだけで決まり、なめらかに移り、雨も砂ぼこりも、ほどよい割合で来る。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TICK } from '#shared/protocol.ts'
import { CLEAR, TURN, sky } from '#shared/sky.ts'

test('新しい世界の始めは晴れ。10日で、雨は時間の5〜20%、砂ぼこりは2〜10%。急に変わらない', () => {
  const STEP = 5 * TICK, END = TURN * 3 * 24 * 10, sum = { rain: 0, dust: 0 }
  let was = CLEAR, most = 0, n = 0
  for (let tick = 0; tick < END; tick += STEP, n++) {
    const now = sky(tick)
    if (tick < TURN) assert.deepEqual(now, CLEAR)
    assert.ok(!(now.rain && now.dust) && now.wet >= now.rain && Object.values(now).every(v => v >= 0 && v <= 1), `${tick}`)
    most = Math.max(most, ...(['rain', 'dust', 'wet'] as const).map(k => Math.abs(now[k] - was[k])))
    sum.rain += now.rain; sum.dust += now.dust
    was = now
  }
  assert.ok(most < .15, `5秒で ${most}`)
  assert.ok(sum.rain / n > .05 && sum.rain / n < .2 && sum.dust / n > .02 && sum.dust / n < .1, `${sum.rain / n} ${sum.dust / n}`)
})
