// Stock upload (admin page and the shop's private link) and pharmacist photo shrinking.
import { applySaved, buildItems, type ColumnMap, detectColumns, type Field, type SavedColumns } from '../src/domain/stock'

const FIELDS: { field: Field; label: string; need: 'always' | 'hospital' | 'no' }[] = [
  { field: 'name', label: 'Medicine name / दवा का नाम', need: 'always' },
  { field: 'qty', label: 'Quantity / मात्रा', need: 'always' },
  { field: 'mrp', label: 'MRP / एमआरपी', need: 'no' },
  { field: 'ptr', label: 'Purchase price / खरीद मूल्य', need: 'hospital' },
  { field: 'ptc', label: 'Patient price / मरीज़ का मूल्य', need: 'hospital' },
  { field: 'pack', label: 'Pack / पैक', need: 'no' },
  { field: 'manufacturer', label: 'Company / कंपनी', need: 'no' },
  { field: 'generic', label: 'Salt / साल्ट', need: 'no' },
]
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag)
  Object.assign(n, props)
  n.append(...kids)
  return n
}
const count = (n: number) => n.toLocaleString('en-IN')

async function readRows(file: File): Promise<unknown[][]> {
  const { read, utils } = await import('@e965/xlsx') // loaded only when a file is chosen
  const book = read(await file.arrayBuffer(), { dense: true })
  // Use the sheet with the most rows: exports often have an empty first sheet
  const sheets = book.SheetNames.map((n) => utils.sheet_to_json<unknown[]>(book.Sheets[n]!, { header: 1, defval: '', blankrows: false }))
  return sheets.sort((a, b) => b.length - a.length)[0] ?? []
}

