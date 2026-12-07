# Deploying the MightyBits store to Hostinger

The store is a **second Node.js app** on the same Hostinger account as the farm administration app
(https://pacific-purple-viper-95.hostingersite.com). Both apps use **the same MySQL database**. That is how
harvests, stock, orders and products stay in sync between them.

```
MightyBits/            ← root directory of this app (branch version-2)
├── package.json       ← `npm run build` installs and builds backend + frontend
├── server.js          ← entry file
├── backend/           ← Express API (compiled to backend/dist)
└── frontend/          ← React storefront (compiled to frontend/dist, served by the API)
```

The database is only reachable from inside Hostinger (`127.0.0.1`). The store therefore has to run on the same
Hostinger plan as the admin app; it can't run on another host.

## 1. Before you start

1. **R2 key with write access.** Go to Cloudflare → **R2** → **Manage API tokens** → **Create API token**.
   Give it **Object Read & Write**, scoped to the bucket `gg-admin-web-app`.
   - The current key in `.env.example` can only read, so uploads fail with "Access Denied".
   - If the admin app uses that same key, update it there too, or its own uploads will fail.
2. **Database details of the admin app.** Go to hPanel → the admin app → **Environment variables**. Copy
   `DB_NAME`, `DB_USER` and `DB_PASSWORD`.
3. **Resend.** Go to resend.com → **Domains** and verify `mightybits.in`, so emails can come from `no-reply@mightybits.in`.

## 2. Create the Node.js app

1. Go to hPanel → **Websites** → **Add website** → **Node.js Apps**.
2. Connect the GitHub repo `animocentric/mightybits`, branch **`version-2`**.

| Setting | Value |
|---|---|
| Framework preset | Express (or "Other") |
| Root directory | `/` (the folder containing `server.js`) |
| Node.js version | **22.x** |
| Build command | `npm run build` |
| Output directory | leave empty |
| Entry file | `server.js` |

3. Use a temporary Hostinger domain first. Move `mightybits.in` to this app (step 5) only after you have checked it.

## 3. Environment variables

Set these in the app's **Environment variables** section. Don't set `PORT`: Hostinger provides it.

```ini
NODE_ENV=production
APP_URL=https://<this app's domain>          # later: https://mightybits.in (no trailing slash)
TRUST_PROXY=true
FARM_APP_URL=https://pacific-purple-viper-95.hostingersite.com

# SAME database as the admin app (copy from the admin app's settings)
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=<same as admin app>
DB_USER=<same as admin app>
DB_PASSWORD=<same as admin app>
DB_SSL=off
DB_ALLOW_PUBLIC_KEY_RETRIEVAL=false

# Security: a new random value, e.g. node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
OTP_SECRET=<long random string>
ADMIN_OTP_REQUIRED=true

# Email
RESEND_API_KEY=<from resend.com>
MAIL_FROM=MightyBits <no-reply@mightybits.in>
ORDER_ALERT_EMAILS=<team inbox>

# Files: shared with the admin app's bucket (the store only uses the shop/ folder)
R2_ACCOUNT_ID=<same as admin app>
R2_BUCKET=gg-admin-web-app
R2_ACCESS_KEY_ID=<read & write key>
R2_SECRET_ACCESS_KEY=<read & write secret>
R2_PUBLIC_URL=

JOBS_ENABLED=true
```

## 4. Deploy and check

Click **Deploy**. On its first start, the store does three things:

1. Adds its own `shop_*` tables to the database. It never changes the admin app's tables.
2. **Imports the mightybits.in product listing:**
   - creates the 10 greens as crops and varieties in the farm catalogue (only those that are missing);
   - creates the 50 g, 100 g and 200 g pack sizes and their prices;
   - creates the store products and the weekly plans.

   After this, the greens appear in the admin app under **Catalogue** and **Prices**.
3. Copies the product photos and logo files from mightybits.in into R2, under `shop/products/` and `shop/brand/`.

To check the deploy:

- `https://<domain>/api/health` returns `{"ok":true,...}`.
- `https://<domain>/shop` shows the 10 greens with photos.
- In the admin app, **Catalogue** lists Sunflower, Pea Shoots, Pink Radish, Broccoli, Mustard, Red Amaranth,
  Methi, Basil, Wheatgrass and MightyBits Mix, with prices.
- `https://<domain>/admin`: sign in with your admin app account. You need the `orders.manage` permission, and you
  will get an email code.

**If photos are missing:** the R2 key can't write yet. Fix the key, then restart the app. The files are copied again
on every start, and files already in R2 are skipped.

## 5. Point mightybits.in at the store

The static one-page site on `main` currently serves mightybits.in.

1. When the store looks right, go to hPanel and move the `mightybits.in` domain to this Node app.
2. Change `APP_URL` to `https://mightybits.in`.
3. Redeploy.

## Notes

- **Keep the admin app running.** Its scheduler creates the weekly subscription orders. The store moves rotating
  boxes on to the next variety and marks prepaid orders as paid.
- **Re-import the listing.** If you have SSH access, run `npm run import:live` in the app folder; see the README
  for its options. Without SSH, change products, prices and plans in Store admin instead.
