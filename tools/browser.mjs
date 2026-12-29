// 本物のブラウザで動くかを、文字だけで確かめる (npm run browser)。後ろに play、bag、store、settings、app を付けると、そこだけ。bag と store は、もう1つ PC、iPhone、小さいiPhone を付けると、その大きさだけ。PCとiPhoneの大きさで、1人用と、サーバーにつないだ2人。
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const { chromium, devices } = createRequire(import.meta.url)('playwright')
const server = spawn(process.execPath, ['packages/server/entry/node.ts'], { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'] })
const url = await new Promise((done, fail) => {
  server.stdout.on('data', d => { const m = `${d}`.match(/http:\/\/[^/]+\//); if (m) done(m[0]) })
  server.on('exit', () => fail(new Error('サーバーが動かない')))
})
const browser = await chromium.launch(), bad = []

// mode = 始めの画面で押す印 (alone、online)
const press = (page, q) => page.evaluate(() => matchMedia('(pointer: coarse)').matches).then(touch => touch ? page.tap(q) : page.click(q))
async function open(name, device, mode, query) {
  const page = await (await browser.newContext(device)).newPage()
  page.on('pageerror', e => bad.push(`${name}: ${e.message}`))
  page.on('console', m => { if (m.type() === 'error') bad.push(`${name}: ${m.text()}`) })
  await page.goto(url + query)
  await press(page, `#start .${mode}`)
  await page.waitForFunction(() => document.documentElement.dataset.at && document.body.dataset.scene === 'play', null, { timeout: 15000 }).catch(() => bad.push(`${name}: 入れない`))
  return page
}
// 1コマにかかる時間 (ミリ秒)
const beat = page => page.evaluate(() => new Promise(done => { let n = 0, from = 0; const f = now => { from ||= now; if (now - from > 1000) done((now - from) / n); else { n++; requestAnimationFrame(f) } }; requestAnimationFrame(f) }))
const drawn = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))))
const facts = page => page.evaluate(() => ({ ...document.documentElement.dataset }))

const at = async page => { const [x, y, z, eye] = (await facts(page)).at.split(' ').map(Number); return { x, y, z, eye } }

// 1秒進み、跳び、しゃがみ、小銃に持ちかえて2発撃ち、1.5秒押し続ける。指なら、輪を倒し、右の印を押す
async function play(page, touch) {
  const a = await at(page), press = name => touch ? page.tap('#pad .' + name) : page.keyboard.press(name === 'jump' ? 'Space' : 'KeyC')
  if (!touch) { await page.keyboard.down('KeyW'); await page.waitForTimeout(1000); await page.keyboard.up('KeyW') }
  else {
    const cdp = await page.context().newCDPSession(page), finger = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 100, y }] : [] })
    await finger('touchStart', 300); await finger('touchMove', 255)
    await page.waitForTimeout(1000)
    await finger('touchEnd')
  }
  await page.waitForTimeout(700)
  const b = await at(page)
  await press('jump')
  let top = 0
  for (let n = 0; n < 12; n++) { await page.waitForTimeout(50); top = Math.max(top, (await at(page)).y - b.y) }
  await page.waitForTimeout(700)
  await press('crouch')
  await page.waitForTimeout(700)
  const c = await at(page)
  await press('crouch')
  if (touch) await page.tap('#slots div:nth-child(3)')
  else { await page.keyboard.press('Digit3'); await page.mouse.click(400, 200) }      // 最初の1回は、マウスを固定するだけ
  await page.waitForTimeout(1200)
  for (let n = 0; n < 2; n++) { if (touch) await page.tap('#pad .fire'); else { await page.mouse.down(); await page.mouse.up() } await page.waitForTimeout(400) }
  const { gun } = await facts(page), count = async () => Number((await facts(page)).gun.split(' ')[5])
  const hold = touch ? await page.context().newCDPSession(page) : null, spot = touch && await page.locator('#pad .fire').boundingBox()
  if (touch) await hold.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: spot.x + 40, y: spot.y + 40 }] }); else await page.mouse.down()
  await page.waitForTimeout(1500)
  if (touch) await hold.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up()
  await page.waitForTimeout(400)
  const held = await count() - 2
  await page.waitForTimeout(500)
  if (await count() - 2 !== held) bad.push('放しても撃ち続ける')
  return { gun, held, far: Math.hypot(b.x - a.x, b.z - a.z), top, eye: c.eye - c.y }
}

