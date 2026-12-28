import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { loadImage } from '@napi-rs/canvas'
import { CATALOG } from '../shared/styles'
import { BUILTIN_FONTS, DEFAULT_STYLES } from '../shared/constants'
import type { Q } from './db'
import type { Files } from './files'
import { audit, J } from './lib'

export async function seedStyles(q: Q) {
  for (const c of CATALOG) {
    const def = J({ ...c.definition, name_en: c.name_en, group: c.group })
    const [s] = await q("insert into styles(name,slug,origin,definition) values($1,$2,'builtin',$3::jsonb) on conflict(slug) where brand_id is null do update set name=excluded.name returning id, definition", [c.name, c.slug, def])
    const [v] = await q('select version, definition from style_versions where style_id=$1 order by version desc limit 1', [s.id])
    // jsonb reorders keys, so compare structurally.
    if (!v || canon(v.definition) !== canon(JSON.parse(def))) { await q('update styles set definition=$2::jsonb where id=$1', [s.id, def]); await q('insert into style_versions(style_id,version,definition) values($1,$2,$3::jsonb)', [s.id, (v?.version ?? 0) + 1, def]) }
  }
}
const canon = (v: any): string => (Array.isArray(v) ? `[${v.map(canon)}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => k + ':' + canon(v[k]))}}` : JSON.stringify(v))
export const builtinFont = (family: string) => { const f = BUILTIN_FONTS.find(b => b.family === family); return f ? `builtin:${f.file}` : null }

