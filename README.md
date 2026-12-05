# MightyBits

Website for MightyBits microgreens: *Mighty in every byte.*

A static site (HTML, CSS and JavaScript only, with no build step). Open `index.html` in a browser, or host the folder on any static host (GitHub Pages, Netlify, Vercel).

## Files

- `index.html`: page content (about microgreens, how we grow, order, contact)
- `styles.css`: styling, using the brand greens from the logo
- `script.js`: product list, cart and WhatsApp ordering
- `assets/`: logos and favicon

## Changing products and prices

Edit the `PRODUCTS` list at the top of `script.js`. Each product has a name, taste notes, uses, two colours for its illustration, and a price in ₹ for each pack size (`50g`, `100g`, `200g`).

## How ordering works

Customers choose varieties, pack sizes and quantities, then enter their name, phone and address. Pressing **Send order on WhatsApp** opens WhatsApp with the full order already typed out to +91-8247620741. No server or payment gateway is needed.

## Product photos

Each product card shows `assets/products/<id>.jpg`, where `<id>` is the product's `id` in `script.js`. The current photos come from Wikimedia Commons and Flickr under open licences, and their credits are listed in the site footer. To use your own photos, replace a file with a photo of the same name (about 640×480, landscape) and remove its line from the credits in `index.html`.
