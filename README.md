# MightyBits

Website for MightyBits microgreens: *Mighty in every byte.*

A static site (HTML, CSS and JavaScript only, with no build step). Open `index.html` in a browser, or host the folder on any static host (GitHub Pages, Netlify, Vercel).

## Files

- `index.html`: page content (about microgreens, how we grow, order, contact)
- `styles.css`: styling, using the brand greens from the logo
- `products.js`: product list, prices and helpers shared by every page
- `script.js`: cart, subscription and WhatsApp ordering on the main page
- `order.html` + `order.js`: one-product order page opened by the printed QR codes
- `qr.html` + `qr.js`: get any product's order link or QR code, or print all QR cards
- `vendor/qrcode.js`: QR code generator (qrcode-generator by Kazuhiko Arase, MIT licence), used by `qr.html`
- `assets/`: logos and favicon

## Changing products and prices

Edit the `PRODUCTS` list in `products.js`. Each product has a name, taste notes, uses, two colours for its illustration, and a price in ₹ for each pack size (`50g`, `100g`, `200g`).

## How ordering works

Customers choose varieties, pack sizes and quantities, then enter their name, phone and address. Pressing **Send order on WhatsApp** opens WhatsApp with the full order already typed out to +91-8247620741. No server or payment gateway is needed.

## Product photos

Each product card shows `assets/products/<id>.jpg`, where `<id>` is the product's `id` in `products.js`. The current photos come from Wikimedia Commons and Flickr under open licences, and their credits are listed in the site footer. Until a product has a photo, its card shows the MightyBits logo instead. To use your own photos, replace a file with a photo of the same name (about 640×480, landscape) and remove its line from the credits in `index.html`.

## QR codes for each product

Every product has its own order link, `https://mightybits.in/order.html?item=<id>`, for example `order.html?item=sunflower`. When the link opens, that product is already chosen. The customer picks the pack size and number of packs, enters their name, phone and delivery address, and taps **Send order on WhatsApp**. A link with a missing or unknown id shows a list of all products instead.

Open `https://mightybits.in/qr.html` and choose a microgreen. Then:

- **Link**: copy the order link, share it on WhatsApp, or open the page.
- **QR code**: download the code as a PNG (to send on WhatsApp or social media) or an SVG (for sharp printing).
- **All microgreens**: a list of every link with copy buttons, and **Print all QR cards** for six cards per A4 page.

The live address is `SITE_URL` in `products.js`. All links and QR codes are built from it.

QR codes are drawn in the browser from the product ids in `products.js`, so a new product gets its link and QR code automatically, with nothing to install or run. Changing a price or a product name does not change the codes, so codes you have already printed keep working. Changing a product's `id` changes its link, so reprint that product's code.
