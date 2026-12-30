// 研究台の検査。箱の材料で作業台と研究台を作って置き、開いて水道管散弾銃を調べると、作る板で研究台の赤が消える。
import { bad, clash, facts, press } from './base.mjs'
import { nth, recipes, stand } from './site.mjs'

const GUN = 'gun_pipe_shotgun', RECIPE = recipes.findIndex(r => r.item === GUN)

export const study = () => stand('研究台', ['prop_workbench', 'prop_research_table'], async ({ name, page, until, key, shot, scene, shut }) => {
  const desk = () => page.evaluate(() => { const e = document.querySelector('#craft .bench'); return e.offsetWidth ? +e.classList.contains('no') : -1 })
  await shot('study-placed')
  await key('#open', 'Tab'); await scene('持ち物が開かない', 'bag')
  await press(page, '#craft [data-kind=gun]'); await press(page, `#craft .grid .cell >> nth=${nth(GUN)}`); await page.waitForTimeout(200)
  if (await desk() !== 1 || await page.locator('#craft .go').isEnabled()) bad.push(`研究台 ${name}: 覚える前なのに、赤くない`)
  await shut()
  await until('開ける印が出ない', () => Number(document.documentElement.dataset.box.split(' ')[1]) > 255); await key('#pad .use', 'KeyE')
  await until('研究台が開かない', () => document.body.dataset.scene === 'bag' && document.body.dataset.way === 'learn'); await page.waitForTimeout(300)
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
})