function setUpUploader(root: HTMLElement) {
  const { action = '', columns = '', hospital = '', last = '' } = root.dataset
  const input = root.querySelector<HTMLInputElement>('input[type=file]')!
  const out = root.querySelector<HTMLElement>('.result')!
  const say = (text: string, cls = '') => out.replaceChildren(el('p', { className: cls }, text))

  input.addEventListener('change', async () => {
    const file = input.files?.[0]
    if (!file) return
    say('Reading the file… / फ़ाइल पढ़ी जा रही है…')
    let rows: unknown[][]
    try { rows = await readRows(file) } catch { return say('This file could not be read. Export it again as Excel or CSV. / फ़ाइल नहीं खुली, दोबारा Excel या CSV में निकालें।', 'error') }
    if (!rows.length) return say('This file is empty. / फ़ाइल खाली है।', 'error')
    const saved: SavedColumns = columns ? JSON.parse(columns) : {}
    const guess = applySaved(rows, saved) ?? detectColumns(rows)
      ?? { headerRow: Math.max(0, rows.findIndex((r) => r.filter((c) => String(c).trim()).length >= 3)), map: {} as ColumnMap }
    review(file.name, rows, guess.headerRow, guess.map)
  })

  function review(source: string, rows: unknown[][], headerRow: number, map: ColumnMap) {
    const heads = (rows[headerRow] ?? []).map((h, i) => String(h).trim() || `Column ${i + 1}`)
    const summary = el('div')
    const publish = el('button', { className: 'main', type: 'button' })
    const picks = el('div', { className: 'picks' })
    for (const f of FIELDS) {
      const select = el('select', {}, el('option', { value: '' }, 'Not in this file'), ...heads.map((h, i) => el('option', { value: String(i) }, h)))
      select.value = map[f.field] === undefined ? '' : String(map[f.field])
      select.addEventListener('change', () => { if (select.value === '') delete map[f.field]; else map[f.field] = Number(select.value); refresh() })
      picks.append(el('label', {}, f.label, select))
    }
    let items: ReturnType<typeof buildItems>['items'] = []

    function refresh() {
      const lacking = FIELDS.filter((f) => map[f.field] === undefined && (f.need === 'always' || (hospital && f.need === 'hospital')))
      const built = map.name === undefined || map.qty === undefined ? { items: [], skipped: 0, warnings: [] } : buildItems(rows, headerRow, map)
      items = built.items
      const notes: HTMLElement[] = []
      if (lacking.length) notes.push(el('p', { className: 'error' }, `Choose the column for: ${lacking.map((f) => f.label).join(', ')}`))
      if (items.length) {
        notes.push(el('p', { className: 'big' }, `${count(items.length)} medicines found / ${count(items.length)} दवाएँ मिलीं`))
        if (Number(last) && items.length < Number(last) / 2) notes.push(el('p', { className: 'error' }, `Last time there were ${count(Number(last))}. Check that this is the full stock file. / पिछली बार ${count(Number(last))} थीं, फ़ाइल जाँच लें।`))
        const unpriced = items.filter((i) => i.ptr === undefined || i.ptc === undefined).length
        if (hospital && !lacking.length && unpriced) notes.push(el('p', { className: 'error' }, `${count(unpriced)} medicines have no purchase or patient price. The rule asks for both.`))
        if (built.skipped) notes.push(el('p', { className: 'hint' }, `Lines left out (headings, totals or no numbers): ${count(built.skipped)}`))
        if (built.warnings.length) notes.push(el('p', { className: 'hint' }, `Check: ${built.warnings.slice(0, 3).join('; ')}${built.warnings.length > 3 ? ` and ${built.warnings.length - 3} more` : ''}`))
        const shown = FIELDS.filter((f) => map[f.field] !== undefined)
        notes.push(el('div', { className: 'scroll' }, el('table', { className: 'list' },
          el('thead', {}, el('tr', {}, ...shown.map((f) => el('th', {}, f.label.split(' / ')[0]!)))),
          el('tbody', {}, ...items.slice(0, 5).map((i) => el('tr', {}, ...shown.map((f) => el('td', {}, String(i[f.field] ?? '')))))))))
      }
      summary.replaceChildren(...notes)
      publish.textContent = `Publish ${count(items.length)} medicines / स्टॉक अपडेट करें`
      publish.disabled = !items.length || lacking.length > 0
    }

    publish.addEventListener('click', async () => {
      publish.disabled = true
      publish.textContent = 'Publishing… / अपडेट हो रहा है…'
      const names = Object.fromEntries(Object.entries(map).map(([f, i]) => [f, heads[i!]]))
      try {
        const res = await fetch(action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items, source, columns: names }) })
        const reply = (await res.json()) as { error?: string; count?: number }
        if (!res.ok) throw new Error(reply.error ?? 'The list was not updated. Try once more.')
        if (action.startsWith('/admin')) return location.reload()
        say(`Done. ${count(reply.count!)} medicines are now on the shop’s page. / हो गया। ${count(reply.count!)} दवाएँ पेज पर आ गई हैं।`, 'done')
        input.value = ''
      } catch (e) {
        summary.append(el('p', { className: 'error' }, e instanceof TypeError ? 'No internet. Nothing was changed. / इंटरनेट नहीं है।' : (e as Error).message))
        publish.disabled = false
        publish.textContent = 'Try again / दोबारा करें'
      }
    })
    refresh()
    const all = FIELDS.every((f) => f.need === 'no' || map[f.field] !== undefined || (f.need === 'hospital' && !hospital))
    out.replaceChildren(el('details', { open: !all }, el('summary', {}, 'Columns used from the file / फ़ाइल के कॉलम'), picks), summary, publish)
  }
}

function setUpPhoto(input: HTMLInputElement) {
  input.addEventListener('change', async () => {
    const file = input.files?.[0]
    if (!file) return
    const pic = await createImageBitmap(file).catch(() => null)
    if (!pic) return // the server explains what is wrong with it
    const scale = Math.min(1, 480 / Math.max(pic.width, pic.height))
    const canvas = el('canvas', { width: Math.round(pic.width * scale), height: Math.round(pic.height * scale) })
    canvas.getContext('2d')!.drawImage(pic, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85))
    if (!blob) return
    const box = new DataTransfer()
    box.items.add(new File([blob], 'photo.jpg', { type: 'image/jpeg' }))
    input.files = box.files
  })
}

const uploader = document.getElementById('uploader')
if (uploader) setUpUploader(uploader)
const photo = document.querySelector<HTMLInputElement>('#pharmacist input[name=photo]')
if (photo) setUpPhoto(photo)
