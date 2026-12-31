// ブラウザの検査の土台。サーバーとブラウザを動かし、押す、入る、様子を読む。
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'

const { chromium, devices } = createRequire(import.meta.url)('playwright')
export const server = spawn(process.execPath, ['packages/server/entry/node.ts'], { env: { ...process.env, PORT: '0', SAVE: ':memory:' }, stdio: ['ignore', 'pipe', 'inherit'] })
export const url = await new Promise((done, fail) => {
  server.stdout.on('data', d => { const m = `${d}`.match(/http:\/\/[^/]+\//); if (m) done(m[0]) })
  server.on('exit', () => fail(new Error('サーバーが動かない')))
})
export const browser = await chromium.launch(), bad = []

// mode = 始めの画面で押す印 (alone、online)
export const press = (page, q) => page.evaluate(() => matchMedia('(pointer: coarse)').matches).then(touch => touch ? page.tap(q) : page.click(q))
export async function open(name, device, mode, query) {
  const page = await (await browser.newContext(device)).newPage()
  page.on('pageerror', e => bad.push(`${name}: ${e.message}`))
  page.on('console', m => { if (m.type() === 'error') bad.push(`${name}: ${m.text()}`) })
  await page.goto(url + query)
  await press(page, `#start .${mode}`)
  await page.waitForFunction(() => document.documentElement.dataset.at && document.body.dataset.scene === 'play', null, { timeout: 15000 }).catch(() => bad.push(`${name}: 入れない`))
  return page
}
// 1コマにかかる時間 (ミリ秒)
export const beat = page => page.evaluate(() => new Promise(done => { let n = 0, from = 0; const f = now => { from ||= now; if (now - from > 1000) done((now - from) / n); else { n++; requestAnimationFrame(f) } }; requestAnimationFrame(f) }))
export const drawn = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))))
export const facts = page => page.evaluate(() => ({ ...document.documentElement.dataset }))

export const at = async page => { const [x, y, z, eye] = (await facts(page)).at.split(' ').map(Number); return { x, y, z, eye } }

// 画面が開いているときの、外、小さい、重なり
export const clash = page => page.evaluate(() => {
  const all = [...document.querySelectorAll('.cell, #bag button, #craft button, #craft .need, #code button, #code b, #shut, #chart button, #atlas, #vitals div, #queue button')].map(e => [e.dataset.slot ?? (e.className || e.id || e.dataset.to || e.dataset.kind), e.getBoundingClientRect(), e.tagName === 'BUTTON']).filter(([, r]) => r.width), small = matchMedia('(pointer: coarse)').matches ? 43.9 : 0
  return all.flatMap(([n, r, button], i) => [...r.left < 0 || r.top < 0 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5 || button && Math.max(r.width, r.height) < small ? [`${n}が外か小さい`] : [], ...all.slice(i + 1).filter(([, q]) => r.left < q.right - .5 && q.left < r.right - .5 && r.top < q.bottom - .5 && q.top < r.bottom - .5).map(([m]) => `${n}と${m}が重なる`)])
})

// 目覚めた所の右前の箱を、見下ろして開ける。turn = 向きを変える、finger と tip = 指
export async function crate(name, page, touch, cdp, device, until) {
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
  return { turn, finger, tip }
}
// ハンマーで見ている施設を、丸いメニューの下で外す
export async function fold(page, touch, turn, seen) {
  if (touch) await page.tap('#pad .use'); else { await page.keyboard.down('KeyE'); await drawn(page); await turn(0, 20) }
  await page.waitForTimeout(300); await seen?.()
  if (touch) { const r = await page.locator('#sites > svg').boundingBox(); await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height * .855) } else await page.keyboard.up('KeyE')
}
export const only = ([name]) => !process.argv[3] || name === process.argv[3]
export const AMMO = [3, 6, 7, 8], STOCK = [30, 31, 32, 33, 34, 35, 36, 37, 38, 39], sorted = slots => slots.sort((a, b) => a - b).join()      // 始めから持っている石と弾と、試し用の箱の中身のマス

// GPUが無いので、画素を減らして動かす。往復には描くのを待つ時間も入るので、上限は1コマの時間に合わせる
const FINE = process.env.SHOT ? 1 : .5      // 画像を残すときだけ、細かく描く
export const PC = { viewport: { width: 640, height: 360 }, deviceScaleFactor: FINE }, PHONE = { ...devices['iPhone 15 Pro Max landscape'], deviceScaleFactor: FINE, defaultBrowserType: undefined }
