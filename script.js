/* ============================================================
   MightyBits — product list, cart and WhatsApp ordering
   ------------------------------------------------------------
   To change products or prices, edit PRODUCTS below.
   Subscription plans are in PLANS, further down.
   Prices are in ₹ per pack, keyed by pack size.
   Each product shows the photo assets/products/<id>.jpg.
   ============================================================ */

const WHATSAPP_NUMBER = "918247620741"; // +91-8247620741, digits only

const PRODUCTS = [
  {
    id: "sunflower",
    name: "Sunflower",
    taste: "Nutty, crunchy, juicy",
    goodFor: "Salads, wraps, snacking",
    prices: { "50g": 100, "100g": 180, "200g": 300 },
  },
  {
    id: "pea",
    name: "Pea Shoots",
    taste: "Sweet, fresh, like garden peas",
    goodFor: "Stir-fries, salads, smoothies",
    prices: { "50g": 100, "100g": 180, "200g": 300 },
  },
  {
    id: "radish",
    name: "Pink Radish",
    taste: "Peppery, bold, a little spicy",
    goodFor: "Sandwiches, tacos, chaat",
    prices: { "50g": 100, "100g": 180, "200g": 300 },
  },
  {
    id: "broccoli",
    name: "Broccoli",
    taste: "Mild, earthy, slightly bitter",
    goodFor: "Smoothies, omelettes, bowls",
    prices: { "50g": 115, "100g": 215, "200g": 360 },
  },
  {
    id: "mustard",
    name: "Mustard",
    taste: "Sharp, tangy, wasabi-like kick",
    goodFor: "Parathas, sandwiches, dals",
    prices: { "50g": 100, "100g": 180, "200g": 300 },
  },
  {
    id: "amaranth",
    name: "Red Amaranth",
    taste: "Mild, earthy, beautiful colour",
    goodFor: "Garnish, salads, raita",
    prices: { "50g": 115, "100g": 215, "200g": 360 },
  },
  {
    id: "fenugreek",
    name: "Fenugreek (Methi)",
    taste: "Slightly bitter, aromatic",
    goodFor: "Theplas, curries, salads",
    prices: { "50g": 100, "100g": 180, "200g": 300 },
  },
  {
    id: "basil",
    name: "Basil",
    taste: "Sweet, aromatic, herby",
    goodFor: "Pasta, pizza, bruschetta",
    prices: { "50g": 135, "100g": 245, "200g": 420 },
  },
  {
    id: "wheatgrass",
    name: "Wheatgrass",
    taste: "Grassy, fresh, sweet finish",
    goodFor: "Juices, shots, smoothies",
    prices: { "50g": 100, "100g": 180, "200g": 300 },
  },
  {
    id: "mix",
    name: "MightyBits Mix",
    taste: "A colourful blend of our favourites",
    goodFor: "Everything: salads, bowls, garnish",
    prices: { "50g": 125, "100g": 230, "200g": 390 },
  },
];

const PACK_SIZES = ["50g", "100g", "200g"];
const MAX_QTY = 50;
const STORAGE_KEY = "mightybits-cart-v1";

/* ---------- helpers ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const rupees = (n) => "₹" + n.toLocaleString("en-IN");
const productById = (id) => PRODUCTS.find((p) => p.id === id);
const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------- cart state ---------- */
// cart: array of { id, size, qty }
let cart = loadCart();

function loadCart() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(raw)
      ? raw.filter((l) => productById(l.id) && PACK_SIZES.includes(l.size) && l.qty > 0)
      : [];
  } catch {
    return [];
  }
}
function saveCart() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cart)); } catch { /* storage unavailable */ }
}
function lineTotal(line) {
  return productById(line.id).prices[line.size] * line.qty;
}
function addToCart(id, size, qty) {
  const existing = cart.find((l) => l.id === id && l.size === size);
  if (existing) existing.qty = Math.min(MAX_QTY, existing.qty + qty);
  else cart.push({ id, size, qty });
  saveCart();
  renderCart();
}
function setQty(id, size, qty) {
  const line = cart.find((l) => l.id === id && l.size === size);
  if (!line) return;
  if (qty <= 0) cart = cart.filter((l) => l !== line);
  else line.qty = Math.min(MAX_QTY, qty);
  saveCart();
  renderCart();
}

