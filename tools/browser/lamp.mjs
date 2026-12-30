// 手に持つ灯りの検査。作業台のそばでたいまつと懐中電灯を作る。たいまつは持つと燃えて減り、懐中電灯は押すと消えて、また点く。
import { bad, facts, press } from './base.mjs'
import { item, nth, stand } from './site.mjs'

export const lamp = () => stand('灯り', ['prop_workbench'], async ({ name, page, until, key, shot, scene, shut }) => {
  await until('開ける印が出ない', () => Number(document.documentElement.dataset.box.split(' ')[1]) > 255); await key('#pad .use', 'KeyE'); await scene('作業台が開かない', 'bag')
  await press(page, '#craft [data-kind=tool]')
  for (const [slot, id] of [[4, 'tool_pine_torch'], [5, 'tool_flashlight']]) {
    await press(page, `#craft .grid .cell >> nth=${nth(id)}`); await until(`${id}を選べない`, () => !document.querySelector('#craft .go').disabled); await press(page, '#craft .go')
    await until(`${id}ができない`, ([n, v]) => document.documentElement.dataset.bag.split(' ')[n] === v, [slot, `${item(id)}:1`], 40000)
  }
  await shot('lamp-made'); await shut()
  const lit = (what, want) => until(what, w => document.documentElement.dataset.lamp === w, want), icon = async want => { const seen = await page.evaluate(() => [...document.querySelectorAll('#pad .fire svg, #pad .aim, #pad .reload')].filter(e => e.getClientRects().length).map(e => e.getAttribute('class') ?? e.className).join()); if (name !== 'PC' && seen !== want) bad.push(`灯り ${name}: 印 ${seen} (${want})`) }
  await key('[data-slot="4"]', 'Digit5'); await lit('たいまつが燃えない', '1'); await icon('')
  await until('たいまつが減らない', () => /(^| )4:[1-9]/.test(document.documentElement.dataset.worn)); await shot('torch')
  await key('[data-slot="5"]', 'Digit6'); await lit('懐中電灯が点かない', '1'); await icon('shine'); await page.waitForTimeout(700); await shot('flashlight')
  for (const want of ['0', '1']) { if (name === 'PC') { await page.mouse.down(); await page.mouse.up() } else await page.tap('#pad .fire'); await lit(`押しても${want}にならない`, want); await page.waitForTimeout(300) }
  console.log(`灯り ${name}: ${(await facts(page)).worn}`)
})
