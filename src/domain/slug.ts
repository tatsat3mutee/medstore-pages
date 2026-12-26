const RESERVED = new Set(['admin', 'u', 'q', 'assets', 'api', 'login', 'logout', 'photo', 'robots', 'favicon', 'sitemap', 'www'])

export const slugify = (name: string) =>
  name.toLowerCase().replace(/&/g, ' and ').replace(/[/.'’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '')
export const isReserved = (slug: string) => RESERVED.has(slug)
