// 寝袋の検査。箱の布で寝袋を作って置き、保存を書き換えて倒れる。地図が出て、寝袋の上で起きる。もう1回倒れると、寝袋は秒を出して選べず、浜で起きる。
import { PC, PHONE, at, bad, clash, crate, drawn, facts, only, open, press } from './base.mjs'

// 保存してある世界を書き換える。hp を2にして血を出し、x z へ動かす。more = 寝袋を増やす
const hurt = (page, x, z, more) => page.evaluate(([x, z, more]) => new Promise((done, fail) => {
  const ask = indexedDB.open('world', 1)
  ask.onsuccess = () => {
    const t = ask.result.transaction('rows', 'readwrite'), rows = t.objectStore('rows'), man = rows.get('man 0'), builds = rows.get('builds')
    builds.onsuccess = () => {
      const m = JSON.parse(man.result), b = JSON.parse(builds.result), one = b.find(o => o.kind === 'prop_sleeping_bag')
      rows.put(JSON.stringify({ ...m, hp: 2, bleed: 9, x, z }), 'man 0')
      if (more) rows.put(JSON.stringify([...b, ...[[8, 0], [0, 12], [-600, 260]].map(([i, j], n) => ({ ...one, id: one.id + 50 + n, i: one.i + i, j: one.j + j }))]), 'builds')
    }
    t.oncomplete = () => { ask.result.close(); done() }
    t.onabort = fail
  }
}), [x, z, more])

export async function bed() {
  const SIZES = [['PC', { ...PC, viewport: { width: 1366, height: 650 } }], ['iPhone', PHONE], ['小さいiPhone', { ...PHONE, viewport: { width: 667, height: 375 } }]]
  await Promise.all(SIZES.filter(only).map(async ([name, device]) => {
    const page = await open(`寝袋 ${name}`, device, 'alone', '?lag=100,2'), touch = name !== 'PC', cdp = await page.context().newCDPSession(page)
    const until = (what, run, arg, timeout = 8000) => page.waitForFunction(run, arg, { timeout }).catch(async () => { const f = await facts(page); bad.push(`寝袋 ${name}: ${what} ${f.plan}、${f.sites}、${f.beds}、${f.hp}、${f.at}、${f.bag}`); throw new Error(`寝袋 ${name}: 続けられない`) })
    const key = async (q, code) => { if (touch) await page.tap(q); else await page.keyboard.press(code) }, shot = n => process.env.SHOT && page.screenshot({ path: `${process.env.SHOT}/${n}-${name}.png` })
    const scene = (what, want) => until(what, w => document.body.dataset.scene === w, want)
    const { turn, finger, tip } = await crate(name, page, touch, cdp, device, until)
    await press(page, '[data-slot="35"]'); await press(page, '#bag .hand')
    await until('布が出ない', () => document.documentElement.dataset.bag.split(' ').slice(0, 30).includes('7:200'))
    await key('#shut', 'KeyE'); await scene('閉じない', 'play'); await page.waitForTimeout(500)
    await key('#open', 'Tab'); await scene('持ち物が開かない', 'bag')
    await press(page, '#craft [data-kind=site]'); await press(page, '#craft .grid .cell >> nth=7'); await page.waitForTimeout(200)
    for (const c of await clash(page)) bad.push(`寝袋 ${name}: ${c}`)
    await press(page, '#craft .go')
    await until('できない', () => /^38:1$/.test(document.documentElement.dataset.bag.split(' ')[4]), null, 20000)
    await key('#shut', 'Tab'); await scene('閉じない', 'play')
    if (!touch) await page.waitForFunction(() => document.pointerLockElement)
    await key('[data-slot="4"]', 'Digit5'); await until('見本が出ない', () => document.documentElement.dataset.plan)
    if (touch) { await finger('touchStart', Object.assign(tip, { x: device.viewport.width * .56, y: 150 })); await finger('touchMove', { x: tip.x += 30, y: tip.y }); await drawn(page) }
    for (let n = 0; n < 20 && (await facts(page)).plan[0] !== '1'; n++) { await turn(-40, 0); await page.waitForTimeout(200) }
    if (touch) await finger('touchEnd')
    await shot('bed-plan')
    if (touch) await page.tap('#pad .fire'); else { await page.mouse.down(); await page.mouse.up() }
    await until('置けない', () => /^\d+:0$/.test(document.documentElement.dataset.beds))
    await page.waitForTimeout(400); await shot('bed')
    const { x, z } = await at(page)
    // やめて、保存を書き換えて、入り直す
    const again = async (dx, dz, more) => {
      if (touch) await page.tap('#gear'); else { await page.waitForTimeout(500); await page.keyboard.press('Escape'); await page.evaluate(() => document.exitPointerLock()) }
      await scene('設定が開かない', 'settings'); await press(page, '#settings .leave'); await scene('やめられない', 'start')
      await page.waitForTimeout(1500); await hurt(page, x + dx, z + dz, more)
      await press(page, '#start .alone'); await scene('地図が出ない', 'map', 20000); await page.waitForTimeout(400)
      for (const c of await clash(page)) bad.push(`寝袋 ${name}: 地図 ${c}`)
    }
    const marks = () => page.evaluate(() => [...document.querySelectorAll('#chart .marks button')].map(b => `${b.getAttribute('aria-label')}${b.textContent && ' 待つ'}${b.getAttribute('aria-pressed') === 'true' ? ' 選ぶ' : ''}`).join())
    await again(-60, 90, false)
    const one = await marks(); await shot('map')
    if (one !== '浜,寝袋 選ぶ') bad.push(`寝袋 ${name}: 印 ${one}`)
    if (touch) await page.tap('#chart .rise'); else await page.keyboard.press('Enter')
    await scene('起きない', 'play'); await page.waitForTimeout(600); await shot('risen')
    const a = await at(page)
    if (Math.hypot(a.x - x, a.z - z) > 4) bad.push(`寝袋 ${name}: 寝袋で起きない ${x} ${z} → ${a.x} ${a.z}`)
    await again(-200, 150, true)
    const two = await marks(); await shot('map2')
    if (two !== '浜,寝袋 待つ,寝袋 待つ,寝袋 待つ,寝袋 選ぶ') bad.push(`寝袋 ${name}: 印 ${two}`)
    await press(page, '#chart .marks button >> nth=0'); await press(page, '#chart .rise')
    await scene('浜で起きない', 'play')
    await until('体力が戻らない', () => document.documentElement.dataset.hp.startsWith('100 '))
    console.log(`寝袋 ${name}: ${one} → ${two}、${(await facts(page)).beds}`)
    await page.context().close()
  }))
}
