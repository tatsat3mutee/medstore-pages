import { randomId } from './auth'
import type { ShopRecord, ShopType } from './domain/rules'
import { isReserved, slugify } from './domain/slug'
import type { Item, SavedColumns } from './domain/stock'

const KEEP_UPLOADS = 12

export type Licence = { id: string; shop_id: string; form: string; number: string; valid_to: string }
export type Pharmacist = { id: string; shop_id: string; name: string; reg_no: string; has_photo: boolean; consent: boolean }
export type Upload = { id: string; item_count: number; missing_prices: number; source: string; uploaded_by: 'shop' | 'admin'; created_at: string }
export type ShopDetails = {
  type: ShopType; name: string; licence_holder: string; holder_address: string; address: string
  district: string; phone: string; whatsapp: string; timings: string; show_qty: number
}
export type ShopRow = ShopDetails & { id: string; slug: string; qr_code: string; upload_token: string; status: 'draft' | 'live'; saved_columns: string | null; created_at: string }
export type Shop = ShopRow & Pick<ShopRecord, 'stock'> & { licences: Licence[]; pharmacists: Pharmacist[] }

const DETAIL_KEYS = ['type', 'name', 'licence_holder', 'holder_address', 'address', 'district', 'phone', 'whatsapp', 'timings', 'show_qty'] as const

async function fill(db: D1Database, rows: ShopRow[]): Promise<Shop[]> {
  if (!rows.length) return []
  const one = rows.length === 1 ? rows[0]!.id : null
  const where = one ? ' WHERE shop_id = ?' : ''
  const q = (sql: string) => (one ? db.prepare(sql).bind(one) : db.prepare(sql))
  const [lic, pha, stk] = await db.batch<any>([
    q(`SELECT * FROM licences${where} ORDER BY form`),
    q(`SELECT id, shop_id, name, reg_no, photo IS NOT NULL AS has_photo, consent_at IS NOT NULL AS consent FROM pharmacists${where} ORDER BY name`),
    q(`SELECT shop_id, item_count, missing_prices, max(created_at) AS created_at FROM stock_uploads${where} GROUP BY shop_id`),
  ])
  const of = (r: D1Result<any> | undefined, id: string) => (r?.results ?? []).filter((x: any) => x.shop_id === id)
  return rows.map((s) => ({
    ...s,
    licences: of(lic, s.id),
    pharmacists: of(pha, s.id).map((p: any) => ({ ...p, has_photo: !!p.has_photo, consent: !!p.consent })),
    stock: of(stk, s.id)[0] ?? null,
  }))
}

export const allShops = async (db: D1Database) => fill(db, (await db.prepare('SELECT * FROM shops').all<ShopRow>()).results)
export async function findShop(db: D1Database, by: 'id' | 'slug' | 'qr_code' | 'upload_token', value: string): Promise<Shop | null> {
  const row = await db.prepare(`SELECT * FROM shops WHERE ${by} = ?`).bind(value).first<ShopRow>()
  return row ? (await fill(db, [row]))[0]! : null
}

