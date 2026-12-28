import type { StyleDef, StyleParams, Template } from './types'
const base: StyleParams = {
  headline: 84, body: 34, weight: 700, font: 'heading', tracking: 0, leading: 1.35, align: 'right', margin: 0, gap: 'medium', bg: 'surface', ink: 'auto',
  photoShape: 'rect', photoFx: 'none', scrim: false, ornaments: [], accentUse: 'none', logoV: 'bottom', logoH: 'left', logoScale: 0.11, templates: ['stack', 'space', 'strip', 'type'],
}
const IDN = 'اللوجو في موضع من المواضع التسعة بمساحته الحرة، والألوان من اللوحة فقط، والخطوط من العائلات المعتمدة.'
type Extra = Partial<Pick<StyleDef, 'requires' | 'requires_font' | 'needs_ready_photo' | 'identity'>>
/** [defines, type, grid, spacing, photo, color, ornament, good_for, fails_when] */
type Card = [string, string, string, string, string, string, string, string, string]
export interface CatalogStyle { slug: string; name: string; name_en: string; group: string; definition: StyleDef }
const s = (group: string, slug: string, name_en: string, name: string, c: Card, p: Partial<StyleParams>, x: Extra = {}): CatalogStyle => ({
  slug, name, name_en, group,
  definition: { defines: c[0], type: c[1], grid: c[2], spacing: c[3], photo: c[4], color: c[5], ornament: c[6], good_for: c[7], fails_when: c[8], identity: x.identity ?? IDN, params: { ...base, ...p }, ...x },
})
const G1 = 'الحد الأدنى والهندسي', G2 = 'تحريري وفاخر', G3 = 'صاخب وتجريبي', G4 = 'رقمي ومعاصر', G5 = 'دافئ ويدوي', G6 = 'تجاري مباشر'
export const STYLE_GROUPS = [G1, G2, G3, G4, G5, G6]
const T = (...t: Template[]) => t