/* ---------- render products ---------- */
function renderProducts() {
  const grid = $("#product-grid");
  grid.innerHTML = PRODUCTS.map((p) => `
    <article class="product" data-id="${p.id}">
      <div class="product-art"><img src="assets/products/${p.id}.jpg" alt="${escapeHtml(p.name)} microgreens" width="640" height="480" loading="lazy" /></div>
      <div class="product-body">
        <h3>${escapeHtml(p.name)}</h3>
        <p class="product-taste">${escapeHtml(p.taste)}</p>
        <p class="product-use"><span>Great for:</span> ${escapeHtml(p.goodFor)}</p>

        <div class="size-group" role="radiogroup" aria-label="Pack size for ${escapeHtml(p.name)}">
          ${PACK_SIZES.map((s, i) => `
            <label class="size-option">
              <input type="radio" name="size-${p.id}" value="${s}" ${i === 1 ? "checked" : ""} />
              <span>${s}</span>
            </label>`).join("")}
        </div>

        <div class="product-foot">
          <span class="price" data-price>${rupees(p.prices["100g"])}</span>
          <div class="stepper" aria-label="Quantity">
            <button type="button" data-step="-1" aria-label="Decrease quantity">−</button>
            <input type="number" min="1" max="${MAX_QTY}" value="1" aria-label="Number of packs" data-qty />
            <button type="button" data-step="1" aria-label="Increase quantity">+</button>
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-block" data-add>Add to order</button>
      </div>
    </article>`).join("");

  grid.addEventListener("change", (e) => {
    const card = e.target.closest(".product");
    if (!card) return;
    if (e.target.type === "radio") updateCardPrice(card);
    if (e.target.matches("[data-qty]")) {
      e.target.value = clampQty(e.target.value);
      updateCardPrice(card);
    }
  });

  grid.addEventListener("click", (e) => {
    const card = e.target.closest(".product");
    if (!card) return;
    const qtyInput = $("[data-qty]", card);

    const stepBtn = e.target.closest("[data-step]");
    if (stepBtn) {
      qtyInput.value = clampQty(Number(qtyInput.value) + Number(stepBtn.dataset.step));
      updateCardPrice(card);
      return;
    }

    if (e.target.closest("[data-add]")) {
      const p = productById(card.dataset.id);
      const size = $("input[type=radio]:checked", card).value;
      const qty = clampQty(qtyInput.value);
      addToCart(p.id, size, qty);
      showToast(`Added ${qty} × ${p.name} (${size})`);
      qtyInput.value = 1;
      updateCardPrice(card);
    }
  });
}

function clampQty(v) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(MAX_QTY, n);
}

function updateCardPrice(card) {
  const p = productById(card.dataset.id);
  const size = $("input[type=radio]:checked", card).value;
  const qty = clampQty($("[data-qty]", card).value);
  $("[data-price]", card).textContent = rupees(p.prices[size] * qty);
}

/* ---------- render cart ---------- */
function renderCart() {
  const list = $("#cart-items");
  const count = cart.reduce((n, l) => n + l.qty, 0);
  const total = cart.reduce((n, l) => n + lineTotal(l), 0);

  $("#cart-count").textContent = count;
  $("#cart-empty").hidden = cart.length > 0;
  $("#cart-total-row").hidden = cart.length === 0;
  $("#cart-total").textContent = rupees(total);

  list.innerHTML = cart.map((l) => {
    const p = productById(l.id);
    return `
      <li class="cart-line" data-id="${l.id}" data-size="${l.size}">
        <div class="cart-line-info">
          <strong>${escapeHtml(p.name)}</strong>
          <span>${l.size} · ${rupees(p.prices[l.size])} each</span>
        </div>
        <div class="stepper stepper-sm">
          <button type="button" data-cart-step="-1" aria-label="Decrease">−</button>
          <span>${l.qty}</span>
          <button type="button" data-cart-step="1" aria-label="Increase">+</button>
        </div>
        <span class="cart-line-total">${rupees(lineTotal(l))}</span>
      </li>`;
  }).join("");
}

$("#cart-items").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-cart-step]");
  if (!btn) return;
  const li = btn.closest(".cart-line");
  const line = cart.find((l) => l.id === li.dataset.id && l.size === li.dataset.size);
  if (line) setQty(line.id, line.size, line.qty + Number(btn.dataset.cartStep));
});

/* ---------- order via WhatsApp ---------- */
// The send button is a real link (works inside sandboxed frames where window.open
// is blocked). On click we validate, then point its href at the filled-in message.
const orderForm = $("#order-form");
const waSend = $("#wa-send");

orderForm.addEventListener("submit", (e) => {
  e.preventDefault();
  waSend.click();
});