async function freeSlug(db: D1Database, wanted: string, ownId = '') {
  const base = slugify(wanted) || 'shop'
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`
    if (isReserved(slug)) continue
    if (!(await db.prepare('SELECT 1 FROM shops WHERE slug = ? AND id <> ?').bind(slug, ownId).first())) return slug
  }
}
export async function addShop(db: D1Database, d: ShopDetails, now: Date) {
  const id = randomId()
  await db.prepare(`INSERT INTO shops (id, slug, qr_code, upload_token, created_at, ${DETAIL_KEYS.join(', ')}) VALUES (?, ?, ?, ?, ?, ${DETAIL_KEYS.map(() => '?').join(', ')})`)
    .bind(id, await freeSlug(db, d.name), randomId(4), randomId(16), now.toISOString(), ...DETAIL_KEYS.map((k) => d[k])).run()
  return id
}
export async function saveShop(db: D1Database, id: string, d: ShopDetails, slug: string) {
  await db.prepare(`UPDATE shops SET slug = ?, ${DETAIL_KEYS.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
    .bind(await freeSlug(db, slug, id), ...DETAIL_KEYS.map((k) => d[k]), id).run()
}
export const setStatus = (db: D1Database, id: string, status: 'draft' | 'live') => db.prepare('UPDATE shops SET status = ? WHERE id = ?').bind(status, id).run()
export const resetUploadLink = (db: D1Database, id: string) => db.prepare('UPDATE shops SET upload_token = ? WHERE id = ?').bind(randomId(16), id).run()

export const addLicence = (db: D1Database, shopId: string, l: { form: string; number: string; valid_to: string }) =>
  db.prepare('INSERT INTO licences (id, shop_id, form, number, valid_to) VALUES (?, ?, ?, ?, ?)').bind(randomId(), shopId, l.form, l.number, l.valid_to).run()
export const addPharmacist = (db: D1Database, shopId: string, p: { name: string; reg_no: string; photo: Uint8Array; photo_type: string }, now: Date) =>
  db.prepare('INSERT INTO pharmacists (id, shop_id, name, reg_no, photo, photo_type, consent_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(randomId(), shopId, p.name, p.reg_no, p.photo, p.photo_type, now.toISOString()).run()
export const removeFrom = (db: D1Database, table: 'licences' | 'pharmacists', shopId: string, id: string) =>
  db.prepare(`DELETE FROM ${table} WHERE id = ? AND shop_id = ?`).bind(id, shopId).run()
export const findPhoto = (db: D1Database, id: string) =>
  db.prepare('SELECT p.photo, p.photo_type, s.status FROM pharmacists p JOIN shops s ON s.id = p.shop_id WHERE p.id = ?').bind(id)
    .first<{ photo: ArrayBuffer | null; photo_type: string; status: string }>()

export async function saveStock(db: D1Database, shopId: string, items: Item[], source: string, by: 'shop' | 'admin', columns: SavedColumns | null, now: Date) {
  const missing = items.filter((i) => i.ptr === undefined || i.ptc === undefined).length
  const batch = [
    db.prepare('INSERT INTO stock_uploads (id, shop_id, items, item_count, missing_prices, source, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(randomId(), shopId, JSON.stringify(items), items.length, missing, source.slice(0, 120), by, now.toISOString()),
    db.prepare('DELETE FROM stock_uploads WHERE shop_id = ? AND id NOT IN (SELECT id FROM stock_uploads WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?)')
      .bind(shopId, shopId, KEEP_UPLOADS),
  ]
  if (columns) batch.push(db.prepare('UPDATE shops SET saved_columns = ? WHERE id = ?').bind(JSON.stringify(columns), shopId))
  await db.batch(batch)
}
export async function latestItems(db: D1Database, shopId: string): Promise<Item[]> {
  const row = await db.prepare('SELECT items FROM stock_uploads WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1').bind(shopId).first<{ items: string }>()
  return row ? JSON.parse(row.items) : []
}
export const uploadHistory = async (db: D1Database, shopId: string) =>
  (await db.prepare('SELECT id, item_count, missing_prices, source, uploaded_by, created_at FROM stock_uploads WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC').bind(shopId).all<Upload>()).results

const LOGIN_WINDOW_MS = 15 * 60 * 1000
export async function failedLogins(db: D1Database, ip: string, now: Date) {
  const since = new Date(now.getTime() - LOGIN_WINDOW_MS).toISOString()
  return (await db.prepare('SELECT count(*) AS n FROM login_attempts WHERE ip = ? AND at > ?').bind(ip, since).first<{ n: number }>())!.n
}
export async function noteFailedLogin(db: D1Database, ip: string, now: Date) {
  await db.batch([
    db.prepare('INSERT INTO login_attempts (ip, at) VALUES (?, ?)').bind(ip, now.toISOString()),
    db.prepare('DELETE FROM login_attempts WHERE at < ?').bind(new Date(now.getTime() - 86400_000).toISOString()),
  ])
}
