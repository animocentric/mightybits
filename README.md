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

## In-store kiosk (mightybits.in/kios)

`kios/` is a touch-screen ordering page for a shop tablet, at `https://mightybits.in/kios`. It uses the same products and prices as the website (`products.js`).

1. The customer taps a microgreen, picks the pack size and number of packs, and adds it to the order.
2. **Review order** shows the order with +/− buttons. The customer chooses **Pick up here** or **Home delivery** and enters their name and phone number, plus the address for delivery.
3. To send, the customer either scans the QR code with their own phone, which opens WhatsApp on their phone with the order typed in, or taps **Send on WhatsApp** on the tablet.
4. A thank-you screen then returns to the start after 15 seconds.

Nothing is saved on the tablet. If the kiosk is left with an order in progress and nobody touches it for 90 seconds, it asks "Are you still there?", then clears the order after 20 more seconds. **Start over** (top right) clears it at once.

Setting up the tablet: open `https://mightybits.in/kios` in Chrome, choose **Add to Home screen** from the menu, and open it from the new icon. It runs full screen, without the browser bar. Or tap the full-screen button at the top right. To stop customers leaving the kiosk, turn on Android's **App pinning** (Settings → Security), or **Guided Access** on an iPad.
