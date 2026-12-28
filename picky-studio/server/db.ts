import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import pg from 'pg'

export type Q = <T = any>(sql: string, params?: unknown[]) => Promise<T[]>
export interface Db { q: Q; tx<T>(fn: (q: Q) => Promise<T>): Promise<T>; close(): Promise<void> }

/** Every brand-owned table carries brand_id, and every index on it starts with brand_id. */
const owned = (t: string, cols: string) => `create table if not exists ${t} (id uuid primary key default gen_random_uuid(), brand_id uuid not null references brands(id) on delete cascade, ${cols}); create index if not exists ${t}_brand on ${t}(brand_id, id);`
export const SCHEMA = `
create table if not exists users (id uuid primary key default gen_random_uuid(), name text not null, password text not null, recovery text not null, created_at timestamptz not null default now());
create table if not exists sessions (id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade, token_hash text not null unique, device text not null, city text, open_post uuid, last_seen timestamptz not null default now(), revoked_at timestamptz);
create table if not exists brands (id uuid primary key default gen_random_uuid(), name text not null, slug text not null unique, industry text not null default '', audience text not null default '', markets text not null default '', tone text not null default '', timezone text not null default 'UTC', allowed_styles jsonb not null default '[]', created_at timestamptz not null default now(), archived_at timestamptz);
${owned('identity_versions', `version int not null, approved_at timestamptz, source_file text, note text not null default ''`)}
${owned('palette_colors', `identity_version_id uuid not null references identity_versions(id) on delete cascade, key uuid not null, position int not null default 0, name text not null, hex text not null check (hex ~ '^#[0-9A-F]{6}$'), "group" text not null, role text not null default '', meaning text not null default '', why text not null default '', share_pct real not null default 0, allowed_in jsonb not null default '[]', forbidden_in jsonb not null default '[]', contrast_notes text not null default '', state text not null default 'approved'`)}
${owned('font_assets', `family text not null, weight int not null default 400, style text not null default 'normal', file_url text, role text not null, fallback text not null default 'Noto Sans Arabic', active boolean not null default true, created_at timestamptz not null default now()`)}
${owned('library_elements', `name text not null, category text not null, file_url text, primitive text, importance int not null default 4, state text not null default 'draft', protected boolean not null default false, function text not null default '', why text not null default '', allowed_in jsonb not null default '[]', forbidden_in jsonb not null default '[]', tags jsonb not null default '[]', version int not null default 1, history jsonb not null default '[]', created_at timestamptz not null default now()`)}
${owned('logo_assets', `element_id uuid not null unique references library_elements(id) on delete cascade, variant text not null, min_print_mm int not null default 12, min_digital_px int not null default 32, allowed_backgrounds text not null default 'light', aspect real not null default 1, protected boolean not null default true`)}
${owned('element_relations', `element_id uuid not null references library_elements(id) on delete cascade, related_id uuid not null references library_elements(id) on delete cascade, relation text not null, unique(element_id, related_id)`)}
${owned('element_colors', `element_id uuid not null references library_elements(id) on delete cascade, color_id uuid not null, usage text not null default '', unique(element_id, color_id)`)}
create table if not exists styles (id uuid primary key default gen_random_uuid(), brand_id uuid references brands(id) on delete cascade, name text not null, slug text not null, description text not null default '', origin text not null, base_style_id uuid, definition jsonb not null, allowed boolean not null default true, blocked_reason text, archived_at timestamptz);
create index if not exists styles_brand on styles(brand_id, id); create unique index if not exists styles_builtin on styles(slug) where brand_id is null;
create table if not exists style_versions (id uuid primary key default gen_random_uuid(), style_id uuid not null references styles(id) on delete cascade, version int not null, definition jsonb not null, created_at timestamptz not null default now(), unique(style_id, version));
${owned('posts', `goal text not null, goal_name text, goal_metric text, audience text not null default 'current', platform text not null, ratio text not null, tone text, title text not null default '', planned_at timestamptz, status text not null default 'draft', step int not null default 1, photos jsonb not null default '[]', photo int not null default 0, no_photo boolean not null default false, caption text not null default '', hashtags text not null default '', accepted jsonb not null default '[]', finalized boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now()`)}
${owned('variants', `post_id uuid not null references posts(id) on delete cascade, identity_version_id uuid references identity_versions(id), style_id uuid references styles(id), style_version_id uuid references style_versions(id), ratio text not null, canvas jsonb, preview_url text, rev int not null default 0, is_current boolean not null default true, saved_by uuid, device text, saved_at timestamptz not null default now()`)}
create index if not exists variants_post on variants(brand_id, post_id);
${owned('post_elements', `variant_id uuid not null references variants(id) on delete cascade, element_id uuid not null, element_version int not null, role_in_design text not null`)}
create index if not exists post_elements_el on post_elements(brand_id, element_id);
${owned('platform_accounts', `platform text not null, handle text not null, external_id text not null, token_enc text not null, expires_at timestamptz, last_checked timestamptz, status text not null default 'connected', error text, unique(brand_id, platform)`)}
${owned('schedules', `variant_id uuid not null references variants(id) on delete cascade, post_id uuid not null references posts(id) on delete cascade, account_id uuid references platform_accounts(id) on delete set null, platform text not null, run_at timestamptz not null, timezone text not null, state text not null check (state in ('draft','scheduled','publishing','published','failed','cancelled')), error text, method text, external_id text, external_url text, published_at timestamptz, created_at timestamptz not null default now()`)}
create index if not exists schedules_due on schedules(state, run_at);
${owned('metric_snapshots', `variant_id uuid not null references variants(id) on delete cascade, post_id uuid not null references posts(id) on delete cascade, account_id uuid, platform text not null, captured_at timestamptz not null default now(), reach int not null, engagement int not null, clicks int not null, source text not null`)}
${owned('preference_rules', `kind text not null, context text not null default '', value text not null, rule_text text not null, source_count int not null default 1, sources jsonb not null default '[]', applies_to text not null, active boolean not null default true, last_at timestamptz not null default now(), unique(brand_id, kind, context, value)`)}
create table if not exists "references" (id uuid primary key default gen_random_uuid(), brand_id uuid not null references brands(id) on delete cascade, file_url text not null, tags jsonb not null default '[]', note text not null default '', created_at timestamptz not null default now(), deleted_at timestamptz);
create index if not exists references_brand on "references"(brand_id, id);
${owned('uploads', `file_key text not null, name text not null, kind text not null, bytes_total int not null, bytes_done int not null default 0, checksum text not null default '', state text not null default 'open', file_url text, updated_at timestamptz not null default now()`)}
create table if not exists audit_log (id uuid primary key default gen_random_uuid(), brand_id uuid references brands(id) on delete cascade, actor text not null, action text not null, target_type text not null, target_id text, before jsonb, after jsonb, at timestamptz not null default now());
create index if not exists audit_brand on audit_log(brand_id, at desc);
`
export async function openDb(o: { url?: string; dir?: string }): Promise<Db> {
  if (o.url) {
    const pool = new pg.Pool({ connectionString: o.url, max: 10 })
    await pool.query(SCHEMA)
    return {
      q: async (s, p) => (await pool.query(s, p as any[])).rows,
      tx: async fn => { const c = await pool.connect(); try { await c.query('begin'); const r = await fn(async (s, p) => (await c.query(s, p as any[])).rows as any); await c.query('commit'); return r } catch (e) { await c.query('rollback'); throw e } finally { c.release() } },
      close: () => pool.end(),
    }
  }
  if (o.dir) mkdirSync(o.dir, { recursive: true })
  const db = o.dir ? new PGlite(join(o.dir, 'pg')) : new PGlite()
  await db.exec(SCHEMA)
  return { q: async (s, p) => (await db.query(s, p as any[])).rows as any, tx: fn => db.transaction(t => fn(async (s, p) => (await t.query(s, p as any[])).rows as any)) as any, close: () => db.close() }
}
