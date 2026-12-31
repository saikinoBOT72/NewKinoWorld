// 建てる検査。箱の木でハンマーを作り、土台を置き、丸いメニューで選んだ戸口と扉を置き、番号の錠を付けて、開ける。名前に「鍵」が付く方は、鍵の錠で合鍵を作る。木に上げて、壊し、土台をまとめて置く。
import { PC, PHONE, bad, clash, crate, drawn, facts, only, open, press } from './base.mjs'

export async function build() {
  const SIZES = [['PC', { ...PC, viewport: { width: 1366, height: 650 } }], ['iPhone', PHONE], ['小さいiPhone', { ...PHONE, viewport: { width: 667, height: 375 } }]], KEYED = ['PC鍵', '小さいiPhone鍵']
  SIZES.push(...SIZES.flatMap(([name, device]) => KEYED.includes(`${name}鍵`) ? [[`${name}鍵`, device]] : []))
  await Promise.all(SIZES.filter(only).map(async ([name, device]) => {
    const page = await open(`建てる ${name}`, device, 'alone', '?lag=100,2'), touch = !name.startsWith('PC'), keyed = KEYED.includes(name), cdp = await page.context().newCDPSession(page)
    const until = (what, run, arg, timeout = 5000) => page.waitForFunction(run, arg, { timeout }).catch(async () => { const f = await facts(page); bad.push(`建てる ${name}: ${what} ${f.built}、${f.plan}、${f.bag}`) })
    const key = async (q, code) => { if (touch) await page.tap(q); else await page.keyboard.press(code) }, shot = n => process.env.SHOT && page.screenshot({ path: `${process.env.SHOT}/${n}-${name}.png` })
    const { turn, finger, tip } = await crate(name, page, touch, cdp, device, until)
    await press(page, '[data-slot="32"]'); await press(page, '#bag .hand')
    await until('木が出ない', () => document.documentElement.dataset.bag.split(' ').slice(0, 30).includes('3:1000'))
    await press(page, '[data-slot="34"]'); await press(page, '#bag .hand')
    await until('鉄が出ない', () => document.documentElement.dataset.bag.split(' ').slice(0, 30).includes('11:1000'))
    await press(page, '[data-slot="38"]'); await press(page, '#bag .hand')
    await until('部品が出ない', () => document.documentElement.dataset.bag.split(' ').slice(0, 30).includes('14:600'))
    await key('#shut', 'KeyE')
    await until('閉じない', () => document.body.dataset.scene === 'play'); await page.waitForTimeout(500)
    await key('#open', 'Tab')
    await until('持ち物が開かない', () => document.body.dataset.scene === 'bag')
    await press(page, '#craft .grid .cell >> nth=5'); await until('ハンマーを選べない', () => !document.querySelector('#craft .go').disabled); await press(page, '#craft .go')
    await until('ハンマーができない', () => document.documentElement.dataset.bag.split(' ')[4] === '33:1', null, 15000)
    await press(page, '#craft [data-kind=site]'); await press(page, `#craft .grid .cell >> nth=${keyed ? 5 : 4}`); await until('錠を選べない', () => !document.querySelector('#craft .go').disabled); await press(page, '#craft .go')
    await until('錠ができない', want => document.documentElement.dataset.bag.split(' ')[5] === want, keyed ? '35:1' : '34:1', 20000)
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
    // 丸いメニューで部品を選ぶ。向きは真上から右回り
    const choose = async (n, count, id) => {
      const a = Math.PI * 2 / 10 * n
      if (touch) await page.tap('#pad .aim'); else await page.mouse.down({ button: 'right' })
      await until('丸いメニューが開かない', () => document.documentElement.dataset.built.endsWith(' 1'))
      await inside(); await shot(`wheel-${id}`)
      if (touch) {
        const r = await page.locator('#parts > svg').boundingBox(), far = r.width * .355
        await page.touchscreen.tap(r.x + r.width / 2 + Math.sin(a) * far, r.y + r.height / 2 - Math.cos(a) * far)
      } else {
        await turn(Math.sin(a) * 20, -Math.cos(a) * 20)
        await until('部品を選べない', w => document.documentElement.dataset.built === w, `${count} ${id} 1`)
        await page.mouse.up({ button: 'right' })
      }
      await until('選んで閉じない', w => document.documentElement.dataset.built === w, `${count} ${id} 0`)
    }
    await choose(2, 1, 'doorway'); await put([0, 8], '2 doorway 0')
    await choose(7, 2, 'door'); await put([0, 8], '3 door 0')
    await until('木が減らない', () => document.documentElement.dataset.bag.includes(' 3:855 '))
    // ハンマーを持ちかえ、扉を開ける。開けば、見ている所から扉が消える
    await key('[data-slot="0"]', 'Digit1')
    const pan = async (x, y, times, done = () => false) => {
      let n = 0
      if (touch) { await finger('touchStart', Object.assign(tip, { x: device.viewport.width * .7, y: 200 })); await finger('touchMove', { x: tip.x += 30, y: tip.y }); await drawn(page) }
      for (; n < times && !done(await facts(page)); n++) { await turn(x, y); await page.waitForTimeout(200) }
      if (touch) await finger('touchEnd')
      return n
    }
    const step = touch ? 12 : 6, up = await pan(-step * .4, -step, 14, f => f.door === '0')
    await until('扉が見えない', () => document.documentElement.dataset.door === '0')
    // 錠を付け、番号を4つ押して決める
    await key('[data-slot="5"]', 'Digit6')
    await until('錠の見本が出ない', () => document.documentElement.dataset.plan[0] === '1')
    if (touch) await page.tap('#pad .fire'); else { await page.mouse.down(); await page.mouse.up() }
    await until('錠の画面が出ない', () => document.body.dataset.scene === 'code')
    if (!keyed) for (const n of '40') if (touch) await page.tap(`#code button[aria-label="${n}"]`); else await page.keyboard.press(`Digit${n}`)
    for (const c of await clash(page)) bad.push(`錠 ${name}: ${c}`)
    await shot('code')
    if (keyed) { await press(page, '#code .copy'); await until('合鍵ができない', () => / 36:1( |$)/.test(document.documentElement.dataset.bag)) } else for (const n of '71') await press(page, `#code button[aria-label="${n}"]`)
    await until('錠が閉まらない', want => document.body.dataset.scene === 'play' && document.documentElement.dataset.lock?.[0] === want, keyed ? '3' : '2')
    if (!touch && !await page.evaluate(() => document.pointerLockElement)) { await page.mouse.click(300, 200); await page.waitForFunction(() => document.pointerLockElement) }
    await page.waitForTimeout(300); await shot('lock')
    await key('#pad .use', 'KeyE')
    await until('扉が開かない', () => document.documentElement.dataset.door !== '0')
    await page.waitForTimeout(700); await shot('open')
    await pan(step * .4, step, up)
    await key('[data-slot="4"]', 'Digit5')
    // 建てた物を見て、丸いメニューで木に上げ、次に壊す。job = 並びの番号、向きは左上から右回り
    const job = async (n, want, what) => {
      await until('見ている物が出ない', () => document.documentElement.dataset.job.split(' ')[2])
      const a = Math.PI * 2 / 7 * (n - 1.5)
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
    await job(0, () => / (wood) \d/.test(document.documentElement.dataset.job) && / 3:(630|655|680|705|755|780|805) /.test(document.documentElement.dataset.bag), '木に上がらない')
    // 土台を壊せば、支えを失った物も崩れて0になる
    await job(4, () => /^[012] /.test(document.documentElement.dataset.built), '壊れない')
    await page.waitForTimeout(600); await shot('done')
    // まとめ置き: 土台を選び、見本が2枚より多い所で、1回で全部置く
    const left = Number((await facts(page)).built.split(' ')[0]), many = f => f.plan[0] === '1' && +f.plan.split(' ')[2] > 2
    await choose(0, left, 'base'); await key('#pad .wide', 'KeyF')
    await pan(-40, 0, 20, many)
    if (!many(await facts(page))) bad.push(`建てる ${name}: まとめて置く見本が出ない ${(await facts(page)).plan}`)
    const over = await page.evaluate(() => { const all = [...document.querySelectorAll('#pad button, #slots, #gear, #open')].map(e => [e.className || e.id, e.getBoundingClientRect()]).filter(([, r]) => r.width); return all.flatMap(([n, r], i) => all.slice(i + 1).filter(([, q]) => r.left < q.right - .5 && q.left < r.right - .5 && r.top < q.bottom - .5 && q.top < r.bottom - .5).map(([m]) => `${n}と${m}`)) })
    if (over.length) bad.push(`建てる ${name}: 重なる印 ${over}`)
    await shot('wide'); const more = Number((await facts(page)).plan.split(' ')[2])
    if (touch) await page.tap('#pad .fire'); else { await page.mouse.down(); await page.mouse.up() }
    await until('まとめて置けない', n => document.documentElement.dataset.built === `${n} base 0`, left + more)
    console.log(`建てる ${name}: ${(await facts(page)).built}、${(await facts(page)).job}、描画 ${(await facts(page)).load}`)
    await page.context().close()
  }))
}
