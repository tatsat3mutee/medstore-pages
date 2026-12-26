// Reading a stock export from any billing software. Shared by the browser (preview) and the server (check).

export type Item = {
  name: string
  qty: number
  pack?: string
  manufacturer?: string
  generic?: string
  mrp?: number
  ptr?: number // price the shop paid
  ptc?: number // price the patient pays
}
export type Field = keyof Item
export type ColumnMap = Partial<Record<Field, number>>
export type RetailLine = Pick<Item, 'name' | 'qty' | 'pack' | 'manufacturer' | 'generic' | 'mrp'> & { mrpMax?: number }

export const MAX_ITEMS = 10_000
const TEXT_FIELDS = ['pack', 'manufacturer', 'generic'] as const
const PRICE_FIELDS = ['mrp', 'ptr', 'ptc'] as const

// Plain "rate" is left out on purpose: it can mean purchase or sale, so a person must choose.
const ALIASES: Record<Field, string[]> = {
  name: ['itemname', 'item', 'product', 'productname', 'medicine', 'medicinename', 'brandname', 'brand', 'particulars', 'itemdescription', 'description', 'name', 'drugname'],
  qty: ['qty', 'quantity', 'stock', 'closingstock', 'closingqty', 'closing', 'balance', 'bal', 'balanceqty', 'currentstock', 'stockqty', 'availableqty', 'clstock'],
  pack: ['pack', 'packing', 'packsize', 'unit'],
  manufacturer: ['manufacturer', 'mfg', 'mfr', 'mfgcompany', 'mfgby', 'company', 'companyname', 'mfgname', 'manufacturername', 'marketedby'],
  generic: ['generic', 'genericname', 'salt', 'saltname', 'composition', 'content', 'contents'],
  mrp: ['mrp', 'mrprs', 'maxretailprice', 'maximumretailprice'],
  ptr: ['ptr', 'prate', 'purrate', 'purchaserate', 'purchaseprice', 'pprice', 'costprice', 'cost', 'costrate', 'pricetoretailer'],
  ptc: ['ptc', 'srate', 'salerate', 'saleprice', 'sellingprice', 'sellingrate', 'patientprice', 'pricetoconsumer', 'pricetopatient', 'sprice'],
}

const key = (v: unknown) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
const text = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim()

export function parseNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const found = String(v ?? '').replace(/[₹,\s]/g, '').replace(/^rs\.?/i, '').match(/^-?\d*\.?\d+/)
  return found ? Number(found[0]) : null
}

export function detectColumns(rows: unknown[][]): { headerRow: number; map: ColumnMap } | null {
  let best: { headerRow: number; map: ColumnMap } | null = null
  rows.slice(0, 25).forEach((row, headerRow) => {
    const map: ColumnMap = {}
    for (const field of Object.keys(ALIASES) as Field[]) {
      const at = (row ?? []).findIndex((cell) => ALIASES[field].includes(key(cell)))
      if (at >= 0) map[field] = at
    }
    if (map.name === undefined || Object.keys(map).length < 2) return
    if (!best || Object.keys(map).length > Object.keys(best.map).length) best = { headerRow, map }
  })
  return best
}

const itemKey = (i: Item) => [i.name.toUpperCase(), i.pack, i.manufacturer, i.mrp, i.ptr, i.ptc].join('|')

export function buildItems(rows: unknown[][], headerRow: number, map: ColumnMap) {
  const merged = new Map<string, Item>()
  const warnings: string[] = []
  let skipped = 0
  for (const row of rows.slice(headerRow + 1)) {
    if (!row || row.every((c) => text(c) === '')) continue
    const cell = (f: Field) => (map[f] === undefined ? undefined : row[map[f]!])
    const name = text(cell('name'))
    const qty = parseNumber(cell('qty'))
    const prices = PRICE_FIELDS.map((f) => [f, parseNumber(cell(f))] as const)
    const hasNumbers = qty !== null || prices.some(([, n]) => n !== null)
    if (!name || /^(grand |sub |net )?total\b/i.test(name) || !hasNumbers) { skipped++; continue }

    const item: Item = { name, qty: Math.max(0, qty ?? 0) }
    for (const f of TEXT_FIELDS) { const t = text(cell(f)); if (t) item[f] = t }
    for (const [f, n] of prices) if (n !== null && n > 0) item[f] = n
    if (item.mrp && item.ptr && item.ptr > item.mrp) warnings.push(`${name}: purchase price is higher than MRP`)

    const seen = merged.get(itemKey(item))
    if (seen) seen.qty += item.qty
    else merged.set(itemKey(item), item)
  }
  return { items: [...merged.values()], skipped, warnings }
}

export function validateItems(input: unknown): { ok: true; items: Item[] } | { ok: false; error: string } {
  if (!Array.isArray(input) || input.length === 0) return { ok: false, error: 'The file has no medicines in it.' }
  if (input.length > MAX_ITEMS) return { ok: false, error: `The list has more than ${MAX_ITEMS.toLocaleString('en-IN')} medicines.` }
  const items: Item[] = []
  for (const [i, raw] of input.entries()) {
    const r = (raw ?? {}) as Record<string, unknown>
    if (typeof r.name !== 'string' || !r.name.trim()) return { ok: false, error: `Line ${i + 1} has no medicine name.` }
    if (typeof r.qty !== 'number' || !Number.isFinite(r.qty) || r.qty < 0) return { ok: false, error: `Line ${i + 1} (${r.name}) has a wrong quantity.` }
    const item: Item = { name: r.name.trim().slice(0, 200), qty: r.qty }
    for (const f of TEXT_FIELDS) if (typeof r[f] === 'string' && r[f]) item[f] = (r[f] as string).slice(0, 200)
    for (const f of PRICE_FIELDS) if (typeof r[f] === 'number' && Number.isFinite(r[f]) && (r[f] as number) > 0) item[f] = r[f] as number
    items.push(item)
  }
  return { ok: true, items }
}

/** A retail shop's page: one line per medicine. The purchase price is the shop's private business, so it never leaves here. */
export function groupForRetail(items: Item[]): RetailLine[] {
  const lines = new Map<string, RetailLine>()
  for (const { ptr: _ptr, ptc: _ptc, ...item } of items) {
    const k = `${item.name.toUpperCase()}|${item.pack ?? ''}`
    const line = lines.get(k)
    if (!line) { lines.set(k, { ...item }); continue }
    line.qty += item.qty
    if (item.mrp === undefined) continue
    const low = Math.min(line.mrp ?? item.mrp, item.mrp)
    const high = Math.max(line.mrpMax ?? line.mrp ?? item.mrp, item.mrp)
    line.mrp = low
    if (high > low) line.mrpMax = high
  }
  return [...lines.values()]
}

export type SavedColumns = Partial<Record<Field, string>>
/** Finds the columns a person chose last week by their header text. Null unless every one of them is there. */
export function applySaved(rows: unknown[][], saved: SavedColumns): { headerRow: number; map: ColumnMap } | null {
  const wanted = Object.entries(saved) as [Field, string][]
  if (!wanted.length) return null
  for (const [headerRow, row] of rows.slice(0, 25).entries()) {
    const map: ColumnMap = {}
    for (const [field, header] of wanted) {
      const at = (row ?? []).findIndex((c) => text(c) === header)
      if (at >= 0) map[field] = at
    }
    if (Object.keys(map).length === wanted.length) return { headerRow, map }
  }
  return null
}
