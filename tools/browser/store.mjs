// 箱、作る、施設、食べる、の検査。
import { AMMO, PC, PHONE, STOCK, at, bad, clash, drawn, facts, only, open, press, sorted } from './base.mjs'

// 箱と作る画面: 目覚めた所の右前の箱を見下ろして開け、入れて、出して、閉じる。出した材料で矢を作る。マスと印が画面に収まり、重ならない
export async function store() {
  const SIZES = [['PC', { ...PC, viewport: { width: 1366, height: 650 } }], ['iPhone', PHONE], ['小さいiPhone', { ...PHONE, viewport: { width: 667, height: 375 } }]]
  await Promise.all(SIZES.filter(only).map(async ([name, device]) => {
    const page = await open(`箱 ${name}`, device, 'alone', '?lag=100,2'), touch = name !== 'PC', cdp = await page.context().newCDPSession(page), cell = n => `[data-slot="${n}"]`
    const until = (what, run, arg) => page.waitForFunction(run, arg, { timeout: 5000 }).catch(async () => { const f = await facts(page); bad.push(`箱 ${name}: ${what} ${f.box} ${f.bag}`) })
    const has = (what, ...slots) => until(what, w => document.documentElement.dataset.bag.split(' ').flatMap((s, n) => s ? n : []).join() === w, sorted([...slots, ...AMMO]))
    page.setDefaultTimeout(8000)
    if (!touch) await page.waitForFunction(() => document.pointerLockElement)
    const tip = { x: device.viewport.width * .56, y: 90 }, finger = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] })
    const turn = async (x, y) => {
      if (!touch) return page.evaluate(([movementX, movementY]) => dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', movementX, movementY })), [x * 2.5, y * 2.5])
      tip.x += x; tip.y += y
      await finger('touchMove', tip)
    }
    if (touch) { await finger('touchStart', tip); await finger('touchMove', { x: tip.x += 30, y: tip.y }); await drawn(page) }      // 動かし始めの分は、向きに入らない。描くまで待たないと、次の分とまとまる
    await turn(111, 0)      // 右へ35度
    for (let n = 0; n < 15 && !(await facts(page)).box?.split(' ')[1]; n++) { await turn(0, 15); await page.waitForTimeout(150) }      // 少しずつ見下ろす
    if (touch) await finger('touchEnd')
    await until('印が出ない', () => document.documentElement.dataset.box.split(' ')[1])
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/crate-${name}.png` })
    if (touch) await page.tap('#pad .use'); else await page.keyboard.press('KeyE')
    await until('開かない', () => document.body.dataset.scene === 'bag' && 'store' in document.body.dataset)
    const wrong = await clash(page)
    if (wrong.length) bad.push(`箱 ${name}: ${wrong.join('、')}`)
    await press(page, cell(0)); await press(page, '#bag .hand'); await has('入れる', 1, 2, 40, ...STOCK)
    await press(page, cell(1)); await press(page, cell(41)); await has('選んで入れる', 2, 40, 41, ...STOCK)
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/store-${name}.png` })
    await press(page, cell(41)); await press(page, '#bag .hand'); await until('出し始めない', () => document.documentElement.dataset.grabs === '41' && document.querySelector('.cell.wait i')); await has('すぐに出る', 2, 40, 41, ...STOCK); await has('出す', 0, 2, 40, ...STOCK)
    for (const [n, ...slots] of [[30, 9], [31, 9, 10], [38, 9, 10, 11]]) { await press(page, cell(n)); await press(page, '#bag .hand'); await has('材料を出す', 0, 2, 40, ...slots, ...STOCK.filter(k => k > n || n === 38 && k > 31 && k < 38)) }
    if (touch) await page.tap('#shut'); else await page.keyboard.press('KeyE')
    await until('閉じない', () => document.body.dataset.scene === 'play' && !('store' in document.body.dataset))
    await has('閉じた後', 0, 2, 9, 10, 11)
    // 作る: 足りない物は赤く、押せない。矢を3回頼み、1回できたら、残りをやめる
    if (touch) { await page.tap('#open') } else { await page.waitForTimeout(500); await page.keyboard.press('Tab') }
    await until('道具の種類', () => document.body.dataset.scene === 'bag' && !document.querySelector('#craft .go').disabled); await press(page, '#craft [data-kind=gun]')
    await until('作る画面', () => document.body.dataset.scene === 'bag' && document.querySelectorAll('#craft .need.no').length && document.querySelector('#craft .go').disabled)
    await press(page, '#craft [data-kind=ammo]'); for (const b of ['more', 'more', 'go']) await press(page, `#craft .${b}`)
    await until('作り始めない', () => document.documentElement.dataset.works === '3:3' && document.querySelector('#queue button'))
    const over = await clash(page)
    if (over.length) bad.push(`作る ${name}: ${over.join('、')}`)
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/craft-${name}.png` })
    await until('できない', () => / 16:22 /.test(document.documentElement.dataset.bag))
    await press(page, '#queue button')
    await until('やめられない', () => document.documentElement.dataset.works === '' && / 3:975 4:490 /.test(document.documentElement.dataset.bag))
    if (touch) await page.tap('#shut'); else await page.keyboard.press('Escape')
    await until('作る画面が閉じない', () => document.body.dataset.scene === 'play')
    await camp(name, page, touch, until, turn, finger, tip)
    await eat(name, page, touch, until)
    console.log(`箱 ${name}: ${(await facts(page)).bag.trim()}、施設 ${(await facts(page)).sites}`)
    await page.context().close()
  }))
}

// 施設: たき火と作業台を作り、右を向いて置き、薪を入れて火を付ける。作業台で鉄のおのが作れるようになり、片付けると手元に戻る
async function camp(name, page, touch, until, turn, finger, tip) {
  const key = async (q, code) => { if (touch) await page.tap(q); else await page.keyboard.press(code) }, shot = n => process.env.SHOT && page.screenshot({ path: `${process.env.SHOT}/${n}-${name}.png` })
  const look = async run => { if (touch) { await finger('touchStart', Object.assign(tip, { x: 500, y: 150 })); await finger('touchMove', { x: tip.x += 30, y: tip.y }); await drawn(page) } await run(); if (touch) await finger('touchEnd') }
  const put = async (slot, want) => {      // 置ける所まで右を向いて、置く
    await key(`[data-slot="${slot}"]`, `Digit${slot + 1}`)
    if (!touch) await page.waitForFunction(() => document.pointerLockElement)
    await until('置く印が出ない', () => document.documentElement.dataset.plan !== '')
    await look(async () => { for (let n = 0; n < 20 && (n < 3 || (await facts(page)).plan[0] !== '1'); n++) { await turn(40, 0); await page.waitForTimeout(200) } })
    const { plan } = await facts(page), next = (Number(plan[2]) + 1) % 4
    await key('#pad .reload', 'KeyR')
    await until('向きが変わらない', n => document.documentElement.dataset.plan[2] === `${n}`, next)
    for (let n = 1; n < 4; n++) { await page.waitForTimeout(300); await key('#pad .reload', 'KeyR') }      // 元の向きへ
    await until('1周しない', p => document.documentElement.dataset.plan === p, plan)
    await shot(`plan-${want.length}`)
    if (touch) await page.tap('#pad .fire'); else { await page.mouse.down(); await page.mouse.up() }      // 動かすと、向きが変わる
    await until('置けない', w => document.documentElement.dataset.sites === w, want)
    await page.waitForTimeout(400)
    await until('開ける印が出ない', () => Number(document.documentElement.dataset.box.split(' ')[1]) > 255)
    await key('#pad .use', 'KeyE')
    await until('施設が開かない', () => document.body.dataset.scene === 'bag' && 'station' in document.body.dataset)
    await page.waitForTimeout(300)
    const wrong = await clash(page)
    if (wrong.length) bad.push(`施設 ${name}: ${wrong.join('、')}`)
  }
  const shut = async () => { await key('#shut', 'KeyE'); await until('施設が閉じない', () => document.body.dataset.scene === 'play'); await page.waitForTimeout(500) }
  await key('#open', 'Tab')
  await until('持ち物が開かない', () => document.body.dataset.scene === 'bag')
  await press(page, '#craft [data-kind=site]')
  for (const n of [1, 0]) { await press(page, `#craft .grid .cell >> nth=${n}`); await press(page, '#craft .go'); await page.waitForTimeout(300) }
  const made = (slot, item) => page.waitForFunction(([slot, item]) => document.documentElement.dataset.bag.split(' ')[slot] === item, [slot, item], { timeout: 40000 }).catch(async () => bad.push(`施設 ${name}: 作れない ${(await facts(page)).bag}`))
  await made(1, '27:1')
  await shut()
  await put(1, '3:0')
  await press(page, '[data-slot="9"]'); await press(page, '#bag .hand')
  await until('薪が入らない', () => /^3:/.test(document.documentElement.dataset.bag.split(' ')[30]))
  await press(page, '#bag .light'); await until('火が付かない', () => document.documentElement.dataset.sites === '3:1')
  if (await page.locator('#bag .site .away').isEnabled()) bad.push(`施設 ${name}: 中身があるのに片付けられる`)
  await until('炭が残らない', () => / 10:1/.test(document.documentElement.dataset.bag))
  await shot('fire')
  await shut()
  await shot('lit')
  await made(1, '24:1')
  await put(1, '3:1 0:0')
  await press(page, '#craft [data-kind=tool]'); await press(page, '#craft .grid .cell >> nth=2')
  await until('作業台が赤い', () => document.querySelector('#craft .bench').offsetWidth && !document.querySelector('#craft .bench.no'))
  await shot('bench')
  await press(page, '#craft .away'); await until('片付けられない', () => document.documentElement.dataset.sites === '3:1' && document.documentElement.dataset.bag.split(' ')[1] === '24:1')
}

