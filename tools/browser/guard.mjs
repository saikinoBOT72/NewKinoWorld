// 管理箱の検査。箱の木でハンマーと管理箱を作り、土台を置いて、その上に置く。開けて全員の登録を消すと建てられなくなり、もう1回Eで登録すると戻る。ハンマーのメニューで外す。
import { PC, PHONE, bad, clash, crate, drawn, facts, fold, only, open, press } from './base.mjs'

export async function guard() {
  const SIZES = [['PC', { ...PC, viewport: { width: 1366, height: 650 } }], ['iPhone', PHONE], ['小さいiPhone', { ...PHONE, viewport: { width: 667, height: 375 } }]]
  await Promise.all(SIZES.filter(only).map(async ([name, device]) => {
    const page = await open(`管理箱 ${name}`, device, 'alone', '?lag=100,2'), touch = name !== 'PC', cdp = await page.context().newCDPSession(page)
    const until = (what, run, arg, timeout = 5000) => page.waitForFunction(run, arg, { timeout }).catch(async () => { const f = await facts(page); bad.push(`管理箱 ${name}: ${what} ${f.built}、${f.plan}、${f.sites}、${f.mine}、${f.box}、${f.look}、${f.bag}`); throw new Error(`管理箱 ${name}: 続けられない`) })      // だめなら、すぐ止める
    const key = async (q, code) => { if (touch) await page.tap(q); else await page.keyboard.press(code) }, shot = n => process.env.SHOT && page.screenshot({ path: `${process.env.SHOT}/${n}-${name}.png` })
    const scene = (what, want) => until(what, w => document.body.dataset.scene === w, want), fire = async () => { if (touch) await page.tap('#pad .fire'); else { await page.mouse.down(); await page.mouse.up() } }
    const { turn, finger, tip } = await crate(name, page, touch, cdp, device, until)
    await press(page, '[data-slot="32"]'); await press(page, '#bag .hand')
    await until('木が出ない', () => document.documentElement.dataset.bag.split(' ').slice(0, 30).includes('3:1000'))
    await press(page, '[data-slot="34"]'); await press(page, '#bag .hand')
    await until('鉄が出ない', () => document.documentElement.dataset.bag.split(' ').slice(0, 30).includes('11:1000'))
    await key('#shut', 'KeyE'); await scene('閉じない', 'play'); await page.waitForTimeout(500)
    await key('#open', 'Tab'); await scene('持ち物が開かない', 'bag')
    for (const [kind, nth, slot, item] of [['tool', 5, 4, '33:1'], ['site', 6, 5, '37:1']]) {
      await press(page, `#craft [data-kind=${kind}]`); await press(page, `#craft .grid .cell >> nth=${nth}`)
      await until('選べない', () => !document.querySelector('#craft .go').disabled); await press(page, '#craft .go')
      await until('できない', ([slot, item]) => document.documentElement.dataset.bag.split(' ')[slot] === item, [slot, item], 25000)
    }
    await key('#shut', 'Tab'); await scene('閉じない', 'play')
    if (!touch) await page.waitForFunction(() => document.pointerLockElement)
    // done になるまで、少しずつ見回す
    const pan = async (x, y, done, times = 20) => {
      if (touch) { await finger('touchStart', Object.assign(tip, { x: device.viewport.width * .56, y: 150 })); await finger('touchMove', { x: tip.x += 30, y: tip.y }); await drawn(page) }
      for (let n = 0; n < times && !done(await facts(page)); n++) { await turn(x, y); await page.waitForTimeout(200) }
      if (touch) await finger('touchEnd')
    }
    await key('[data-slot="4"]', 'Digit5'); await until('見本が出ない', () => document.documentElement.dataset.plan)
    await pan(0, 8, f => f.look.split(' ')[1] < -.75)      // 近くに置かないと、管理箱が届かない
    await pan(-40, 0, f => f.plan[0] === '1'); await fire(); await until('土台が置けない', () => document.documentElement.dataset.built.startsWith('1 '))
    await key('[data-slot="5"]', 'Digit6'); await until('管理箱の見本が出ない', () => document.documentElement.dataset.plan)
    await pan(0, -6, f => f.plan[0] === '1'); await shot('guard-plan'); await fire()
    await until('管理箱が置けない', () => document.documentElement.dataset.sites === '4:0' && document.documentElement.dataset.mine)
    await page.waitForTimeout(400); await shot('guard')
    const use = async () => { await until('開ける印が出ない', () => Number(document.documentElement.dataset.box.split(' ')[1]) > 255); await key('#pad .use', 'KeyE'); await scene('管理箱が開かない', 'bag'); await page.waitForTimeout(300) }
    await use()
    for (const c of await clash(page)) bad.push(`管理箱 ${name}: ${c}`)
    const seen = await page.evaluate(() => [...document.querySelectorAll('#bag .site button, #craft')].filter(e => e.getClientRects().length).map(e => e.className || e.id).join())
    if (seen !== 'clear') bad.push(`管理箱 ${name}: 出ている印 ${seen}`)
    // 中身が空なら、時間も材料も赤い。木を入れると、もつ時間に替わる
    const upkeep = () => page.evaluate(() => [...document.querySelectorAll('#bag .keep b')].filter(e => e.getClientRects().length).map(e => `${e.textContent}${e.classList.contains('no') ? '×' : ''}`).join(' ')), none = await upkeep()
    await press(page, `[data-slot="${(await facts(page)).bag.split(' ').findIndex(s => s.startsWith('3:'))}"]`); await press(page, '#bag .hand')
    await until('木が入らない', () => document.documentElement.dataset.bag.split(' ')[32].startsWith('3:'))
    const some = await upkeep(); await shot('guard-open')
    if (none !== '0時間× -2×' || !/^\d+日 -2$/.test(some)) bad.push(`管理箱 ${name}: 維持費 ${none} → ${some}`)
    await press(page, '[data-slot="32"]'); await press(page, '#bag .hand')
    await until('木が出ない', () => !document.documentElement.dataset.bag.split(' ')[32])
    await press(page, '#bag .clear'); await until('登録が消えない', () => !document.documentElement.dataset.mine); await scene('画面が閉じない', 'play')
    if (!touch && !await page.evaluate(() => document.pointerLockElement)) { await page.mouse.click(300, 200); await page.waitForFunction(() => document.pointerLockElement) }
    // 登録が無いと、隣の土台は赤い
    const { look } = await facts(page), free = f => f.plan[0] === '1'
    await key('[data-slot="4"]', 'Digit5'); await until('見本が出ない', () => document.documentElement.dataset.plan)
    await pan(-20, 0, free, 8)
    if (free(await facts(page))) bad.push(`管理箱 ${name}: 登録が無いのに建てられる`)
    await pan(20, 0, f => Math.abs(f.look.split(' ')[0] - look.split(' ')[0]) < .06, 12)
    // 素手で1回目のEは登録だけ、2回目で開く。外すのは、ハンマーのメニュー
    await key('[data-slot="5"]', 'Digit6'); await until('見本が残る', () => !document.documentElement.dataset.plan)
    await key('#pad .use', 'KeyE'); await until('登録できない', () => document.documentElement.dataset.mine); await page.waitForTimeout(400)
    if (await page.evaluate(() => document.body.dataset.scene === 'bag')) bad.push(`管理箱 ${name}: 登録だけで開いた`)
    await use(); await key('#shut', 'KeyE'); await scene('閉じない', 'play'); await page.waitForTimeout(500)
    await key('[data-slot="4"]', 'Digit5'); await until('見本が出ない', () => document.documentElement.dataset.plan)
    await fold(page, touch, turn, () => shot('guard-menu'))
    await until('片付けられない', () => !document.documentElement.dataset.sites && document.documentElement.dataset.bag.split(' ')[5] === '37:1'); await scene('閉じない', 'play')
    console.log(`管理箱 ${name}: ${(await facts(page)).built}、描画 ${(await facts(page)).load}`)
    await page.context().close()
  }))
}
