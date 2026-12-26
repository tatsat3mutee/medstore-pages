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

## Put it online, free (Cloudflare)

You need a free Cloudflare account. On your computer, in this folder:

```bash
npm install
npm run setup
```

It opens Cloudflare in your browser to sign in, makes the database, puts the site online at a free `workers.dev` address, and asks you to choose an admin password. If anything stops, fix the message and run it again.

To add two made-up shops to the demo: `npm run seed -- https://your-site.workers.dev`

After changing the code: `npm run deploy`. After adding a file to `migrations/`, run `npm run db:remote` first.

Or connect this repo under Workers & Pages in Cloudflare, with build command `npm run build` and deploy command `npx wrangler deploy`. Every push to `main` then goes online by itself. `wrangler.jsonc` already names this project's own database; to use a different Cloudflare account, put `REPLACE_WITH_YOUR_D1_ID` back before `npm run setup`.

**What free covers:** 100,000 page views a day and a 10 ms processing limit per page. In tests a 1,500-medicine shop took about 4 ms and a 6,000-medicine shop about 10 ms, so very large stock lists are the first thing that could need the $5 a month plan.

**Before printing real posters,** connect your own domain. The QR code holds the web address, so a poster printed with a `workers.dev` address depends on that address for good.

## Not built yet

Payments, online ordering, automatic WhatsApp messages, more than one admin, and backups. Until backups exist, run `npx wrangler d1 export medstore --remote --output backup.sql` every week and keep the file private: it holds phone numbers and upload links.
