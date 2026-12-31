// 施設を使う検査の土台。箱の材料を取り、施設を作って置いてから、続きを試す。3つの大きさで動かす。
import { readFileSync } from 'node:fs'
import { PC, PHONE, bad, crate, drawn, facts, only, open, press } from './base.mjs'

const read = name => JSON.parse(readFileSync(`content/${name}.json`, 'utf8')).list
export const items = read('items'), recipes = read('recipes'), stations = read('stations')
export const item = id => items.findIndex(i => i.id === id)
export const nth = id => { const { kind } = recipes.find(r => r.item === id); return recipes.filter(r => r.kind === kind).findIndex(r => r.item === id) }      // 作る板の、何番目のマスか
const SIZES = [['PC', { ...PC, viewport: { width: 1366, height: 650 } }], ['iPhone', PHONE], ['小さいiPhone', { ...PHONE, viewport: { width: 667, height: 375 } }]]

// ids = 作って置く施設。最後の物の前に立って、then を呼ぶ
export const stand = (title, ids, then) => Promise.all(SIZES.filter(only).map(async ([name, device]) => {
  const page = await open(`${title} ${name}`, device, 'alone', '?lag=100,2'), touch = name !== 'PC', cdp = await page.context().newCDPSession(page)
  const until = (what, run, arg, timeout = 5000) => page.waitForFunction(run, arg, { timeout }).catch(async () => { const f = await facts(page); bad.push(`${title} ${name}: ${what} ${f.plan}、${f.sites}、${f.works}、${f.known}、${f.box}、${f.bag}`); throw new Error(`${title} ${name}: 続けられない`) })
  const key = async (q, code) => { if (touch) await page.tap(q); else await page.keyboard.press(code) }, shot = n => process.env.SHOT && page.screenshot({ path: `${process.env.SHOT}/${n}-${name}.png` })
  const scene = (what, want) => until(what, w => document.body.dataset.scene === w, want), shut = async () => { await key('#shut', 'KeyE'); await scene('閉じない', 'play'); await page.waitForTimeout(500) }
  const { turn, finger, tip } = await crate(name, page, touch, cdp, device, until)
  for (const [slot, id] of [[32, 'wood'], [34, 'iron'], [37, 'cloth'], [38, 'scrap']]) { await press(page, `[data-slot="${slot}"]`); await press(page, '#bag .hand'); await until(`${id}が出ない`, n => !document.documentElement.dataset.bag.split(' ')[n], slot) }
  await shut()
  const slot = 4      // 手元の空き
  for (const id of ids) {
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
  await then({ name, page, until, key, shot, scene, shut, touch, turn, finger, tip, device })
  await page.context().close()
}))
