// 研究台の検査。箱の材料で作業台と研究台を作って置き、開いて水道管散弾銃を調べると、作る板で研究台の赤が消える。
import { readFileSync } from 'node:fs'
import { PC, PHONE, bad, clash, crate, drawn, facts, only, open, press } from './base.mjs'

const read = name => JSON.parse(readFileSync(`content/${name}.json`, 'utf8')).list, items = read('items'), recipes = read('recipes'), stations = read('stations')
const item = id => items.findIndex(i => i.id === id), nth = id => { const { kind } = recipes.find(r => r.item === id); return recipes.filter(r => r.kind === kind).findIndex(r => r.item === id) }
const GUN = 'gun_pipe_shotgun', RECIPE = recipes.findIndex(r => r.item === GUN)

export async function study() {
  const SIZES = [['PC', { ...PC, viewport: { width: 1366, height: 650 } }], ['iPhone', PHONE], ['小さいiPhone', { ...PHONE, viewport: { width: 667, height: 375 } }]]
  await Promise.all(SIZES.filter(only).map(async ([name, device]) => {
    const page = await open(`研究台 ${name}`, device, 'alone', '?lag=100,2'), touch = name !== 'PC', cdp = await page.context().newCDPSession(page)
    const until = (what, run, arg, timeout = 5000) => page.waitForFunction(run, arg, { timeout }).catch(async () => { const f = await facts(page); bad.push(`研究台 ${name}: ${what} ${f.plan}、${f.sites}、${f.works}、${f.known}、${f.box}、${f.bag}`); throw new Error(`研究台 ${name}: 続けられない`) })
    const key = async (q, code) => { if (touch) await page.tap(q); else await page.keyboard.press(code) }, shot = n => process.env.SHOT && page.screenshot({ path: `${process.env.SHOT}/${n}-${name}.png` })
    const scene = (what, want) => until(what, w => document.body.dataset.scene === w, want), shut = async () => { await key('#shut', 'KeyE'); await scene('閉じない', 'play'); await page.waitForTimeout(500) }
    const desk = () => page.evaluate(() => { const e = document.querySelector('#craft .bench'); return e.offsetWidth ? +e.classList.contains('no') : -1 })
    const { turn, finger, tip } = await crate(name, page, touch, cdp, device, until)
    for (const [slot, id] of [[30, 'wood'], [32, 'iron'], [36, 'scrap']]) { await press(page, `[data-slot="${slot}"]`); await press(page, '#bag .hand'); await until(`${id}が出ない`, n => !document.documentElement.dataset.bag.split(' ')[n], slot) }
    await shut()
    for (const [id, slot] of [['prop_workbench', 4], ['prop_research_table', 4]]) {
      const kind = stations.findIndex(s => s.id === id)
      await key('#open', 'Tab'); await scene('持ち物が開かない', 'bag')
      await press(page, '#craft [data-kind=site]'); await press(page, `#craft .grid .cell >> nth=${nth(id)}`)
      await until(`${id}を選べない`, () => !document.querySelector('#craft .go').disabled); await press(page, '#craft .go')
      await until(`${id}ができない`, ([n, v]) => document.documentElement.dataset.bag.split(' ')[n] === v, [slot, `${item(id)}:1`], 90000)
      await shut()
      if (!touch) await page.waitForFunction(() => document.pointerLockElement)
      await key(`[data-slot="${slot}"]`, `Digit${slot + 1}`); await until('見本が出ない', () => document.documentElement.dataset.plan)
      if (touch) { await finger('touchStart', Object.assign(tip, { x: device.viewport.width * .56, y: 150 })); await finger('touchMove', { x: tip.x += 30, y: tip.y }); await drawn(page) }
      for (let n = 0; n < 20 && (n < 3 || (await facts(page)).plan[0] !== '1'); n++) { await turn(40, 0); await page.waitForTimeout(200) }
      if (touch) await finger('touchEnd')
      if (touch) await page.tap('#pad .fire'); else { await page.mouse.down(); await page.mouse.up() }
      await until(`${id}が置けない`, k => document.documentElement.dataset.sites.split(' ').includes(`${k}:0`), kind)
      await page.waitForTimeout(500)
    }
    await shot('study-placed')
    await key('#open', 'Tab'); await scene('持ち物が開かない', 'bag')
    await press(page, '#craft [data-kind=gun]'); await press(page, `#craft .grid .cell >> nth=${nth(GUN)}`); await page.waitForTimeout(200)
    if (await desk() !== 1 || await page.locator('#craft .go').isEnabled()) bad.push(`研究台 ${name}: 覚える前なのに、赤くない`)
    await shut()
    await until('開ける印が出ない', () => Number(document.documentElement.dataset.box.split(' ')[1]) > 255); await key('#pad .use', 'KeyE')
    await until('研究台が開かない', () => document.body.dataset.scene === 'bag' && 'study' in document.body.dataset); await page.waitForTimeout(300)
    for (const c of await clash(page)) bad.push(`研究台 ${name}: ${c}`)
    await shot('study')
    const shown = () => page.evaluate(() => [...document.querySelectorAll('#craft .grid img')].filter(e => e.offsetWidth).length), before = await shown()
    await press(page, '#craft .go'); await until('調べ始めない', r => document.documentElement.dataset.works === `${r}:1`, RECIPE)
    await until('覚えない', r => document.documentElement.dataset.known === `${r}`, RECIPE, 40000)
    if (before !== recipes.filter(r => r.learn).length || await shown() !== before - 1) bad.push(`研究台 ${name}: 並ぶ数 ${before} → ${await shown()}`)
    await shut(); await key('#open', 'Tab'); await scene('持ち物が開かない', 'bag')
    await press(page, '#craft [data-kind=gun]'); await press(page, `#craft .grid .cell >> nth=${nth(GUN)}`); await page.waitForTimeout(200)
    if (await desk() !== 0 || !await page.locator('#craft .go').isEnabled()) bad.push(`研究台 ${name}: 覚えたのに、作れない`)
    console.log(`研究台 ${name}: 覚えた ${(await facts(page)).known}、施設 ${(await facts(page)).sites}`)
    await page.context().close()
  }))
}
