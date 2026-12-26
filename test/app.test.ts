import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { ORIGIN, PASSWORD, setup } from './helpers'

let t: Awaited<ReturnType<typeof setup>>
beforeEach(async () => { t = await setup() })
afterEach(() => t.mf.dispose())
const get = async (path: string, as: 'admin' | 'public' = 'public') => (await t.req(path, {}, as)).text()

describe('admin sign-in', () => {
  test('sends visitors without a session to the sign-in page', async () => {
    const res = await t.req('/admin')
    expect(res.status).toBe(302)
    expect(res.headers.get('Location')).toBe('/admin/login')
  })
  test('a visitor cannot add a shop', async () => {
    await t.form('/admin/shops', t.details, 'public')
    expect((await t.DB.prepare('SELECT count(*) n FROM shops').first<{ n: number }>())!.n).toBe(0)
  })
  test('refuses a wrong password', async () => {
    const res = await t.form('/admin/login', { password: 'nope' }, 'public')
    expect(res.status).toBe(401)
    expect(res.headers.get('Set-Cookie')).toBeNull()
  })
  test('stops guessing after 8 wrong passwords, even with the right one', async () => {
    for (let i = 0; i < 8; i++) await t.form('/admin/login', { password: 'nope' }, 'public')
    expect((await t.form('/admin/login', { password: PASSWORD }, 'public')).status).toBe(429)
  })
  test('a changed session cookie does not work', async () => {
    const res = await t.req('/admin', { headers: { Cookie: 'session=9999999999999.abcdef' } })
    expect(res.status).toBe(302)
  })
  test('a session ends after 7 days', async () => {
    await t.login()
    t.clock.now = new Date('2027-01-03T08:00:00Z')
    expect((await t.req('/admin', {}, 'admin')).status).toBe(302)
  })
  test('refuses to run with a short admin password', async () => {
    t.env.ADMIN_PASSWORD = 'short'
    expect((await t.form('/admin/login', { password: 'short' }, 'public')).status).toBe(500)
  })
  test('nobody can get in with a home-made cookie when the secret is missing or short', async () => {
    for (const secret of ['', 'short']) {
      t.env.SESSION_SECRET = secret
      const until = String(t.clock.now.getTime() + 60_000)
      const mac = createHmac('sha256', secret).update(until).digest('hex')
      const res = await t.req('/admin', { headers: { Cookie: `session=${until}.${mac}` } })
      expect(res.headers.get('Location')).toBe('/admin/login')
    }
  })
  test('refuses a form sent from another website', async () => {
    await t.login()
    const res = await t.req('/admin/shops', { method: 'POST', body: new URLSearchParams(t.details), headers: { Origin: 'https://evil.test' } }, 'admin')
    expect(res.status).toBe(403)
  })
})

describe('adding and publishing a shop', () => {
  beforeEach(async () => { await t.login() })

  test('two shops with the same name get different addresses', async () => {
    const [a, b] = [await t.addShop(), await t.addShop()]
    expect((await t.row(a)).slug).toBe('gupta-medical-store')
    expect((await t.row(b)).slug).toBe('gupta-medical-store-2')
  })
  test('a shop called Admin does not take over the admin address', async () => {
    expect((await t.row(await t.addShop({ name: 'Admin' }))).slug).toBe('admin-2')
  })
  test('a draft is hidden from the public', async () => {
    await t.addShop()
    expect((await t.req('/gupta-medical-store')).status).toBe(404)
    expect((await t.req('/gupta-medical-store', {}, 'admin')).status).toBe(200)
  })
  test('will not publish until everything required is there', async () => {
    const id = await t.addShop()
    const res = await t.form(`/admin/shops/${id}/publish`, {})
    expect(res.status).toBe(400)
    expect((await t.row(id)).status).toBe('draft')
  })
  test('publishes a complete shop', async () => {
    const { shop } = await t.liveShop()
    expect(shop.status).toBe('live')
    expect((await t.req('/gupta-medical-store')).status).toBe(200)
  })
  test('refuses a photo that is not really an image', async () => {
    const id = await t.addShop()
    const body = new FormData()
    body.set('name', 'A'); body.set('reg_no', '1'); body.set('consent', '1')
    body.set('photo', new File(['<script>alert(1)</script>'], 'p.jpg', { type: 'image/jpeg' }))
    expect((await t.req(`/admin/shops/${id}/pharmacists`, { method: 'POST', body }, 'admin')).status).toBe(400)
  })
  test('refuses a pharmacist without consent', async () => {
    const id = await t.addShop()
    const body = new FormData()
    body.set('name', 'A'); body.set('reg_no', '1')
    body.set('photo', new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'p.jpg', { type: 'image/jpeg' }))
    expect((await t.req(`/admin/shops/${id}/pharmacists`, { method: 'POST', body }, 'admin')).status).toBe(400)
  })
})