// 印を動かす: 撃つ印を左上へ、輪を右下へ引きずる。戻ると動いた所で効き、元に戻せる
async function spots(name, page) {
  const cdp = await page.context().newCDPSession(page), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] })
  const box = q => page.locator(q).boundingBox(), { width, height } = page.viewportSize(), into = async () => { await page.tap('#gear'); await page.tap('#settings nav button:text-is("表示")'); await page.tap('#settings button:text-is("変える")') }
  const drag = async (q, x, y) => { const r = await box(q); await touch('touchStart', r.x + r.width / 2, r.y + r.height / 2); await touch('touchMove', x, y); await touch('touchEnd') }
  const was = await box('#pad .fire'), shots = (await facts(page)).gun
  await into()
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/place-${name}.png` })
  await drag('#pad .fire', 150, 150); await drag('#pad .ring', width - 5, height - 90); await drag('#slots', width / 2 - 40, 30)
  await page.tap('#place .done'); await page.tap('#settings .back')
  await page.waitForTimeout(300)
  const fire = await box('#pad .fire'), ring = await box('#pad .ring'), belt = await box('#slots'), a = await at(page)
  if (Math.abs(fire.x + fire.width / 2 - 150) > 2 || Math.abs(fire.y + fire.height / 2 - 150) > 2 || Math.abs(ring.x + ring.width - width) > 1 || belt.y > 30) bad.push(`配置 ${name}: 動かない ${JSON.stringify([fire, ring, belt])}`)
  await touch('touchStart', width - 100, height - 90); await touch('touchMove', width - 100, height - 135); await page.waitForTimeout(800); await touch('touchEnd')
  await page.waitForTimeout(400)
  const b = await at(page), after = (await facts(page)).gun
  if (Math.hypot(b.x - a.x, b.z - a.z) < 1) bad.push(`配置 ${name}: 右に置いた輪で歩けない`)
  if (after !== shots) bad.push(`配置 ${name}: 動かしただけで撃つ ${shots} → ${after}`)
  await into(); await page.tap('#place .reset'); await page.tap('#place .done'); await page.tap('#settings .back')
  if (Math.abs((await box('#pad .fire')).x - was.x) > 1) bad.push(`配置 ${name}: 元に戻らない`)
}

// 設定: キーを替え、線を動かし、字と印が画面とその板に収まる。遊んでいる間に開いて、続ける、やめる
async function settings() {
  const SIZES = [['PC', { viewport: { width: 1366, height: 650 } }], ['iPhone', PHONE], ['小さいiPhone', { ...PHONE, viewport: { width: 667, height: 375 } }]]
  await Promise.all(SIZES.filter(only).map(async ([name, device]) => {
    const page = await (await browser.newContext(device)).newPage(), scene = () => page.evaluate(() => document.body.dataset.scene), touch = name !== 'PC'
    const fits = async where => {
      const out = await page.evaluate(() => [...document.querySelectorAll('#start *, #settings *')].filter(e => {
        const r = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect()
        return r.width && (r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).overflowX === 'visible' || r.right > p.right + 1 || r.bottom > p.bottom + 1 || e.tagName === 'BUTTON' && r.height < 44 && matchMedia('(pointer: coarse)').matches)
      }).map(e => `${e.tagName}.${e.className} ${e.textContent.trim().slice(0, 12)}`))
      if (out.length) bad.push(`設定 ${name} ${where}: はみ出す、小さい ${out.join('、')}`)
    }
    page.on('pageerror', e => bad.push(`設定 ${name}: ${e.message}`))
    await page.goto(url)
    await page.waitForFunction(() => document.body.dataset.scene === 'start' && !document.querySelector('#start .online').hidden)
    await fits('始め')
    await press(page, '#start .settings')
    const tab = async name => { await press(page, `#settings nav button:text-is("${name}")`); await fits(name) }
    for (const t of ['表示', ...touch ? [] : ['キー'], '操作']) await tab(t)
    const bar = await page.locator('#settings input').first().boundingBox(), x = bar.x + bar.width * .9, y = bar.y + 5
    if (touch) await page.touchscreen.tap(x, y); else { await page.mouse.click(x, y); await tab('キー'); await page.click('#settings .two button >> nth=5'); await page.keyboard.press('KeyV') }
    await tab('画質')
    await press(page, '#settings .pages button:text-is("低") >> nth=0')
    await press(page, '#settings .pages button:text-is("低") >> nth=1')
    await press(page, '#settings .pages button:text-is("30")')
    await press(page, '#settings .pages button:text-is("くわしく")')
    await page.reload()      // 残っているか
    await page.waitForFunction(() => document.body.dataset.scene === 'start')
    const s = await page.evaluate(() => JSON.parse(localStorage.settings))
    if (Math.abs(s.turn - 2.7) > .1 || s.quality || s.shadow !== 1 || s.frames !== 30 || s.keys.jump !== (touch ? 'Space' : 'KeyV')) bad.push(`設定 ${name}: 残っていない ${JSON.stringify(s)}`)
    await press(page, '#start .alone')
    await page.waitForFunction(() => document.body.dataset.scene === 'play')
    await page.waitForFunction(() => /^\d+ FPS .*往復 \d+ms.*描画 \d+回/s.test(document.querySelector('#stats').textContent), null, { timeout: 5000 }).catch(() => bad.push(`設定 ${name}: FPSが出ない`))
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/stats-${name}.png` })
    if (touch) await spots(name, page)
    const steps = []
    if (touch) await page.tap('#gear'); else await page.evaluate(() => document.exitPointerLock())
    await page.waitForTimeout(300); steps.push(await scene())
    await fits('途中')
    await press(page, '#settings .back'); steps.push(await scene())
    await page.waitForTimeout(1500)
    if (touch) await page.tap('#gear'); else await page.keyboard.press('Escape').then(() => page.evaluate(() => document.exitPointerLock()))
    await page.waitForTimeout(600); steps.push(await scene())
    await press(page, '#settings .leave'); steps.push(await scene())
    await press(page, '#start .online')
    await page.waitForFunction(() => document.body.dataset.scene === 'play' && document.documentElement.dataset.link === 'on', null, { timeout: 15000 }).catch(() => bad.push(`設定 ${name}: 入り直せない`))
    if (`${steps}` !== 'settings,play,settings,start') bad.push(`設定 ${name}: 画面の順 ${steps}`)
    console.log(`設定 ${name}: ${steps}、見回す速さ${s.turn}`)
    await page.context().close()
  }))
}

// 画面が開いているときの、外、小さい、重なり
const clash = page => page.evaluate(() => {
  const all = [...document.querySelectorAll('.cell, #bag button, #craft button, #craft .need, #shut, #vitals div, #queue button')].map(e => [e.dataset.slot ?? (e.className || e.id || e.dataset.to || e.dataset.kind), e.getBoundingClientRect(), e.tagName === 'BUTTON']).filter(([, r]) => r.width), small = matchMedia('(pointer: coarse)').matches ? 43.9 : 0
  return all.flatMap(([n, r, button], i) => [...r.left < 0 || r.top < 0 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5 || button && Math.max(r.width, r.height) < small ? [`${n}が外か小さい`] : [], ...all.slice(i + 1).filter(([, q]) => r.left < q.right - .5 && q.left < r.right - .5 && r.top < q.bottom - .5 && q.top < r.bottom - .5).map(([m]) => `${n}と${m}が重なる`)])
})
const only = ([name]) => !process.argv[3] || name === process.argv[3]
const AMMO = [3, 6, 7, 8], STOCK = [30, 31, 32, 33, 34, 35, 36, 37], sorted = slots => slots.sort((a, b) => a - b).join()      // 始めから持っている石と弾と、試し用の箱の中身のマス

// 持ち物: 開く、引きずる、選んで押す、手元へ、落とす、閉じる、見下ろして拾う。マスと印が画面に収まり、重ならない
async function bag() {
  const SIZES = [['PC', { viewport: { width: 1366, height: 650 } }], ['iPhone', PHONE], ['小さいiPhone', { ...PHONE, viewport: { width: 667, height: 375 } }]]
  await Promise.all(SIZES.filter(only).map(async ([name, device]) => {
    const page = await open(`持ち物 ${name}`, device, 'alone', '?lag=100,2'), touch = name !== 'PC', scene = () => page.evaluate(() => document.body.dataset.scene), steps = []
    const cdp = await page.context().newCDPSession(page), cell = n => `[data-slot="${n}"]`
    // 物が入っているマスの番号
    const want = async (what, ...slots) => page.waitForFunction(w => document.documentElement.dataset.bag.split(' ').flatMap((s, n) => s ? n : []).join() === w, sorted([...slots, ...AMMO]), { timeout: 5000 })
      .catch(async () => bad.push(`持ち物 ${name}: ${what} ${(await facts(page)).bag}`))
    const innerX = device.viewport.width * .56
    const drag = async (from, to) => {      // to = null なら、マスの外
      const [a, b] = await Promise.all([from, to].map(async n => { if (n === null) return { x: device.viewport.width / 2, y: 20 }; const r = await page.locator(cell(n)).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }))
      if (!touch) { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 4 }); return page.mouse.up() }
      for (const [type, at] of [['touchStart', a], ['touchMove', { x: a.x, y: a.y - 20 }], ['touchMove', b], ['touchEnd']]) await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] })
    }
    if (touch) await page.tap('#open'); else await page.keyboard.press('Tab')
    await page.waitForTimeout(300); steps.push(await scene())
    const wrong = await clash(page)
    if (wrong.length) bad.push(`持ち物 ${name}: ${wrong.join('、')}`)
    await want('始め', 0, 1, 2)
    await drag(0, 12); await want('引きずる', 1, 2, 12)
    await press(page, cell(1)); await press(page, cell(29)); await want('選んで押す', 2, 12, 29)
    await press(page, cell(12)); await page.waitForTimeout(200)
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/bag-${name}.png` })
    const left = await page.locator('#bag .grid').boundingBox(), right = await page.locator('#craft').boundingBox()
    if (!right || left.x + left.width > right.x) bad.push(`持ち物 ${name}: 作る板が右に出ない`)
    if (await page.locator('#bag .half').isEnabled()) bad.push(`持ち物 ${name}: 1つの物が分けられる`)
    await press(page, '#bag .hand'); await want('手元へ', 0, 2, 29)
    await press(page, cell(2)); await press(page, '#bag .drop'); await want('落とす', 0, 29)
    await drag(29, null); await want('外へ引きずる', 0)
    if (touch) await page.tap('#shut'); else await page.keyboard.press('Tab')
    await page.waitForTimeout(300); steps.push(await scene())
    // 見下ろす
    const slide = touch ? [['touchStart', 90], ['touchMove', 105], ['touchMove', 180], ['touchMove', 260], ['touchEnd']] : []
    for (const [type, y] of slide) await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: innerX, y }] : [] })
    if (!touch) { await page.waitForFunction(() => document.pointerLockElement); await page.evaluate(() => dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', movementY: 390 }))) }      // 固定したマウスは、道具から確実に動かせない
    for (const left of [1, 0]) {
      await page.waitForFunction(() => document.documentElement.dataset.loose.split(' ')[1], null, { timeout: 5000 }).catch(async () => bad.push(`持ち物 ${name}: 拾う印が出ない ${(await facts(page)).loose}`))
      if (left) {
        const over = await page.evaluate(() => { const all = [...document.querySelectorAll('#pad button, #slots, #gear, #open')].map(e => [e.className || e.id, e.getBoundingClientRect()]).filter(([, r]) => r.width); return all.flatMap(([n, r], i) => all.slice(i + 1).filter(([, q]) => r.left < q.right - .5 && q.left < r.right - .5 && r.top < q.bottom - .5 && q.top < r.bottom - .5).map(([m]) => `${n}と${m}`)) })
        if (over.length) bad.push(`持ち物 ${name}: 重なる印 ${over}`)
        if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/loose-${name}.png` })
      }
      if (touch) await page.tap('#pad .use'); else await page.keyboard.press('KeyE')
      await page.waitForFunction(n => document.documentElement.dataset.loose.startsWith(`${n} `), left, { timeout: 5000 }).catch(async () => bad.push(`持ち物 ${name}: 拾えない ${(await facts(page)).loose}`))
    }
    if (await page.locator('#got div').count() < 1) bad.push(`持ち物 ${name}: 拾った絵が出ない`)
    await want('拾う', 0, 1, 2)
    if (touch) await page.tap(cell(3)); else await page.keyboard.press('Digit4')      // 石を持つ
    await page.waitForFunction(() => document.documentElement.dataset.gun.startsWith('4 '), null, { timeout: 5000 }).catch(() => bad.push(`持ち物 ${name}: 石を持てない`))
    await bow(name, page, touch, cdp)
    if (`${steps}` !== 'bag,play') bad.push(`持ち物 ${name}: 画面の順 ${steps}`)
    console.log(`持ち物 ${name}: ${steps}、${(await facts(page)).bag.trim()}`)
    await page.context().close()
  }))
}

// 弓を足元へ撃ち、刺さった矢を拾う
async function bow(name, page, touch, cdp) {
  const ITEMS = JSON.parse(readFileSync('content/items.json', 'utf8')).list.map(i => i.id), held = (await facts(page)).bag.split(' ').findIndex(s => s === `${ITEMS.indexOf('gun_hunting_bow')}:1`)
  const until = (what, run) => page.waitForFunction(run, ITEMS.indexOf('arrow'), { timeout: 5000 }).catch(async () => bad.push(`矢 ${name}: ${what} ${(await facts(page)).loose}、${(await facts(page)).bag}`))
  if (touch) await page.tap(`[data-slot="${held}"]`); else await page.keyboard.press(`Digit${held + 1}`)
  await page.waitForTimeout(900)
  const r = touch && await page.locator('#pad .fire').boundingBox()
  if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }] }); else await page.mouse.down()
  await page.waitForTimeout(1200)
  if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up()
  await until('刺さって残らない', arrow => / /.test(document.documentElement.dataset.loose) && +document.documentElement.dataset.loose.split(' ')[1] && document.documentElement.dataset.bag.includes(` ${arrow}:19`))
  await page.waitForTimeout(2500)      // 画面だけの矢が消えたあとも見える
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/arrow-${name}.png` })
  if (touch) await page.tap('#pad .use'); else await page.keyboard.press('KeyE')
  await until('拾えない', arrow => document.documentElement.dataset.loose.startsWith('0 ') && document.documentElement.dataset.bag.includes(` ${arrow}:20`))
}

// 箱と作る画面: 目覚めた所の右前の箱を見下ろして開け、入れて、出して、閉じる。出した材料で矢を作る。マスと印が画面に収まり、重ならない
async function store() {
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
    await press(page, cell(0)); await press(page, '#bag .hand'); await has('入れる', 1, 2, 38, ...STOCK)
    await press(page, cell(1)); await press(page, cell(41)); await has('選んで入れる', 2, 38, 41, ...STOCK)
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/store-${name}.png` })
    await press(page, cell(41)); await press(page, '#bag .hand'); await until('出し始めない', () => document.documentElement.dataset.grabs === '41' && document.querySelector('.cell.wait i')); await has('すぐに出る', 2, 38, 41, ...STOCK); await has('出す', 0, 2, 38, ...STOCK)
    for (const [n, ...slots] of [[30, 9], [31, 9, 10]]) { await press(page, cell(n)); await press(page, '#bag .hand'); await has('材料を出す', 0, 2, 38, ...slots, ...STOCK.filter(k => k > n)) }
    if (touch) await page.tap('#shut'); else await page.keyboard.press('KeyE')
    await until('閉じない', () => document.body.dataset.scene === 'play' && !('store' in document.body.dataset))
    await has('閉じた後', 0, 2, 9, 10)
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

// アプリらしさ: 長押し、なぞり、2本指で画面が動かず、新しい版に自動で替わり、通信なしで1人用が開く
const SW = 'out/client/sw.js'
async function app() {
  const page = await open('アプリ', PHONE, 'alone', '?lag=0'), cdp = await page.context().newCDPSession(page)
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  await page.evaluate(() => { window.menus = 0; document.addEventListener('contextmenu', e => { if (!e.defaultPrevented) window.menus++ }) })
  await touch('touchStart', { x: 500, y: 200 }); await page.waitForTimeout(900); await touch('touchMove', { x: 500, y: 60 }); await touch('touchEnd')
  await touch('touchStart', { x: 400, y: 200, id: 1 }, { x: 440, y: 200, id: 2 }); await touch('touchMove', { x: 300, y: 200, id: 1 }, { x: 600, y: 200, id: 2 }); await touch('touchEnd')
  const { menus, scale, scroll, picked } = await page.evaluate(() => ({ menus: window.menus, scale: visualViewport.scale, scroll: scrollY + document.body.scrollTop, picked: `${getSelection()}` }))
  if (menus || scale !== 1 || scroll || picked) bad.push(`アプリ: 画面が動く ${menus} ${scale} ${scroll} ${picked}`)
  await page.evaluate(() => navigator.serviceWorker.ready)
  const { errors, installabilityErrors } = { ...await cdp.send('Page.getAppManifest'), ...await cdp.send('Page.getInstallabilityErrors') }
  for (const e of [...errors, ...installabilityErrors]) if (e.errorId !== 'in-incognito') bad.push(`アプリ: ${JSON.stringify(e)}`)
  // 配る物が変わる。指で動かしている間は待ち、放すと読み直す
  const old = readFileSync(SW, 'utf8')
  await page.waitForTimeout(10000)
  await touch('touchStart', { x: 100, y: 300 })
  await page.evaluate(() => { window.before = true })
  writeFileSync(SW, old + '\n// 次の版')
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()))
  await page.waitForTimeout(6000)
  if (!await page.evaluate(() => window.before)) bad.push('アプリ: 遊んでいる最中に読み直した')
  await touch('touchEnd')
  await page.waitForFunction(() => !window.before && document.documentElement.dataset.link === 'on', null, { timeout: 20000 }).then(() => console.log('アプリ: 新しい版に替わった'), () => bad.push('アプリ: 新しい版に替わらない'))
  writeFileSync(SW, old)
  await page.close({ runBeforeUnload: false })
  await page.context().setOffline(true)
  const again = await page.context().newPage()
  await again.goto(url + '?lag=0')
  await again.waitForFunction(() => document.body.dataset.scene === 'start')
  await again.tap('#start .alone')
  await again.waitForFunction(() => document.documentElement.dataset.link === 'on', null, { timeout: 15000 }).then(() => console.log('アプリ: 通信なしで開いた'), () => bad.push('アプリ: 通信なしで開かない'))
  // 縦に持つと、横向きの印
  await again.evaluate(() => document.fullscreenElement && document.exitFullscreen())
  await again.waitForTimeout(300)
  await again.setViewportSize({ width: 390, height: 800 })
  if (!await again.locator('#turn').isVisible()) bad.push('アプリ: 横向きの印が出ない')
  await again.context().close()
}

// GPUが無いので、画素を減らして動かす。往復には描くのを待つ時間も入るので、上限は1コマの時間に合わせる
const runs = part => !process.argv[2] || process.argv[2] === part
const FINE = process.env.SHOT ? 1 : .5      // 画像を残すときだけ、細かく描く
const PC = { viewport: { width: 640, height: 360 }, deviceScaleFactor: FINE }, PHONE = { ...devices['iPhone 15 Pro Max landscape'], deviceScaleFactor: FINE, defaultBrowserType: undefined }
try {
  if (runs('play')) for (const [mode, go, query] of [['1人用', 'alone', '?lag=100,2'], ['サーバー', 'online', '?lag=100,2']]) {
    const pages = [['PC', await open(`${mode} PC`, PC, go, query), false], ['iPhone', await open(`${mode} iPhone`, PHONE, go, query), true]]
    await Promise.all(pages.map(async ([name, page, touch]) => {
      const { far, top, eye, gun, held } = await play(page, touch), f = await facts(page), slow = await beat(page), want = mode === '1人用' ? '4' : '2'
      if (f.link !== 'on' || !(far > 1.5 && far < 5) || !(top > .7 && top < 1.2) || Math.abs(eye - .85) > .05 || f.people !== want || !gun.startsWith('3 1 1 14 0 2 ') || held < 5 || !/^100 (100|99) (100|99) 0$/.test(f.hp) || f.slip > .05 || f.rtt > 200 + 5 * slow) bad.push(`${mode} ${name}: おかしい`)
      console.log(`${mode} ${name}: ${f.link}、往復${f.rtt}ms (1コマ${slow.toFixed(0)}ms)、${f.people}人、進んだ${far.toFixed(1)}m、跳んだ${top.toFixed(2)}m、しゃがんだ目${eye.toFixed(2)}m、手元 ${gun}、押し続けて${held}発、やり直し${f.slip}m`)
    }))
    for (const [, page] of pages) await page.context().close()
  }
  if (runs('bag')) await bag()
  if (runs('store')) await store()
  if (runs('settings')) await settings()
  if (runs('app')) await app()
} catch (e) { bad.push(`${e.message}`.split('\n')[0]) } finally { await browser.close(); server.removeAllListeners('exit'); server.kill() }
if (bad.length) { console.error('× ' + bad.join('\n× ')); process.exit(1) }
console.log('○ 合格')
