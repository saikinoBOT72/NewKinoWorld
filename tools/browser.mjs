// 本物のブラウザで動くかを、文字だけで確かめる (npm run browser)。PCとiPhoneの大きさで、1人用と、サーバーにつないだ2人。
import { spawn } from 'node:child_process'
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

// 1秒進む。指なら左半分を上へ押し続ける
async function walk(page, touch) {
  if (!touch) { await page.keyboard.down('KeyW'); await page.waitForTimeout(1000); await page.keyboard.up('KeyW') }
  else {
    const cdp = await page.context().newCDPSession(page), finger = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 100, y }] : [] })
    await finger('touchStart', 300); await finger('touchMove', 245)
    await page.waitForTimeout(1000)
    await finger('touchEnd')
  }
  await page.waitForTimeout(500)
}

const PC = { viewport: { width: 1280, height: 720 } }, PHONE = { ...devices['iPhone 15 Pro Max landscape'], defaultBrowserType: undefined }
try {
  for (const [mode, query] of [['1人用', '?lag=100,2'], ['サーバー', '?online&lag=100,2']]) {
    const pages = [['PC', await open(`${mode} PC`, PC, query), false], ['iPhone', await open(`${mode} iPhone`, PHONE, query), true]]
    for (const [name, page, touch] of pages) {
      await walk(page, touch)
      const f = await facts(page), z = Number(f.at?.split(' ')[1]), want = mode === '1人用' ? '1' : '2'
      if (f.link !== 'on' || !(z < -1.5 && z > -5) || f.people !== want) bad.push(`${mode} ${name}: おかしい ${JSON.stringify(f)}`)
      console.log(`${mode} ${name}: ${f.link}、往復${f.rtt}ms、${f.people}人、z=${z}`)
    }
    for (const [, page] of pages) await page.context().close()
  }
} finally { await browser.close(); server.removeAllListeners('exit'); server.kill() }
if (bad.length) { console.error('× ' + bad.join('\n× ')); process.exit(1) }
console.log('○ 合格')
