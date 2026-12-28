import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
export default defineConfig({ root: 'web', plugins: [react({ jsxImportSource: '@tr' }), tailwind()], define: { 'import.meta.env.VITE_PHONE': 'false' }, resolve: { alias: { '@tr': fileURLToPath(new URL('./web/src/tr', import.meta.url)) } }, build: { outDir: '../dist/web', emptyOutDir: true, chunkSizeWarningLimit: 1200 }, server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:8787' } } })
