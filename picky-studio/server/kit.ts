import { BUILTIN_FONTS } from '../shared/constants'
import type { BrandFont, BrandKit, LibraryElement, PaletteColor, Style } from '../shared/types'
import type { Q } from './db'

export const fontOut = (f: any): BrandFont => {
  const builtin = BUILTIN_FONTS.some(b => b.family === f.family) && f.file_url?.startsWith('builtin:')
  return { id: f.id, family: f.family, weight: f.weight, role: f.role, file_url: f.file_url, fallback: f.fallback, css: builtin ? `"${f.family}", "Noto Sans Arabic"` : `"pf-${f.id}", "${f.fallback.replace(/["\\]/g, '')}"` }
}
export async function identity(q: Q, brand: string, versionId?: string | null) {
  const [v] = versionId ? await q('select * from identity_versions where brand_id=$1 and id=$2', [brand, versionId]) : await q('select * from identity_versions where brand_id=$1 and approved_at is not null order by version desc limit 1', [brand])
  const colors: PaletteColor[] = v ? await q('select * from palette_colors where brand_id=$1 and identity_version_id=$2 order by position', [brand, v.id]) : []
  return { version: v ?? null, colors }
}
export async function elements(q: Q, brand: string): Promise<LibraryElement[]> {
  const [els, logos, cols, rel, uses] = await Promise.all([
    q('select * from library_elements where brand_id=$1 order by created_at desc, id', [brand]), q('select * from logo_assets where brand_id=$1', [brand]), q('select element_id,color_id from element_colors where brand_id=$1', [brand]),
    q('select r.*, e.name from element_relations r join library_elements e on e.id=r.related_id where r.brand_id=$1', [brand]),
    q('select element_id, count(distinct v.post_id)::int n from post_elements p join variants v on v.id=p.variant_id and v.is_current where p.brand_id=$1 group by element_id', [brand]),
  ])
  return els.map(e => { const { history, created_at, brand_id, ...x } = e; return { ...x, logo: logos.find(l => l.element_id === e.id) ?? null, colors: cols.filter(c => c.element_id === e.id).map(c => c.color_id), relations: rel.filter(r => r.element_id === e.id), uses: uses.find(u => u.element_id === e.id)?.n ?? 0 } })
}
export async function styles(q: Q, brand: string): Promise<Style[]> {
  const [b] = await q('select allowed_styles from brands where id=$1', [brand]), ok = new Set<string>(b?.allowed_styles ?? [])
  const rows = await q(`select s.*, v.id version_id, v.version, (select count(*)::int from variants x join posts p on p.id=x.post_id where x.brand_id=$1 and x.style_id=s.id and x.is_current and p.status='published') uses
    from styles s join lateral (select id, version from style_versions where style_id=s.id order by version desc limit 1) v on true where s.brand_id is null or s.brand_id=$1 order by s.brand_id nulls first`, [brand])
  return rows.map(s => ({ id: s.id, slug: s.slug, name: s.name, name_en: s.definition.name_en ?? s.name, group: s.definition.group ?? 'مخصص', origin: s.origin, definition: s.definition, version: s.version, version_id: s.version_id, description: s.description, archived: !!s.archived_at, uses: s.uses, allowed: !s.archived_at && !s.blocked_reason && (s.origin === 'custom' ? s.allowed : ok.has(s.slug)), blocked_reason: s.blocked_reason }))
}
export async function loadKit(q: Q, brand: string, versionId?: string | null): Promise<BrandKit & { version: any }> {
  const [id, els, st, fonts] = await Promise.all([identity(q, brand, versionId), elements(q, brand), styles(q, brand), q('select * from font_assets where brand_id=$1 and active order by created_at', [brand])])
  return { version: id.version, colors: id.colors, elements: els, styles: st, fonts: fonts.map(fontOut) }
}
