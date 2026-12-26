import type { Child } from 'hono/jsx'
import type { Shop, Upload } from '../db'
import { daysSince, istDate, istToday } from '../domain/dates'
import { checklist } from '../domain/rules'
import { Page } from './layout'

const FORMS = ['20', '21', '20B', '21B', '20F', '20G', 'Other']

const Admin = (p: { title: string; script?: string; children?: Child }) => (
  <Page title={p.title} lang="en" body="admin" script={p.script} noindex>
    <header class="bar">
      <a href="/admin">All shops</a>
      <a href="/admin/shops/new">Add a shop</a>
      <form method="post" action="/admin/logout"><button class="quiet">Sign out</button></form>
    </header>
    <main>{p.children}</main>
  </Page>
)

export const LoginPage = ({ error }: { error?: string }) => (
  <Page title="Sign in" lang="en" body="plain" noindex>
    <main class="message">
      <h1>Sign in</h1>
      {error && <p class="error" role="alert">{error}</p>}
      <form method="post" action="/admin/login" class="stack">
        <label>Password<input type="password" name="password" autocomplete="current-password" required autofocus /></label>
        <button class="main">Sign in</button>
      </form>
    </main>
  </Page>
)

export function reminderLink(shop: Shop, origin: string) {
  const digits = shop.whatsapp.replace(/\D/g, '')
  if (digits.length < 10) return null
  const text = `नमस्ते, ${shop.name} की दवाओं का इस हफ़्ते का स्टॉक अपडेट करना है।\n\n1. बिलिंग सॉफ़्टवेयर से स्टॉक की Excel फ़ाइल निकालें\n2. यह लिंक खोलकर फ़ाइल चुनें:\n${origin}/u/${shop.upload_token}\n\nयह लिंक सिर्फ़ आपकी दुकान के लिए है, किसी और को न भेजें।`
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}?text=${encodeURIComponent(text)}`
}

function problems(shop: Shop, now: Date) {
  const today = istToday(now)
  const soon = istToday(new Date(now.getTime() + 30 * 86400_000))
  const list = checklist(shop, now).filter((c) => !c.ok).map((c) => c.fix)
  for (const l of shop.licences) if (l.valid_to >= today && l.valid_to <= soon) list.push(`Licence ends ${istDate(`${l.valid_to}T00:00:00+05:30`, 'en')}.`)
  return list
}
const age = (s: Shop, now: Date) => (s.stock ? daysSince(s.stock.created_at, now) : Infinity)
const ageText = (n: number) => (n === Infinity ? 'No stock yet' : n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : `${n} days ago`)

export const ListPage = ({ shops, now, origin }: { shops: Shop[]; now: Date; origin: string }) => {
  const sorted = [...shops].sort((a, b) => (a.status === b.status ? age(b, now) - age(a, now) || a.name.localeCompare(b.name) : a.status === 'live' ? -1 : 1))
  const live = shops.filter((s) => s.status === 'live')
  const late = live.filter((s) => age(s, now) > 7).length
  return (
    <Admin title="All shops">
      <h1>{late ? `${late} of ${live.length} live shops need this week’s stock` : live.length ? `All ${live.length} live shops are up to date` : 'No live shops yet'}</h1>
      {shops.length === 0 && <p>Add your first shop to begin. You need its licence copy, the pharmacist’s photo and a stock file. <a href="/admin/shops/new">Add a shop</a></p>}
      {shops.length > 0 && (
        <table class="list">
          <thead><tr><th scope="col">Shop</th><th scope="col">Stock updated</th><th scope="col">To fix</th><th scope="col">Reminder</th></tr></thead>
          <tbody>
            {sorted.map((s) => {
              const todo = problems(s, now)
              const wa = reminderLink(s, origin)
              return (
                <tr>
                  <th scope="row"><a href={`/admin/shops/${s.id}`}>{s.name}</a><span class="sub">{s.district}{s.type === 'hospital' ? ', hospital' : ''}</span></th>
                  <td data-label="Stock updated" class={age(s, now) > 7 ? 'bad' : ''}>{ageText(age(s, now))}{s.status === 'draft' && <span class="sub">Not published</span>}</td>
                  <td data-label="To fix">{todo.length ? <ul>{todo.map((x) => <li>{x}</li>)}</ul> : 'Nothing'}</td>
                  <td data-label="Reminder">{wa ? <a href={wa} target="_blank" rel="noopener">Open in WhatsApp</a> : 'No WhatsApp number'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </Admin>
  )
}

const Details = ({ shop, action }: { shop?: Shop; action: string }) => (
  <form method="post" action={action} class="grid">
    <label class="full">Shop name, as on the licence<input name="name" value={shop?.name} required maxlength={150} /></label>
    <label>Type
      <select name="type">
        <option value="retail" selected={shop?.type !== 'hospital'}>Retail medical store</option>
        <option value="hospital" selected={shop?.type === 'hospital'}>Pharmacy in or serving a hospital</option>
      </select>
    </label>
    <label>District<input name="district" value={shop?.district} /></label>
    <label class="full">Shop address, as on the licence<input name="address" value={shop?.address} required /></label>
    <label>Licence holder’s name<input name="licence_holder" value={shop?.licence_holder} /></label>
    <label>Licence holder’s address<input name="holder_address" value={shop?.holder_address} /></label>
    <label>Phone shown to customers<input name="phone" type="tel" value={shop?.phone} /></label>
    <label>WhatsApp for reminders (private)<input name="whatsapp" type="tel" value={shop?.whatsapp} /></label>
    <label>Opening hours<input name="timings" value={shop?.timings} placeholder="9 am to 9 pm" /></label>
    {shop && (
      <label>Web address<input name="slug" value={shop.slug} />
        <span class="hint">If you change this, print the poster again. The QR code keeps working.</span>
      </label>
    )}
    <label class="tick full"><input type="checkbox" name="show_qty" value="1" checked={shop ? !!shop.show_qty : true} /> Show the quantity of each medicine</label>
    <button class="main">{shop ? 'Save details' : 'Add shop'}</button>
  </form>
)
export const NewShopPage = () => <Admin title="Add a shop"><h1>Add a shop</h1><Details action="/admin/shops" /></Admin>

export const Uploader = ({ shop, action, hospital }: { shop: Shop; action: string; hospital: boolean }) => (
  <div id="uploader" data-action={action} data-columns={shop.saved_columns ?? ''} data-hospital={hospital ? '1' : ''} data-last={shop.stock?.item_count ?? ''}>
    <label class="pick"><span>Choose the stock file / स्टॉक फ़ाइल चुनें</span><span class="hint">Excel or CSV, straight from the billing software</span>
      <input type="file" accept=".xlsx,.xls,.csv,.txt,.ods" />
    </label>
    <div class="result" aria-live="polite"></div>
  </div>
)

export const ShopAdminPage = ({ shop, now, origin, history, error }: { shop: Shop; now: Date; origin: string; history: Upload[]; error?: string }) => {
  const checks = checklist(shop, now)
  const ready = checks.every((c) => c.ok)
  const base = `/admin/shops/${shop.id}`
  const wa = reminderLink(shop, origin)
  return (
    <Admin title={shop.name} script="admin.js">
      <h1>{shop.name}</h1>
      {error && <p class="error" role="alert">{error}</p>}
      <section class="status">
        <ul class="checks">{checks.map((c) => <li class={c.ok ? 'ok' : 'no'}><b>{c.label}</b>{!c.ok && <span>{c.fix}</span>}</li>)}</ul>
        <div class="acts">
          {shop.status === 'live'
            ? <form method="post" action={`${base}/unpublish`}><p>This page is live.</p><button>Take the page down</button></form>
            : <form method="post" action={`${base}/publish`}><button class="main" disabled={!ready}>Publish page</button></form>}
          <p><a href={`/${shop.slug}`} target="_blank">{shop.status === 'live' ? 'Open the page' : 'Preview the page'}</a></p>
          <p><a href={`${base}/poster`} target="_blank">Print the counter poster</a></p>
          {wa && <p><a href={wa} target="_blank" rel="noopener">Send the upload link on WhatsApp</a></p>}
        </div>
      </section>

      <section><h2>Stock</h2><Uploader shop={shop} action={`${base}/stock`} hospital={shop.type === 'hospital'} />
        {history.length > 0 && (
          <details><summary>Past updates ({history.length})</summary>
            <table class="list"><thead><tr><th scope="col">Date</th><th scope="col">Medicines</th><th scope="col">File</th><th scope="col">Sent by</th></tr></thead>
              <tbody>{history.map((h) => <tr><th scope="row">{istDate(h.created_at, 'en')}</th><td data-label="Medicines">{h.item_count.toLocaleString('en-IN')}</td><td data-label="File">{h.source}</td><td data-label="Sent by">{h.uploaded_by === 'shop' ? 'Shop' : 'You'}</td></tr>)}</tbody>
            </table>
          </details>
        )}
      </section>

      <section><h2>Drug licences</h2>
        {shop.licences.map((l) => (
          <div class="entry"><p><b>{l.number}</b><br />Form {l.form}, valid to {istDate(`${l.valid_to}T00:00:00+05:30`, 'en')}</p>
            <form method="post" action={`${base}/licences/${l.id}/delete`}><button class="quiet">Remove</button></form></div>
        ))}
        <form method="post" action={`${base}/licences`} class="grid">
          <label>Form<select name="form">{FORMS.map((f) => <option>{f}</option>)}</select></label>
          <label>Licence number<input name="number" required /></label>
          <label>Valid to<input type="date" name="valid_to" required /></label>
          <button>Add licence</button>
        </form>
      </section>

      <section><h2>Pharmacists</h2>
        {shop.pharmacists.map((p) => (
          <div class="entry">{p.has_photo && <img src={`/photo/${p.id}`} alt="" width="48" height="60" />}<p><b>{p.name}</b><br />Registration {p.reg_no}</p>
            <form method="post" action={`${base}/pharmacists/${p.id}/delete`}><button class="quiet">Remove</button></form></div>
        ))}
        <form method="post" action={`${base}/pharmacists`} enctype="multipart/form-data" class="grid" id="pharmacist">
          <label>Name<input name="name" required /></label>
          <label>Registration number<input name="reg_no" required /></label>
          <label class="full">Photo<input type="file" name="photo" accept="image/*" required /></label>
          <label class="tick full"><input type="checkbox" name="consent" value="1" required /> The pharmacist agreed to show their name, number and photo on this page</label>
          <button>Add pharmacist</button>
        </form>
      </section>

      <section><h2>Shop details</h2><Details shop={shop} action={base} /></section>
      <section><h2>Private upload link</h2>
        <p>The shop uses this to send its stock. Anyone with the link can change the stock list.</p>
        <p class="code">{origin}/u/{shop.upload_token}</p>
        <form method="post" action={`${base}/reset-link`}><button>Make a new link and cancel this one</button></form>
      </section>
    </Admin>
  )
}

export const UploadPage = ({ shop, now }: { shop: Shop; now: Date }) => (
  <Page title={`${shop.name}: stock`} lang="hi" body="upload" script="admin.js" noindex>
    <main>
      <h1>{shop.name}</h1>
      <p>इस हफ़्ते की स्टॉक फ़ाइल चुनें। Choose this week’s stock file.</p>
      <p class="hint">{shop.stock ? `पिछला अपडेट / Last update: ${istDate(shop.stock.created_at, 'en')} (${ageText(age(shop, now)).toLowerCase()})` : 'अभी तक कोई फ़ाइल नहीं / No file yet'}</p>
      <Uploader shop={shop} action={`/u/${shop.upload_token}/stock`} hospital={shop.type === 'hospital'} />
      {shop.status === 'live' && <p><a href={`/${shop.slug}`}>दुकान का पेज देखें / See the shop page</a></p>}
    </main>
  </Page>
)
