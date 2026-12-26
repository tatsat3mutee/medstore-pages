import { istToday, stockState } from './dates'

export type ShopType = 'retail' | 'hospital'
export type ShopRecord = {
  name: string
  type: ShopType
  licence_holder: string
  holder_address: string
  address: string
  licences: { form: string; number: string; valid_to: string }[]
  pharmacists: { name: string; reg_no: string; has_photo: boolean; consent: boolean }[]
  /** missing_prices: how many medicines lack a purchase or a patient price */
  stock: { created_at: string; item_count: number; missing_prices: number } | null
}
export type Check = { key: 'shop' | 'holder' | 'licence' | 'pharmacist' | 'stock' | 'prices'; ok: boolean; label: string; fix: string }

const filled = (...v: string[]) => v.every((s) => s.trim() !== '')

/** What the FSDA order of 1 October 2026 is reported to ask for. Read the circular itself before changing this list. */
export function checklist(s: ShopRecord, now: Date): Check[] {
  const today = istToday(now)
  const checks: Check[] = [
    { key: 'shop', ok: filled(s.name, s.address), label: 'Shop name and address', fix: 'Add the name and address exactly as on the licence.' },
    { key: 'holder', ok: filled(s.licence_holder, s.holder_address), label: 'Licence holder’s name and address', fix: 'Add the licence holder’s name and address.' },
    {
      key: 'licence', label: 'Drug licence in date', fix: 'Add a licence number whose end date has not passed.',
      ok: s.licences.length > 0 && s.licences.every((l) => filled(l.number) && l.valid_to >= today),
    },
    {
      key: 'pharmacist', label: 'Pharmacist with registration number and photo', fix: 'Add the pharmacist’s name, registration number, photo and consent.',
      ok: s.pharmacists.length > 0 && s.pharmacists.every((p) => filled(p.name, p.reg_no) && p.has_photo && p.consent),
    },
    {
      key: 'stock', label: 'Stock list from the last 7 days', fix: 'Upload this week’s stock file.',
      ok: !!s.stock && s.stock.item_count > 0 && stockState(s.stock.created_at, now) !== 'late',
    },
  ]
  if (s.type === 'hospital')
    checks.push({
      key: 'prices', label: 'Purchase and patient price for every medicine',
      fix: s.stock ? `${s.stock.missing_prices} medicines have no purchase or patient price. Upload a file with both.` : 'Upload a stock file with both prices.',
      ok: !!s.stock && s.stock.missing_prices === 0,
    })
  return checks
}
export const canPublish = (s: ShopRecord, now: Date) => checklist(s, now).every((c) => c.ok)
