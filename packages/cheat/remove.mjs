// チートを丸ごと消す: node packages/cheat/remove.mjs。「チート」か #cheat の字がある行を全部消し、このフォルダーも消す。
import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'

process.chdir(new URL('../..', import.meta.url).pathname)
const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(f => /\.(m?js|ts|json|css|html|md)$/.test(f) && !f.startsWith('packages/cheat/'))
for (const f of files) {
  const lines = readFileSync(f, 'utf8').split('\n'), left = lines.filter(l => !/チート|#cheat/.test(l))
  if (left.length === lines.length) continue
  writeFileSync(f, left.join('\n'))
  console.log(`${f}: ${lines.length - left.length}行`)
}
rmSync('packages/cheat', { recursive: true })
console.log('○ 消した。node tools/save.mjs で保存する')
