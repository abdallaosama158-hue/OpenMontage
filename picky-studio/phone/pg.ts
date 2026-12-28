import { PGlite } from '@electric-sql/pglite'
import { SCHEMA } from '../server/ddl'
export async function openPg() { const d = await PGlite.create('idb://picky', { relaxedDurability: true }); await d.exec(SCHEMA); await d.syncToFs(); return d }
