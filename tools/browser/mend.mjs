// 修理台の検査。水道管散弾銃を1発撃つと傷みの線が出て、修理台を開いて直すと、上限が下がって残りが戻る。
import { bad, clash, facts, press } from './base.mjs'
import { stand } from './site.mjs'

export const mend = () => stand('修理台', ['prop_workbench', 'prop_repair_bench'], async ({ name, page, until, key, shot, scene, shut }) => {
  await shot('mend-placed')
  await key('[data-slot="1"]', 'Digit2'); await page.waitForTimeout(900)
  if (name === 'PC') { await page.mouse.down(); await page.mouse.up() } else await page.tap('#pad .fire')
  await until('傷まない', () => document.documentElement.dataset.worn === '1:1:0', null, 15000)
  await until('開ける印が出ない', () => Number(document.documentElement.dataset.box.split(' ')[1]) > 255); await key('#pad .use', 'KeyE')
  await scene('修理台が開かない', 'bag'); await until('直す板でない', () => document.body.dataset.way === 'mend'); await page.waitForTimeout(300)
  for (const c of await clash(page)) bad.push(`修理台 ${name}: ${c}`)
  const shown = () => page.evaluate(() => [...document.querySelectorAll('#craft .grid img')].filter(e => e.offsetWidth).length + ' ' + [...document.querySelectorAll('.cell u')].filter(e => e.offsetWidth).length), before = await shown()
  await shot('mend')
  await press(page, '#craft .go'); await until('直らない', () => document.documentElement.dataset.worn === '1:0:1'); await page.waitForTimeout(200)
  if (before !== '1 2' || await shown() !== '0 1') bad.push(`修理台 ${name}: 並ぶ数と線 ${before} → ${await shown()}`)
  await shut()
  console.log(`修理台 ${name}: 傷み ${(await facts(page)).worn}`)
})
