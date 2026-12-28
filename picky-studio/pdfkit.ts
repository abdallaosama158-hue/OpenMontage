import { cpSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
/** Puts the PDF reader's spare fonts and image decoders beside the app, so guides that rely on them can be read offline. */
export const pdfkit = (): Plugin => { let out = ''; return { name: 'pdfkit', apply: 'build', configResolved: c => { out = fileURLToPath(new URL(c.build.outDir + '/pdfkit/', `file://${c.root}/`)) }, closeBundle() { for (const d of ['standard_fonts', 'wasm']) cpSync(fileURLToPath(new URL(`./node_modules/pdfjs-dist/${d}`, import.meta.url)), out + d, { recursive: true }) } } }
