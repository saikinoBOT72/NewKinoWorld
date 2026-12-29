// 建てる検査。箱の木でハンマーを作り、土台を置き、丸いメニューで壁を選んで、その上に置く。木に上げて、壊す。
import { PC, PHONE, bad, crate, drawn, facts, only, open, press } from './base.mjs'

export async function build() {
  const SIZES = [['PC', { ...PC, viewport: { width: 1366, height: 650 } }], ['iPhone', PHONE], ['小さいiPhone', { ...PHONE, viewport: { width: 667, height: 375 } }]]
  await Promise.all(SIZES.filter(only).map(async ([name, device]) => {
    const page = await open(`建てる ${name}`, device, 'alone', '?lag=100,2'), touch = name !== 'PC', cdp = await page.context().newCDPSession(page)
    const until = (what, run, arg, timeout = 5000) => page.waitForFunction(run, arg, { timeout }).catch(async () => { const f = await facts(page); bad.push(`建てる ${name}: ${what} ${f.built}、${f.plan}、${f.bag}`) })
    const key = async (q, code) => { if (touch) await page.tap(q); else await page.keyboard.press(code) }, shot = n => process.env.SHOT && page.screenshot({ path: `${process.env.SHOT}/${n}-${name}.png` })
    const { turn, finger, tip } = await crate(name, page, touch, cdp, device, until)
    await press(page, '[data-slot="30"]'); await press(page, '#bag .hand')
    await until('木が出ない', () => document.documentElement.dataset.bag.split(' ').slice(0, 30).includes('3:1000'))
    await key('#shut', 'KeyE')
    await until('閉じない', () => document.body.dataset.scene === 'play'); await page.waitForTimeout(500)
    await key('#open', 'Tab')
    await until('持ち物が開かない', () => document.body.dataset.scene === 'bag')
    await press(page, '#craft .grid .cell >> nth=5'); await until('ハンマーを選べない', () => !document.querySelector('#craft .go').disabled); await press(page, '#craft .go')
    await until('ハンマーができない', () => document.documentElement.dataset.bag.split(' ')[4] === '33:1', null, 15000)
    await key('#shut', 'Tab')
    await until('閉じない', () => document.body.dataset.scene === 'play')
    if (!touch) await page.waitForFunction(() => document.pointerLockElement)
    await key('[data-slot="4"]', 'Digit5')
    await until('見本が出ない', () => document.documentElement.dataset.plan)
    // 開いている丸いメニューが、画面とマスにかからない
    const inside = async () => {
      const out = await page.evaluate(() => { const r = document.querySelector('.wheel.open > svg').getBoundingClientRect(), b = document.querySelector('#slots').getBoundingClientRect(); return !r.width || r.top < 0 || r.left < 0 || r.bottom > innerHeight || matchMedia('(pointer: fine)').matches && r.bottom > b.top })
      if (out) bad.push(`建てる ${name}: 丸いメニューがはみ出す`)
    }
    // 置ける所まで見回して、置く
    const put = async (move, want) => {
      if (touch) { await finger('touchStart', Object.assign(tip, { x: device.viewport.width * .56, y: 150 })); await finger('touchMove', { x: tip.x += 30, y: tip.y }); await drawn(page) }
      for (let n = 0; n < 20 && (await facts(page)).plan[0] !== '1'; n++) { await turn(...move); await page.waitForTimeout(200) }
      if (touch) await finger('touchEnd')
      await shot(want.replace(/ /g, '-'))
      if (touch) await page.tap('#pad .fire'); else { await page.mouse.down(); await page.mouse.up() }
      await until('置けない', w => document.documentElement.dataset.built === w, want)
    }
    await put([-40, 0], '1 base 0')
    if (touch) await page.tap('#pad .aim'); else { await page.mouse.down({ button: 'right' }); await page.waitForTimeout(200); await turn(16, -13) }
    if (touch) {
      await until('丸いメニューが開かない', () => document.documentElement.dataset.built === '1 base 1')
      const r = await page.locator('#parts > svg').boundingBox(), a = Math.PI * 2 / 7, far = r.width * .355
      await inside(); await shot('wheel')
      await page.touchscreen.tap(r.x + r.width / 2 + Math.sin(a) * far, r.y + r.height / 2 - Math.cos(a) * far)
    } else {
      await until('壁を選べない', () => document.documentElement.dataset.built === '1 wall 1')
      await inside(); await shot('wheel')
    }
    if (!touch) await page.mouse.up({ button: 'right' })
    await until('壁を選んで閉じない', () => document.documentElement.dataset.built === '1 wall 0')
    await put([0, 8], '2 wall 0')
    await until('木が減らない', () => document.documentElement.dataset.bag.includes(' 3:860 '))
    // 建てた物を見て、丸いメニューで木に上げ、次に壊す。job = 並びの番号、向きは左上から右回り
    const job = async (n, want, what) => {
      await until('見ている物が出ない', () => document.documentElement.dataset.job.split(' ')[2])
      const a = Math.PI / 3 * (n - 1)
      if (touch) {
        await page.tap('#pad .use'); await until('直すメニューが開かない', () => document.documentElement.dataset.job[0] === '1')
        const r = await page.locator('#jobs > svg').boundingBox(), far = r.width * .355
        await inside(); await shot(`job-${n}`)
        await page.touchscreen.tap(r.x + r.width / 2 + Math.sin(a) * far, r.y + r.height / 2 - Math.cos(a) * far)
      } else {
        await page.keyboard.down('KeyE'); await until('直すメニューが開かない', () => document.documentElement.dataset.job[0] === '1')
        await turn(Math.sin(a) * 20, -Math.cos(a) * 20)
        await until('仕事を選べない', n => document.documentElement.dataset.job.startsWith(`1 ${n} `), n)
        await inside(); await shot(`job-${n}`)
        await page.keyboard.up('KeyE')
      }
      await until(what, want)
    }
    await job(0, () => / (wood) \d/.test(document.documentElement.dataset.job) && document.documentElement.dataset.bag.includes(' 3:760 '), '木に上がらない')
    // 土台を壊せば、支えを失った壁も崩れて0になる
    await job(3, () => /^[01] /.test(document.documentElement.dataset.built), '壊れない')
    await page.waitForTimeout(600); await shot('done')
    console.log(`建てる ${name}: ${(await facts(page)).built}、${(await facts(page)).job}、描画 ${(await facts(page)).load}`)
    await page.context().close()
  }))
}
