/* ============================================================
   MightyBits — products, prices and shared helpers
   ------------------------------------------------------------
   Used by every page: index.html (shop), order.html (QR order
   page) and qr.html (printable QR codes).
   To change products or prices, edit PRODUCTS below.
   Prices are in ₹ per pack, keyed by pack size.
   Each product shows the photo assets/products/<id>.jpg.
   ============================================================ */

const WHATSAPP_NUMBER = "918247620741"; // +91-8247620741, digits only

// Live site address, used for each product's order link and QR code.
// Links and QR codes are built from it, so changing it updates them all.
const SITE_URL = "https://mightybits.in/";
const orderLink = (id) => `${SITE_URL}order.html?item=${encodeURIComponent(id)}`;

const PRODUCTS = [
  {
    id: "sunflower",
    name: "Sunflower",
    taste: "Nutty, crunchy, juicy",
    goodFor: "Salads, wraps, snacking",
    prices: { "50g": 155, "100g": 280, "200g": 475 },
  },
  {
    id: "pea",
    name: "Pea Shoots",
    taste: "Sweet, fresh, like garden peas",
    goodFor: "Stir-fries, salads, smoothies",
    prices: { "50g": 155, "100g": 280, "200g": 475 },
  },
  {
    id: "radish",
    name: "Pink Radish",
    taste: "Peppery, bold, a little spicy",
    goodFor: "Sandwiches, tacos, chaat",
    prices: { "50g": 155, "100g": 280, "200g": 475 },
  },
  {
    id: "broccoli",
    name: "Broccoli",
    taste: "Mild, earthy, slightly bitter",
    goodFor: "Smoothies, omelettes, bowls",
    prices: { "50g": 160, "100g": 290, "200g": 495 },
  },
  {
    id: "mustard",
    name: "Mustard",
    taste: "Sharp, tangy, wasabi-like kick",
    goodFor: "Parathas, sandwiches, dals",
    prices: { "50g": 155, "100g": 280, "200g": 475 },
  },
  {
    id: "amaranth",
    name: "Red Amaranth",
    taste: "Mild, earthy, beautiful colour",
    goodFor: "Garnish, salads, raita",
    prices: { "50g": 160, "100g": 290, "200g": 495 },
  },
  {
    id: "fenugreek",
    name: "Fenugreek (Methi)",
    taste: "Slightly bitter, aromatic",
    goodFor: "Theplas, curries, salads",
    prices: { "50g": 155, "100g": 280, "200g": 475 },
  },
  {
    id: "basil",
    name: "Basil",
    taste: "Sweet, aromatic, herby",
    goodFor: "Pasta, pizza, bruschetta",
    prices: { "50g": 165, "100g": 299, "200g": 510 },
  },
  {
    id: "redcabbage",
    name: "Red Cabbage",
    taste: "Mild, crunchy, a little peppery",
    goodFor: "Salads, slaws, garnish",
    prices: { "50g": 165, "100g": 299, "200g": 510 },
  },
  {
    id: "beetroot",
    name: "Beetroot",
    taste: "Earthy, sweet, bright red stems",
    goodFor: "Salads, bowls, garnish",
    prices: { "50g": 165, "100g": 299, "200g": 510 },
  },
  {
    id: "wheatgrass",
    name: "Wheatgrass",
    taste: "Grassy, fresh, sweet finish",
    goodFor: "Juices, shots, smoothies",
    prices: { "50g": 155, "100g": 280, "200g": 475 },
  },
  {
    id: "mix",
    name: "MightyBits Mix",
    taste: "A colourful blend of our favourites",
    goodFor: "Everything: salads, bowls, garnish",
    prices: { "50g": 160, "100g": 295, "200g": 500 },
  },
];

const PACK_SIZES = ["50g", "100g", "200g"];
const MAX_QTY = 50;
const STORAGE_KEY = "mightybits-cart-v1";

/* ---------- helpers ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const rupees = (n) => "₹" + n.toLocaleString("en-IN");
const productById = (id) => PRODUCTS.find((p) => p.id === id);
// Shown instead of a product photo that is missing (until assets/products/<id>.jpg is added).
const PHOTO_FALLBACK = "assets/logo-mark.png";
const photoFallback = (img) => { img.onerror = null; img.src = PHOTO_FALLBACK; img.classList.add("img-fallback"); };
const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
