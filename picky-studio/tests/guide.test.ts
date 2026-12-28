import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { fromHsl, hsl, readHex } from '../shared/color'
import { freeGroup } from '../shared/constants'
import { caption, cells, codes, fontName, readPages } from '../shared/guide'

async function read(name: string) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(new URL(`./guides/${name}.pdf`, import.meta.url))), verbosity: 0 } as any).promise, pages = []
  for (let p = 1; p <= doc.numPages; p++) pages.push(cells((await (await doc.getPage(p)).getTextContent()).items.filter((i: any) => i.str).map((i: any) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, size: Math.hypot(i.transform[2], i.transform[3]), font: i.fontName }))))
  return readPages(pages, () => '')
}
const row = (c: any) => [c.hex, c.name, c.group, c.share, c.role]

test('an Arabic guide gives every colour its name, group, share, role and meaning', async () => {
  const g = await read('ar')
  expect(g.colors.map(row)).toEqual([['#4B2E1E', 'بني محمص', 'primary', 30, 'النصوص والعناوين'], ['#FFF6E5', 'كريمي', 'surface', 55, 'خلفية المنشورات'], ['#F28C28', 'برتقالي الشمس', 'accent', 5, 'الأزرار والعروض']])
  expect(g.colors.map(c => c.meaning)).toEqual(['الدفء والأصالة', 'الراحة', 'الطاقة'])
  expect(g.fonts).toEqual([{ role: 'heading', family: 'Cairo', weight: 700 }, { role: 'body', family: 'Tajawal', weight: 400 }]); expect(g.tone).toBe('هادئة، قريبة من الناس، بلا مبالغة'); expect(g.logo).toEqual({ px: 20, mm: 8 })
})
test('an English guide laid out as cards reads the same way', async () => {
  const g = await read('en_cards')
  expect(g.colors.map(row)).toEqual([['#0A7E8C', 'Deep Teal', 'primary', 60, 'Buttons and headlines'], ['#1B1B3A', 'Midnight', 'secondary', 20, 'Dark panels'], ['#F3E9DC', 'Sand', 'surface', 15, 'Page background'], ['#FF6B5E', 'Coral Pop', 'accent', 5, 'Calls to action only']])
  expect(g.tone).toBe('Warm, direct and a little playful. We never shout.'); expect(g.logo).toEqual({ px: 24, mm: 10 }); expect(g.logoPages).toEqual([1])
})
test('a guide with RGB values only', async () => { expect((await read('en_rgb')).colors.map(row)).toEqual([['#14532D', 'Forest', null, null, 'Main text and logo'], ['#FAF5E6', 'Cream', null, null, 'Backgrounds'], ['#D4A017', 'Gold', null, null, 'Highlights']]) })
test('colour codes are found however they are written, and order numbers are not colours', () => {
  expect(codes('Teal #0a7e8c و FAF8F3# و').map(c => c.hex)).toEqual(['#0A7E8C', '#FAF8F3']); expect(codes('HEX: 2B59FF')[0].hex).toBe('#2B59FF'); expect(codes('R: 43 G: 89 B: 255')[0].hex).toBe('#2B59FF')
  expect(codes('Order 123456')).toEqual([]); expect(codes('#1234567')).toEqual([]); expect(codes('RGB 300, 20, 10')).toEqual([])
})
test('logo captions and font file names', () => {
  const at = (s: string, y: number, size = 7) => ({ s, x: 10, r: 60, y, size, font: '' })
  expect(caption([at('Bird mark', 90, 9), at('8mm · 16px', 80), at('far away 99px', 10)], { x: 0, r: 70, y: 100 })).toEqual({ name: 'Bird mark', px: 16, mm: 8 })
  expect(fontName('BAAAAA+NotoKufiArabic-Bold')).toEqual({ family: 'Noto Kufi Arabic', weight: 700 }); expect(fontName('Inter-SemiBold').weight).toBe(600)
})
test('typed and pasted colours', () => {
  for (const v of ['0a7e8c', '#0A7E8C', '##0a7e8c', ' #0A7E8C ', 'rgb(10, 126, 140)', '10 126 140', '١٠، ١٢٦، ١٤٠']) expect(readHex(v)).toBe('#0A7E8C')
  expect(readHex('#abc')).toBe('#AABBCC'); for (const v of ['', '#', '0a7e8', 'blue', 'rgb(300,1,1)']) expect(readHex(v)).toBeNull()
  for (const h of ['#000000', '#FFFFFF', '#FF0000', '#00FF00', '#0000FF']) expect(fromHsl(...hsl(h))).toBe(h)
})
test('a new colour goes to a group that has room', () => { const p: any[] = []; for (let g = freeGroup(p); g; g = freeGroup(p)) p.push({ group: g }); expect(p.length).toBe(13); expect(p[0].group).toBe('primary'); expect(freeGroup([{ group: 'primary', state: 'approved' }, { group: 'surface' }])).toBe('secondary') })
