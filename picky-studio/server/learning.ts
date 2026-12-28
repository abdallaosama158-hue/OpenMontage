import { GOALS, RATIOS, TEMPLATES } from '../shared/constants'
import { suggestions } from '../shared/suggest'
import type { CanvasDoc, Goal } from '../shared/types'
import type { Q } from './db'
import { J, localParts } from './lib'

const BUCKETS: [number, number][] = [[1, 2], [3, 5], [6, 9], [10, 99]]
async function signal(q: Q, brand: string, post: string, s: { kind: string; context?: string; value: string; text: string; applies: string }) {
  await q(`insert into preference_rules(brand_id,kind,context,value,rule_text,applies_to,sources) values($1,$2,$3,$4,$5,$6,$7::jsonb)
    on conflict(brand_id,kind,context,value) do update set source_count=preference_rules.source_count+1, last_at=now(), sources=preference_rules.sources||$7::jsonb
    where not preference_rules.sources @> $7::jsonb`, [brand, s.kind, s.context ?? '', s.value, s.text, s.applies, J([post])])
}
/** Called once per post, when it leaves the studio. Reads shape only: length, order, position, repetition. */
export async function learn(q: Q, post: any, doc: CanvasDoc, styleName: string, names: Map<string, string>) {
  const b = post.brand_id, id = post.id, goal = GOALS[post.goal as Goal], head = doc.texts.find(t => t.role === 'headline')
  const n = head?.text.trim() ? head.text.trim().split(/\s+/).length : 0
  if (n) {
    const r = BUCKETS.find(x => n >= x[0] && n <= x[1])!
    await signal(q, b, id, { kind: 'words', value: r.join('-'), text: r[1] === 99 ? 'يفضّل عناوين أطول من 9 كلمات' : `يفضّل عناوين من ${r[0]} إلى ${r[1]} كلمات`, applies: 'اقتراح النص' })
    const y = head!.y / RATIOS[doc.ratio].h, z = y < 0.38 ? 'أعلى' : y < 0.62 ? 'وسط' : 'أسفل'
    await signal(q, b, id, { kind: 'position', context: doc.ratio, value: z, text: `يضع النص ${z} الإطار في ${doc.ratio}`, applies: 'ترتيب التكوينات' })
    if (suggestions(post.goal, post.title, post.tone).some(x => x.headline === head!.text.trim())) await signal(q, b, id, { kind: 'accept_text', context: post.goal, value: 'yes', text: `يقبل اقتراح النص كما هو في منشورات «${goal.name}»`, applies: 'اقتراح النص' })
  }
  await signal(q, b, id, { kind: 'style', context: post.goal, value: doc.style_id, text: `منشورات «${goal.name}» تخرج بنمط ${styleName}`, applies: 'ترتيب الأنماط' })
  await signal(q, b, id, { kind: 'template', context: doc.ratio, value: doc.template, text: `في ${doc.ratio} يبدأ بتكوين «${TEMPLATES[doc.template].name}»`, applies: 'ترتيب التكوينات' })
  for (const e of new Set(doc.elements.map(x => x.element_id))) await signal(q, b, id, { kind: 'element', value: e, text: `يستخدم «${names.get(e) ?? 'عنصر'}» في تصاميمه`, applies: 'اقتراح العناصر' })
}
export async function learnTime(q: Q, post: any, at: Date, tz: string) {
  const h = Math.floor(+localParts(at, tz).slice(11, 13) / 2) * 2, f = (x: number) => String(x % 24).padStart(2, '0') + ':00'
  await signal(q, post.brand_id, post.id, { kind: 'time', value: String(h), text: `ينشر عادةً بين ${f(h)} و${f(h + 2)}`, applies: 'اقتراح الوقت' })
}
export const learnReject = (q: Q, post: any, reason: string) => signal(q, post.brand_id, post.id, { kind: 'reject', value: reason, text: `يرفض: ${reason}`, applies: 'تحذير قبل الاختيار' })

/** Three consistent signals and three finished posts, or it stays a note that affects nothing. */
export async function rules(q: Q, brand: string) {
  await q("delete from preference_rules where brand_id=$1 and source_count<3 and last_at < now() - interval '30 days'", [brand])
  const all = await q('select id,kind,context,value,rule_text,source_count,applies_to,last_at from preference_rules where brand_id=$1 order by source_count desc, last_at desc', [brand])
  const [{ n }] = await q('select count(*)::int n from posts where brand_id=$1 and finalized', [brand])
  const top = (r: any) => ['element', 'reject'].includes(r.kind) || !all.some(o => o.kind === r.kind && o.context === r.context && o.id !== r.id && o.source_count >= r.source_count)
  const isRule = (r: any) => n >= 3 && r.source_count >= 3 && top(r)
  return { cold: n < 3, finished: n, rules: all.filter(isRule), notes: all.filter(r => !isRule(r)) }
}
