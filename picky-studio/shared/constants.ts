import type { Category, ColorGroup, Goal, Platform, Ratio, ScheduleState, Primitive } from './types'

export const RATIOS: Record<Ratio, { w: number; h: number; textLimit: number; use: string; top: number; bottom: number; side: number }> = {
  '1:1': { w: 1080, h: 1080, textLimit: 12, use: 'المنشورات المربعة، الشبكة العامة', top: 64, bottom: 64, side: 64 },
  '4:5': { w: 1080, h: 1350, textLimit: 15, use: 'المنشورات الطولية في الشبكة', top: 64, bottom: 64, side: 64 },
  '9:16': { w: 1080, h: 1920, textLimit: 20, use: 'الستوري والريلز', top: 250, bottom: 250, side: 64 },
  '16:9': { w: 1920, h: 1080, textLimit: 18, use: 'الأغلفة والبانرات', top: 64, bottom: 64, side: 64 },
}
export const PLATFORMS: Record<Platform, { name: string; publishes: string; reads: string; limit: string; ratios: Ratio[]; chars: number; tags: number; supported: boolean }> = {
  instagram: { name: 'Instagram', publishes: 'صورة واحدة، ستوري', reads: 'الوصول، التفاعل، الحفظ', limit: 'الستوري بلا رابط قابل للنقر لكل الحسابات', ratios: ['4:5', '1:1', '9:16'], chars: 2200, tags: 30, supported: true },
  facebook: { name: 'Facebook', publishes: 'صورة، نص', reads: 'الوصول، التفاعل، النقرات', limit: 'تغيّر تنسيق الروابط يقلّل الظهور', ratios: ['4:5', '1:1', '16:9', '9:16'], chars: 63206, tags: 100, supported: true },
  linkedin: { name: 'LinkedIn', publishes: 'صورة، نص', reads: 'الظهور، النقرات، التفاعل', limit: 'الوصول لصفحات الشركات يحتاج صلاحية إدارية', ratios: ['1:1', '4:5', '16:9'], chars: 3000, tags: 100, supported: true },
  x: { name: 'X', publishes: 'صورة، نص', reads: 'الظهور، التفاعل', limit: 'حد الأحرف يؤثر في طول النص المسموح', ratios: ['16:9', '1:1', '4:5'], chars: 280, tags: 100, supported: true },
  tiktok: { name: 'TikTok', publishes: 'فيديو (خارج نطاق هذا الإصدار)', reads: '—', limit: 'غير مدعوم في v1: لا نشر تلقائي', ratios: ['9:16'], chars: 2200, tags: 100, supported: false },
}
export const GOALS: Record<Goal, { name: string; en: string; hint: string; suggest: string[]; metric: 'clicks' | 'reach' | 'engagement'; metricName: string; support: string }> = {
  sales: { name: 'مبيعات', en: 'SALES', hint: 'المنتج هو البطل، والسعر ظاهر، والإجراء واضح. يقترح: ترويج جريء أو المنتج أولاً.', suggest: ['product-first', 'bold-promo', 'luxury-serif', 'minimal'], metric: 'clicks', metricName: 'النقرات الخارجة إلى المتجر', support: 'الحفظ، مشاركة المنتج' },
  awareness: { name: 'وعي', en: 'AWARENESS', hint: 'الفكرة أو الشكل أولاً، والمنتج ثانياً. يقترح: تحريري أو أدنى.', suggest: ['editorial', 'minimal', 'swiss'], metric: 'reach', metricName: 'الوصول لحسابات جديدة', support: 'مشاهدة كاملة، متابعات جديدة' },
  leads: { name: 'عملاء محتملون', en: 'LEADS', hint: 'قيمة واضحة مقابل إجراء واحد: سجّل، احجز، اسأل. يقترح: بطاقة معلومة.', suggest: ['info-card', 'magazine-grid', 'swiss'], metric: 'clicks', metricName: 'النقر على الإجراء (تسجيل، حجز)', support: 'الرسائل، الأسئلة في التعليقات' },
  engagement: { name: 'تفاعل', en: 'ENGAGEMENT', hint: 'سؤال أو رأي أو مقارنة. يقترح: عفوي أو طباعي أحادي.', suggest: ['ugc', 'type-led-mono', 'editorial'], metric: 'engagement', metricName: 'التعليقات ذات المعنى', support: 'المشاركات، الإعجابات' },
  launch: { name: 'عرض جديد', en: 'LAUNCH', hint: 'شيء جديد يستحق التوقف: تاريخ، اسم، صورة واحدة قوية. يقترح: سينمائي أو بوستر طباعي.', suggest: ['cinematic', 'typographic-poster', 'editorial'], metric: 'reach', metricName: 'الوصول في أول 48 ساعة', support: 'الحفظ، الزيارات إلى الصفحة' },
  custom: { name: 'هدف مخصص', en: 'CUSTOM', hint: 'اسم حر، مع اختيار المقياس الذي سيُقاس به. لا يغيّر الاقتراحات، لكنه يُسجَّل.', suggest: [], metric: 'reach', metricName: 'المقياس الذي اخترته', support: '—' },
}
export const AUDIENCES = { current: 'عملاء حاليون', new: 'جمهور جديد', expert: 'متخصصون' } as const
export const TONES = { calm: 'هادية', direct: 'مباشرة', friendly: 'ودّية', formal: 'رسمية' } as const
export const CATEGORIES: Record<Category, { name: string; hint: string }> = {
  logo: { name: 'نسخ اللوجو', hint: 'كل نسخة رسمية من العلامة' },
  color: { name: 'الألوان', hint: 'كل لون بدوره ونسبته' },
  shape: { name: 'الأشكال والأجهزة', hint: 'عناصر بنائية: خط فاصل، إطار، بلوك، شبكة' },
  icon: { name: 'الأيقونات', hint: 'مجموعة أيقونات بوزن واحد' },
  type: { name: 'معالجة الخط', hint: 'كيف يُستخدم الخط، لا الخط نفسه' },
  photo: { name: 'المعالجة التصويرية', hint: 'كيف تُعالَج الصور: خلفية، تباين، قص' },
  pattern: { name: 'الباترن', hint: 'تكرار جرافيكي للخلفيات' },
  character: { name: 'الشخصيات', hint: 'شخصية أو كائن متكرر في الهوية' },
}
/** min / max are how many approved colours a group holds; cap is its share of the design. */
export const GROUPS: Record<ColorGroup, { name: string; role: string; rule: string; cap: number; max: number }> = {
  surface: { name: 'سطح', role: 'الخلفية الأساسية وخلفيات الكروت', rule: 'أغلب المساحة. الأسطح لا تُستخدم كنص على الفاتح.', cap: 54, max: 3 },
  primary: { name: 'أساسي', role: 'ما يُقرأ: النص، اللوجو، الأزرار الرئيسية', rule: 'لون واحد فقط يحمل النص الأساسي؛ الثاني للأسطح الداكنة.', cap: 30, max: 2 },
  secondary: { name: 'ثانوي', role: 'الأسطح الداكنة، البطاقات المميزة', rule: 'لا يتجاوز 10% من أي تصميم.', cap: 10, max: 3 },
  shade: { name: 'تظليل', role: 'بلوكات الملاحظات والتظليل الخفيف', rule: 'يُستخدم كخلفية فقط، ولا يحمل نصاً أساسياً.', cap: 5, max: 2 },
  border: { name: 'حدود', role: 'الخطوط الفاصلة والكابشنز الهادية', rule: 'لا يُستخدم للنص فوق 9pt، ولا للأزرار.', cap: 5, max: 1 },
  warm: { name: 'دافئ', role: 'لمسة طبيعية أو مادية', rule: 'اختياري، ويُحذف إن لم يكن في الدليل.', cap: 3, max: 1 },
  accent: { name: 'تمييز', role: 'ما يجب أن يُرى أولاً: الإجراء، التركيز، الحالة النشطة', rule: 'حد أقصى 5% من أي تصميم، ونقطة واحدة في الشاشة.', cap: 5, max: 1 },
}
/** The group a new colour can go in: the first one that still has room. */
export const freeGroup = (colors: { group: ColorGroup; state?: string }[]): ColorGroup | null => (['primary', 'surface', 'secondary', 'shade', 'warm', 'accent', 'border', 'surface', 'primary'] as const).find((g, i) => { const n = colors.filter(c => c.group === g && (c.state ?? 'approved') === 'approved').length; return i < 2 ? n === 0 : n < GROUPS[g].max }) ?? null
export const IMPORTANCE = ['', 'ممنوع الآن', 'أرشيفي', 'موسمي', 'مساند', 'أساسي']
export const STATES: Record<ScheduleState, string> = { draft: 'مسودة', scheduled: 'مجدول', publishing: 'قيد النشر', published: 'نُشر', failed: 'فشل', cancelled: 'ملغى' }
export const PLACES = ['أغلفة', 'منشور', 'ستوري', 'تغليف', 'توقيع بريد', 'أيقونة التطبيق', 'فافيكون', 'طباعة', 'موقع']
export const BANS = ['تحت 16px', 'فوق صورة مزدحمة', 'بجانب نسخة لوجو أخرى', 'كنص أساسي', 'خلفية مساحة كبيرة', 'على خلفية داكنة', 'على خلفية فاتحة', 'الاستوديو']
export const PRIMITIVES: { id: Primitive; name: string; category: Category }[] = [
  { id: 'rule', name: 'خط فاصل', category: 'shape' }, { id: 'frame', name: 'إطار', category: 'shape' },
  { id: 'block', name: 'بلوك تظليل', category: 'shape' }, { id: 'grid', name: 'شبكة', category: 'shape' },
  { id: 'bars', name: 'أشرطة مائلة', category: 'shape' }, { id: 'curve', name: 'شكل منحنٍ', category: 'shape' },
  { id: 'badge', name: 'شارة', category: 'shape' },
  { id: 'pattern-grid', name: 'شبكة متكررة مائلة', category: 'pattern' }, { id: 'pattern-dots', name: 'نقاط متكررة', category: 'pattern' },
  { id: 'icon:cursor', name: 'مؤشّر', category: 'icon' }, { id: 'icon:cup', name: 'كوب', category: 'icon' }, { id: 'icon:bag', name: 'حقيبة تسوّق', category: 'icon' },
  { id: 'icon:clock', name: 'وقت', category: 'icon' }, { id: 'icon:check', name: 'علامة صح', category: 'icon' }, { id: 'icon:star', name: 'نجمة', category: 'icon' },
]
export const primitiveName = (p: string | null) => PRIMITIVES.find(x => x.id === p)?.name ?? (p === 'pattern' ? 'باترن' : p === 'icon' ? 'أيقونة' : p ?? '')
export const ICONS: Record<string, string> = {
  cursor: 'M5 3l14 8-6 2 4 6-3 2-4-6-4 4z', cup: 'M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 9h2a2 2 0 0 1 0 5h-2M8 3v2M12 3v2',
  bag: 'M5 8h14l1 13H4zM9 11V6a3 3 0 0 1 6 0v5', clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7v5l3 3', check: 'M4 12l5 6L20 6', star: 'M12 3l2.7 6 6.3.6-4.8 4.3 1.5 6.4L12 17l-5.7 3.3 1.5-6.4L3 9.600l6.300-.6z',
}
export const BUILTIN_FONTS = [
  { family: 'Noto Kufi Arabic', file: 'NotoKufiArabic', weights: [400, 500, 700, 900] },
  { family: 'Noto Sans Arabic', file: 'NotoSansArabic', weights: [400, 500, 700] },
  { family: 'IBM Plex Sans Arabic', file: 'IBMPlexSansArabic', weights: [400, 700] },
  { family: 'Noto Sans', file: 'NotoSans', weights: [400, 500, 700] },
  { family: 'Inter', file: 'Inter', weights: [400, 600] },
  { family: 'Liberation Serif', file: 'LiberationSerif', weights: [400, 700] },
]
export const DEFAULT_STYLES = ['product-first', 'editorial', 'info-card']
export const TEMPLATES = {
  stack: { name: 'نص أعلى، صورة أسفل', photo: true }, space: { name: 'نص في الفراغ المقروء من الصورة', photo: true },
  strip: { name: 'صورة كاملة، شريط نص سفلي', photo: true }, type: { name: 'بلا صورة، طباعي', photo: false },
} as const
export const REF_TAGS = ['هادي', 'تايبوغرافي', 'تصوير', 'تكوين', 'لون']
export const MIN_BODY_PX = 24
export const MB = 1024 * 1024
export const LIMITS = { photo: 24 * MB, pdf: 40 * MB, reference: 24 * MB, logo: 10 * MB, font: 8 * MB, references: 60, chunk: 2 * MB }