// 食べる: 缶詰を手元の空きへ移し、持って、押し続ける。途中で離すと減らない
async function eat(name, page, touch, until) {
  const key = async (q, code) => { if (touch) await page.tap(q); else await page.keyboard.press(code) }, cdp = await page.context().newCDPSession(page)
  await page.waitForTimeout(500)
  await key('#open', 'Tab')
  await until('持ち物が開かない', () => document.body.dataset.scene === 'bag')
  await press(page, '[data-slot="11"]'); await press(page, '#bag .hand')
  await until('缶詰が手元に来ない', () => document.documentElement.dataset.bag.split(' ')[4] === '28:2')
  await key('#shut', 'Tab')
  await until('閉じない', () => document.body.dataset.scene === 'play')
  if (!touch) await page.waitForFunction(() => document.pointerLockElement)
  await key('[data-slot="4"]', 'Digit5')
  await page.waitForFunction(() => +document.documentElement.dataset.hp.split(' ')[1] < 100, null, { timeout: 40000 })
  const r = touch && await page.locator('#pad .fire').boundingBox()
  if (touch) await until('食べる印に替わらない', () => { const seen = [...document.querySelectorAll('#pad .fire svg, #pad .aim')].filter(e => e.getClientRects().length); return seen.length === 1 && seen[0].classList.contains('eat') })
  const hold = async run => {
    if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }] }); else await page.mouse.down()
    await run()
    if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up()
  }
  await hold(() => until('使っている線が出ない', () => document.querySelector('[data-slot="4"].wait i')))
  await until('離しても線が残る', () => !document.querySelector('[data-slot="4"].wait'))
  if ((await facts(page)).bag.split(' ')[4] !== '28:2') bad.push(`食べる ${name}: 途中で減る`)
  await hold(() => until('食べられない', () => document.documentElement.dataset.bag.split(' ')[4] === '28:1' && document.documentElement.dataset.hp.split(' ')[1] === '100'))
}
