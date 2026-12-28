import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { pdfkit } from '../pdfkit'
const s = (n: string) => fileURLToPath(new URL(`./shims/${n}.ts`, import.meta.url))
/** The phone build: the same web app and the same server code, with Node's parts swapped for the phone's. */
export default defineConfig({
  root: 'web', plugins: [react({ jsxImportSource: '@tr' }), tailwind(), pdfkit()], define: { 'import.meta.env.VITE_PHONE': 'true', 'process.env': JSON.stringify({ PICKY_SECRET: 'phone' }) },
  resolve: { alias: [{ find: '@tr', replacement: fileURLToPath(new URL('../web/src/tr', import.meta.url)) }, { find: /^fastify$/, replacement: s('fastify') }, { find: /^node:fs(\/promises)?$/, replacement: s('fs') }, { find: /^node:crypto$/, replacement: s('crypto') }, { find: /^@napi-rs\/canvas$/, replacement: s('canvas') }, { find: /^(node:(path|util|stream)|@fastify\/(cookie|static)|pg)$/, replacement: s('none') }] },
  worker: { format: 'es' }, optimizeDeps: { exclude: ['@electric-sql/pglite'] }, build: { outDir: '../dist/phone', emptyOutDir: true, chunkSizeWarningLimit: 4000, target: 'chrome111' },
})
