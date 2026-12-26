# medstore-pages

One system that gives each medical store in Uttar Pradesh its own public page: drug licence, pharmacist, weekly stock, and a QR poster for the counter.

It is built around the UP FSDA order of 1 October 2026 (circular FSDA/OC/2026-27/3208), **as described in news reports**. Read the circular itself before you sell this. The checks live in one file, `src/domain/rules.ts`.

## What it does

| Page | Who uses it |
|---|---|
| `/shop-name` | Customers and inspectors. Hindi first, English on request, with medicine and salt search. |
| `/admin` | You. Shops with late stock come first, with a WhatsApp reminder ready to send. |
| `/u/…` | The shop. A private link to upload its own stock file, with no password. |
| `/admin/shops/…/poster` | A4 counter poster with the QR code and web address. |

- Reads `.xls`, `.xlsx` and `.csv` exports, finds the columns itself, and remembers your choice when it can't.
- A page can't be published until the licence, pharmacist (with photo and consent) and stock are in place. Hospital pharmacies also need purchase and patient prices.
- A retail page never shows the purchase price.
- The QR code keeps working if the shop's web address changes.
- Keeps each shop's last 12 uploads with their dates.

## Run it on your computer

Needs Node 22.

```bash
npm install
cp .dev.vars.example .dev.vars    # then put in your own password and secret
npm run dev                       # http://localhost:8787
npm run seed                      # in a second terminal: adds two made-up shops
```

`samples/` has made-up stock files to try. `npm test` runs the tests.

## Put it online (Cloudflare)

```bash
npx wrangler login
npx wrangler d1 create medstore          # paste the id it prints into wrangler.jsonc
npm run db:remote
npx wrangler secret put ADMIN_PASSWORD   # 12 characters or more
npx wrangler secret put SESSION_SECRET   # 24 or more; try: openssl rand -hex 32
npm run deploy
```

Connect your own domain **before printing any poster**. The QR code holds the domain, so a poster printed with a `workers.dev` address depends on that address for good.

## Not built yet

Payments, online ordering, automatic WhatsApp messages, more than one admin, and backups. Until backups exist, run `npx wrangler d1 export medstore --remote --output backup.sql` every week and keep the file private: it holds phone numbers and upload links.
