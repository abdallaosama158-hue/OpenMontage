import type { ColorGroup, PaletteColor } from './types'
export const HEX = /^#[0-9A-F]{6}$/
/** Understands a colour however it is typed or pasted: 0a7e8c, #0A7E8C, ##0A7E8C, #abc, rgb(10, 126, 140), or with Arabic digits. */
export function readHex(raw: string): string | null {
  const t = raw.replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x660)).trim(), c = /^(?:rgba?)?\s*\(?\s*(\d{1,3})\s*[,،\s]\s*(\d{1,3})\s*[,،\s]\s*(\d{1,3})\s*\)?$/i.exec(t)
  if (c) return [c[1], c[2], c[3]].every(v => +v < 256) ? toHex(+c[1], +c[2], +c[3]) : null
  const h = t.replace(/[#\s\u200e\u200f\u202a-\u202e]/g, '').toUpperCase(); return /^[0-9A-F]{6}$/.test(h) ? '#' + h : /^[0-9A-F]{3}$/.test(h) ? '#' + [...h].map(x => x + x).join('') : null
}
export function hsl(h: string): [number, number, number] { const [r, g, b] = rgb(h).map(v => v / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m, l = (M + m) / 2; return [Math.round(d ? 60 * (M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4) : 0), Math.round(d ? 100 * d / (1 - Math.abs(2 * l - 1)) : 0), Math.round(l * 100)] }
export const fromHsl = (h: number, s: number, l: number) => { const a = (s / 100) * Math.min(l / 100, 1 - l / 100), f = (n: number) => { const k = (n + h / 30) % 12; return 255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) }; return toHex(f(0), f(8), f(4)) }
export const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
export const toHex = (r: number, g: number, b: number) => '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()
const lin = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
export const lum = (r: number, g: number, b: number) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
export const lumHex = (h: string) => lum(...rgb(h))
export const ratioL = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
export const contrast = (a: string, b: string) => ratioL(lumHex(a), lumHex(b))
/** Perceptual-ish distance ("redmean"), 0..765. */
export function dist(a: string, b: string) {
  const [r1, g1, b1] = rgb(a), [r2, g2, b2] = rgb(b), m = (r1 + r2) / 2
  return Math.sqrt((2 + m / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - m) / 256) * (b1 - b2) ** 2)
}
export const nearest = <T extends { hex: string }>(hex: string, list: T[]) => list.reduce<T | null>((best, c) => (!best || dist(hex, c.hex) < dist(hex, best.hex) ? c : best), null)
export const contrastVerdict = (r: number) => (r >= 4.5 ? 'نص بكل الأحجام' : r >= 3 ? 'نص كبير فقط' : r >= 2 ? 'جرافيك فقط' : 'ممنوع للنص')
export const sat = (h: string) => { const c = rgb(h), mx = Math.max(...c), mn = Math.min(...c); return mx ? (mx - mn) / mx : 0 }

/** Resolve a palette group to one hex. Falls back only to another colour in the same palette, never to an invented one. */
export function pick(colors: PaletteColor[], group: ColorGroup): string {
  const live = colors.filter(c => c.state === 'approved')
  const pool = live.length ? live : colors
  const hit = pool.find(c => c.group === group)
  if (hit) return hit.hex
  const byL = [...pool].sort((a, b) => lumHex(a.hex) - lumHex(b.hex))
  const dark = byL[0]?.hex, light = byL[byL.length - 1]?.hex
  if (group === 'primary' || group === 'secondary') return dark
  if (group === 'accent') return pick(pool, 'primary')
  return light
}
/** Best readable palette colour for a background. Primary and surface are preferred over anything else that merely passes. */
export function inkOn(colors: PaletteColor[], bg: string): string {
  const order = [pick(colors, 'primary'), pick(colors, 'surface')]
  const ok = order.find(h => contrast(h, bg) >= 4.5)
  if (ok) return ok
  const all = [...order, ...colors.filter(c => c.state === 'approved').map(c => c.hex)]
  return all.sort((a, b) => contrast(b, bg) - contrast(a, bg))[0]
}
export function guessGroups(hexes: string[], share?: number[]): ColorGroup[] {
  const out: ColorGroup[] = hexes.map(() => 'secondary')
  const idx = hexes.map((_, i) => i)
  const byL = [...idx].sort((a, b) => lumHex(hexes[a]) - lumHex(hexes[b]))
  const take = (i: number | undefined, g: ColorGroup) => { if (i !== undefined) out[i] = g }
  const vivid = idx.filter(i => sat(hexes[i]) > 0.6 && lumHex(hexes[i]) > 0.03).sort((a, b) => sat(hexes[b]) - sat(hexes[a]))[0]
  const rest = byL.filter(i => i !== vivid)
  take(vivid, 'accent'); take(rest[0], 'primary')
  // The surface is the light colour the guide itself sits on, not merely the lightest one.
  const light = rest.slice(1).filter(i => lumHex(hexes[i]) > 0.5), surf = share && light.length ? light.reduce((a, b) => (share[b] > share[a] ? b : a)) : rest.length > 1 ? rest[rest.length - 1] : undefined
  take(surf, 'surface')
  let shade = false, border = false, warm = false
  for (const i of rest.slice(1).filter(i => i !== surf).reverse()) {
    const L = lumHex(hexes[i]), s = sat(hexes[i])
    if (L > 0.6 && !shade) { out[i] = 'shade'; shade = true } else if (L > 0.25 && s < 0.2 && !border) { out[i] = 'border'; border = true } else if (s > 0.25 && !warm) { out[i] = 'warm'; warm = true }
  }
  return out
}
