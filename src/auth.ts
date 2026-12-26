const enc = new TextEncoder()
const SESSION_DAYS = 7
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')

function sameText(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)))
async function sign(value: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(value)))
}

export const passwordMatches = async (given: string, real: string) => sameText(await sha(given), await sha(real))
export const sessionSeconds = SESSION_DAYS * 86400
export async function makeSession(secret: string, now: Date) {
  const until = String(now.getTime() + sessionSeconds * 1000)
  return `${until}.${await sign(until, secret)}`
}
export async function sessionValid(cookie: string | undefined, secret: string, now: Date) {
  const [until, mac] = (cookie ?? '').split('.')
  if (!until || !mac || !sameText(mac, await sign(until, secret))) return false
  return Number(until) > now.getTime()
}
export const randomId = (bytes = 12) => hex(crypto.getRandomValues(new Uint8Array(bytes)).buffer as ArrayBuffer)

export function imageType(bytes: Uint8Array): string | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b)
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (starts(0x89, 0x50, 0x4e, 0x47)) return 'image/png'
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp'
  return null
}
