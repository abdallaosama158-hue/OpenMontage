import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { pdfkit } from './pdfkit'
export default defineConfig({ root: 'web', plugins: [react({ jsxImportSource: '@tr' }), tailwind(), pdfkit()], define: { 'import.meta.env.VITE_PHONE': 'false' }, resolve: { alias: { '@tr': fileURLToPath(new URL('./web/src/tr', import.meta.url)) } }, worker: { format: 'es' }, build: { outDir: '../dist/web', emptyOutDir: true, chunkSizeWarningLimit: 1200 }, server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:8787' } } })
