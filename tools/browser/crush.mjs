// 解体機の検査。作って置き、始めの銃を入れて動かすと、下の段に材料が出て、自分で止まる。
import { bad, clash, facts, press } from './base.mjs'
import { item, stand, stations } from './site.mjs'

const KIND = stations.findIndex(s => s.id === 'prop_recycler'), IN = 32, OUT = IN + 6, GUN = 2

export const crush = () => stand('解体機', ['prop_workbench', 'prop_recycler'], async ({ name, page, until, key, shot, shut }) => {
  await until('開ける印が出ない', () => Number(document.documentElement.dataset.box.split(' ')[1]) > 255); await key('#pad .use', 'KeyE')
  await until('開かない', () => document.body.dataset.scene === 'bag' && document.body.dataset.run === 'crush' && 'store' in document.body.dataset)
  await press(page, `[data-slot="${GUN}"]`); await press(page, '#bag .hand')
  await until('入らない', ([n, id]) => document.documentElement.dataset.bag.split(' ')[n] === `${id}:1`, [IN, item('gun_semi_rifle')])
  await press(page, '#bag .light'); await until('動かない', k => document.documentElement.dataset.sites.split(' ').includes(`${k}:1`), KIND)
  await page.waitForTimeout(300)
  for (const c of await clash(page)) bad.push(`解体機 ${name}: ${c}`)
  const rows = await page.evaluate(([a, b]) => [a, b, a + 5].map(n => { const r = document.querySelector(`[data-slot="${n}"]`).getBoundingClientRect(); return [r.top, r.height] }), [IN, OUT])
  if (rows[1][0] < rows[0][0] + rows[0][1] * 1.5 || rows[2][0] !== rows[0][0]) bad.push(`解体機 ${name}: 入れる段と出る段が分かれていない ${rows}`)
  await until('材料が出ない', ([n, want]) => document.documentElement.dataset.bag.split(' ').slice(n).filter(s => s).join(' ') === want, [OUT, `${item('rifle_ammo')}:16 ${item('wood')}:25 ${item('iron')}:200 ${item('good_iron')}:5`], 20000)
  await until('止まらない', k => document.documentElement.dataset.sites.split(' ').includes(`${k}:0`), KIND)
  await shot('crush')
  await shut()
  await shot('crush-placed')
  console.log(`解体機 ${name}: ${(await facts(page)).sites}`)
})
