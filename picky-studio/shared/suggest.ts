import type { Goal } from './types'
/** Plain sentence patterns, not generated copy. The app never claims to understand the product. */
const P: Record<Goal, { h: string; s: string; c: string }[]> = {
  sales: [{ h: '{t}', s: 'متاح الآن بكمية محدودة', c: 'اطلبه اليوم' }, { h: '{t} وصل', s: 'جرّبه هذا الأسبوع', c: 'تسوّق الآن' }, { h: 'خذ {t} معك', s: 'توصيل لباب البيت', c: 'اطلب الآن' }],
  awareness: [{ h: '{t}', s: 'هكذا نشتغل كل يوم', c: '' }, { h: 'لماذا {t}؟', s: 'الإجابة في التفاصيل', c: '' }, { h: 'قصة {t}', s: 'من البداية إلى يدك', c: 'اقرأ أكثر' }],
  leads: [{ h: '{t}', s: 'سجّل اسمك\nنتصل بك خلال يوم\nتبدأ مباشرة', c: 'احجز مكانك' }, { h: 'ابدأ مع {t}', s: 'خطوة واحدة تكفي', c: 'سجّل الآن' }, { h: 'اسأل عن {t}', s: 'نرد في نفس اليوم', c: 'راسلنا' }],
  engagement: [{ h: 'ما رأيك في {t}؟', s: 'اكتب لنا في التعليقات', c: '' }, { h: '{t} أم لا؟', s: 'اختر جهتك', c: '' }, { h: 'كيف تحب {t}؟', s: 'جاوبنا بكلمة', c: '' }],
  launch: [{ h: '{t}', s: 'لأول مرة، قريباً', c: '' }, { h: 'جديد: {t}', s: 'شاهده قبل الجميع', c: 'تابعنا' }, { h: 'نقدّم {t}', s: 'متاح من اليوم', c: 'اكتشفه' }],
  custom: [{ h: '{t}', s: '', c: '' }, { h: 'عن {t}', s: '', c: '' }, { h: '{t} اليوم', s: '', c: '' }],
}
export function suggestions(goal: Goal, title: string, tone?: string | null, words?: [number, number] | null) {
  const list = P[goal].map(x => ({ headline: x.h.replace('{t}', title || 'جديدنا'), sub: tone === 'formal' && goal === 'sales' ? 'متوفر في جميع الفروع' : x.s, cta: tone === 'calm' ? '' : x.c }))
  if (!words) return list
  const off = (h: string) => { const n = h.split(/\s+/).length; return n < words[0] ? words[0] - n : n > words[1] ? n - words[1] : 0 }
  return list.sort((a, b) => off(a.headline) - off(b.headline))
}
