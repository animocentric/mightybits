# MightyBits online store (mightybits.in)

Customer-facing shop for MightyBits microgreens: buy packs, subscribe to weekly boxes, and track orders. It also has
a store admin for the team. It runs on **the same MySQL database as the farm administration app** (`../web_app`), so the
two apps always agree:

| Happens in the farm app | Effect on the website |
|---|---|
| A harvest is recorded (product lots) | Stock on the website goes up immediately |
| A lot is quarantined or passes its best-before date | That stock stops being sold |
| A batch is growing | Sold-out products show "back around ‹expected harvest date›" |
| An order is packed, dispatched or delivered | The customer's tracking page updates |

| Happens on the website | Effect in the farm app |
|---|---|
| Customer checks out | A **confirmed** order (channel `website`) appears in Orders, with stock **reserved** (FIFO by best-before) |
| Customer subscribes and payment is confirmed | A **recurring order** (subscription) is created; the farm scheduler creates each week's order |
| WhatsApp order entered in the store admin | Order with channel `whatsapp`, same flow |
| Payment recorded | Normal `payments` row; the order's balance updates |

**Stack:** React 19 + TypeScript + Vite + Tailwind (storefront and admin) · Node.js / Express 5 + Knex (API) · MySQL 8 /
MariaDB · Cloudflare R2 (images) · Resend (email OTP codes and order emails).

```
backend/   API: auth, catalogue, checkout, subscriptions, store admin
frontend/  storefront (/) and store admin (/admin)
server.js  hosting entry (serves API + built frontend on one port)
```

## Website pages

* `/`: brand landing page (why microgreens, our greens, how we grow, subscriptions, bulk supply), with **Shop now** buttons
* `/about`, `/contact`: text editable in Store admin → Site settings → *About us & Contact us pages*. The contact form
  saves to Store admin → **Messages** and emails the store email address.
* `/shop`: the e-commerce store (products, cart, checkout); `/subscriptions`: plans; `/account`: customer orders

## Sales plans

* **Unit sales**: products × sizes (e.g. Sunflower 50 g / 100 g / 250 g). The website shows live stock as "packs available".
* **Subscriptions**, seeded as:

| Plan | Price | Weekly deliveries |
|---|---|---|
| Monthly | ₹1,000 | 4 |
| 2 Months | ₹2,000 | 8 |
| 3 Months | ₹3,000 | 13 |
| 6 Months | ₹5,500 | 26 |

Everything is editable in **Store admin → Plans**: price, length, number of deliveries, what goes in the weekly box,
and features. Existing subscribers keep the terms they bought (a snapshot is stored).

Subscription lifecycle: customer subscribes → **pending payment** → team confirms payment in the admin (or approves
pay-on-delivery) → **active**: a farm `recurring_orders` row is created, and the farm scheduler creates each week's
confirmed order *N* days before delivery. When the plan is prepaid, the store's background job applies the payment to
each weekly order, so they show as paid and delivery staff don't collect cash. Customers and staff can pause and resume.
Paused weeks are not lost: the remaining deliveries are re-scheduled.

## Accounts

* **Customers**: sign up with name, email, mobile and password, then verify a 6-digit code emailed through Resend. They
  can sign in with a password or an emailed code, and reset a forgotten password by code. Each account is linked to a
  farm `customers` row (an existing one with the same email is re-used, e.g. a WhatsApp regular).
* **Store admin** (`/admin`): staff sign in with their **farm-app account** (same email and password), then an emailed
  code (`ADMIN_OTP_REQUIRED=true`). Access needs the farm permission `orders.manage` (admins and managers have it).
  Recording payments needs `payments.manage`; changing site settings needs `settings.manage`.

## Store admin features

Dashboard · Orders (filter, search, next-step buttons) · **Shipments** (orders due on a day, grouped by stage: reserve →
pack → dispatch → delivered, with call/WhatsApp links) · order detail (reserved lots, history, payments, reschedule,
customer-facing tracking note, cancel) · **new WhatsApp/phone order** · Subscriptions (activate, mark paid, pause,
resume, cancel, create for WhatsApp customers) · Products (sizes, weights, prices, MRP, max per order, photo to R2,
featured, hidden) · Plans · Harvest stock (read-only lots) · Customers (block/unblock) · Site settings (brand, WhatsApp
number, home-page text and photo, delivery days, time slots, fee, free-delivery threshold, PIN codes, payment options
and UPI ID, subscription delivery days).

Packing from the store admin converts reservations into sales and consumes the packaging item and label linked to the
pack size, exactly like the farm app (see `backend/src/lib/farm.ts`). Lot-tracked packaging must be packed in the farm
app, because it asks which lot to use.

## Running locally

Requirements: Node.js 22+, and the farm app's database (start the farm app once so its migrations run).

```bash
cd backend
cp ../.env.example .env        # set DB_* to the farm app's values
npm install
npm run seed                   # creates shop_* tables, products from your varieties, and the 4 plans
npm run dev                    # API on http://localhost:4100

cd ../frontend
npm install
npm run dev                    # http://localhost:5174 (storefront), http://localhost:5174/admin (store admin)
```

Without `RESEND_API_KEY`, emails (including OTP codes) are printed in the API console.

The store's migrations only **add** `shop_*` tables and keep their own history table (`shop_knex_migrations`).
They never alter farm tables.

## Deploying (e.g. Hostinger Node.js app on mightybits.in)

Same pattern as the farm app: one Node app that serves the API and the built site.

| Setting | Value |
|---|---|
| Root directory | this folder (contains `server.js`) |
| Build command | `npm run build` |
| Entry file | `server.js` |
| Node.js | 22.x |

Environment: see `.env.example`. In production set `NODE_ENV=production`, `APP_URL=https://mightybits.in`,
`TRUST_PROXY=true`, the **same `DB_*` as the farm app**, a random `OTP_SECRET`, `RESEND_API_KEY` (and verify the
mightybits.in domain in Resend), and the R2 variables. The farm app must keep running, because its scheduler creates the weekly
subscription orders.

### Product listing from the original mightybits.in

The 10 greens of the original site (Sunflower, Pea Shoots, Pink Radish, Broccoli, Mustard, Red Amaranth,
Fenugreek (Methi), Basil, Wheatgrass, MightyBits Mix), with their taste notes, 50/100/200 g prices, photo credits
and the 1/3/6-month plans, are in `backend/src/db/live-catalog.ts`.

- **First start on a database without store products** imports them automatically. Missing farm crops, varieties,
  pack sizes and prices are created, so the products appear in the farm administration app (Catalogue / Prices).
- **The server also copies the site's photos and logo files into storage** (R2) on start-up, under `shop/products/…`
  and `shop/brand/…`. Files that are already there are skipped.
- To re-run the import on demand, use `npm run import:live`. Options:
  - `--files-only`: only copy the files.
  - `--no-files`: only update the database.
  - `--keep-farm-prices`: don't overwrite existing farm prices.
  - `--keep-others`: don't hide other store products.
  - `--products-only`: leave plans and site texts alone.

**Shared R2 bucket.** The store can use the farm app's bucket. It only reads and writes keys under `shop/`, and the
farm app's files are stored as `YYYY-MM/<random>`, so the two never collide. The R2 API token needs **Object Read
& Write** on that bucket.

## Payments

There is no online card gateway yet. Checkout offers cash on delivery and UPI (customer pays to the UPI ID set in
Settings; staff record the payment). A gateway such as Razorpay can be added later as another payment method.
