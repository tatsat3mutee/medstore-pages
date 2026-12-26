import { describe, expect, test } from 'vitest'
import { applySaved, buildItems, detectColumns, groupForRetail, parseNumber, validateItems } from '../src/domain/stock'

describe('parseNumber', () => {
  test('reads Indian commas and the rupee sign', () => expect(parseNumber('₹1,23,456.50')).toBe(123456.5))
  test('reads the strip count from a strips:loose quantity', () => expect(parseNumber('12:05')).toBe(12))
  test('reads a number followed by a unit', () => expect(parseNumber('10 STRIP')).toBe(10))
  test('returns null for blanks and words', () => {
    expect(parseNumber('')).toBeNull()
    expect(parseNumber('NIL')).toBeNull()
    expect(parseNumber(undefined)).toBeNull()
  })
})

describe('detectColumns', () => {
  test('finds the header below a shop title and maps common names', () => {
    const rows = [
      ['GUPTA MEDICAL STORE'], ['Closing Stock as on 26-12-2026'], [],
      ['S.No', 'Item Name', 'Packing', 'Mfg. Company', 'Closing Stock', 'M.R.P.', 'P.Rate', 'S.Rate'],
      [1, 'DOLO 650 TAB', '15S', 'MICRO LABS', 40, 33.7, 24.1, 33.7],
    ]
    expect(detectColumns(rows)).toEqual({
      headerRow: 3,
      map: { name: 1, pack: 2, manufacturer: 3, qty: 4, mrp: 5, ptr: 6, ptc: 7 },
    })
  })
  test('does not guess when a column is only called Rate', () => {
    const found = detectColumns([['Product', 'Qty', 'Rate'], ['X', 1, 2]])
    expect(found?.map).toEqual({ name: 0, qty: 1 })
  })
  test('returns null when nothing looks like a medicine name column', () => {
    expect(detectColumns([['a', 'b'], [1, 2]])).toBeNull()
  })
})

describe('buildItems', () => {
  const map = { name: 0, qty: 1, mrp: 2, ptr: 3 }
  test('adds up batches of the same medicine at the same price', () => {
    const { items } = buildItems([['ALLEGRA 120', 5, 273, 208], ['ALLEGRA 120', 3, 273, 208]], -1, map)
    expect(items).toEqual([{ name: 'ALLEGRA 120', qty: 8, mrp: 273, ptr: 208 }])
  })
  test('keeps the same medicine apart when the price differs', () => {
    const { items } = buildItems([['ALLEGRA 120', 5, 273, 208], ['ALLEGRA 120', 3, 280, 210]], -1, map)
    expect(items).toHaveLength(2)
  })
  test('leaves out totals, blank rows and group headings, and says how many', () => {
    const { items, skipped } = buildItems([['TABLETS'], ['DOLO', 1, 30, 20], ['', '', '', ''], ['Grand Total', 1, 30, 20]], -1, map)
    expect(items.map((i) => i.name)).toEqual(['DOLO'])
    expect(skipped).toBe(2)
  })
  test('treats a negative quantity as none in stock', () => {
    expect(buildItems([['DOLO', -4, 30, 20]], -1, map).items[0]?.qty).toBe(0)
  })
  test('flags a purchase price above MRP', () => {
    expect(buildItems([['DOLO', 1, 20, 30]], -1, map).warnings).toEqual(['DOLO: purchase price is higher than MRP'])
  })
})

describe('validateItems', () => {
  test('accepts clean items and drops fields it does not know', () => {
    expect(validateItems([{ name: 'DOLO', qty: 2, evil: '<script>' }])).toEqual({ ok: true, items: [{ name: 'DOLO', qty: 2 }] })
  })
  test('rejects an empty list, so a bad file cannot wipe the stock', () => {
    expect(validateItems([])).toEqual({ ok: false, error: 'The file has no medicines in it.' })
  })
  test('rejects a bad quantity', () => expect(validateItems([{ name: 'DOLO', qty: 'two' }]).ok).toBe(false))
  test('rejects more than 10,000 medicines', () => {
    expect(validateItems(Array.from({ length: 10001 }, () => ({ name: 'A', qty: 1 }))).ok).toBe(false)
  })
})

describe('groupForRetail', () => {
  test('shows one line per medicine with an MRP range and never the purchase price', () => {
    const out = groupForRetail([
      { name: 'ALDACTONE 25', qty: 2, mrp: 34.31, ptr: 24 }, { name: 'ALDACTONE 25', qty: 1, mrp: 35.12, ptr: 25 },
    ])
    expect(out).toEqual([{ name: 'ALDACTONE 25', qty: 3, mrp: 34.31, mrpMax: 35.12 }])
  })
})

describe('applySaved', () => {
  test('finds last week’s chosen columns again, even if they moved', () => {
    const rows = [['Baki', 'Maal'], [4, 'DOLO']]
    expect(applySaved(rows, { name: 'Maal', qty: 'Baki' })).toEqual({ headerRow: 0, map: { name: 1, qty: 0 } })
  })
  test('gives up when one of them is missing, so nothing is mixed up', () => {
    expect(applySaved([['Maal', 'Stock']], { name: 'Maal', qty: 'Baki' })).toBeNull()
  })
})