describe('public shop page', () => {
  beforeEach(async () => { await t.login() })

  test('shows the licence, holder, pharmacist and stock', async () => {
    await t.liveShop()
    const html = await get('/gupta-medical-store?lang=en')
    for (const s of ['Gupta Medical Store', 'Station Road, Basti', 'RLF20UP001', 'Ramesh Gupta', 'Asha Verma', 'UP-12345', 'DOLO 650', '26 December 2026'])
      expect(html).toContain(s)
  })
  test('a retail page never shows the purchase price or the private WhatsApp number', async () => {
    await t.liveShop()
    const html = await get('/gupta-medical-store?lang=en')
    expect(html).toContain('33.70')
    expect(html).not.toContain('24.10')
    expect(html).not.toContain('9000000002')
  })
  test('a hospital page shows purchase and patient prices', async () => {
    await t.liveShop({ type: 'hospital' })
    const html = await get('/gupta-medical-store?lang=en')
    expect(html).toContain('24.10')
    expect(html).toContain('30.00')
  })
  test('opens in Hindi unless English is asked for', async () => {
    await t.liveShop()
    expect(await get('/gupta-medical-store')).toContain('lang="hi"')
    expect(await get('/gupta-medical-store?lang=en')).toContain('lang="en"')
  })
  test('finds a medicine by salt name', async () => {
    await t.liveShop({}, [{ name: 'DOLO 650', qty: 1, generic: 'PARACETAMOL' }, { name: 'ALLEGRA', qty: 1, generic: 'FEXOFENADINE' }])
    const html = await get('/gupta-medical-store?lang=en&q=paracet')
    expect(html).toContain('DOLO 650')
    expect(html).not.toContain('ALLEGRA')
  })
  test('shows medicine names as text, never as code', async () => {
    await t.liveShop({}, [{ name: '<img src=x onerror=alert(1)>', qty: 1 }])
    expect(await get('/gupta-medical-store')).not.toContain('<img src=x')
  })
  test('hides the quantity when the shop chose that', async () => {
    await t.liveShop({ show_qty: '' }, [{ name: 'DOLO 650', qty: 4177 }])
    expect(await get('/gupta-medical-store?lang=en')).not.toContain('4177')
  })
  test('says so plainly when the stock is late', async () => {
    await t.liveShop()
    t.clock.now = new Date('2027-01-10T08:00:00Z')
    expect(await get('/gupta-medical-store?lang=en')).toContain('15 days ago')
  })
  test('serves the pharmacist photo only while the shop is live', async () => {
    const { id } = await t.liveShop()
    const p = await t.DB.prepare('SELECT id FROM pharmacists').first<{ id: string }>()
    expect((await t.req(`/photo/${p!.id}`)).headers.get('Content-Type')).toBe('image/jpeg')
    await t.form(`/admin/shops/${id}/unpublish`, {})
    expect((await t.req(`/photo/${p!.id}`)).status).toBe(404)
  })
})

