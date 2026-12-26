import type { Child } from 'hono/jsx'
import { raw } from 'hono/html'

export const Page = (p: { title: string; lang: string; body: string; script?: string; description?: string; noindex?: boolean; children?: Child }) => (
  <>
    {raw('<!doctype html>')}
    <html lang={p.lang}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{p.title}</title>
        {p.description && <meta name="description" content={p.description} />}
        {p.noindex && <meta name="robots" content="noindex" />}
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="stylesheet" href="/assets/app.css" />
        {p.script && <script type="module" src={`/assets/${p.script}`}></script>}
      </head>
      <body class={p.body}>{p.children}</body>
    </html>
  </>
)
export const money = (n?: number) => (n === undefined ? '' : `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
export const Message = (p: { title: string; text: string }) => (
  <Page title={p.title} lang="en" body="plain" noindex><main class="message"><h1>{p.title}</h1><p>{p.text}</p></main></Page>
)
