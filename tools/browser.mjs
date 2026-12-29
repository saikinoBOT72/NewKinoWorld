// 本物のブラウザで動くかを、文字だけで確かめる (npm run browser)。PCとiPhoneの大きさで、1人用と、サーバーにつないだ2人。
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

async function open(name, device, query) {
  const page = await (await browser.newContext(device)).newPage()
  page.on('pageerror', e => bad.push(`${name}: ${e.message}`))
  page.on('console', m => { if (m.type() === 'error') bad.push(`${name}: ${m.text()}`) })
  await page.goto(url + query)
  await page.waitForFunction(() => document.documentElement.dataset.at, null, { timeout: 15000 }).catch(() => bad.push(`${name}: 入れない`))
  return page
}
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
  const { gun } = await facts(page), count = async () => Number((await facts(page)).gun.split(' ')[4])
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

// アプリらしさ: 長押し、なぞり、2本指で画面が動かず、新しい版に自動で替わり、通信なしで1人用が開く
const SW = 'out/client/sw.js'
async function app() {
  const page = await open('アプリ', PHONE, '?lag=0'), cdp = await page.context().newCDPSession(page)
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
  await again.waitForFunction(() => document.documentElement.dataset.link === 'on', null, { timeout: 15000 }).then(() => console.log('アプリ: 通信なしで開いた'), () => bad.push('アプリ: 通信なしで開かない'))
  // 縦に持つと、横向きの印
  await again.setViewportSize({ width: 390, height: 800 })
  if (!await again.locator('#turn').isVisible()) bad.push('アプリ: 横向きの印が出ない')
  await again.context().close()
}

// GPUが無いので、画素を減らして動かす。往復には、描くのを待つ時間も入る
const PC = { viewport: { width: 640, height: 360 } }, PHONE = { ...devices['iPhone 15 Pro Max landscape'], deviceScaleFactor: 1, defaultBrowserType: undefined }
try {
  for (const [mode, query] of [['1人用', '?lag=100,2'], ['サーバー', '?online&lag=100,2']]) {
    const pages = [['PC', await open(`${mode} PC`, PC, query), false], ['iPhone', await open(`${mode} iPhone`, PHONE, query), true]]
    await Promise.all(pages.map(async ([name, page, touch]) => {
      const { far, top, eye, gun, held } = await play(page, touch), f = await facts(page), want = mode === '1人用' ? '4' : '2'
      if (f.link !== 'on' || !(far > 1.5 && far < 5) || !(top > .7 && top < 1.2) || Math.abs(eye - .85) > .05 || f.people !== want || !gun.startsWith('3 1 1 14 2 ') || held < 5 || f.slip > .05 || f.rtt > 500) bad.push(`${mode} ${name}: おかしい`)
      console.log(`${mode} ${name}: ${f.link}、往復${f.rtt}ms、${f.people}人、進んだ${far.toFixed(1)}m、跳んだ${top.toFixed(2)}m、しゃがんだ目${eye.toFixed(2)}m、手元 ${gun}、押し続けて${held}発、やり直し${f.slip}m`)
    }))
    for (const [, page] of pages) await page.context().close()
  }
  await app()
} finally { await browser.close(); server.removeAllListeners('exit'); server.kill() }
if (bad.length) { console.error('× ' + bad.join('\n× ')); process.exit(1) }
console.log('○ 合格')
