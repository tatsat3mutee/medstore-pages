import { readFileSync } from 'node:fs'
import { getPlatformProxy } from 'wrangler'
import { createApp, type Env } from '../src/app'

export const PASSWORD = 'correct-horse-battery'
export const ORIGIN = 'https://shops.test'

export async function setup(start = '2026-12-26T08:00:00Z') {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({ persist: false, envFiles: [] })
  const DB = proxy.env.DB
  const mf = { dispose: () => proxy.dispose() }
  const sql = readFileSync('migrations/0001_init.sql', 'utf8').replace(/--.*$/gm, '')
  for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await DB.prepare(s).run()
  const clock = { now: new Date(start) }
  const env: Env = { DB, ADMIN_PASSWORD: PASSWORD, SESSION_SECRET: 'a-test-secret-that-is-long-enough', SITE_NAME: 'Test' }
  const app = createApp(() => clock.now)
  let cookie = ''
  const req = (path: string, init: RequestInit = {}, as: 'admin' | 'public' = 'public') => {
    const headers = new Headers(init.headers)
    if (init.method === 'POST' && !headers.has('Origin')) headers.set('Origin', ORIGIN)
    if (as === 'admin') headers.set('Cookie', cookie)
    return app.request(ORIGIN + path, { ...init, headers }, env)
  }
  const form = (path: string, data: Record<string, string>, as: 'admin' | 'public' = 'admin') =>
    req(path, { method: 'POST', body: new URLSearchParams(data) }, as)
  const json = (path: string, data: unknown, as: 'admin' | 'public' = 'admin') =>
    req(path, { method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'application/json' } }, as)
  const login = async () => {
    const res = await form('/admin/login', { password: PASSWORD }, 'public')
    cookie = (res.headers.get('Set-Cookie') ?? '').split(';')[0]!
    return res
  }
  const details = {
    name: 'Gupta Medical Store', type: 'retail', licence_holder: 'Ramesh Gupta', holder_address: 'Gandhi Nagar, Basti',
    address: 'Station Road, Basti', district: 'Basti', phone: '9000000001', whatsapp: '9000000002', timings: '9 am to 9 pm', show_qty: '1',
  }
  /** Adds a shop through the admin pages; returns its id. */
  const addShop = async (over: Record<string, string> = {}) => {
    const res = await form('/admin/shops', { ...details, ...over })
    return res.headers.get('Location')!.split('/').pop()!
  }
  const addPeople = async (id: string) => {
    await form(`/admin/shops/${id}/licences`, { form: '20', number: 'RLF20UP001', valid_to: '2030-04-04' })
    const body = new FormData()
    body.set('name', 'Asha Verma'); body.set('reg_no', 'UP-12345'); body.set('consent', '1')
    body.set('photo', new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], 'p.jpg', { type: 'image/jpeg' }))
    return req(`/admin/shops/${id}/pharmacists`, { method: 'POST', body }, 'admin')
  }
  const row = (id: string) => DB.prepare('SELECT * FROM shops WHERE id = ?').bind(id).first<Record<string, string>>().then((r) => r!)
  const liveShop = async (over: Record<string, string> = {}, items: unknown[] = [{ name: 'DOLO 650', qty: 40, mrp: 33.7, ptr: 24.1, ptc: 30 }]) => {
    const id = await addShop(over)
    await addPeople(id)
    await json(`/admin/shops/${id}/stock`, { items, source: 'stock.xls' })
    const res = await form(`/admin/shops/${id}/publish`, {})
    return { id, res, shop: await row(id) }
  }
  return { mf, DB, env, clock, req, form, json, login, addShop, addPeople, liveShop, row, details }
}
