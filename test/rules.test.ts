import { describe, expect, test } from 'vitest'
import { checklist, canPublish, type ShopRecord } from '../src/domain/rules'
import { daysSince, istDate, stockState } from '../src/domain/dates'
import { slugify, isReserved } from '../src/domain/slug'

const now = new Date('2026-12-26T08:00:00Z')
const shop = (over: Partial<ShopRecord> = {}): ShopRecord => ({
  name: 'Gupta Medical Store', type: 'retail', licence_holder: 'R. Gupta', holder_address: 'Basti', address: 'Gandhi Nagar, Basti',
  licences: [{ form: '20', number: 'UP1', valid_to: '2030-01-01' }],
  pharmacists: [{ name: 'A. Verma', reg_no: '123', has_photo: true, consent: true }],
  stock: { created_at: '2026-12-25T08:00:00Z', item_count: 3, missing_prices: 3 }, ...over,
})
const failing = (s: ShopRecord) => checklist(s, now).filter((c) => !c.ok).map((c) => c.key)

describe('publish checklist', () => {
  test('a complete retail shop can publish without prices', () => {
    expect(failing(shop())).toEqual([])
    expect(canPublish(shop(), now)).toBe(true)
  })
  test('needs a licence that has not expired', () => {
    expect(failing(shop({ licences: [{ form: '20', number: 'UP1', valid_to: '2026-12-25' }] }))).toEqual(['licence'])
  })
  test('a licence is still valid on its last day', () => {
    expect(failing(shop({ licences: [{ form: '20', number: 'UP1', valid_to: '2026-12-26' }] }))).toEqual([])
  })
  test('needs a photo and consent for every pharmacist', () => {
    expect(failing(shop({ pharmacists: [{ name: 'A', reg_no: '1', has_photo: true, consent: false }] }))).toEqual(['pharmacist'])
  })
  test('needs the licence holder address', () => expect(failing(shop({ holder_address: ' ' }))).toEqual(['holder']))
  test('needs a stock list from the last 7 days', () => {
    expect(failing(shop({ stock: null }))).toEqual(['stock'])
    expect(failing(shop({ stock: { created_at: '2026-12-10T08:00:00Z', item_count: 3, missing_prices: 0 } }))).toEqual(['stock'])
  })
  test('a hospital pharmacy also needs purchase and patient prices', () => {
    expect(failing(shop({ type: 'hospital' }))).toEqual(['prices'])
    expect(failing(shop({ type: 'hospital', stock: { created_at: now.toISOString(), item_count: 3, missing_prices: 0 } }))).toEqual([])
  })
})

describe('dates', () => {
  test('counts calendar days in India, not in UTC', () => {
    // 19:00 UTC on the 25th is already the 26th in India
    expect(daysSince('2026-12-25T19:00:00Z', now)).toBe(0)
    expect(daysSince('2026-12-25T18:00:00Z', now)).toBe(1)
  })
  test('stock is due on day 7 and late after it', () => {
    expect(stockState('2026-12-21T08:00:00Z', now)).toBe('fresh')
    expect(stockState('2026-12-19T08:00:00Z', now)).toBe('due')
    expect(stockState('2026-12-18T08:00:00Z', now)).toBe('late')
    expect(stockState(null, now)).toBe('none')
  })
  test('writes the date in India time', () => expect(istDate('2026-12-25T19:00:00Z', 'en')).toBe('26 December 2026'))
})

describe('slug', () => {
  test('makes a short web address from the shop name', () => expect(slugify('M/s Gupta Medical & Sons, Basti')).toBe('ms-gupta-medical-and-sons-basti'))
  test('keeps the app’s own addresses free', () => { expect(isReserved('admin')).toBe(true); expect(isReserved('gupta')).toBe(false) })
})
