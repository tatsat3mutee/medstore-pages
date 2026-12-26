import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { csrf } from 'hono/csrf'
import { secureHeaders } from 'hono/secure-headers'
import { imageType, makeSession, passwordMatches, sessionSeconds, sessionValid } from './auth'
import * as db from './db'
import { canPublish } from './domain/rules'
import { type Field, groupForRetail, type Item, type RetailLine, type SavedColumns, validateItems } from './domain/stock'
import { ListPage, LoginPage, NewShopPage, ShopAdminPage, UploadPage } from './views/admin'
import { Message } from './views/layout'
import { PosterPage } from './views/poster'
import { ShopPage } from './views/shop'

export type Env = { DB: D1Database; ADMIN_PASSWORD: string; SESSION_SECRET: string; SITE_NAME: string }
type C = Context<{ Bindings: Env }>

const PER_PAGE = 50
const MAX_PHOTO = 400_000
const MAX_FAILED_LOGINS = 8
const FIELDS: Field[] = ['name', 'qty', 'pack', 'manufacturer', 'generic', 'mrp', 'ptr', 'ptc']

export function createApp(clock: () => Date = () => new Date()) {
  const app = new Hono<{ Bindings: Env }>()
  const origin = (c: C) => new URL(c.req.url).origin
  const missing = (c: C) => c.html(<Message title="Page not found" text="Check the address, or scan the QR code at the shop’s counter again." />, 404)
  // A missing or short secret could be guessed, and then anyone could write their own session cookie
  const secretOk = (c: C) => (c.env.SESSION_SECRET ?? '').length >= 24
  const signedIn = async (c: C) => secretOk(c) && sessionValid(getCookie(c, 'session'), c.env.SESSION_SECRET, clock())

  app.use(secureHeaders({
    contentSecurityPolicy: { defaultSrc: ["'self'"], imgSrc: ["'self'", 'blob:', 'data:'], objectSrc: ["'none'"], baseUri: ["'none'"], frameAncestors: ["'none'"], formAction: ["'self'"] },
    referrerPolicy: 'same-origin', // keeps the private upload link out of other sites' logs
  }))
  app.use(csrf())
  app.use(bodyLimit({ maxSize: 4_000_000, onError: (c) => c.json({ error: 'The file is too large.' }, 413) }))
  app.notFound((c) => missing(c as C))
  app.onError((err, c) => {
    if ('getResponse' in err) return (err as any).getResponse()
    console.error(err)
    return c.html(<Message title="Something went wrong" text="Nothing was changed. Go back and try once more." />, 500)
  })

  // ---------- sign-in ----------
  app.get('/admin/login', (c) => c.html(<LoginPage />))
  app.post('/admin/login', async (c) => {
    if ((c.env.ADMIN_PASSWORD ?? '').length < 12 || !secretOk(c))
      return c.html(<LoginPage error="Set ADMIN_PASSWORD (12 characters or more) and SESSION_SECRET (24 or more) first. See the README." />, 500)
    const ip = c.req.header('CF-Connecting-IP') ?? 'local'
    if ((await db.failedLogins(c.env.DB, ip, clock())) >= MAX_FAILED_LOGINS) return c.html(<LoginPage error="Too many wrong passwords. Try again in 15 minutes." />, 429)
    const { password } = await c.req.parseBody()
    if (typeof password !== 'string' || !(await passwordMatches(password, c.env.ADMIN_PASSWORD))) {
      await db.noteFailedLogin(c.env.DB, ip, clock())
      return c.html(<LoginPage error="That password is wrong." />, 401)
    }
    setCookie(c, 'session', await makeSession(c.env.SESSION_SECRET, clock()), {
      httpOnly: true, sameSite: 'Strict', path: '/', maxAge: sessionSeconds, secure: origin(c).startsWith('https:'),
    })
    return c.redirect('/admin')
  })
  app.use('/admin/*', async (c, next) => ((await signedIn(c)) ? next() : c.redirect('/admin/login')))
  app.use('/admin', async (c, next) => ((await signedIn(c)) ? next() : c.redirect('/admin/login')))
  app.post('/admin/logout', (c) => { deleteCookie(c, 'session', { path: '/' }); return c.redirect('/admin/login') })

  // ---------- admin ----------
  const field = (b: Record<string, unknown>, k: string) => (typeof b[k] === 'string' ? (b[k] as string).trim().slice(0, 300) : '')
  const readDetails = (b: Record<string, unknown>): db.ShopDetails => ({
    type: b.type === 'hospital' ? 'hospital' : 'retail', name: field(b, 'name'), licence_holder: field(b, 'licence_holder'), holder_address: field(b, 'holder_address'),
    address: field(b, 'address'), district: field(b, 'district'), phone: field(b, 'phone').replace(/[^\d+ ]/g, ''), whatsapp: field(b, 'whatsapp').replace(/[^\d+ ]/g, ''),
    timings: field(b, 'timings'), show_qty: b.show_qty ? 1 : 0,
  })
  const shopPage = async (c: C, shop: db.Shop, error?: string) =>
    c.html(<ShopAdminPage shop={shop} now={clock()} origin={origin(c)} history={await db.uploadHistory(c.env.DB, shop.id)} error={error} />, error ? 400 : 200)
  const withShop = (fn: (c: C, shop: db.Shop) => Response | Promise<Response>) => async (c: C) => {
    const shop = await db.findShop(c.env.DB, 'id', c.req.param('id') ?? '')
    return shop ? fn(c, shop) : missing(c)
  }
  const back = (c: C, shop: db.Shop) => c.redirect(`/admin/shops/${shop.id}`, 303)

  app.get('/admin', async (c) => c.html(<ListPage shops={await db.allShops(c.env.DB)} now={clock()} origin={origin(c)} />))
  app.get('/admin/shops/new', (c) => c.html(<NewShopPage />))
  app.post('/admin/shops', async (c) => {
    const d = readDetails(await c.req.parseBody())
    if (!d.name) return c.redirect('/admin/shops/new', 303)
    return c.redirect(`/admin/shops/${await db.addShop(c.env.DB, d, clock())}`, 303)
  })
  app.get('/admin/shops/:id', withShop((c, shop) => shopPage(c, shop)))
  app.post('/admin/shops/:id', withShop(async (c, shop) => {
    const b = await c.req.parseBody()
    const d = readDetails(b)
    if (!d.name) return shopPage(c, shop, 'Add the shop name.')
    await db.saveShop(c.env.DB, shop.id, d, field(b, 'slug') || shop.slug)
    return back(c, shop)
  }))
  app.post('/admin/shops/:id/publish', withShop(async (c, shop) => {
    if (!canPublish(shop, clock())) return shopPage(c, shop, 'The page is not published. Fix the items marked below first.')
    await db.setStatus(c.env.DB, shop.id, 'live')
    return back(c, shop)
  }))
  app.post('/admin/shops/:id/unpublish', withShop(async (c, shop) => { await db.setStatus(c.env.DB, shop.id, 'draft'); return back(c, shop) }))
  app.post('/admin/shops/:id/reset-link', withShop(async (c, shop) => { await db.resetUploadLink(c.env.DB, shop.id); return back(c, shop) }))
  app.post('/admin/shops/:id/licences', withShop(async (c, shop) => {
    const b = await c.req.parseBody()
    const l = { form: field(b, 'form'), number: field(b, 'number'), valid_to: field(b, 'valid_to') }
    if (!l.number || !/^\d{4}-\d{2}-\d{2}$/.test(l.valid_to)) return shopPage(c, shop, 'Add the licence number and its end date.')
    await db.addLicence(c.env.DB, shop.id, l)
    return back(c, shop)
  }))
  app.post('/admin/shops/:id/pharmacists', withShop(async (c, shop) => {
    const b = await c.req.parseBody()
    const [name, reg_no] = [field(b, 'name'), field(b, 'reg_no')]
    if (!name || !reg_no) return shopPage(c, shop, 'Add the pharmacist’s name and registration number.')
    if (!b.consent) return shopPage(c, shop, 'The pharmacist must agree before their photo goes online.')
    const photo = b.photo instanceof File ? new Uint8Array(await b.photo.arrayBuffer()) : new Uint8Array()
    const photo_type = imageType(photo)
    if (!photo_type) return shopPage(c, shop, 'That file is not a photo. Use a JPG, PNG or WebP image.')
    if (photo.length > MAX_PHOTO) return shopPage(c, shop, 'The photo is too large. Use one under 400 KB.')
    await db.addPharmacist(c.env.DB, shop.id, { name, reg_no, photo, photo_type }, clock())
    return back(c, shop)
  }))
  for (const table of ['licences', 'pharmacists'] as const)
    app.post(`/admin/shops/:id/${table}/:item/delete`, withShop(async (c, shop) => { await db.removeFrom(c.env.DB, table, shop.id, c.req.param('item') ?? ''); return back(c, shop) }))
  app.get('/admin/shops/:id/poster', withShop((c, shop) => c.html(<PosterPage shop={shop} origin={origin(c)} />)))

  // ---------- stock upload, by you or by the shop ----------
  const takeStock = async (c: C, shop: db.Shop, by: 'shop' | 'admin') => {
    const body = await c.req.json<{ items?: unknown; source?: unknown; columns?: Record<string, unknown> }>().catch(() => ({}) as any)
    const checked = validateItems(body.items)
    if (!checked.ok) return c.json({ error: checked.error }, 400)
    let columns: SavedColumns | null = null
    if (body.columns && typeof body.columns === 'object')
      columns = Object.fromEntries(FIELDS.filter((f) => typeof body.columns[f] === 'string').map((f) => [f, String(body.columns[f]).slice(0, 100)]))
    await db.saveStock(c.env.DB, shop.id, checked.items, String(body.source ?? 'file'), by, columns, clock())
    return c.json({ ok: true, count: checked.items.length })
  }
  app.post('/admin/shops/:id/stock', withShop((c, shop) => takeStock(c, shop, 'admin')))
  app.get('/u/:token', async (c) => {
    const shop = await db.findShop(c.env.DB, 'upload_token', c.req.param('token'))
    return shop ? c.html(<UploadPage shop={shop} now={clock()} />) : missing(c)
  })
  app.post('/u/:token/stock', async (c) => {
    const shop = await db.findShop(c.env.DB, 'upload_token', c.req.param('token'))
    return shop ? takeStock(c, shop, 'shop') : c.json({ error: 'This link no longer works. Ask for a new one.' }, 404)
  })

  // ---------- public ----------
  app.get('/', (c) => c.html(<Message title={c.env.SITE_NAME} text="Scan the QR code at your medical store’s counter to see its licence, pharmacist and stock." />))
  app.get('/q/:code', async (c) => {
    const shop = await db.findShop(c.env.DB, 'qr_code', c.req.param('code'))
    return shop?.status === 'live' ? c.redirect(`/${shop.slug}`) : missing(c)
  })
  app.get('/photo/:id', async (c) => {
    const p = await db.findPhoto(c.env.DB, c.req.param('id'))
    if (!p?.photo || (p.status !== 'live' && !(await signedIn(c)))) return missing(c)
    return c.body(new Uint8Array(p.photo as ArrayBuffer), 200, { 'Content-Type': p.photo_type, 'Cache-Control': 'private, max-age=3600' })
  })
  app.get('/:slug', async (c) => {
    const shop = await db.findShop(c.env.DB, 'slug', c.req.param('slug'))
    if (!shop || (shop.status !== 'live' && !(await signedIn(c)))) return missing(c)
    const items = await db.latestItems(c.env.DB, shop.id)
    const all: (Item & RetailLine)[] = shop.type === 'hospital' ? items : groupForRetail(items)
    const q = (c.req.query('q') ?? '').trim().slice(0, 80)
    const wanted = q.toLowerCase().split(/\s+/).filter(Boolean)
    const found = all
      .filter((i) => { const hay = `${i.name} ${i.generic ?? ''} ${i.manufacturer ?? ''}`.toLowerCase(); return wanted.every((w) => hay.includes(w)) })
      .sort((a, b) => Number(b.qty > 0) - Number(a.qty > 0) || a.name.localeCompare(b.name))
    const pages = Math.max(1, Math.ceil(found.length / PER_PAGE))
    const page = Math.min(pages, Math.max(1, Math.floor(Number(c.req.query('page'))) || 1))
    return c.html(
      <ShopPage shop={shop} lang={c.req.query('lang') === 'en' ? 'en' : 'hi'} now={clock()} q={q} lines={found.slice((page - 1) * PER_PAGE, page * PER_PAGE)} total={found.length} page={page} pages={pages} />,
    )
  })
  return app
}
