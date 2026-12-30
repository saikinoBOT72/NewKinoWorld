// 車庫の扉の検査。作業台のそばで作り、土台を4枚まとめて置いて、その縁に立て、巻き上げて、閉める。
import { bad, drawn, facts } from './base.mjs'
import { item, nth, stand } from './site.mjs'

export const gate = () => stand('車庫の扉', ['prop_workbench'], async ({ name, page, until, key, shot, scene, shut, touch, turn, finger, tip, device }) => {
  const tap = q => touch ? page.tap(q) : page.click(q), kind = '#craft [data-kind='
  const pan = async (x, y, times, done) => {
    if (touch) { await finger('touchStart', Object.assign(tip, { x: device.viewport.width * .56, y: 150 })); await finger('touchMove', { x: tip.x += 30, y: tip.y }); await drawn(page) }
    for (let n = 0; n < times && !done(await facts(page)); n++) { await turn(x, y); await page.waitForTimeout(200) }
    if (touch) await finger('touchEnd')
  }
  const fire = async () => { if (touch) await page.tap('#pad .fire'); else { await page.mouse.down(); await page.mouse.up() } }
  await key('#open', 'Tab'); await scene('持ち物が開かない', 'bag')
  for (const [id, group, slot] of [['tool_framing_hammer', 'tool', 4], ['building_steel_shutter', 'site', 5]]) {
    await tap(`${kind}${group}]`); await tap(`#craft .grid .cell >> nth=${nth(id)}`)
    await until(`${id}を選べない`, () => !document.querySelector('#craft .go').disabled); await tap('#craft .go')
    await until(`${id}ができない`, ([n, v]) => document.documentElement.dataset.bag.split(' ')[n] === v, [slot, `${item(id)}:1`], 90000)
  }
  await shut()
  if (!touch) await page.waitForFunction(() => document.pointerLockElement)
  await key('[data-slot="4"]', 'Digit5'); await until('土台の見本が出ない', () => document.documentElement.dataset.plan)
  await key('#pad .wide', 'KeyF')
  await pan(40, 0, 30, f => f.plan[0] === '1' && f.plan.split(' ')[2] === '4'); await fire()
  await until('土台が置けない', () => document.documentElement.dataset.built.startsWith('4 '))
  await key('[data-slot="5"]', 'Digit6'); await page.waitForTimeout(400)
  await pan(0, touch ? -12 : -6, 12, f => f.plan[0] === '1'); await shot('gate-plan'); await fire()
  await until('扉が置けない', () => document.documentElement.dataset.built.startsWith('5 '))
  await key('[data-slot="0"]', 'Digit1')
  await pan(0, touch ? -12 : -6, 14, f => f.door === '0'); await until('扉が見えない', () => document.documentElement.dataset.door === '0'); await shot('gate-shut')
  await key('#pad .use', 'KeyE'); await until('巻き上がらない', () => document.documentElement.dataset.door !== '0'); await page.waitForTimeout(350); await shot('gate-half')
  await page.waitForTimeout(1500); await shot('gate-open')
  // 開いた口の上の枠を見れば、閉まる
  await pan(0, touch ? -15 : -8, 20, f => f.door === '1'); await until('枠が見えない', () => document.documentElement.dataset.door === '1')
  await key('#pad .use', 'KeyE'); await until('閉まらない', () => document.documentElement.dataset.door !== '1')
  if ((await facts(page)).built.split(' ')[0] !== '5') bad.push(`車庫の扉 ${name}: 数が合わない`)
  console.log(`車庫の扉 ${name}: ${(await facts(page)).built}、描画 ${(await facts(page)).load}`)
})
