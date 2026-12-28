// Double-click launcher: starts the studio, opens the browser and prints the address for the phone.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { homedir, networkInterfaces } from 'node:os'
import { join } from 'node:path'

const port = process.env.PORT ??= '8787'
process.env.HOST ??= '0.0.0.0'
// Kept outside the app folder, so replacing the app with a newer one never touches your work.
process.env.DATA_DIR ??= join(homedir(), 'PickyStudio')
mkdirSync(process.env.DATA_DIR, { recursive: true })
const local = `http://localhost:${port}`
const open = () => { if (process.env.NO_OPEN) return; const [c, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', local]] : process.platform === 'darwin' ? ['open', [local]] : ['xdg-open', [local]]; spawn(c, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref() }
const running = await fetch(`${local}/api/health`, { signal: AbortSignal.timeout(1500) }).then(r => r.json()).then(j => j.app === 'picky').catch(() => false)
if (running) { console.log('Picky Studio is already running.'); open(); setTimeout(() => process.exit(0), 1500) }
else try {
  await import('../dist/server.js')
  const ips = Object.entries(networkInterfaces()).filter(([n]) => !/^(docker|br-|veth|vEthernet|utun)/.test(n)).flatMap(([, a]) => a ?? []).filter(a => a.family === 'IPv4' && !a.internal).map(a => a.address)
  console.log(`\n  On this computer:  ${local}\n${ips.map(i => `  On your phone:     http://${i}:${port}`).join('\n')}\n  Your work:         ${process.env.DATA_DIR}\n\n  Keep this window open while you use the studio. Close it to stop.\n`)
  open()
} catch (e) {
  console.error(e.code === 'EADDRINUSE' ? `Port ${port} is used by another program. Close it and try again.` : e); process.exitCode = 1
}
