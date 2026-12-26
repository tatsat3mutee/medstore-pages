import type { Shop } from '../db'
import { daysSince, istDate, stockState } from '../domain/dates'
import type { Item, RetailLine } from '../domain/stock'
import { type Lang, words, type Words } from '../i18n'
import { money, Page } from './layout'

export type ShopView = { shop: Shop; lang: Lang; now: Date; q: string; lines: (Item & RetailLine)[]; total: number; page: number; pages: number }

const link = (v: { lang: Lang; q?: string; page?: number }) => {
  const p = new URLSearchParams({ lang: v.lang })
  if (v.q) p.set('q', v.q)
  if (v.page && v.page > 1) p.set('page', String(v.page))
  return `?${p}`
}
const ago = (iso: string, now: Date, t: Words) => {
  const n = daysSince(iso, now)
  return n <= 0 ? t.today : n === 1 ? t.yesterday : t.daysAgo(n)
}

export const ShopPage = ({ shop, lang, now, q, lines, total, page, pages }: ShopView) => {
  const t = words(lang)
  const hospital = shop.type === 'hospital'
  const late = shop.stock ? stockState(shop.stock.created_at, now) === 'late' : false
  return (
    <Page title={`${shop.name}, ${shop.district || shop.address}`} lang={lang} body="shop" description={`${shop.name}: ${shop.address}`} noindex={shop.status !== 'live'}>
      {shop.status !== 'live' && <p class="draft">{t.draft}</p>}
      <header class="board">
        <div class="board-in">
          <a class="lang" href={link({ lang: lang === 'hi' ? 'en' : 'hi', q })} lang={lang === 'hi' ? 'en' : 'hi'}>{t.other}</a>
          <p class="kind">{t[shop.type]}</p>
          <h1>{shop.name}</h1>
          <p class="where">{shop.address}</p>
          <div class="reach">
            {shop.phone && <a class="call" href={`tel:${shop.phone}`}>{t.call}: {shop.phone}</a>}
            {shop.timings && <p>{t.open}: {shop.timings}</p>}
            <a class="jump" href="#papers">{t.papers}</a>
          </div>
        </div>
        <p class="strip"><span>{t.dl} {shop.licences.map((l) => l.number).join(', ')}</span></p>
      </header>

      <main class="cols">
        <section class="stock">
          <div class="stock-head">
            <h2>{t.stock}</h2>
            {shop.stock && (
              <p class={late ? 'date late' : 'date'}>{t.updated} <time datetime={shop.stock.created_at}>{istDate(shop.stock.created_at, lang)}</time> ({ago(shop.stock.created_at, now, t)})</p>
            )}
            {late && <p class="late-note">{t.late}</p>}
          </div>
          <form class="find" method="get" role="search">
            <input type="hidden" name="lang" value={lang} />
            <input type="search" name="q" value={q} placeholder={t.search} aria-label={t.search} autocomplete="off" />
            <button>{t.searchBtn}</button>
          </form>
          <p class="count">
            {q ? (total ? t.found(total, q) : t.none(q)) : t.medicines(total)}
            {q && <> <a href={link({ lang })}>{t.clear}</a></>}
          </p>
          {lines.length > 0 && (
            <table class={hospital ? 'bill wide' : 'bill'}>
              <thead>
                <tr>
                  <th scope="col">{t.medicine}</th><th scope="col">{t.qty}</th>
                  {hospital && <th scope="col" class="num">{t.ptr}</th>}
                  {hospital && <th scope="col" class="num">{t.ptc}</th>}
                  <th scope="col" class="num">{t.mrp}</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((i) => (
                  <tr class={i.qty > 0 ? '' : 'gone'}>
                    <th scope="row">
                      <span class="med">{i.name}</span>
                      {i.pack && <span class="pack"> {i.pack}</span>}
                      {i.generic && <span class="sub">{i.generic}</span>}
                      {i.manufacturer && <span class="sub">{i.manufacturer}</span>}
                    </th>
                    <td data-label={t.qty}>{i.qty > 0 ? (shop.show_qty ? i.qty.toLocaleString('en-IN') : t.inStock) : t.out}</td>
                    {hospital && <td class="num" data-label={t.ptr}>{money(i.ptr)}</td>}
                    {hospital && <td class="num" data-label={t.ptc}>{money(i.ptc)}</td>}
                    <td class="num" data-label={t.mrp}>{money(i.mrp)}{i.mrpMax ? <> {t.to} {money(i.mrpMax)}</> : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {pages > 1 && (
            <nav class="pages">
              {page > 1 ? <a href={link({ lang, q, page: page - 1 })}>{t.prev}</a> : <span></span>}
              <span>{t.page(page, pages)}</span>
              {page < pages ? <a href={link({ lang, q, page: page + 1 })}>{t.next}</a> : <span></span>}
            </nav>
          )}
        </section>

        <aside class="papers" id="papers">
          <section>
            <h2>{t.pharmacist}</h2>
            {shop.pharmacists.map((p) => (
              <div class="person">
                {p.has_photo && <img src={`/photo/${p.id}`} alt={p.name} width="84" height="104" />}
                <div><p class="big">{p.name}</p><p>{t.reg}<br />{p.reg_no}</p></div>
              </div>
            ))}
          </section>
          <section>
            <h2>{t.licence}</h2>
            <dl>
              {shop.licences.map((l) => (
                <><dt>{t.form} {l.form}</dt><dd><b>{l.number}</b><br />{t.validTo} {istDate(`${l.valid_to}T00:00:00+05:30`, lang)} {t.until}</dd></>
              ))}
              <dt>{t.holder}</dt><dd><b>{shop.licence_holder}</b><br />{shop.holder_address}</dd>
              <dt>{t.address}</dt><dd>{shop.address}</dd>
            </dl>
          </section>
        </aside>
      </main>
      <footer class="foot"><p>{t.foot}</p></footer>
    </Page>
  )
}
