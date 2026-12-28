import type { ColorGroup, FontRole } from './types'
/** Reads a brand guide from the positions of its text. Pure: no PDF library and no DOM, so it can be tested on its own. */
export interface Piece { s: string; x: number; y: number; w: number; size: number; font: string }
export interface Cell { s: string; x: number; y: number; r: number; size: number; font: string }
export interface GuideColor { hex: string; name: string; group: ColorGroup | null; share: number | null; role: string; meaning: string; why: string; page: number; loose: boolean }
export interface GuideFont { role: FontRole; family: string; weight: number }
export interface Guide { colors: GuideColor[]; fonts: GuideFont[]; tone: string; logo: { px: number | null; mm: number | null }; logoPages: number[]; words: number }

const AR = /[\u0620-\u065F\u0671-\u06EF]/, LAT = /[A-Za-z0-9#]/
/** Arabic in a PDF is often stored one drawn glyph at a time. Put the glyphs back in reading order, with real spaces. */
export function cells(items: Piece[]): Cell[] {
  const it = items.map(i => ({ ...i, s: i.s.normalize('NFKC').replace(/[\u064B-\u0652\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '') })).filter(i => i.s.trim() && i.size > 0).sort((a, b) => b.y - a.y || b.x - a.x)
  const lines: (typeof it)[] = []
  for (const i of it) { const l = lines.slice(-4).find(l => Math.abs(l[0].y - i.y) < 0.35 * Math.max(l[0].size, i.size)); if (l) l.push(i); else lines.push([i]) }
  const out: Cell[] = []
  for (const l of lines) {
    l.sort((a, b) => a.x - b.x); let run: typeof it = []
    const end = () => { if (run.length) out.push(join(run)); run = [] }; let right = -1e9
    for (const i of l) { if (run.length && i.x - right > 1.5 * Math.min(i.size, run[run.length - 1].size)) end(); if (!run.length) right = -1e9; run.push(i); right = Math.max(right, i.x + i.w) } end()
  }
  return out
}
function join(run: Piece[]): Cell {
  const rtl = run.some(i => AR.test(i.s)), big = run.reduce((a, b) => (b.s.length * b.size > a.s.length * a.size ? b : a))
  let order = run
  if (rtl) { const v = [...run].reverse(); order = []; for (let i = 0; i < v.length;) { if (AR.test(v[i].s) || !LAT.test(v[i].s)) { order.push(v[i++]); continue } let j = i, last = i; while (j < v.length && !AR.test(v[j].s)) { if (LAT.test(v[j].s)) last = j; j++ } order.push(...v.slice(i, last + 1).reverse()); i = last + 1 } }
  let s = '', p: Piece | null = null
  for (const i of order) { if (p) { const gap = Math.max(i.x - p.x - p.w, p.x - i.x - i.w); if (gap > 0.14 * i.size) s += ' ' } s += rtl && !LAT.test(i.s) ? i.s.replace(/[()«»[\]]/g, c => ({ '(': ')', ')': '(', '«': '»', '»': '«', '[': ']', ']': '[' })[c]!) : i.s; p = i }
  // "لى" is often one drawn glyph and comes out as "ىل"; alef maqsura never sits inside a word.
  return { s: s.replace(/ى([\u0621-\u064A])/g, '$1ى').replace(/\s+/g, ' ').trim(), x: run[0].x, r: Math.max(...run.map(i => i.x + i.w)), y: big.y, size: big.size, font: big.font }
}

const digits = (s: string) => s.replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/٪/g, '%')
const HEXES = /#\s?([0-9A-Fa-f]{6})(?![0-9A-Za-z])|(?<![0-9A-Za-z])([0-9A-Fa-f]{6})#|(?:hex|هيكس|الكود)\s*(?:code)?\s*[:：]?\s*([0-9A-Fa-f]{6})(?![0-9A-Za-z])/gi
const RGB = /(?:rgb\s*[:(]?\s*|(?<![A-Za-z])r\s*[:=]?\s*)(\d{1,3})\s*[,،/|·-]?\s*(?:g\s*[:=]?\s*)?(\d{1,3})\s*[,،/|·-]?\s*(?:b\s*[:=]?\s*)?(\d{1,3})(?!\d)/gi
export function codes(s: string): { hex: string; at: number; len: number; rgb?: boolean }[] {
  const t = digits(s), out: { hex: string; at: number; len: number; rgb?: boolean }[] = []
  for (const m of t.matchAll(HEXES)) out.push({ hex: '#' + (m[1] ?? m[2] ?? m[3]).toUpperCase(), at: m.index, len: m[0].length })
  if (/^[0-9A-Fa-f]{6}$/.test(t.trim()) && /\d/.test(t) && /[A-Fa-f]/.test(t)) out.push({ hex: '#' + t.trim().toUpperCase(), at: 0, len: t.length })
  if (!out.length) for (const m of t.matchAll(RGB)) { const v = [m[1], m[2], m[3]].map(Number); if (v.every(n => n <= 255)) out.push({ hex: '#' + v.map(n => n.toString(16).padStart(2, '0')).join('').toUpperCase(), at: m.index, len: m[0].length, rgb: true }) }
  return out
}

const GROUP: [ColorGroup, RegExp][] = [['primary', /^(أساسي|رئيسي|الأساسي|primary|main|core)$/i], ['surface', /^(سطح|خلفية|الخلفية|surface|background|base|canvas)$/i], ['secondary', /^(ثانوي|الثانوي|secondary|supporting)$/i], ['shade', /^(تظليل|shade|tint|muted|highlight)$/i], ['border', /^(حدود|border|line|lines|divider|outline)$/i], ['warm', /^(دافئ|warm)$/i], ['accent', /^(تمييز|مميز|accent|call to action|cta)$/i]]
const bare = (s: string) => s.replace(/(^|\s)(ال)?(لون|ألوان)(?=\s|$)|\bcolou?rs?\b/gi, ' ').replace(/^[\s·•|:：—–\-/()،,.+≤≥]+|[\s·•|:：—–\-/()،,.+≤≥]+$/g, '').replace(/\s+/g, ' ')
const groupOf = (s: string) => GROUP.find(([, r]) => r.test(bare(s)))?.[0] ?? null
const TECH = /\b(rgb|cmyk|pantone|pms|hsl|hsb|lab|ral|hex)\b|^[CMYKRGB]\s?\d|^[\d\s,./%°:]+$|^هيكس$/i
const pct = (s: string) => { const m = /(\d{1,3})(?:\.\d+)?\s*%|%\s*(\d{1,3})/.exec(digits(s)); return m && +(m[1] ?? m[2]) <= 100 ? +(m[1] ?? m[2]) : null }
const without = (s: string) => { let t = digits(s); for (const c of codes(s).sort((a, b) => b.at - a.at)) t = t.slice(0, c.at) + ' ' + t.slice(c.at + c.len); return bare(t.replace(/\bhex\b|الكود|هيكس/gi, ' ')) }
type Part = Partial<Omit<GuideColor, 'hex' | 'page' | 'loose'>>

/** What the words around one colour say about it. */
function describe(list: Cell[]): Part {
  const o: Part = {}, names: { s: string; size: number }[] = [], notes: string[] = []; let word = ''
  for (const c of [...list].sort((a, b) => b.size - a.size || b.y - a.y)) for (const raw of c.s.split(/\s[·•|—–]\s/)) {
    const code = codes(raw).length, s = code ? without(raw) : bare(raw); if (!s) continue
    const p = pct(raw); if (p !== null && s.replace(/[\d%.\s≤≥~]/g, '').length < 3) { o.share ??= p; continue }
    if (TECH.test(s)) continue; const g = groupOf(raw); if (g) { o.group ??= g; word ||= bare(raw); continue }
    if (s.length <= 32 && s.split(' ').length <= 4 && !/[؛;:]/.test(s) && (!names.length || c.size > names[0].size * 0.97)) names.push({ s, size: c.size }); else notes.push(s)
  }
  o.name = names[0]?.s ?? word; o.role = [...names.slice(1).map(n => n.s), ...notes].join(' · ').slice(0, 300); return o
}
const COL: [string, RegExp][] = [['code', /^(ال)?كود|^hex|^code|^value|^قيمة/i], ['share', /نسبة|^%|share|ratio|proportion|percent/i], ['meaning', /معنى|يرمز|meaning|mood|feeling/i], ['why', /لماذا|سبب|\bwhy\b|reason/i], ['ban', /ممنوع|يمنع|avoid|don.?t|forbidden/i], ['group', /مجموعة|نوع|group|type|category/i], ['role', /دور|استخدام|وظيفة|role|\buse|usage|purpose|function/i], ['name', /^(ال)?(لون|اسم)|name|colou?r|swatch/i]]
const near = (a: Cell, b: Cell) => Math.min(Math.abs(a.x - b.x), Math.abs(a.r - b.r), Math.abs(a.x + a.r - b.x - b.r) / 2)

function pageColors(cs: Cell[], page: number, put: (hex: string, q: number, p: Part) => void) {
  const main: { c: Cell; hex: string }[] = [], hexed = cs.some(c => codes(c.s).some(f => !f.rgb))
  for (const c of cs) {
    const found = codes(c.s).filter(f => !hexed || !f.rgb); // RGB lines beside a printed code only repeat it if (!found.length) continue
    if (found.length === 1 && without(c.s).length <= 32) { main.push({ c, hex: found[0].hex }); continue }
    let from = 0; for (const f of found) { const before = digits(c.s).slice(from, f.at), m = /([A-Z][\w'’-]*(?: [A-Z][\w'’-]*){0,2})\s*[:(–-]?\s*$/.exec(before); from = f.at + f.len; put(f.hex, m && m[1].length > 2 && !TECH.test(m[1]) ? 1 : 0, m && !TECH.test(m[1]) ? { name: m[1] } : {}) }
  }
  const done = new Set<Cell>()
  for (const h of cs.filter(c => COL[0][1].test(c.s) && c.s.length < 20 && !codes(c.s).length)) {
    const head = cs.filter(c => Math.abs(c.y - h.y) < 4).sort((a, b) => (AR.test(h.s) ? b.r - a.r : a.x - b.x)); if (head.length < 2) continue
    const rows: typeof main = []; for (const m of main.filter(m => m.c.y < h.y - 3 && near(m.c, h) < 40 && !done.has(m.c)).sort((a, b) => b.c.y - a.c.y)) { const last = rows[rows.length - 1]?.c.y ?? h.y, gap = rows.length > 1 ? (rows[0].c.y - last) / (rows.length - 1) : 60; if (last - m.c.y > Math.max(60, gap * 2.6)) break; rows.push(m) }
    if (!rows.length) continue
    const pitch = rows.length > 1 ? Math.min(...rows.slice(1).map((r, i) => rows[i].c.y - r.c.y)) : 24, kind = (x: Cell) => COL.find(([, r]) => r.test(x.s))?.[0]
    rows.forEach(r => { done.add(r.c); const by: Record<string, string[]> = {}
      const mine = cs.filter(c => c !== r.c && c.y < h.y - 3 && Math.abs(c.y - r.c.y) < pitch * 0.55 && !rows.some(o => o !== r && Math.abs(o.c.y - c.y) < Math.abs(r.c.y - c.y))).sort((a, b) => b.y - a.y)
      const cols = new Map<Cell, string[]>(); for (const c of mine) { const k = [...head].sort((a, b) => near(c, a) - near(c, b))[0]; cols.set(k, [...(cols.get(k) ?? []), c.s]) }
      for (const x of head) { const v = cols.get(x)?.join(' '); if (v) (by[kind(x) ?? 'role'] ??= []).push(v) }
      const extra = without(r.c.s), name = by.name?.[0] ?? extra, g = groupOf(by.group?.[0] ?? '') ?? groupOf(name); put(r.hex, 3, { name, group: g, share: pct(by.share?.join(' ') ?? ''), role: (by.role ?? []).join(' · ').slice(0, 300), meaning: (by.meaning ?? []).join(' ').slice(0, 300), why: (by.why ?? []).join(' ').slice(0, 500) }) })
  }
  const rest = main.filter(m => !done.has(m.c)), taken = new Set(rest.map(m => m.c)), free = cs.filter(c => !taken.has(c) && !codes(c.s).some(f => !f.rgb) && c.s.length < 160)
  const rows: (typeof main)[] = []; for (const m of [...rest].sort((a, b) => b.c.y - a.c.y || a.c.x - b.c.x)) { const r = rows.find(r => Math.abs(r[0].c.y - m.c.y) < 5); if (r) r.push(m); else rows.push([m]) }
  rows.forEach((row, i) => {
    row.sort((a, b) => a.c.x - b.c.x); const y = row[0].c.y, up = i ? rows[i - 1][0].c.y - y : 1e9, dn = i < rows.length - 1 ? y - rows[i + 1][0].c.y : 1e9
    if (row.length === 1 && Math.min(up, dn) < 45 || row.length === 1 && free.filter(c => Math.abs(c.y - y) < 4).length > 1) { const same = free.filter(c => Math.abs(c.y - y) < Math.min(6, up / 2, dn / 2)); if (same.length || without(row[0].c.s)) return put(row[0].hex, 2, describe([row[0].c, ...same])) }
    const gap = Math.min(up, dn), band = free.filter(c => Math.abs(c.y - y) < Math.min(70, gap * 0.55)); let best: Cell[][] = row.map(() => []), top = -1
    const width = row.length > 1 ? Math.min(...row.slice(1).map((m, k) => m.c.x - row[k].c.x)) : 170
    for (const [lo, hi] of [(m: typeof row[0]) => [m.c.x - 6, m.c.x + width - 6], (m: typeof row[0]) => [m.c.r - width + 6, m.c.r + 6], (m: typeof row[0]) => [(m.c.x + m.c.r - width) / 2, (m.c.x + m.c.r + width) / 2]].map(f => [(m: typeof row[0]) => f(m)[0], (m: typeof row[0]) => f(m)[1]])) {
      const sets = row.map(m => band.filter(c => c.x >= lo(m) && c.r <= hi(m))), score = sets.filter(l => l.length).length * 100 + sets.reduce((n, l) => n + l.length, 0); if (score > top) { top = score; best = sets }
    }
    row.forEach((m, k) => put(m.hex, 2, describe([m.c, ...best[k]])))
  })
}

export const FAMILIES = ['Noto Kufi Arabic', 'Noto Sans Arabic', 'Noto Naskh Arabic', 'IBM Plex Sans Arabic', 'IBM Plex Sans', 'IBM Plex Mono', 'Noto Serif', 'Noto Sans', 'Inter', 'Liberation Serif', 'Liberation Sans', 'Cairo', 'Tajawal', 'Almarai', 'Amiri', 'Changa', 'El Messiri', 'Readex Pro', 'Lexend', 'Alexandria', 'Rubik', 'Reem Kufi', 'Markazi Text', 'Mada', 'Lateef', 'Scheherazade New', 'Baloo Bhaijaan 2', 'Vazirmatn', 'DIN Next Arabic', '29LT Bukra', 'GE SS Two', 'Frutiger Arabic', 'Helvetica Neue', 'Helvetica', 'Arial', 'Roboto', 'Open Sans', 'Montserrat', 'Poppins', 'Lato', 'Playfair Display', 'Raleway', 'Nunito', 'Work Sans', 'DM Sans', 'DM Serif Display', 'Manrope', 'Space Grotesk', 'Oswald', 'Merriweather', 'Source Sans Pro', 'Futura', 'Gotham', 'Avenir', 'Proxima Nova', 'Garamond', 'Georgia', 'Times New Roman', 'Bebas Neue']
const WEIGHT: [RegExp, number][] = [[/black|heavy|أسود/i, 900], [/extra ?bold|ultra ?bold/i, 800], [/semi ?bold|demi/i, 600], [/bold|عريض/i, 700], [/medium|متوسط/i, 500], [/extra ?light/i, 200], [/light|خفيف/i, 300]]
export const weightOf = (s: string) => WEIGHT.find(([r]) => r.test(s))?.[1] ?? 400
/** "BAAAAA+NotoKufiArabic-Bold" → Noto Kufi Arabic, 700. */
export function fontName(ps: string): { family: string; weight: number } {
  const n = ps.replace(/^[A-Z]{6}\+/, ''), f = n.replace(/[-,_ ]?(Regular|ExtraBold|SemiBold|DemiBold|Bold|Medium|ExtraLight|Light|Black|Heavy|Italic|Oblique|Roman|MT|PS|VF|Variable|wght)+$/gi, '').replace(/[-_,]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim(), k = f.replace(/ /g, '').toLowerCase()
  return { family: FAMILIES.find(x => x.replace(/ /g, '').toLowerCase() === k) ?? f, weight: weightOf(n) }
}
const ROLE: [FontRole, RegExp][] = [['heading', /عنوان|عناوين|headline|headers?\b|heading|\btitles?\b|display|\bh1\b/i], ['ui', /واجهة|أزرار|\bui\b|interface|button/i], ['body', /(^|\s|ال)(نص|نصوص|متن)|body|paragraph|\btext\b|\bcopy\b/i]]
const roleOf = (s: string) => ROLE.find(([, r]) => r.test(s))?.[0] ?? null

export function readPages(pages: Cell[][], fontOf: (id: string) => string = f => f): Guide {
  const got = new Map<string, { q: Record<string, number>; best: number; seq: number; c: GuideColor }>(); let seq = 0
  const votes = new Map<string, number>(), vote = (r: FontRole, f: string, w: number, n: number) => { const k = `${r}|${f}|${w}`; votes.set(k, (votes.get(k) ?? 0) + n) }
  const use = new Map<string, { n: number; big: number }>(), sizes = new Map<number, number>(); let words = 0, tone = '', px: number | null = null, mm: number | null = null; const logoPages: number[] = []
  for (const cs of pages) for (const c of cs) { words += c.s.length; const k = Math.round(c.size * 2) / 2; sizes.set(k, (sizes.get(k) ?? 0) + c.s.length) }
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10, own = new Set<string>()
  for (const cs of pages) for (const c of cs) { const id = fontOf(c.font), f = id ? fontName(id) : null; if (!f || !/^[A-Za-z]/.test(f.family) || /^g_d\d|^(Type3|CIDFont)/i.test(f.family)) continue; if (f.family.length > 3) own.add(f.family); const k = `${f.family}|${f.weight}`, u = use.get(k) ?? { n: 0, big: 0 }; u.n += c.s.length; if (c.size >= body * 1.4) u.big += c.s.length; use.set(k, u) }
  const fams = [...new Set([...FAMILIES, ...own])].sort((a, b) => b.length - a.length), famRe = new RegExp(`(?<![A-Za-z])(${fams.map(f => f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s?')).join('|')})(?![a-z])((?:[\\s-]*(?:extra|semi|demi|ultra)?\\s?(?:regular|medium|bold|black|light|heavy))?)`, 'gi')
  pages.forEach((cs, i) => {
    const page = i + 1
    pageColors(cs, page, (hex, q, p) => {
      const e = got.get(hex) ?? { q: {}, best: -1, seq: seq++, c: { hex, name: '', group: null, share: null, role: '', meaning: '', why: '', page, loose: false } as GuideColor }
      for (const [k, v] of Object.entries(p)) if (v !== null && v !== '' && v !== undefined && q > (e.q[k] ?? -1)) { e.q[k] = q; (e.c as any)[k] = v }
      if (q > e.best) { e.best = q; e.c.page = page; e.seq = seq++ }; got.set(hex, e)
    })
    for (const c of cs) {
      const hits = [...c.s.matchAll(famRe)]; if (hits.length && c.s.length < 200) {
        let from = 0; hits.forEach((m, n) => { const fam = fams.find(f => f.replace(/ /g, '').toLowerCase() === m[1].replace(/\s/g, '').toLowerCase())!, before = c.s.slice(from, m.index), label = before.split(/[·.|/+]/).pop()!; from = m.index + m[0].length
          let r = roleOf(label); if (!r && /\/|\+/.test(before)) r = null; else if (!r) { const row = cs.filter(o => o !== c && Math.abs(o.y - c.y) < 5 && o.s.length < 26).sort((a, b) => Math.min(Math.abs(a.x - c.r), Math.abs(c.x - a.r)) - Math.min(Math.abs(b.x - c.r), Math.abs(c.x - b.r))); r = row.map(o => roleOf(o.s)).find(Boolean) ?? null; if (!r) { const above = cs.filter(o => o.y > c.y && o.y - c.y < 45 && near(o, c) < 14 && o.s.length < 40).sort((a, b) => a.y - b.y)[0]; r = above ? roleOf(above.s) : null } }
          if (r) vote(r, fam, weightOf(m[2]) === 400 && !m[2] ? (r === 'heading' ? 700 : 400) : weightOf(m[2]), n ? 1 : 2); if (/serif/i.test(fam) && !/sans/i.test(fam)) vote('serif', fam, 400, 1) }) }
      if (!tone) { const m = /^[•\-\s]*(?:نبرة (?:الصوت|البراند|العلامة)|tone of voice|brand voice|voice (?:and|&) tone|our voice|our tone)\s*[:：—–-]\s*(.{3,})$/i.exec(c.s); if (m) tone = m[1]
        else if (/^[\d.\s—–-]*(نبرة (الصوت|البراند|العلامة)|tone of voice|brand voice|voice (and|&) tone|our voice|our tone)$/i.test(c.s)) { const row = cs.find(o => o !== c && Math.abs(o.y - c.y) < 4 && Math.min(Math.abs(o.x - c.r), Math.abs(c.x - o.r)) < 120); if (row && c.size < body * 1.2) tone = row.s; else if (c.size >= body * 1.2) { const l: Cell[] = []; for (const o of cs.filter(o => o.y < c.y && near(o, c) < 30).sort((a, b) => b.y - a.y)) { const p = l[l.length - 1]; if (p ? p.y - o.y > p.size * 2.2 || Math.abs(o.size - p.size) > 1 : c.y - o.y > c.size * 5) break; l.push(o) } tone = l.map(o => o.s).join(' ') } } }
      if (/لوجو|شعار|logo/i.test(c.s)) { if (c.size >= body * 1.25 && !logoPages.includes(page)) logoPages.push(page); if (/أقل|أدنى|minimum|\bmin\b/i.test(c.s) && !/أقل من|less than|below/i.test(c.s)) { const t = digits(c.s), a = /(\d{1,3})\s*px|px\s*(\d{1,3})/i.exec(t), b = /(\d{1,3})\s*mm|mm\s*(\d{1,3})/i.exec(t); if (a) px ??= +(a[1] ?? a[2]); if (b) mm ??= +(b[1] ?? b[2]) } }
    }
  })
  const all = [...got.values()].sort((a, b) => b.best - a.best || a.seq - b.seq), named = all.filter(e => e.best >= 2 || e.best === 1 && e.c.name)
  // Once the guide gives colours a share or a group, a code without either is a passing mention, not a palette colour.
  const firm = named.filter(e => e.c.share !== null || e.c.group), real = firm.length >= 3 ? firm : named
  const colors = all.map(e => { const loose = real.length >= 2 && !real.includes(e); return { ...e.c, ...(loose ? { name: '', role: '' } : {}), loose } }).sort((a, b) => +a.loose - +b.loose)
  const pickFont = (r: FontRole): GuideFont | null => { const v = [...votes].filter(([k]) => k.startsWith(r + '|')).sort((a, b) => b[1] - a[1])[0]; if (v) { const [, family, w] = v[0].split('|'); return { role: r, family, weight: +w } } return null }
  const seen = [...use].map(([k, u]) => ({ family: k.split('|')[0], weight: +k.split('|')[1], ...u })), h = pickFont('heading') ?? (([x]) => x && x.big ? { role: 'heading' as const, family: x.family, weight: x.weight } : null)([...seen].sort((a, b) => b.big - a.big)), b = pickFont('body') ?? (([x]) => x ? { role: 'body' as const, family: x.family, weight: x.weight } : null)([...seen].sort((a, b) => b.n - a.n))
  return { colors, fonts: [h, b, pickFont('ui'), pickFont('serif')].filter(x => x !== null), tone: tone.slice(0, 200), logo: { px, mm }, logoPages, words }
}

/** The caption printed under a logo: its name and its smallest sizes. */
export function caption(cs: Cell[], b: { x: number; y: number; r: number }) {
  const mid = (b.x + b.r) / 2, half = Math.max(45, (b.r - b.x) / 2 + 12), l: Cell[] = []
  for (const c of cs.filter(c => c.y < b.y + 4 && b.y - c.y < 70 && Math.abs((c.x + c.r) / 2 - mid) < half && c.r - c.x < 220).sort((a, b) => b.y - a.y)) { const p = l[l.length - 1]; if (p && p.y - c.y > 24) break; l.push(c) }
  const t = digits(l.map(c => c.s).join(' · ')), px = /(\d{1,3})\s*px/i.exec(t), mm = /(\d{1,3})\s*mm/i.exec(t), n = l.find(c => c.size >= Math.max(...l.map(x => x.size)) * 0.97)
  return { name: n && n.s.length <= 40 && !/\d\s*(px|mm)/i.test(n.s) ? n.s : '', px: px ? +px[1] : null, mm: mm ? +mm[1] : null }
}