waSend.addEventListener("click", (e) => {
  const err = $("#form-error");
  const data = Object.fromEntries(new FormData(orderForm).entries());
  Object.keys(data).forEach((k) => (data[k] = data[k].trim()));

  if (cart.length === 0) {
    e.preventDefault();
    err.textContent = "Please add at least one microgreen to your order.";
    return;
  }
  if (!data.name || !data.phone || !data.address) {
    e.preventDefault();
    err.textContent = "Please fill in your name, phone number and delivery address.";
    return;
  }
  err.textContent = "";

  const lines = cart.map((l) => {
    const p = productById(l.id);
    return `• ${p.name} (${l.size}) × ${l.qty} = ${rupees(lineTotal(l))}`;
  });
  const total = cart.reduce((n, l) => n + lineTotal(l), 0);

  const message = [
    "Hi MightyBits! I'd like to order:",
    "",
    ...lines,
    "",
    `Estimated total: ${rupees(total)}`,
    "",
    `Name: ${data.name}`,
    `Phone: ${data.phone}`,
    `Address: ${data.address}`,
    data.notes ? `Notes: ${data.notes}` : null,
  ].filter((x) => x !== null).join("\n");

  waSend.href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
});

/* ---------- weekly subscription ---------- */
// One 100 g box delivered each week. Prices exclude delivery, which depends on
// location and is confirmed on WhatsApp. "boxes" is the number of weekly deliveries.
const SUB_BOX = "100g";
const PLANS = [
  { id: "1m", name: "Monthly",  months: 1, boxes: 4,  price: 999 },
  { id: "3m", name: "3 months", months: 3, boxes: 13, price: 2999, badge: "Most popular" },
  { id: "6m", name: "6 months", months: 6, boxes: 26, price: 5999 },
];
const DEFAULT_PLAN = "3m";
const ROTATE = "Rotate weekly (a different variety each week)";

const subForm = $("#sub-form");
const subSend = $("#sub-send");
const planById = (id) => PLANS.find((p) => p.id === id);
const selectedPlan = () => planById(new FormData(subForm).get("plan")) || planById(DEFAULT_PLAN);

function renderPlans() {
  $("#plan-grid").innerHTML = PLANS.map((p) => `
    <label class="plan">
      <input type="radio" name="plan" value="${p.id}" ${p.id === DEFAULT_PLAN ? "checked" : ""} />
      <span class="plan-card">
        ${p.badge ? `<span class="plan-badge">${escapeHtml(p.badge)}</span>` : ""}
        <span class="plan-name">${escapeHtml(p.name)}</span>
        <span class="plan-price">${rupees(p.price)}</span>
        <span class="plan-meta">${p.boxes} weekly boxes · ${SUB_BOX} each</span>
        <span class="plan-per">about ${rupees(Math.round(p.price / p.boxes))} a box</span>
        <span class="plan-note">+ delivery</span>
      </span>
    </label>`).join("");

  $("#sub-greens").innerHTML = [ROTATE, ...PRODUCTS.map((p) => p.name)]
    .map((n) => `<option>${escapeHtml(n)}</option>`).join("");

  subForm.addEventListener("change", updateSubSummary);
  subForm.addEventListener("submit", (e) => { e.preventDefault(); subSend.click(); });
  updateSubSummary();
}

function updateSubSummary() {
  const p = selectedPlan();
  $("#sub-summary").innerHTML =
    `<strong>${escapeHtml(p.name)}</strong>: ${p.boxes} boxes of ${SUB_BOX}, ${rupees(p.price)} + delivery`;
}

subSend.addEventListener("click", (e) => {
  const err = $("#sub-error");
  const data = Object.fromEntries(new FormData(subForm).entries());
  Object.keys(data).forEach((k) => (data[k] = String(data[k]).trim()));

  if (!data.name || !data.phone || !data.address || !data.area) {
    e.preventDefault();
    err.textContent = "Please fill in your name, phone number, delivery address and area/PIN code.";
    return;
  }
  err.textContent = "";

  const p = selectedPlan();
  const message = [
    "Hi MightyBits! I'd like to start a weekly subscription:",
    "",
    `Plan: ${p.name} (${p.boxes} weekly boxes of ${SUB_BOX})`,
    `Price: ${rupees(p.price)} + delivery charges`,
    `Greens: ${data.greens}`,
    `Preferred delivery day: ${data.day}`,
    "",
    `Name: ${data.name}`,
    `Phone: ${data.phone}`,
    `Address: ${data.address}`,
    `Area / PIN: ${data.area}`,
    data.notes ? `Notes: ${data.notes}` : null,
    "",
    "Please confirm the delivery charge for my area.",
  ].filter((x) => x !== null).join("\n");

  subSend.href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
});

/* ---------- toast ---------- */
let toastTimer;
function showToast(text) {
  const t = $("#toast");
  t.textContent = text;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
}

/* ---------- mobile menu ---------- */
const menuBtn = $("#menu-btn");
const nav = $("#nav");
menuBtn.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", String(open));
});
nav.addEventListener("click", (e) => {
  if (e.target.tagName === "A") {
    nav.classList.remove("open");
    menuBtn.setAttribute("aria-expanded", "false");
  }
});

/* ---------- init ---------- */
$("#year").textContent = new Date().getFullYear();
renderProducts();
renderCart();
renderPlans();
