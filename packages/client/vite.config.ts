// 画面側の組み立て。npm run dev なら1人用、npm start を別に動かせば ?online も使える。
import { defineConfig } from 'vite'

export default defineConfig({
  root: import.meta.dirname,
  base: './',
  publicDir: false,
  worker: { format: 'es' },
  build: { outDir: '../../out/client', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
  server: { host: true, proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } } },
})
