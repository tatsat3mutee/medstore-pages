const IST_MS = 5.5 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
export const UPDATE_EVERY_DAYS = 7

const istDayNumber = (d: Date) => Math.floor((d.getTime() + IST_MS) / DAY_MS)

export const daysSince = (iso: string, now: Date) => istDayNumber(now) - istDayNumber(new Date(iso))
/** Today's date in India as YYYY-MM-DD, to compare with licence dates. */
export const istToday = (now: Date) => new Date(now.getTime() + IST_MS).toISOString().slice(0, 10)

export type StockState = 'none' | 'fresh' | 'due' | 'late'
export function stockState(iso: string | null, now: Date): StockState {
  if (!iso) return 'none'
  const days = daysSince(iso, now)
  return days > UPDATE_EVERY_DAYS ? 'late' : days === UPDATE_EVERY_DAYS ? 'due' : 'fresh'
}

export const istDate = (iso: string, lang: 'en' | 'hi') =>
  new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })
    .format(new Date(iso))
