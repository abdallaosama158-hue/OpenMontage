import { afterAll, beforeAll, expect, it } from 'vitest'
import { writeFileSync, mkdirSync } from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
import { boot } from './helpers'
import { CATALOG } from '../shared/styles'
import { contrast } from '../shared/color'
import { applyFix, checkDoc, design as layout, restack } from '../shared/checks'
import { layoutText, render } from '../shared/render'
import { missingFor } from '../shared/compose'
import { RATIOS } from '../shared/constants'
import { loadKit } from '../server/kit'
import type { Ratio, Template } from '../shared/types'

let t: Awaited<ReturnType<typeof boot>>
beforeAll(async () => { t = await boot(); for (const p of ['bars', 'curve', 'badge']) await t.api('POST', `${t.B}/library`, { name: p, category: 'shape', primitive: p, function: 'يخدم التكوين', why: 'اختبار' }) })
afterAll(async () => { await t.app.close(); await t.db.close() })

it('has 26 styles and the contrast table from the spec', () => {
  expect(CATALOG).toHaveLength(26); expect(new Set(CATALOG.map(c => c.slug)).size).toBe(26)
  for (const [a, b, r] of [['#141413', '#F4F1EA', 16.3], ['#2B59FF', '#F4F1EA', 4.7], ['#B8B3A8', '#F4F1EA', 1.9], ['#C49E76', '#141413', 7.5], ['#2C2D2B', '#FAF8F3', 13.0]] as const) expect(contrast(a, b)).toBeCloseTo(r, 0)
})
it('stops a style whose library element is missing', async () => { const k = await loadKit(t.db.q, t.brand), s = k.styles.find(x => x.slug === 'constructivist')!; expect(missingFor(s, k)).toBeNull(); expect(missingFor(s, { ...k, elements: k.elements.filter(e => e.primitive !== 'bars') })?.message).toContain('أشرطة مائلة') })
it('every style × template × ratio leaves the composer without a hard failure', async () => {
  await t.db.q('update brands set allowed_styles=$2::jsonb where id=$1', [t.brand, JSON.stringify(CATALOG.map(c => c.slug))])
  const photo = { ...(await t.photo()), ready: true }, k = await loadKit(t.db.q, t.brand), bad: string[] = [], out = process.env.SHEET
  const env = await t.files.env(t.brand, [{ photo, elements: k.elements.map(e => ({ src: e.file_url })), logo: null } as any])
    const sheet = createCanvas(26 * 170, 4 * 310), sx = sheet.getContext('2d'); let n = 0
  for (const [ri, ratio] of (['4:5', '1:1', '9:16', '16:9'] as Ratio[]).entries()) for (const [ci, c] of CATALOG.entries()) for (const [ti, template] of c.definition.params.templates.entries()) {
    const style = k.styles.find(s => s.slug === c.slug)!, d = layout({ ratio, style, template: template as Template, kit: k, content: { headline: 'قهوة الصباح وصلت', sub: 'متاحة الآن بكمية محدودة', cta: 'اطلبها اليوم' }, photo: template === 'type' ? null : photo, env }); n++
    const r = checkDoc(d, k, env, 'instagram').results.filter(x => ['stop', 'warn'].includes(x.verdict)); if (r.length) bad.push(`${c.slug}/${template}/${ratio}: ${r.map(x => x.id + ' ' + x.detail).join(' | ')}`)
    if (out && ti === ri % c.definition.params.templates.length) { const R = RATIOS[ratio], s = Math.min(160 / R.w, 300 / R.h), o = createCanvas(Math.round(R.w * s * 2), Math.round(R.h * s * 2)); render(o.getContext('2d'), d, env, { scale: s * 2 }); sx.drawImage(o, ci * 170, ri * 310, R.w * s, R.h * s) }
  }
  if (out) { mkdirSync(out, { recursive: true }); writeFileSync(`${out}/sheet.png`, await sheet.encode('png')) }
  console.log(n, 'compositions'); expect(bad).toEqual([])
})
it('each fix repairs what it names', async () => {
  const k = await loadKit(t.db.q, t.brand), d = await t.design('minimal', '4:5', 'type', null), env = await t.files.env(t.brand, [d]), v = (x: any, id: string) => checkDoc(x, k, env, 'instagram').results.find(r => r.id === id)!.verdict
  const cases: [string, any][] = [['colors', { ...d, bg: '#F4F1E0' }], ['fonts', { ...d, texts: d.texts.map(x => ({ ...x, font: 'Arial' })) }], ['logo', { ...d, logo: { ...d.logo!, v: 'middle', h: 'center' } }], ['safe', { ...d, texts: d.texts.map(x => ({ ...x, x: -500 })) }], ['contrast', { ...d, texts: d.texts.map(x => ({ ...x, color: '#B8B3A8' })) }], ['accent', { ...d, panels: [{ x: 0, y: 1000, w: 1080, h: 300, color: '#2B59FF' }] }]]
  for (const [id, x] of cases) { expect(v(x, id), id).not.toBe('pass'); expect(v(applyFix(id, x, k, env), id), 'fixed ' + id).toBe('pass') }
})
it('a longer headline pushes its neighbours instead of covering them', async () => {
  const photo = { ...(await t.photo()), ready: true }, k = await loadKit(t.db.q, t.brand), env = await t.files.env(t.brand, [{ photo, elements: k.elements.map(e => ({ src: e.file_url })), logo: null } as any]), bad: string[] = [], ctx = env.canvas(8, 8).getContext('2d')
  for (const ratio of ['4:5', '16:9'] as Ratio[]) for (const c of CATALOG) for (const template of c.definition.params.templates) {
    const style = k.styles.find(s => s.slug === c.slug)!, d = layout({ ratio, style, template: template as Template, kit: k, content: { headline: 'قهوة الصباح', sub: 'متاحة الآن بكمية محدودة', cta: 'اطلبها اليوم' }, photo: template === 'type' ? null : photo, env })
    const h = d.texts.find(x => x.id === 'headline')!, before = layoutText(ctx, h).box; h.text = 'قهوة الصباح\nجاهزة قبلك\nكل يوم'; restack(d, ctx, { id: 'headline', before })
    const r = checkDoc(d, k, env, 'instagram').results.find(x => x.id === 'safe')!; if (r.verdict !== 'pass') bad.push(`${c.slug}/${template}/${ratio}: ${r.detail}`)
  }
  expect(bad).toEqual([])
})
