// Adds two made-up shops, so there is something to click through.
//   npm run seed                                       a local copy (npm run dev)
//   npm run seed -- https://your-site.workers.dev      your demo site; asks for the admin password
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { read, utils } from '@e965/xlsx'
import { build } from 'esbuild'

const at = (process.argv[2] ?? 'http://localhost:8787').replace(/\/+$/, '')
const local = /^http:\/\/(localhost|127\.0\.0\.1):/.test(at)
if (!local && !at.startsWith('https://')) throw new Error('Use the https:// address of your site.')
const password = local ? readFileSync('.dev.vars', 'utf8').match(/^ADMIN_PASSWORD=(.+)$/m)[1].trim() : await askHidden(`Admin password for ${at}: `)
const { outputFiles } = await build({ entryPoints: ['src/domain/stock.ts'], bundle: true, format: 'esm', write: false })
const { buildItems, detectColumns } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)

function askHidden(question) {
  return new Promise((done) => {
    const ask = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    ask.question(question, (answer) => { ask.close(); console.log(); done(answer) })
    ask._writeToOutput = () => {} // typed letters are not shown
  })
}
let cookie = ''
const post = async (path, body, headers = {}) => {
  const res = await fetch(at + path, { method: 'POST', body, redirect: 'manual', headers: { Origin: at, Cookie: cookie, ...headers } })
  if (res.status === 401) throw new Error('That password is wrong.')
  if (res.status >= 400) throw new Error(`${path}: ${res.status}`)
  return res
}
const form = (path, data) => post(path, new URLSearchParams(data))
cookie = (await form('/admin/login', { password })).headers.get('set-cookie').split(';')[0]

const shops = [
  { file: 'retail-stock.xls', name: 'Demo Medical Store', type: 'retail', address: 'Station Road, Demo Nagar', phone: '9000000001', timings: '9 am to 9 pm' },
  { file: 'hospital-stock.xlsx', name: 'Sample Hospital Pharmacy', type: 'hospital', address: 'Ground floor, Sample Hospital, Demo Nagar', phone: '9000000003', timings: '24 hours' },
]
for (const { file, ...s } of shops) {
  const made = await form('/admin/shops', { ...s, licence_holder: 'Example Owner', holder_address: '12 Example Lane, Demo Nagar', district: 'Demo Nagar', whatsapp: '9000000002', show_qty: '1' })
  const base = made.headers.get('location')
  for (const f of ['20', '21']) await form(`${base}/licences`, { form: f, number: `DEMO${f}UP0000${s.name.length}`, valid_to: '2030-03-31' })
  const p = new FormData()
  p.set('name', 'Example Pharmacist'); p.set('reg_no', 'DEMO/00000'); p.set('consent', '1')
  p.set('photo', new File([readFileSync('samples/pharmacist.jpg')], 'pharmacist.jpg', { type: 'image/jpeg' }))
  await post(`${base}/pharmacists`, p)
  const book = read(readFileSync(`samples/${file}`))
  const rows = utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1, defval: '', blankrows: false })
  const { headerRow, map } = detectColumns(rows)
  await post(`${base}/stock`, JSON.stringify({ items: buildItems(rows, headerRow, map).items, source: file }), { 'Content-Type': 'application/json' })
  await form(`${base}/publish`, {})
  console.log(`${s.name}: ${at}/${s.name.toLowerCase().replaceAll(' ', '-')}`)
}
