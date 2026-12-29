// 散らかりと中身 (check.mjs) を検査し、合格ならコミットして push する。--check なら検査だけ。
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

// 文書の上限 (文字数)。上げずに、中身を縮める。
const LIMIT = {
  'CLAUDE.md': 1500,
  'README.md': 600,
  'docs/1_PLAN.md': 6500,
  'docs/2_DECISIONS.md': 8500,
  'docs/3_ROADMAP.md': 5200,
  'docs/4_UI.md': 2200,
}
const CODE_LINES = 400
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' })

const files = git('ls-files', '-z', '--cached', '--others', '--exclude-standard')
  .split('\0').filter(f => f && existsSync(f))
const map = readFileSync('CLAUDE.md', 'utf8')
const bad = []

for (const f of files) {
  if (/(^|\/)\.env|\.(pem|key|sqlite|db)$/.test(f)) bad.push(`${f}: 公開してはいけない種類`)
  if (/(\.bak|\.orig|\.tmp|~)$|[_-](old|copy|backup)\./.test(f)) bad.push(`${f}: 使い捨てのファイル`)
  if (f.endsWith('.md')) {
    if (!(f in LIMIT)) { bad.push(`${f}: 新しい文書。今ある文書に入れる`); continue }
    const n = [...readFileSync(f, 'utf8')].length
    if (n > LIMIT[f]) bad.push(`${f}: ${n}文字 (上限 ${LIMIT[f]})`)
  }
  if (/\.(m?js|tsx?|css|py)$/.test(f)) {
    const n = readFileSync(f, 'utf8').split('\n').length
    if (n > CODE_LINES) bad.push(`${f}: ${n}行 (上限 ${CODE_LINES})。役目で分ける`)
  }
}
for (const d of new Set(files.filter(f => f.includes('/') && !f.startsWith('.')).map(f => f.split('/')[0])))
  if (!map.includes(`\`${d}/\``)) bad.push(`${d}/: CLAUDE.md の置き場の表に無い`)

if (bad.length) {
  console.error('× 保存していない\n' + bad.map(b => '- ' + b).join('\n'))
  process.exit(1)
}
execFileSync(process.execPath, ['tools/check.mjs'], { stdio: 'inherit' })
if (process.argv.includes('--check')) { console.log('○ 合格'); process.exit() }

const message = readFileSync(0, 'utf8').trim()
if (!message) { console.error('× コミットの文が無い'); process.exit(1) }
git('add', '-A')
git('commit', '-qm', message)
git('push', '-q', '-u', 'origin', 'HEAD')
console.log('○ 保存した: ' + git('log', '--oneline', '-1').trim())