/** The first brand in the app. Values are the ones printed in the specification; nothing here is sample activity. */
export async function seedPicky(q: Q, files: Files, assets: string, actor: string, tz: string) {
  const [b] = await q('insert into brands(name,slug,industry,audience,markets,tone,timezone,allowed_styles) values($1,$2,$3,$4,$5,$6,$7,$8::jsonb) returning id', ['بيكي ستوديو', 'picky', 'استوديو براندات', 'أصحاب المشاريع', '', 'هادئة ومباشرة', tz, J([...DEFAULT_STYLES, 'minimal', 'swiss', 'bold-promo'])])
  const [v] = await q("insert into identity_versions(brand_id,version,approved_at,note) values($1,1,now(),'لوحة بيكي الرسمية') returning id", [b.id])
  const colors: any[] = [
    ['Warm Bone', '#F4F1EA', 'surface', 'خلفية كل شاشة', 'هدوء', 'الخلفية الأساسية للويب والورق القطني', 54, ['موقع', 'تغليف', 'منشور'], ['كنص أساسي']],
    ['Ink Black', '#141413', 'primary', 'النص الأساسي، الهيدر، الأزرار', 'تحكّم', 'اللوجو والعناوين والأزرار الرئيسية', 30, ['منشور', 'موقع', 'طباعة'], []],
    ['Washed Charcoal', '#2C2D2B', 'secondary', 'النص الثانوي، اللوحات الداكنة', 'حرفة', 'الأسطح الداكنة والأغلفة', 10, ['أغلفة', 'منشور'], ['على خلفية داكنة']],
    ['Oat Linen', '#E5DEC9', 'shade', 'بلوك الملاحظة، التظليل الخفيف', 'دفء', 'الكروت الثانوية وبلوكات الملاحظات', 5, ['منشور', 'موقع'], ['كنص أساسي']],
    ['Stone Grey', '#B8B3A8', 'border', 'الحدود، الخطوط، الكابشن', 'هدوء', 'الخطوط الفاصلة والشبكة والكابشنز', 5, ['منشور', 'موقع'], ['كنص أساسي']],
    ['Raw Kraft', '#C49E76', 'warm', 'لمسة مادية نادرة، لا تُستخدم كنص', 'مادة', 'كراتين الشحن ولمسات التغليف', 3, ['تغليف'], ['كنص أساسي']],
    ['Click Cobalt', '#2B59FF', 'accent', 'الإجراء الأساسي، العنصر النشط، التمييز', 'نقرة', 'نقطة رقمية واحدة: تفاعل، تركيز، مؤشّر', 5, ['منشور', 'موقع'], ['خلفية مساحة كبيرة']],
  ]
  const key: Record<string, string> = {}
  for (const [i, c] of colors.entries()) { const [r] = await q(`insert into palette_colors(brand_id,identity_version_id,key,position,name,hex,"group",role,meaning,why,share_pct,allowed_in,forbidden_in) values($1,$2,gen_random_uuid(),$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb) returning key`, [b.id, v.id, i, ...c.slice(0, 7), J(c[7]), J(c[8])]); key[c[0]] = r.key }
  for (const [f, w, r] of [['Noto Kufi Arabic', 700, 'heading'], ['Noto Sans Arabic', 400, 'body'], ['Inter', 600, 'ui'], ['Liberation Serif', 400, 'serif']] as const) await q('insert into font_assets(brand_id,family,weight,role,file_url) values($1,$2,$3,$4,$5)', [b.id, f, w, r, builtinFont(f)])

  const el = async (name: string, category: string, o: any) => {
    const [e] = await q('insert into library_elements(brand_id,name,category,file_url,primitive,importance,state,protected,function,why,allowed_in,forbidden_in,tags) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$13::jsonb) returning id', [b.id, name, category, o.file ?? null, o.prim ?? null, o.imp ?? 4, o.state ?? 'approved', !!o.prot, o.fn, o.why, J(o.in ?? ['منشور']), J(o.no ?? []), J(o.tags ?? [])])
    for (const c of o.colors ?? ['Ink Black']) await q('insert into element_colors(brand_id,element_id,color_id) values($1,$2,$3)', [b.id, e.id, key[c]])
    return e.id as string
  }
  const logo = async (name: string, variant: string, src: string | null, mm: number, px: number, bg: string, o: any) => {
    let file = null, aspect = 1
    if (src) { const d = await readFile(join(assets, src)), i = await loadImage(d); aspect = i.width / i.height; file = await files.put(b.id, 'png', d) }
    const id = await el(name, 'logo', { ...o, file, prot: true, state: src ? 'approved' : 'draft' })
    await q('insert into logo_assets(brand_id,element_id,variant,min_print_mm,min_digital_px,allowed_backgrounds,aspect) values($1,$2,$3,$4,$5,$6,$7)', [b.id, id, variant, mm, px, bg, aspect]); return id
  }
  const full = await logo('اللوجو الكامل', 'full', 'logo-full.png', 32, 120, 'light', { imp: 5, fn: 'يعرّف البراند كاملاً: علامة واسم بلغتين', why: 'النسخة الرسمية الأولى للعلامة', in: ['منشور', 'موقع', 'طباعة'], no: ['على خلفية داكنة'], tags: ['لوجو'], colors: ['Ink Black', 'Warm Bone'] })
  const mark = await logo('العلامة المفردة', 'mark', 'logo-mark.png', 12, 32, 'light', { imp: 4, fn: 'علامة صغيرة حيث لا يتسع اللوجو الكامل', why: 'P والطير المؤشّر محفوران معاً', in: ['أيقونة التطبيق', 'فافيكون', 'منشور'], no: ['على خلفية داكنة'], tags: ['لوجو', 'صغير'], colors: ['Ink Black', 'Warm Bone'] })
  const inv = await logo('النسخة الداكنة', 'inverted', 'logo-inverted.png', 32, 120, 'dark', { imp: 5, fn: 'اللوجو الكامل على الأسطح الداكنة', why: 'تحفظ التباين حين تكون الخلفية فحمية', in: ['منشور', 'أغلفة'], no: ['على خلفية فاتحة'], tags: ['لوجو', 'داكن'], colors: ['Warm Bone', 'Ink Black'] })
  const bird = await logo('الطير المؤشّر', 'bird', null, 8, 16, 'light', { imp: 5, fn: 'يعمل كأيقونة تطبيق وفافيكون وعلامة صغيرة حيث لا يتسع اللوجو الكامل', why: 'عين دقيقة واختيار محسوب: الحرفة البشرية تلتقي بالمؤشّر الرقمي', in: ['أيقونة التطبيق', 'فافيكون'], no: ['تحت 16px', 'فوق صورة مزدحمة', 'بجانب نسخة لوجو أخرى'], tags: ['هندسي', 'بلا ملف'], colors: ['Ink Black', 'Warm Bone'] })
  await logo('الختم الدائري', 'seal', null, 25, 120, 'light', { imp: 3, fn: 'ختم للتغليف: أكياس، كراتين، تيجان', why: 'توقيع مادي ثنائي اللغة', in: ['تغليف'], no: ['موقع', 'الاستوديو'], tags: ['ختم', 'بلا ملف'] })
  await el('الخط الفاصل الرفيع', 'shape', { prim: 'rule', fn: 'يفصل الأقسام بهدوء', why: 'العمق يُصنع بالحدود لا بالظل', tags: ['هادي'], colors: ['Stone Grey', 'Ink Black'] })
  await el('إطار الصورة', 'shape', { prim: 'frame', fn: 'يحيط بالصورة ويثبّت حدودها', why: 'زوايا شبه حادة تعكس هوية هادئة', tags: ['هندسي'] })
  await el('بلوك التظليل', 'shape', { prim: 'block', fn: 'يملأ خلفية الملاحظة أو النقاط', why: 'يميّز الثانوي بلا لون صارخ', tags: ['هادي'], colors: ['Oat Linen'] })
  await el('الشبكة السويسرية', 'shape', { prim: 'grid', fn: 'تظهر أثر الأعمدة في التكوين', why: 'النظام جزء من شكل البراند', tags: ['هندسي'], colors: ['Stone Grey'] })
  for (const [n, p, f] of [['أيقونة المؤشّر', 'cursor', 'تشير إلى إجراء رقمي'], ['أيقونة الكوب', 'cup', 'ترمز إلى الضيافة والمشروبات'], ['أيقونة الحقيبة', 'bag', 'ترمز إلى الشراء'], ['أيقونة الوقت', 'clock', 'ترمز إلى الموعد والمدة'], ['أيقونة الصح', 'check', 'تؤكد نقطة أو خطوة'], ['أيقونة النجمة', 'star', 'تميّز ما يستحق الانتباه']]) await el(n, 'icon', { prim: `icon:${p}`, fn: f, why: 'مجموعة خطية واحدة بوزن واحد، بلا تعبئة ولا ظل', tags: ['خطي'], no: ['تحت 16px'] })
  await el('عنوان عربي هندسي', 'type', { fn: 'يثبّت العنوان ويقود العين', why: 'الكوفي الهندسي صوت البراند العربي', tags: ['عنوان'], colors: ['Ink Black'] })
  await el('عنوان لاتيني سيريف', 'type', { fn: 'يحمل العنوان الإنجليزي', why: 'يقابل اللوجو اللاتيني بنفس الروح', tags: ['عنوان'] })
  await el('كابشن متباعد', 'type', { fn: 'يكتب التصنيفات اللاتينية الصغيرة بتباعد +0.12em', why: 'إيقاع هادئ للنص التقني', tags: ['كابشن'] })
  await el('رقم كبير', 'type', { fn: 'يعرض السعر أو الإحصائية', why: 'الرقم رسالة وحده', tags: ['رقم'] })
  await el('خلفية عاجية', 'photo', { fn: 'تعزل المنتج على سطح هادئ', why: 'تطابق خلفية البراند', tags: ['تصوير'], colors: ['Warm Bone'] })
  await el('تباين عالٍ', 'photo', { fn: 'يوضح حدود المنتج', why: 'الوضوح قبل الزينة', tags: ['تصوير'] })
  await el('لقطة مقرّبة على الملمس', 'photo', { fn: 'تُظهر الخامة', why: 'الحرفة تُرى من قرب', tags: ['تصوير', 'ملمس'] })
  await el('الشبكة المائلة الهادئة', 'pattern', { prim: 'pattern-grid', fn: 'يملأ الخلفية بتكرار مايل خافت', why: 'امتداد للشبكة بلا ضجيج', tags: ['خلفية'], colors: ['Stone Grey', 'Ink Black'] })
  for (const [x, y, r] of [[full, inv, 'يُستبدل به'], [full, mark, 'يُستبدل به'], [bird, mark, 'يُستبدل به']] as const) for (const [p, s] of [[x, y], [y, x]]) await q('insert into element_relations(brand_id,element_id,related_id,relation) values($1,$2,$3,$4)', [b.id, p, s, r])
  await audit(q, b.id, actor, 'أنشأ البراند', 'brand', b.id, null, { name: 'بيكي ستوديو' })
  return b.id as string
}
