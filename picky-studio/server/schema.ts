import { z } from 'zod'
const num = z.number().finite().min(-20000).max(20000), size = z.number().finite().min(0).max(20000), hex = z.string().regex(/^#[0-9A-F]{6}$/), url = z.string().max(300), short = z.string().max(300)
const box = { x: num, y: num, w: size, h: size }
export const Ratio = z.enum(['1:1', '4:5', '9:16', '16:9'])
export const PlatformZ = z.enum(['instagram', 'facebook', 'linkedin', 'x', 'tiktok'])
const unit = z.number().min(0).max(1)
export const PhotoZ = z.strictObject({ url, w: size, h: size, ready: z.boolean().optional(), analysis: z.strictObject({ focus: z.strictObject({ x: unit, y: unit }), confidence: unit, subject: z.string().max(120), space: z.strictObject({ top: unit, bottom: unit, left: unit, right: unit }), near: z.array(z.string().max(80)).max(20), confirmed: z.boolean().optional() }) })
const shape = z.enum(['rect', 'full', 'inset', 'arch', 'circle', 'cut', 'multi']), fx = z.enum(['none', 'contrast', 'mono', 'soft', 'dark', 'blur'])
const V = z.enum(['top', 'middle', 'bottom']), H = z.enum(['right', 'center', 'left']), Tpl = z.enum(['stack', 'space', 'strip', 'type'])
/** strictObject everywhere: a logo has no field for colour, rotation or shadow, so a request that adds one is refused. */
export const DocZ = z.strictObject({
  ratio: Ratio, style_id: z.uuid(), style_version: z.number().int(), template: Tpl, bg: hex,
  photo: PhotoZ.extend({ ...box, shape, fx, scrim: hex.nullable() }).nullable(),
  panels: z.array(z.strictObject({ ...box, color: hex })).max(6),
  elements: z.array(z.strictObject({ element_id: z.uuid(), version: z.number().int(), role: z.string().max(40), primitive: z.string().max(40).nullable(), src: url.nullable(), ...box, color: hex, z: z.enum(['back', 'front']), opacity: unit, thick: z.number().min(0).max(80).optional() })).max(30),
  texts: z.array(z.strictObject({ id: z.string().max(20), role: z.enum(['headline', 'sub', 'cta']), text: z.string().max(1200), x: num, y: num, w: size, size: z.number().min(24).max(400), weight: z.number().int().min(100).max(900), leading: z.number().min(0.8).max(3), tracking: z.number().min(-0.1).max(0.5), align: H, color: hex, font: short })).max(6),
  logo: z.strictObject({ element_id: z.uuid(), version: z.number().int(), src: url, aspect: z.number().positive().max(50), min_px: size, bg: z.enum(['light', 'dark', 'both']), v: V, h: H, size: z.number().positive().max(1080) }).nullable(),
})
const tags = z.array(z.string().trim().min(1).max(60)).max(30)
export const ColorZ = z.object({ key: z.uuid().optional(), name: z.string().trim().min(1).max(60), hex: z.string().transform(s => s.trim().toUpperCase()).pipe(z.string().regex(/^#[0-9A-F]{6}$/, 'كود اللون غير صالح. الصيغة: #RRGGBB')), group: z.enum(['primary', 'surface', 'secondary', 'shade', 'border', 'warm', 'accent']), role: z.string().max(300).default(''), meaning: z.string().max(300).default(''), why: z.string().max(500).default(''), share_pct: z.number().min(0).max(100).default(0), allowed_in: tags.default([]), forbidden_in: tags.default([]), state: z.enum(['approved', 'deprecated']).default('approved') })
export const FontZ = z.object({ family: z.string().trim().min(1).max(80), weight: z.number().int().min(100).max(900).default(400), role: z.enum(['heading', 'body', 'ui', 'serif']), file_url: url.nullable().default(null), fallback: z.string().max(80).default('Noto Sans Arabic') })
export const LogoZ = z.object({ name: z.string().trim().min(1).max(80), variant: z.string().trim().min(1).max(40), file_url: url, min_print_mm: z.number().int().min(1).max(500), min_digital_px: z.number().int().min(8).max(324), allowed_backgrounds: z.enum(['light', 'dark', 'both']), function: z.string().max(500).default(''), why: z.string().max(500).default('') })
export const ElementZ = z.object({
  name: z.string().trim().min(1).max(80), category: z.enum(['shape', 'icon', 'type', 'photo', 'pattern', 'character']), file_url: url.nullable().default(null), primitive: z.string().max(40).nullable().default(null), importance: z.number().int().min(1).max(5).default(4),
  function: z.string().trim().max(500).default(''), why: z.string().trim().max(500).default(''), allowed_in: tags.default([]), forbidden_in: tags.default([]), tags: tags.default([]), state: z.enum(['approved', 'draft', 'deprecated']).default('approved'), colors: z.array(z.uuid()).max(20).default([]),
})
const t = z.string().max(600)
export const StyleZ = z.object({
  name: z.string().trim().min(1).max(60), description: z.string().max(300).default(''), base_style_id: z.uuid().nullable().default(null),
  definition: z.object({
    defines: t, type: t, grid: t, spacing: t, photo: t, color: t, ornament: t, good_for: t, fails_when: t, identity: t,
    params: z.strictObject({ headline: z.number().min(40).max(260), body: z.number().min(24).max(60), weight: z.number().int().min(400).max(900), font: z.enum(['heading', 'serif']), tracking: z.number().min(0).max(0.2), leading: z.number().min(1).max(2), align: H, margin: z.number().min(0).max(120), gap: z.enum(['tight', 'medium', 'generous']), bg: z.enum(['primary', 'surface', 'secondary', 'shade', 'border', 'warm', 'accent']), ink: z.literal('auto'), photoShape: shape, photoFx: fx, scrim: z.boolean(), ornaments: z.array(z.string().max(20)).max(8), accentUse: z.enum(['none', 'line', 'badge']), logoV: V, logoH: H, logoScale: z.number().min(0.05).max(0.3), templates: z.array(Tpl).min(1).max(4) }),
    requires: z.array(z.string().max(20)).max(6).optional(), requires_font: z.literal('serif').optional(), needs_ready_photo: z.boolean().optional(),
    logo_effect: z.enum(['none', 'shine', 'shadow', 'tint']).optional(), extra_color: z.string().regex(/^(#[0-9A-Fa-f]{6})?$/, 'كود اللون غير صالح. الصيغة: #RRGGBB').optional(),
  }),
})
export const BrandZ = z.object({ name: z.string().trim().min(1, 'اسم البراند مطلوب.').max(80), industry: z.string().max(120).default(''), audience: z.string().max(200).default(''), markets: z.string().max(200).default(''), tone: z.string().max(200).default(''), timezone: z.string().max(60).default('UTC') })
export const PostPatch = z.object({
  goal: z.enum(['sales', 'awareness', 'leads', 'engagement', 'launch', 'custom']), goal_name: z.string().max(80).nullable(), goal_metric: z.enum(['clicks', 'reach', 'engagement']).nullable(), audience: z.enum(['current', 'new', 'expert']), platform: PlatformZ, ratio: Ratio,
  tone: z.enum(['calm', 'direct', 'friendly', 'formal']).nullable(), title: z.string().max(120), planned: z.string().max(20).nullable(), step: z.number().int().min(1).max(5), photos: z.array(PhotoZ).max(10), photo: z.number().int().min(0).max(9), no_photo: z.boolean(), caption: z.string().max(5000), hashtags: z.string().max(600),
}).partial()
export const DraftZ = PostPatch.extend({ base_rev: z.number().int(), canvas: DocZ.nullable().optional() })
