// 重さを測るページの組み立て。.glb を配れない置き場でも動くよう、使うモデルだけを pack.json 1つにつめる。
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { buildScene } from './scene.js'

const pack = {
  name: 'pack',
  generateBundle() {
    const names = [...new Set(buildScene().items.map(i => i.name))].filter(n => !n.startsWith('person_'))
    const { palette, models } = JSON.parse(readFileSync('assets/models.json', 'utf8'))
    const list = Object.fromEntries(names.map(n => [n, { error: models[n].error, glb: readFileSync(`assets/models/${n}.glb`, 'base64') }]))
    this.emitFile({ type: 'asset', fileName: 'pack.json', source: JSON.stringify({ palette, models: list }) })
    this.emitFile({ type: 'asset', fileName: 'palette.png', source: readFileSync('assets/palette.png') })
  },
}
export default defineConfig({ base: './', publicDir: false, plugins: [pack], build: { outDir: '../out/lab', emptyOutDir: true, chunkSizeWarningLimit: 1000 }, preview: { host: true, port: 4173 } })