describe('printed QR', () => {
  beforeEach(async () => { await t.login() })
  test('still works after the web address changes', async () => {
    const { id, shop } = await t.liveShop()
    await t.form(`/admin/shops/${id}`, { ...t.details, slug: 'gupta-basti' })
    const res = await t.req(`/q/${shop.qr_code}`)
    expect(res.headers.get('Location')).toBe('/gupta-basti')
  })
  test('the poster carries the permanent link', async () => {
    const { id, shop } = await t.liveShop()
    const html = await get(`/admin/shops/${id}/poster`, 'admin')
    expect(html).toContain(`data-qr="${ORIGIN}/q/${shop.qr_code}"`)
    expect(html).toContain('<svg')
  })
})

describe('the shop’s private upload link', () => {
  beforeEach(async () => { await t.login() })
  const items = [{ name: 'CROCIN', qty: 5 }]

  test('updates the stock without signing in', async () => {
    const { shop } = await t.liveShop()
    expect((await t.json(`/u/${shop.upload_token}/stock`, { items, source: 'week2.xls' }, 'public')).status).toBe(200)
    const html = await get('/gupta-medical-store')
    expect(html).toContain('CROCIN')
    expect(html).not.toContain('DOLO 650')
  })
  test('a wrong link does nothing', async () => {
    expect((await t.req('/u/wrong')).status).toBe(404)
    expect((await t.json('/u/wrong/stock', { items, source: 'x' }, 'public')).status).toBe(404)
  })
  test('the old link stops working after a reset', async () => {
    const { id, shop } = await t.liveShop()
    await t.form(`/admin/shops/${id}/reset-link`, {})
    expect((await t.req(`/u/${shop.upload_token}`)).status).toBe(404)
  })
  test('a bad file leaves the old stock in place', async () => {
    const { shop } = await t.liveShop()
    expect((await t.json(`/u/${shop.upload_token}/stock`, { items: [], source: 'x' }, 'public')).status).toBe(400)
    expect(await get('/gupta-medical-store')).toContain('DOLO 650')
  })
  test('keeps the last 12 uploads as proof of weekly updates', async () => {
    const { id, shop } = await t.liveShop()
    for (let i = 0; i < 14; i++) {
      t.clock.now = new Date(t.clock.now.getTime() + 1000)
      await t.json(`/u/${shop.upload_token}/stock`, { items: [{ name: `M${i}`, qty: 1 }], source: 'x' }, 'public')
    }
    const n = await t.DB.prepare('SELECT count(*) n FROM stock_uploads WHERE shop_id = ?').bind(id).first<{ n: number }>()
    expect(n!.n).toBe(12)
    expect(await get('/gupta-medical-store')).toContain('M13')
  })
  test('remembers which columns were chosen', async () => {
    const { shop } = await t.liveShop()
    await t.json(`/u/${shop.upload_token}/stock`, { items, source: 'x', columns: { name: 'Maal', qty: 'Baki' } }, 'public')
    expect(await get(`/u/${shop.upload_token}`)).toContain('Maal')
  })
})

describe('admin list', () => {
  beforeEach(async () => { await t.login() })
  test('puts shops with late stock first, with a reminder ready to send', async () => {
    const { shop: late } = await t.liveShop({ name: 'Late Medicals' })
    t.clock.now = new Date('2027-01-05T07:00:00Z')
    await t.login()
    await t.liveShop({ name: 'Fresh Medicals' })
    const html = await get('/admin', 'admin')
    expect(html.indexOf('Late Medicals')).toBeLessThan(html.indexOf('Fresh Medicals'))
    expect(html).toContain('https://wa.me/919000000002')
    expect(html).toContain(encodeURIComponent(`/u/${late.upload_token}`))
  })
  test('warns about a licence that ends within 30 days', async () => {
    const { id } = await t.liveShop()
    await t.form(`/admin/shops/${id}/licences`, { form: '21', number: 'X', valid_to: '2027-01-10' })
    expect(await get('/admin', 'admin')).toContain('Licence ends 10 January 2027')
  })
})
