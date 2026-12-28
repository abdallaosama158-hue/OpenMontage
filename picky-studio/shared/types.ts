export type Ratio = '1:1' | '4:5' | '9:16' | '16:9'
export type ColorGroup = 'primary' | 'surface' | 'secondary' | 'shade' | 'border' | 'warm' | 'accent'
export type Category = 'logo' | 'color' | 'shape' | 'icon' | 'type' | 'photo' | 'pattern' | 'character'
export type Goal = 'sales' | 'awareness' | 'leads' | 'engagement' | 'launch' | 'custom'
export type Platform = 'instagram' | 'facebook' | 'linkedin' | 'x' | 'tiktok'
export type ScheduleState = 'draft' | 'scheduled' | 'publishing' | 'published' | 'failed' | 'cancelled'
export type FontRole = 'heading' | 'body' | 'ui' | 'serif'
export type V = 'top' | 'middle' | 'bottom'
export type H = 'right' | 'center' | 'left'
export type Template = 'stack' | 'space' | 'strip' | 'type'
export type Primitive = 'rule' | 'frame' | 'block' | 'grid' | 'bars' | 'curve' | 'badge' | 'pattern-grid' | 'pattern-dots' | `icon:${string}`

export interface PaletteColor {
  id?: string; key: string; name: string; hex: string; group: ColorGroup; role: string; meaning: string; why: string
  share_pct: number; allowed_in: string[]; forbidden_in: string[]; state: 'approved' | 'deprecated'
}
export interface BrandFont { id: string; family: string; weight: number; role: FontRole; file_url: string | null; fallback: string; css: string }
export interface LibraryElement {
  id: string; name: string; category: Category; file_url: string | null; primitive: Primitive | null; importance: number
  state: 'approved' | 'draft' | 'deprecated'; protected: boolean; function: string; why: string
  allowed_in: string[]; forbidden_in: string[]; tags: string[]; version: number
  logo?: { variant: string; min_print_mm: number; min_digital_px: number; allowed_backgrounds: 'light' | 'dark' | 'both'; aspect: number } | null
  colors?: string[]; relations?: { id: string; related_id: string; relation: string; name?: string }[]; uses?: number
}
export interface PhotoAnalysis {
  focus: { x: number; y: number }; confidence: number; subject: string
  space: { top: number; bottom: number; left: number; right: number }; near: string[]; confirmed?: boolean
}
export interface PhotoRef { url: string; w: number; h: number; analysis: PhotoAnalysis; ready?: boolean }

/** Everything a style may vary. Identity (logo file, hex codes, font families) is deliberately absent. */
export interface StyleParams {
  headline: number; body: number; weight: number; font: 'heading' | 'serif'; tracking: number; leading: number
  align: H; margin: number; gap: 'tight' | 'medium' | 'generous'
  bg: ColorGroup; ink: 'auto'; photoShape: 'rect' | 'full' | 'inset' | 'arch' | 'circle' | 'cut' | 'multi'
  photoFx: 'none' | 'contrast' | 'mono' | 'soft' | 'dark' | 'blur'; scrim: boolean
  ornaments: string[]; accentUse: 'none' | 'line' | 'badge'; logoV: V; logoH: H; logoScale: number
  templates: Template[]
}
export interface StyleDef {
  defines: string; type: string; grid: string; spacing: string; photo: string; color: string; ornament: string
  good_for: string; fails_when: string; identity: string
  params: StyleParams; requires?: string[]; requires_font?: 'serif'; needs_ready_photo?: boolean
  /** Only custom styles can ask for these; asking is what gets a style blocked. */
  logo_effect?: 'none' | 'shine' | 'shadow' | 'tint'; extra_color?: string
}
export interface Style {
  id: string; slug: string; name: string; name_en: string; group: string; origin: 'builtin' | 'custom'
  definition: StyleDef; version: number; version_id?: string; allowed: boolean; blocked_reason: string | null
  description?: string; archived?: boolean; uses?: number
}

export interface TextBlock {
  id: string; role: 'headline' | 'sub' | 'cta'; text: string; x: number; y: number; w: number; size: number; weight: number
  leading: number; tracking: number; align: H; color: string; font: string
}
export interface DocElement {
  element_id: string; version: number; role: string; primitive: Primitive | null; src: string | null
  x: number; y: number; w: number; h: number; color: string; z: 'back' | 'front'; opacity: number; thick?: number
}
export interface DocLogo { element_id: string; version: number; src: string; aspect: number; min_px: number; bg: 'light' | 'dark' | 'both'; v: V; h: H; size: number }
export interface CanvasDoc {
  ratio: Ratio; style_id: string; style_version: number; template: Template
  bg: string; photo: (PhotoRef & { x: number; y: number; w: number; h: number; shape: StyleParams['photoShape']; fx: StyleParams['photoFx']; scrim: string | null }) | null
  panels: { x: number; y: number; w: number; h: number; color: string }[]
  elements: DocElement[]; texts: TextBlock[]; logo: DocLogo | null
}
export type Verdict = 'pass' | 'warn' | 'stop' | 'info'
export interface CheckResult { n: number; id: string; title: string; level: 'stop' | 'warn' | 'info'; verdict: Verdict; detail: string; fix?: string }
export interface BrandKit { colors: PaletteColor[]; fonts: BrandFont[]; elements: LibraryElement[]; styles: Style[] }
