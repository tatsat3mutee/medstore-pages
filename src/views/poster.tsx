import { raw } from 'hono/html'
import qrcode from 'qrcode-generator'
import type { Shop } from '../db'
import { Page } from './layout'

export const PosterPage = ({ shop, origin }: { shop: Shop; origin: string }) => {
  const url = `${origin}/q/${shop.qr_code}`
  const qr = qrcode(0, 'M')
  qr.addData(url)
  qr.make()
  return (
    <Page title={`Poster: ${shop.name}`} lang="hi" body="poster" script="poster.js" noindex>
      <p class="no-print"><button id="print">Print this poster</button> Use A4 paper. Scan it with your phone before you leave the shop.{shop.status !== 'live' && ' This page is not published yet, so customers will see “not found”.'}</p>
      <main class="sheet">
        <header><h1>{shop.name}</h1><p>{shop.address}</p></header>
        <div class="qr" data-qr={url}>{raw(qr.createSvgTag({ cellSize: 8, margin: 32, scalable: true }))}</div>
        <p class="say">दवाओं का स्टॉक, लाइसेंस और फार्मासिस्ट की जानकारी देखने के लिए स्कैन करें</p>
        <p class="say-en">Scan to see our medicines, licence and pharmacist</p>
        <p class="addr">{`${origin}/${shop.slug}`.replace(/^https?:\/\//, '')}</p>
        <footer>ड्रग लाइसेंस नं. {shop.licences.map((l) => l.number).join(', ')}</footer>
      </main>
    </Page>
  )
}
