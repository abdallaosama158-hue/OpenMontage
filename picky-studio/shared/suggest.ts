import type { Goal } from './types'
/** Plain sentence patterns, not generated copy. They avoid claims the app cannot know: price, stock, delivery. */
const P: Record<Goal, { h: string; s: string; c: string }[]> = {
  sales: [{ h: '{t}', s: 'الآن عندنا', c: 'اطلب الآن' }, { h: 'وصل حديثاً: {t}', s: 'جرّبه هذا الأسبوع', c: 'تسوّق الآن' }, { h: 'جاء وقت {t}', s: 'لك، أو لمن تحب', c: 'اطلب الآن' }, { h: 'كل ما تحتاجه: {t}', s: 'اختر ما يناسبك', c: 'شاهد المزيد' }, { h: '{t}، كما تحب', s: 'راسلنا واطلب', c: 'راسلنا' }, { h: 'دلّل نفسك مع {t}', s: 'تستحق ذلك', c: 'اطلب الآن' }],
  awareness: [{ h: '{t}', s: 'هكذا نشتغل كل يوم', c: '' }, { h: 'لماذا {t}؟', s: 'الإجابة في التفاصيل', c: '' }, { h: 'قصة {t}', s: 'من البداية إلى يدك', c: 'اقرأ أكثر' }, { h: 'ما لا تعرفه عن {t}', s: 'نحكيها لك ببساطة', c: 'اقرأ أكثر' }, { h: 'خلف {t}', s: 'أيدٍ تعمل بحب', c: '' }, { h: 'حكايتنا مع {t}', s: 'ومن هنا بدأنا', c: 'تابعنا' }],
  leads: [{ h: '{t}', s: 'سجّل اسمك\nنتواصل معك\nتبدأ مباشرة', c: 'احجز مكانك' }, { h: 'ابدأ مع {t}', s: 'خطوة واحدة تكفي', c: 'سجّل الآن' }, { h: 'اسأل عن {t}', s: 'نسعد بسؤالك', c: 'راسلنا' }, { h: 'أسئلة عن {t}؟', s: 'راسلنا لنساعدك', c: 'راسلنا' }, { h: 'مكانك في {t}', s: 'التسجيل مفتوح', c: 'سجّل الآن' }],
  engagement: [{ h: 'ما رأيك في {t}؟', s: 'اكتب لنا في التعليقات', c: '' }, { h: '{t} أم لا؟', s: 'اختر جهتك', c: '' }, { h: 'كيف تحب {t}؟', s: 'جاوبنا بكلمة', c: '' }, { h: 'صف {t} بكلمة', s: 'ننتظر كلمتك', c: '' }, { h: 'مع من تشارك {t}؟', s: 'أشر إليه هنا', c: '' }],
  launch: [{ h: '{t}', s: 'لأول مرة', c: '' }, { h: 'جديد: {t}', s: 'قبل الجميع', c: 'تابعنا' }, { h: 'نقدّم {t}', s: 'ابتداءً من اليوم', c: 'اكتشف' }, { h: 'طال الانتظار: {t}', s: 'وأخيراً هنا', c: 'اكتشف' }, { h: 'شيء جديد: {t}', s: 'كن أول من يجرّب', c: 'تابعنا' }],
  custom: [{ h: '{t}', s: '', c: '' }, { h: 'عن {t}', s: '', c: '' }, { h: '{t} اليوم', s: '', c: '' }],
}
const E: typeof P = {
  sales: [{ h: '{t}', s: 'Here now', c: 'Order now' }, { h: 'Just in: {t}', s: 'Try it this week', c: 'Shop now' }, { h: 'Time for {t}', s: 'For you, or someone you love', c: 'Order now' }, { h: 'All you need: {t}', s: 'Pick what suits you', c: 'See more' }, { h: '{t}, your way', s: 'Message us to order', c: 'Message us' }, { h: 'Treat yourself to {t}', s: 'You deserve it', c: 'Order now' }],
  awareness: [{ h: '{t}', s: 'How we work, every day', c: '' }, { h: 'Why {t}?', s: 'The answer is in the details', c: '' }, { h: 'The story of {t}', s: 'From the start to your hands', c: 'Read more' }, { h: 'What you don’t know about {t}', s: 'Told simply', c: 'Read more' }, { h: 'Behind {t}', s: 'Made with care', c: '' }, { h: 'Us and {t}', s: 'Where it all began', c: 'Follow us' }],
  leads: [{ h: '{t}', s: 'Leave your name\nWe get in touch\nYou start right away', c: 'Save your place' }, { h: 'Start with {t}', s: 'One step is enough', c: 'Sign up now' }, { h: 'Ask about {t}', s: 'We’re happy to help', c: 'Message us' }, { h: 'Questions about {t}?', s: 'Message us for answers', c: 'Message us' }, { h: 'Your place in {t}', s: 'Sign-up is open', c: 'Sign up now' }],
  engagement: [{ h: 'What do you think of {t}?', s: 'Tell us in the comments', c: '' }, { h: '{t}: yes or no?', s: 'Pick a side', c: '' }, { h: 'How do you like {t}?', s: 'Answer in one word', c: '' }, { h: '{t} in one word', s: 'We’re waiting for yours', c: '' }, { h: 'Who would you share {t} with?', s: 'Tag them here', c: '' }],
  launch: [{ h: '{t}', s: 'For the first time', c: '' }, { h: 'New: {t}', s: 'Be the first to see it', c: 'Follow us' }, { h: 'Meet {t}', s: 'Starting today', c: 'Discover' }, { h: 'The wait is over: {t}', s: 'It’s finally here', c: 'Discover' }, { h: 'Something new: {t}', s: 'Be the first to try', c: 'Follow us' }],
  custom: [{ h: '{t}', s: '', c: '' }, { h: 'About {t}', s: '', c: '' }, { h: '{t} today', s: '', c: '' }],
}
/** The words follow the language the title was written in, whatever language the app is in. */
const english = (t: string) => /[a-z]/i.test(t) && !/[\u0600-\u06ff]/.test(t)
export function suggestions(goal: Goal, title: string, tone?: string | null, words?: [number, number] | null) {
  const en = english(title), list = (en ? E : P)[goal].map(x => ({ headline: x.h.replace('{t}', title || 'جديدنا'), sub: tone === 'formal' && goal === 'sales' && !en ? 'الآن لدينا' : x.s, cta: tone === 'calm' ? '' : x.c }))
  if (!words) return list
  const off = (h: string) => { const n = h.split(/\s+/).length; return n < words[0] ? words[0] - n : n > words[1] ? n - words[1] : 0 }
  return list.sort((a, b) => off(a.headline) - off(b.headline))
}
const OPEN: Record<Goal, string[]> = {
  sales: ['الآن عندنا: {t}.', 'اخترنا لك {t}.', 'إن كنت تبحث عن {t}، فقد وصلت.', 'يوم أجمل يبدأ مع {t}.'],
  awareness: ['نشاركك اليوم قصة {t}.', 'وراء {t} تفاصيل كثيرة، وهذه واحدة منها.', 'هكذا نفكر في {t}.', 'نهتم بكل تفصيلة في {t}.'],
  leads: ['تفكر في {t}؟ نساعدك على البداية.', 'التسجيل في {t} مفتوح.', 'عندك سؤال عن {t}؟ نحن هنا.', 'خطوتك الأولى نحو {t} أبسط مما تظن.'],
  engagement: ['سؤال اليوم: ما رأيك في {t}؟', 'نحب أن نسمع منك عن {t}.', 'سؤال سريع: كيف تحب {t}؟', 'احكِ لنا أول تجربة لك مع {t}.'],
  launch: ['نقدّم لك {t}.', 'جديدنا: {t}.', 'بعد عمل طويل، نشاركك {t}.', 'لأول مرة: {t}.'], custom: ['{t}.', 'عن {t}.'],
}
const CLOSE: Record<Goal, string[]> = { sales: ['اطلب الآن عبر الرسائل.', 'راسلنا لنجهّز طلبك.', 'التفاصيل في الرسائل.'], awareness: ['تابعنا لتعرف المزيد.', 'شاركنا رأيك في التعليقات.'], leads: ['راسلنا للتسجيل.', 'اكتب «مهتم» في التعليقات ونتواصل معك.'], engagement: ['اكتب لنا في التعليقات.', 'أشر إلى صديق يهمه الأمر.'], launch: ['تابعنا لترى المزيد.', 'كن أول من يجرّب.'], custom: [''] }
const SOFT: Record<string, string> = { friendly: 'أهلاً بك! ', formal: '', calm: '', direct: '' }
const OPEN_E: typeof OPEN = {
  sales: ['Here now: {t}.', 'We picked {t} for you.', 'Looking for {t}? You found it.', 'A better day starts with {t}.'], awareness: ['Today we’re sharing the story of {t}.', 'There’s a lot behind {t}. Here is one part of it.', 'This is how we think about {t}.', 'We care about every detail of {t}.'],
  leads: ['Thinking about {t}? We’ll help you start.', 'Sign-up for {t} is open.', 'Got a question about {t}? We’re here.', 'Your first step towards {t} is simpler than you think.'], engagement: ['Question of the day: what do you think of {t}?', 'We’d love to hear from you about {t}.', 'Quick question: how do you like {t}?', 'Tell us about your first time with {t}.'],
  launch: ['Meet {t}.', 'New from us: {t}.', 'After a lot of work, we’re sharing {t}.', 'For the first time: {t}.'], custom: ['{t}.', 'About {t}.'],
}
const CLOSE_E: typeof CLOSE = { sales: ['Send us a message to order.', 'Message us and we’ll get it ready.', 'Details in our messages.'], awareness: ['Follow us for more.', 'Tell us what you think in the comments.'], leads: ['Message us to sign up.', 'Comment “interested” and we’ll get in touch.'], engagement: ['Tell us in the comments.', 'Tag a friend who’d care.'], launch: ['Follow us to see more.', 'Be the first to try it.'], custom: [''] }
/** Post captions in the brand's tone. The n-th one differs in both its opening and its close. */
export function caption(goal: Goal, title: string, tone: string | null | undefined, n: number) {
  const en = english(title), o = (en ? OPEN_E : OPEN)[goal], c = (en ? CLOSE_E : CLOSE)[goal]; return [`${en ? (tone === 'friendly' ? 'Hi there! ' : '') : SOFT[tone ?? ''] ?? ''}${o[n % o.length].replace('{t}', title || 'جديدنا')}`, tone === 'calm' ? '' : c[n % c.length]].filter(Boolean).join('\n\n')
}
export const tags = (title: string, brand: string) => [...new Set([title, brand].map(x => x.trim().replace(/[^\p{L}\p{N}\s_]/gu, '').replace(/\s+/g, '_')).filter(x => x.length > 1 && x.length < 40))].map(x => '#' + x).join(' ')