export const CATALOG: CatalogStyle[] = [
  s(G1, 'minimal', 'Minimal', 'أدنى', ['عنصر واحد في المركز، فراغ واسع، لا زخرفة.', 'عائلة واحدة بوزنين فقط.', 'عمود واحد، محاذاة وسط.', 'سخي، العنوان ربع الكتلة.', 'منتج معزول أو لا صورة.', 'السطح يتصدّر، والتمييز غائب.', 'لا شيء إطلاقاً.', 'وعي، بيان، منتج يكفي نفسه.', 'حين يصبح الفراغ أكبر من الرسالة نفسها.'],
    { headline: 64, weight: 500, align: 'center', margin: 72, gap: 'generous', photoShape: 'inset', logoH: 'center', logoScale: 0.09, templates: T('stack', 'type', 'space') }),
  s(G1, 'swiss', 'Swiss', 'سويسري', ['شبكة صارمة ومحاذاة يسارية وتدرّج بالمقاس.', 'عنوان ثقيل مقابل نص صغير.', '12 عموداً ظاهرة الأثر.', 'متوسط ومنضبط.', 'موضعية بحدود حادة.', 'أساسي على سطح، والتمييز خط واحد.', 'خط فاصل رفيع وشبكة.', 'رسالة رقمية أو إحصائية.', 'حين تُكسر المحاذاة مرة واحدة.'],
    { headline: 108, body: 28, weight: 700, align: 'left', leading: 1.2, ornaments: ['rule', 'grid'], accentUse: 'line', logoV: 'top', logoH: 'left', logoScale: 0.08 }),
  s(G1, 'constructivist', 'Constructivist', 'بنائي', ['أشكال هندسية مائلة وتكرار وألوان كتلية.', 'عنوان عريض مضغوط.', 'قطرية بزاوية ثابتة.', 'ضيّق.', 'مقصوصة على شكل هندسي.', 'أساسي وتمييز بكتل صريحة.', 'أشرطة مائلة من المكتبة.', 'إعلان، حدث، نداء.', 'حين تصبح الزوايا عشوائية.'],
    { headline: 116, weight: 900, leading: 1.2, gap: 'tight', photoShape: 'cut', photoFx: 'mono', ornaments: ['bars'], logoV: 'top' }, { requires: ['bars'] }),
  s(G1, 'type-led-mono', 'Type-led mono', 'طباعي أحادي', ['النص هو التصميم: كلمة واحدة كبيرة ولون واحد.', 'العنوان يملأ 60% من الإطار.', 'بلا صورة أصلاً.', 'ضيّق حول الكلمة.', 'غائبة بقرار.', 'لون واحد على سطح واحد.', 'لا شيء.', 'تفاعل، سؤال، رأي.', 'حين تُضاف صورة «لتزيين» الفراغ.'],
    { headline: 220, body: 30, weight: 900, leading: 1.15, bg: 'primary', logoScale: 0.08, templates: T('type') }),

  s(G2, 'editorial', 'Editorial', 'تحريري', ['تسلسل مجلة: عنوان كبير، عمودان، تنفّس محسوب.', 'عنوان معتمد كبير ونص بارتفاع سطر مريح.', 'عمودان غير متساويين.', 'متوسط إلى سخي.', 'أفقية عريضة أعلى الكتلة أو أسفلها.', 'سطح هادئ ونص أساسي.', 'خط فاصل رفيع.', 'وعي، عرض جديد، نص طويل.', 'حين يتجاوز النص ثلاثة أرباع المساحة.'],
    { headline: 92, body: 32, leading: 1.35, margin: 16, ornaments: ['rule'], logoV: 'top', logoH: 'left' }),
  s(G2, 'magazine-grid', 'Magazine grid', 'شبكة مجلة', ['أعمدة متعددة وكثافة معلومات وعناوين صغيرة.', 'عناوين صغيرة ثقيلة ونص ضيّق.', '3 إلى 4 أعمدة بفواصل.', 'ضيّق.', 'عدة صور بنفس النسبة.', 'سطح مع بلوك تظليل.', 'خطوط فاصلة.', 'عملاء محتملون، قوائم.', 'حين لا يبقى عنوان رئيسي واحد يقود العين.'],
    { headline: 64, body: 28, weight: 700, gap: 'tight', photoShape: 'multi', ornaments: ['rule', 'block'], logoV: 'top', logoH: 'left', logoScale: 0.08, templates: T('stack', 'strip', 'type') }),
  s(G2, 'luxury-serif', 'Luxury serif', 'فاخر سيريف', ['سيريف واسع وتتبّع كبير وفراغ سخي.', 'السيريف المعتمد للعنوان بتباعد 0.08em للاتيني.', 'عمود واحد بمحاذاة وسط.', 'سخي جداً.', 'تفصيل مقرّب على الملمس.', 'لون واحد هادئ.', 'لا شيء.', 'مبيعات لمنتج راقٍ.', 'حين يزيد التتبّع حتى تتفكك الكلمة.'],
    { headline: 76, body: 28, weight: 400, font: 'serif', tracking: 0.08, align: 'center', margin: 88, gap: 'generous', photoShape: 'inset', photoFx: 'soft', logoH: 'center', logoScale: 0.08 }, { requires_font: 'serif' }),
  s(G2, 'typographic-poster', 'Typographic poster', 'بوستر طباعي', ['كلمة تملأ الإطار بلا صورة أو بخلفية خافتة جداً.', 'أقصى حجم مسموح.', 'لا شبكة، تكوين واحد.', 'ضيّق.', 'خلفية بنسبة ظهور 15% كحد أقصى، أو بلا صورة.', 'أساسي على سطح.', 'لا شيء.', 'عرض جديد، اسم، تاريخ.', 'حين تُقصّ الحروف بشكل يمنع القراءة.'],
    { headline: 250, body: 32, weight: 900, leading: 1.1, align: 'center', gap: 'tight', logoH: 'center', logoScale: 0.08, templates: T('type') }),
  s(G2, 'quiet-luxury', 'Quiet luxury', 'هدوء مادي', ['بيج وخامات بلا زوايا حادة وهدوء تام.', 'وزن متوسط بلا عريض.', 'وسط بهوامش واسعة.', 'سخي.', 'ملمس قريب وضوء ناعم.', 'تظليل يتصدّر، بلا تمييز.', 'لا شيء.', 'بيان هادئ، منتج مادي.', 'حين يصبح التباين منخفضاً لدرجة تمنع القراءة.'],
    { headline: 62, weight: 500, align: 'center', margin: 80, gap: 'generous', bg: 'shade', photoShape: 'arch', photoFx: 'soft', logoH: 'center', logoScale: 0.09 }),

  s(G3, 'brutalist', 'Brutalist', 'وحشي', ['حدود سوداء عريضة وخطوط ثقيلة وألوان صريحة.', 'اللون الأساسي بوزن أقصى وبلا تنعيم.', 'إطارات مسننة، لا هوامش ناعمة.', 'ضيّق.', 'غير معالجة، بحدود سميكة.', 'أساسي وسطح فقط بتباين كامل.', 'إطار سميك.', 'إعلان، موقف، بيان صريح.', 'حين تتحوّل الخشونة إلى فوضى بلا تسلسل.'],
    { headline: 128, weight: 900, leading: 1.15, gap: 'tight', margin: 12, ornaments: ['frame-thick'], logoV: 'top', logoH: 'left', photoFx: 'contrast' }, { requires: ['frame'] }),
  s(G3, 'collage', 'Collage', 'كولاج', ['قصّ ولصق وتداخل وملمس ورق.', 'عنوان مقصوص أو ملصق.', 'بلا شبكة، تكوين حر.', 'متداخل.', 'مقصوصة بخلفية شفافة.', 'تظليل وأساسي.', 'طبقات.', 'قصة، موسم، شخصية.', 'حين تصبح الصور مقصوصة من هوية أخرى.'],
    { headline: 96, weight: 900, bg: 'shade', photoShape: 'inset', templates: T('stack', 'space') }, { needs_ready_photo: true }),
  s(G3, 'maximalist', 'Maximalist', 'تكديس', ['كل شيء معاً بلا فراغ.', 'ثلاثة أحجام متضاربة.', 'تكديس بطبقات.', 'معدوم.', 'عدة صور متداخلة.', 'كل المجموعات بنسبها.', 'باترن وإطار.', 'احتفال، موسم.', 'حين يختفي اللوجو بين العناصر، فيُرفض التكوين.'],
    { headline: 120, weight: 900, gap: 'tight', bg: 'shade', photoShape: 'multi', ornaments: ['pattern', 'frame'], logoScale: 0.13 }, { requires: ['pattern'] }),
  s(G3, 'streetwear', 'Streetwear', 'ستريت', ['طبقات وشعارات صغيرة وتباين عالٍ.', 'عريض جداً ومضغوط.', 'شريط علوي وسفلي.', 'ضيّق.', 'لقطة حضرية عالية التباين.', 'أساسي داكن وسطح فاتح.', 'خط فاصل.', 'إطلاق، مجموعة جديدة.', 'حين يتكرّر اللوجو أكثر من مرة واحدة.'],
    { headline: 132, weight: 900, leading: 1.15, gap: 'tight', bg: 'primary', photoFx: 'contrast', ornaments: ['rule'], logoV: 'top', logoH: 'right', logoScale: 0.08 }, { identity: 'ختم واحد صغير في زاوية واحدة فقط، وممنوع التكرار في كل الزوايا.' }),

  s(G4, 'y2k', 'Y2K', 'واي تو كي', ['كروم ولمعان وحدود معدنية.', 'خط معدني للمسات الصغيرة فقط.', 'وسط، عناصر عائمة.', 'متوسط.', 'لمعان وشفافية.', 'سطح وتمييز.', 'إطار لامع حول اللوجو لا عليه.', 'إطلاق رقمي.', 'حين يُطبَّق اللمعان على اللوجو نفسه: يُنقل إلى إطاره.'],
    { headline: 96, weight: 700, align: 'center', photoShape: 'circle', accentUse: 'line', logoH: 'center', templates: T('stack', 'space') }, { needs_ready_photo: true, identity: 'اللمعان مرفوض على الملف، ويُستبدل بإطار حول اللوجو دون لمسه.' }),
  s(G4, 'glass', 'Glass', 'زجاجي ناعم', ['طبقات وضباب خلفي ولوحة عائمة.', 'وزن متوسط بلا عريض.', 'كروت عائمة على خلفية واحدة.', 'متوسط.', 'خلفية ضبابية للصورة الأصلية.', 'سطح على صورة.', 'لوحة واحدة.', 'خدمة رقمية، تطبيق.', 'حين تنخفض قراءة النص فوق الشفافية.'],
    { headline: 72, weight: 500, align: 'center', margin: 40, photoShape: 'full', photoFx: 'blur', ornaments: ['panel'], logoH: 'center', templates: T('space', 'strip') }),
  s(G4, '3d-rendered', '3D rendered', 'ثلاثي الأبعاد', ['عنصر مجسّم بإضاءة وخلفية استوديو.', 'نظيف وثقيل.', 'منتج في المركز.', 'سخي.', 'صورة مُنتَجة لا صورة واقعية.', 'سطح هادئ.', 'لا شيء.', 'منتج جديد.', 'حين يُطلب تجسيم اللوجو نفسه.'],
    { headline: 84, weight: 700, align: 'center', photoShape: 'inset', logoH: 'center', templates: T('stack', 'space') }, { needs_ready_photo: true }),
  s(G4, 'dark-moody', 'Dark & moody', 'داكن', ['خلفية داكنة وإضاءة جانبية وتباين قليل.', 'السطح الفاتح على الأساسي بلا عريض.', 'وسط، فراغ كبير.', 'سخي.', 'إضاءة واحدة وظل عميق.', 'أساسي يتصدّر.', 'لا شيء.', 'مساء، فخامة، إطلاق.', 'حين يُستخدم لون الحدود نصاً على الداكن.'],
    { headline: 72, weight: 500, align: 'center', margin: 40, gap: 'generous', bg: 'primary', photoFx: 'dark', photoShape: 'inset', logoH: 'center' }),
  s(G4, 'cinematic', 'Cinematic', 'سينمائي', ['صورة تملأ الإطار ونص صغير.', 'صغير، في الثلث السفلي.', 'بلا شبكة، الصورة تقود.', 'سخي أعلى، ضيّق أسفل.', 'أفقية واسعة معالجة بلون واحد.', 'الصورة تتصدّر والنص سطح.', 'لا شيء.', 'عرض جديد، قصة.', 'حين يغطي النص وجه المنتج.'],
    { headline: 60, body: 28, weight: 500, bg: 'primary', photoShape: 'full', photoFx: 'dark', scrim: true, logoV: 'top', logoH: 'left', logoScale: 0.08, templates: T('space', 'strip') }),

  s(G5, 'hand-drawn', 'Hand-drawn', 'مرسوم', ['رسوم بسيطة وحواف غير مستقيمة.', 'عنوان من عائلة معتمدة، والرسم عنصر مستقل.', 'حرّة داخل هوامش ثابتة.', 'متوسط.', 'رسم توضيحي على خلفية هادئة.', 'سطح وأساسي.', 'أيقونة خطية من المكتبة.', 'قصة، شرح ودّي.', 'حين يُستخدم خط يد غير معتمد كنص أساسي.'],
    { headline: 84, weight: 500, margin: 24, photoShape: 'circle', ornaments: ['icon-big'], logoH: 'left' }, { requires: ['icon'] }),
  s(G5, 'organic', 'Organic', 'عضوي', ['أشكال منحنية وألوان ترابية وإيقاع غير هندسي.', 'وزن متوسط بتتبّع طبيعي.', 'أشكال متجاورة بلا محاذاة صارمة.', 'سخي.', 'مقصوصة على شكل منحنٍ.', 'تظليل ودافئ.', 'شكل منحنٍ من المكتبة.', 'منتج طبيعي، بيان هادئ.', 'حين تصبح المنحنيات زخرفة بلا وظيفة.'],
    { headline: 74, weight: 500, margin: 24, gap: 'generous', photoShape: 'arch', ornaments: ['curve'] }, { requires: ['curve'] }),
  s(G5, 'retro-print', 'Retro print', 'طباعة قديمة', ['حبر مسطّح وتسجيل لوني مزحزح.', 'عنوان عريض بحدود خشنة.', 'وسط، إطار مطبوع.', 'متوسط.', 'أحادية اللون كالحبر.', 'تظليل وأساسي.', 'إطار مزحزح.', 'حنين، حدث، طبعة.', 'حين يُزحزح اللوجو نفسه: يُزحزح الإطار فقط.'],
    { headline: 96, weight: 700, align: 'center', margin: 40, bg: 'shade', photoFx: 'mono', photoShape: 'inset', ornaments: ['frame-offset'], logoH: 'center' }, { requires: ['frame'] }),
  s(G5, 'analog', 'Analog', 'تحميضي', ['ضوء طبيعي ولقطة غير مصفوفة.', 'صغير وهادئ.', 'لقطة كاملة بلا إطار.', 'سخي.', 'حقيقية بحبيباتها، ولا تُضاف حبيبات رقمياً.', 'الصورة تتصدّر.', 'لا شيء.', 'يوميات، كواليس.', 'حين تُضاف الحبيبات رقمياً فوق صورة نظيفة فتبدو مصطنعة.'],
    { headline: 52, body: 28, weight: 500, photoShape: 'full', photoFx: 'soft', logoScale: 0.08, templates: T('space', 'strip') }),

  s(G6, 'bold-promo', 'Bold promo', 'ترويج جريء', ['كلمة الخصم أكبر شيء وشارة واضحة.', 'أقصى وزن، رقم كبير.', 'كتلة مركزية.', 'ضيّق.', 'المنتج في نصف الإطار.', 'أساسي بكتلة، والتمييز شارة صغيرة.', 'شارة بلون التمييز.', 'مبيعات، تخفيض، موعد نهائي.', 'حين يتجاوز لون التمييز 5% من المساحة.'],
    { headline: 150, weight: 900, leading: 1.15, gap: 'tight', accentUse: 'badge', logoV: 'top', logoH: 'left', photoFx: 'contrast' }),
  s(G6, 'product-first', 'Product-first', 'المنتج أولاً', ['المنتج في المركز على خلفية نظيفة ونص قصير جداً.', 'سطر واحد للعنوان وسطر للسعر.', 'وسط.', 'متوسط.', 'منتج معزول.', 'سطح نظيف.', 'لا شيء.', 'مبيعات، منتج جديد.', 'حين يُضاف نص ثانٍ يزاحم المنتج.'],
    { headline: 68, body: 34, align: 'center', photoShape: 'inset', logoH: 'center', logoScale: 0.09 }),
  s(G6, 'ugc', 'UGC / casual', 'عفوي', ['صورة غير مصقولة ونص كأنه تعليق.', 'حجم صغير بلا تنسيق ظاهر.', 'لقطة كاملة مع شريط نص.', 'ضيّق.', 'من التلفون مباشرة.', 'الصورة تتصدّر.', 'لا شيء.', 'تفاعل، رأي، كواليس.', 'حين تُضاف زخرفة تُناقض العفوية.'],
    { headline: 46, body: 30, weight: 500, photoShape: 'full', ornaments: ['panel'], logoV: 'top', logoScale: 0.08, templates: T('space', 'strip') }),
  s(G6, 'info-card', 'Info card', 'بطاقة معلومة', ['عنوان وثلاث نقاط وأيقونة واحدة.', 'عنوان ثقيل ونقاط واضحة.', 'عمود واحد بتباعد ثابت.', 'متوسط.', 'أيقونة خطية من المجموعة المعتمدة، أو صورة صغيرة.', 'سطح وبلوك تظليل.', 'أيقونة وبلوك.', 'عملاء محتملون، شرح، قائمة.', 'حين تتجاوز النقاط ثلاثاً أو الأيقونة تصبح صورة.'],
    { headline: 76, body: 38, weight: 700, ornaments: ['icon', 'block'], accentUse: 'line', logoV: 'bottom', logoH: 'left', templates: T('type', 'stack', 'strip') }),
]
export const catalogBySlug = Object.fromEntries(CATALOG.map(c => [c.slug, c]))
/** Rule 7: a style may change the design, never the brand. Returns the sentence naming the broken rule, or null. */
export function styleBlockReason(d: StyleDef, hexes: string[], hasSerif: boolean): string | null {
  if (d.logo_effect && d.logo_effect !== 'none') return `يكسر القاعدة 1 «اللوجو ملف لا يُعدَّل»: يطلب ${{ shine: 'لمعاناً', shadow: 'ظلاً', tint: 'تلويناً' }[d.logo_effect]} على اللوجو. البديل السليم: انقل المؤثر إلى إطار حول اللوجو.`
  if (d.extra_color && !hexes.includes(d.extra_color.toUpperCase())) return `يكسر القاعدة 2 «اللون من اللوحة فقط»: ${d.extra_color} غير موجود في لوحة البراند.`
  if (d.requires_font === 'serif' && !hasSerif) return 'يكسر القاعدة 3 «الخطوط المعتمدة فقط»: يحتاج خط سيريف معتمداً، ولا سيريف في خطوط هذا البراند.'
  return null
}
