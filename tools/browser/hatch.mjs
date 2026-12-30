// はしごと床の戸の検査。作業台のそばで作り、土台と壁を建てて床の戸をのせ、下から登って開け、上の床へ出て、また降りる。
import { at, bad, drawn, facts } from './base.mjs'
import { item, nth, stand } from './site.mjs'

const UNIT = 35 / 111 * Math.PI / 180      // turn の1が回す角度
export const hatch = () => stand('床の戸', ['prop_workbench'], async ({ name, page, until, key, shot, scene, shut, touch, turn, finger, tip, device }) => {
  const tap = q => touch ? page.tap(q) : page.click(q), kind = '#craft [data-kind=', { width } = device.viewport
  const look = async () => (await facts(page)).look.split(' ').map(Number), built = n => until(`${n}つめが置けない`, w => document.documentElement.dataset.built.startsWith(`${w} `), n)
  const drag = async (x, y) => {
    if (touch) { await finger('touchStart', Object.assign(tip, { x: width * .7, y: 170 })); await finger('touchMove', { x: tip.x += 30, y: tip.y }); await drawn(page) }
    await turn(x, y); await drawn(page)
    if (touch) await finger('touchEnd')
  }
  // その向きを見る
  const face = async (yaw, pitch) => {
    for (let n = 0; n < 12; n++) {
      const [a, b] = await look(), dx = Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)) / UNIT, dy = (b - pitch) / UNIT, cap = v => Math.max(-120, Math.min(120, v))
      if (Math.hypot(dx, dy) < 6) return
      await drag(cap(dx), cap(dy))
    }
    bad.push(`床の戸 ${name}: 向けない ${await look()}`)
  }
  const fire = async () => { if (touch) await page.tap('#pad .fire'); else { await page.mouse.down(); await page.mouse.up() } }
  // 前へ進む。done になるか、時間が来るまで
  const ahead = async (time, done) => {
    const r = touch && await page.locator('#pad .ring').boundingBox(), x = r && r.x + r.width / 2, y = r && r.y + r.height / 2
    if (touch) { await finger('touchStart', { x, y }); await finger('touchMove', { x, y: y - 45 }) } else await page.keyboard.down('KeyW')
    for (const from = Date.now(); Date.now() - from < time && !done?.(await at(page));) await page.waitForTimeout(30)
    if (touch) await finger('touchEnd'); else await page.keyboard.up('KeyW')
    await page.waitForTimeout(300)
    return at(page)
  }
  await key('#open', 'Tab'); await scene('持ち物が開かない', 'bag')
  for (const [id, group, slot] of [['tool_framing_hammer', 'tool', 4], ['building_ladder_hatch', 'part', 5]]) {
    await tap(`${kind}${group}]`); await tap(`#craft .grid .cell >> nth=${nth(id)}`)
    await until(`${id}を選べない`, () => !document.querySelector('#craft .go').disabled); await tap('#craft .go')
    await until(`${id}ができない`, ([n, v]) => document.documentElement.dataset.bag.split(' ')[n] === v, [slot, `${item(id)}:1`], 90000)
  }
  await shut()
  if (!touch) await page.waitForFunction(() => document.pointerLockElement)
  // 見回して、置ける所に置く
  const put = async (n, x, y) => { for (let k = 0; k < 30 && !(await facts(page)).plan.startsWith('1'); k++) { await drag(x, y); await page.waitForTimeout(120) } const { plan } = await facts(page); await shot(`hatch-${n}`); await fire(); await built(n); return plan.split(' ').map(Number) }
  await key('[data-slot="4"]', 'Digit5'); await until('土台の見本が出ない', () => document.documentElement.dataset.plan)
  for (let n = 0; n < 3; n++) await drag(110, 0)      // 作業台に重ならない方を向く
  await put(1, 40, 0)
  if (touch) { await page.tap('#pad .aim'); await until('丸いメニューが開かない', () => document.documentElement.dataset.built.endsWith(' 1')); const r = await page.locator('#parts > svg').boundingBox(), a = Math.PI / 4; await page.touchscreen.tap(r.x + r.width / 2 + Math.sin(a) * r.width * .355, r.y + r.height / 2 - Math.cos(a) * r.width * .355) }
  else { await page.mouse.down({ button: 'right' }); await until('丸いメニューが開かない', () => document.documentElement.dataset.built.endsWith(' 1')); await turn(14, -14); await until('壁を選べない', () => document.documentElement.dataset.built === '1 wall 1'); await page.mouse.up({ button: 'right' }) }
  await until('壁を選べない', () => document.documentElement.dataset.built === '1 wall 0'); await put(2, 0, -8)
  await key('[data-slot="5"]', 'Digit6'); await page.waitForTimeout(400)
  const [, side, , x, z] = await put(3, 0, -8), yaw = side * Math.PI / 2
  // 真下へ歩き、はしごを向いて登る
  await key('[data-slot="0"]', 'Digit1')
  for (let n = 0; n < 8; n++) {
    const p = await at(page), far = Math.hypot(x - p.x, z - p.z)
    if (far < .3) break
    await face(Math.atan2(p.x - x, p.z - z), 0)
    if (n > 1) await key('#pad .jump', 'Space')      // 土台の段
    let was = far; await ahead(2500, q => { const d = Math.hypot(x - q.x, z - q.z), over = d < .25 || d > was + .05; was = d; return over })
  }
  const low = await at(page)
  await face(yaw, 0); await shot('hatch-below')
  const stuck = await ahead(2500)
  if (stuck.y < low.y + .8 || stuck.y > low.y + 1.6) bad.push(`床の戸 ${name}: 登れない ${JSON.stringify([x, z, side, low, stuck])}`)
  await face(yaw, 1.2); await until('ふたが見えない', () => document.documentElement.dataset.door === '0'); await shot('hatch-shut')
  await key('#pad .use', 'KeyE'); await until('開かない', () => document.documentElement.dataset.door !== '0'); await page.waitForTimeout(1200)
  await face(yaw, .3); await shot('hatch-open')
  // 穴を抜けた所で止まり、降りる。もう1回登って、上の床へ出る (床は1枚なので、その先は落ちてよい)
  const through = await ahead(6000, p => p.y > low.y + 2)
  await face(yaw + Math.PI, -.7); await shot('hatch-top')
  const back = await ahead(6000, p => p.y < low.y + .1)
  if (through.y < low.y + 1.8 || back.y > low.y + .3) bad.push(`床の戸 ${name}: 抜けて降りられない ${JSON.stringify([low, through, back])}`)
  await face(yaw, .3)
  const over = page.waitForFunction(y => +document.documentElement.dataset.at.split(' ')[1] > y, low.y + 2.9, { timeout: 9000 }).then(() => true, () => false)
  await ahead(5000)
  if (!await over) bad.push(`床の戸 ${name}: 上へ出られない ${JSON.stringify([low, await at(page)])}`)
  console.log(`床の戸 ${name}: ${low.y} → ${stuck.y} → ${through.y} → ${back.y}、${(await facts(page)).built}、描画 ${(await facts(page)).load}`)
})
