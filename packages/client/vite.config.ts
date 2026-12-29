// 画面側の組み立て。npm run dev なら1人用、npm start を別に動かせば「みんなで」も使える。
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

const PUBLIC = join(import.meta.dirname, 'public')
// 端末に残すファイルの一覧を、sw.js に書きこむ
const keep: Plugin = {
  name: 'keep',
  generateBundle(_, bundle) {
    const files = [...Object.keys(bundle).filter(f => f !== 'index.html'), ...readdirSync(PUBLIC)].sort()
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: readFileSync(join(import.meta.dirname, 'sw.js'), 'utf8').replace('FILES = []', `FILES = ${JSON.stringify(files)}`) })
  },
}

export default defineConfig({
  root: import.meta.dirname,
  base: './',
  plugins: [keep],
  worker: { format: 'es' },
  build: { outDir: '../../out/client', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
  server: { host: true, proxy: { '/online': 'http://localhost:8787', '/ws': { target: 'ws://localhost:8787', ws: true } } },
})
