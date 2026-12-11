/* ============================================================
   MightyBits — in-store kiosk (mightybits.in/kios)
   ------------------------------------------------------------
   Touch-screen ordering for a shop tablet. Products and prices
   come from ../products.js, so they always match the website.
   Flow: browse → product sheet → checkout → send → thank you.
   The order is sent on WhatsApp, either from the customer's
   phone (scan the QR) or from the tablet. Nothing is stored:
   the kiosk clears itself after each order and when left idle.
   ============================================================ */

const K_DEFAULT_SIZE = "100g";
const K_IDLE_MS = 90 * 1000;      // no touches for this long → ask "Are you still there?"
const K_IDLE_COUNTDOWN = 20;      // seconds before the order is cleared
const K_THANKS_SECONDS = 15;      // thank-you screen returns to start after this
const K_IMG_FALLBACK = "../assets/logo-mark.png";
const K_QR_TEXT_LIMIT = 1100;     // longer WhatsApp links make QR codes too dense to scan

/* ---------- state ---------- */
let kCart = [];                   // [{ id, size, qty }]
let kScreen = "browse";
let kSheet = null;                // { id, size, qty } while the product sheet is open

const kLineTotal = (l) => productById(l.id).prices[l.size] * l.qty;
const kCartTotal = () => kCart.reduce((n, l) => n + kLineTotal(l), 0);
const kCartCount = () => kCart.reduce((n, l) => n + l.qty, 0);
const kClamp = (n) => Math.max(1, Math.min(MAX_QTY, n));
const kImg = (id) => `../assets/products/${id}.jpg`;
const kOnImgError = (img) => { img.onerror = null; img.src = K_IMG_FALLBACK; img.classList.add("k-img-fallback"); };

/* ---------- screens ---------- */
function go(screen) {
  if (screen === "checkout" && kCart.length === 0) screen = "browse";
  kScreen = screen;
  document.querySelectorAll("[data-screen]").forEach((s) => (s.hidden = s.dataset.screen !== screen));
  if (screen === "checkout") renderLines();
  renderCartBar();
  window.scrollTo({ top: 0 });
}

document.addEventListener("click", (e) => {
  const to = e.target.closest("[data-go]");
  if (to) go(to.dataset.go);
});

/* ---------- browse grid ---------- */
function renderGrid() {
  $("#k-grid").innerHTML = PRODUCTS.map((p) => `
    <button type="button" class="k-tile" data-id="${p.id}">
      <span class="k-tile-art"><img src="${kImg(p.id)}" alt="" loading="lazy" onerror="kOnImgError(this)" /></span>
      <span class="k-tile-body">
        <strong>${escapeHtml(p.name)}</strong>
        <span class="k-tile-taste">${escapeHtml(p.taste)}</span>
        <span class="k-tile-foot">
          <span class="k-tile-price">from ${rupees(Math.min(...PACK_SIZES.map((s) => p.prices[s])))}</span>
          <span class="k-tile-add" aria-hidden="true">+</span>
        </span>
      </span>
      <span class="k-tile-badge" data-badge hidden></span>
    </button>`).join("");
}

function renderBadges() {
  document.querySelectorAll(".k-tile").forEach((t) => {
    const n = kCart.filter((l) => l.id === t.dataset.id).reduce((a, l) => a + l.qty, 0);
    const b = $("[data-badge]", t);
    b.hidden = n === 0;
    b.textContent = n;
    t.classList.toggle("k-tile-in", n > 0);
  });
}

$("#k-grid").addEventListener("click", (e) => {
  const tile = e.target.closest(".k-tile");
  if (tile) openSheet(tile.dataset.id);
});

/* ---------- product sheet ---------- */
function openSheet(id) {
  const p = productById(id);
  kSheet = { id, size: K_DEFAULT_SIZE, qty: 1 };
  const img = $("#k-sheet-img");
  img.classList.remove("k-img-fallback");
  img.onerror = () => kOnImgError(img);
  img.src = kImg(id);
  img.alt = `${p.name} microgreens`;
  $("#k-sheet-name").textContent = p.name;
  $("#k-sheet-taste").textContent = p.taste;
  $("#k-sheet-use").textContent = `Great for: ${p.goodFor}`;
  $("#k-sheet-sizes").innerHTML = PACK_SIZES.map((s) => `
    <button type="button" role="radio" class="k-size" data-size="${s}">
      <strong>${s.replace("g", " g")}</strong>
      <span>${rupees(p.prices[s])}</span>
    </button>`).join("");
  renderSheet();
  $("#k-sheet").hidden = false;
}

function renderSheet() {
  const p = productById(kSheet.id);
  document.querySelectorAll(".k-size").forEach((b) => {
    const on = b.dataset.size === kSheet.size;
    b.classList.toggle("is-on", on);
    b.setAttribute("aria-checked", String(on));
  });
  $("#k-sheet-qty").textContent = kSheet.qty;
  $("#k-sheet-add").textContent = `Add to order · ${rupees(p.prices[kSheet.size] * kSheet.qty)}`;
}

function closeSheet() {
  $("#k-sheet").hidden = true;
  kSheet = null;
}

$("#k-sheet").addEventListener("click", (e) => {
  if (e.target === e.currentTarget || e.target.closest("[data-close]")) return closeSheet();
  const size = e.target.closest("[data-size]");
  if (size) { kSheet.size = size.dataset.size; return renderSheet(); }
  const step = e.target.closest("[data-sheet-step]");
  if (step) { kSheet.qty = kClamp(kSheet.qty + Number(step.dataset.sheetStep)); return renderSheet(); }
  if (e.target.closest("#k-sheet-add")) {
    const { id, size, qty } = kSheet;
    const line = kCart.find((l) => l.id === id && l.size === size);
    if (line) line.qty = kClamp(line.qty + qty);
    else kCart.push({ id, size, qty });
    closeSheet();
    cartChanged();
    toast(`Added ${qty} × ${productById(id).name} (${size})`);
  }
});

/* ---------- cart bar & order lines ---------- */
function cartChanged() {
  renderBadges();
  renderCartBar();
  if (kScreen === "checkout") renderLines();
}

function renderCartBar() {
  const n = kCartCount();
  $("#k-cartbar").hidden = n === 0 || kScreen !== "browse";
  $("#k-cart-count").textContent = n;
  $("#k-cart-total").textContent = rupees(kCartTotal());
  $("#k-cart-label").textContent = `${n === 1 ? "pack" : "packs"} in your order`;
  $("#k-restart").hidden = n === 0 && kScreen === "browse";
  document.body.classList.toggle("has-cartbar", !$("#k-cartbar").hidden);
}

function renderLines() {
  if (kCart.length === 0) return go("browse");
  $("#k-lines").innerHTML = kCart.map((l, i) => {
    const p = productById(l.id);
    return `
      <li class="k-line" data-i="${i}">
        <img src="${kImg(l.id)}" alt="" onerror="kOnImgError(this)" />
        <div class="k-line-info">
          <strong>${escapeHtml(p.name)}</strong>
          <span>${l.size} · ${rupees(p.prices[l.size])} each</span>
        </div>
        <div class="k-stepper">
          <button type="button" data-line-step="-1" aria-label="${l.qty === 1 ? "Remove" : "Fewer"}">${l.qty === 1 ? "×" : "−"}</button>
          <output>${l.qty}</output>
          <button type="button" data-line-step="1" aria-label="More">+</button>
        </div>
        <strong class="k-line-total">${rupees(kLineTotal(l))}</strong>
      </li>`;
  }).join("");
  $("#k-total").textContent = rupees(kCartTotal());
}

$("#k-lines").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-line-step]");
  if (!btn) return;
  const i = Number(btn.closest(".k-line").dataset.i);
  const line = kCart[i];
  const qty = line.qty + Number(btn.dataset.lineStep);
  if (qty <= 0) kCart.splice(i, 1);
  else line.qty = Math.min(MAX_QTY, qty);
  cartChanged();
});

/* ---------- details form ---------- */
const kForm = $("#k-form");
const kMode = () => new FormData(kForm).get("mode");

kForm.addEventListener("change", () => {
  const delivery = kMode() === "delivery";
  $("#k-address-field").hidden = !delivery;
  $("#k-total-note").textContent = delivery
    ? "Delivery charges are extra and depend on your location."
    : "Pay when you pick up your order.";
});

kForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const err = $("#k-error");
  const data = Object.fromEntries(new FormData(kForm).entries());
  Object.keys(data).forEach((k) => (data[k] = String(data[k]).trim()));
  const delivery = data.mode === "delivery";

  if (!data.name || !data.phone || (delivery && !data.address)) {
    err.textContent = delivery
      ? "Please fill in your name, phone number and delivery address."
      : "Please fill in your name and phone number.";
    return;
  }
  if (data.phone.replace(/\D/g, "").length < 10) {
    err.textContent = "Please enter a valid phone number (at least 10 digits).";
    return;
  }
  err.textContent = "";
  document.activeElement?.blur(); // close the on-screen keyboard
  prepareSend(data);
  go("send");
});

/* ---------- send ---------- */
function orderMessage(d) {
  const delivery = d.mode === "delivery";
  return [
    "Hi MightyBits! I'd like to order:",
    "",
    ...kCart.map((l) => `• ${productById(l.id).name} (${l.size}) × ${l.qty} = ${rupees(kLineTotal(l))}`),
    "",
    `Estimated total: ${rupees(kCartTotal())}${delivery ? " + delivery charges" : ""}`,
    "",
    `Name: ${d.name}`,
    `Phone: ${d.phone}`,
    delivery ? `Delivery address: ${d.address}` : "Pickup: at the kiosk",
    d.notes ? `Notes: ${d.notes}` : null,
    "",
    "(Ordered at the MightyBits kiosk)",
  ].filter((x) => x !== null).join("\n");
}

function qrSvgMarkup(text) {
  const q = qrcode(0, "L");
  q.addData(text);
  q.make();
  const n = q.getModuleCount(), b = 3, full = n + b * 2;
  let d = "";
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (q.isDark(r, c)) d += `M${c + b},${r + b}h1v1h-1z`;
  return `<svg viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges" role="img" aria-label="QR code with your order">` +
    `<rect width="${full}" height="${full}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

function prepareSend(data) {
  const message = orderMessage(data);
  const link = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
  $("#k-summary").textContent = message;
  $("#k-wa").href = link;

  const qrBox = $("#k-qr");
  if (link.length <= K_QR_TEXT_LIMIT) {
    qrBox.innerHTML = qrSvgMarkup(link);
    $(".k-send-qr").hidden = false;
  } else {
    // Very large orders: the QR would be too dense to scan, so send from the tablet only.
    qrBox.innerHTML = "";
    $(".k-send-qr").hidden = true;
  }
}

$("#k-done").addEventListener("click", () => {
  go("thanks");
  let left = K_THANKS_SECONDS;
  const tick = () => {
    $("#k-thanks-count").textContent = `Starting over in ${left} s`;
    if (left-- <= 0) resetKiosk();
  };
  tick();
  clearInterval(go.thanksTimer);
  go.thanksTimer = setInterval(tick, 1000);
});
$("#k-new").addEventListener("click", resetKiosk);

/* ---------- reset ---------- */
function resetKiosk() {
  clearInterval(go.thanksTimer);
  kCart = [];
  closeSheet();
  kForm.reset();
  kForm.dispatchEvent(new Event("change"));
  $("#k-error").textContent = "";
  $("#k-qr").innerHTML = "";
  $("#k-summary").textContent = "";
  hideIdle();
  renderBadges();
  go("browse");
}

$("#k-restart").addEventListener("click", () => {
  if (kCart.length === 0 || confirm("Clear this order and start over?")) resetKiosk();
});

/* ---------- idle: ask, then clear ---------- */
let idleTimer, idleCountdown;
const kInUse = () => kCart.length > 0 || kScreen !== "browse" || !$("#k-sheet").hidden;

function armIdle() {
  clearTimeout(idleTimer);
  if (!$("#k-idle").hidden) return;
  idleTimer = setTimeout(() => {
    if (kScreen === "thanks") return; // has its own countdown
    if (kInUse()) showIdle();
  }, K_IDLE_MS);
}

function showIdle() {
  let left = K_IDLE_COUNTDOWN;
  $("#k-idle-count").textContent = left;
  $("#k-idle").hidden = false;
  idleCountdown = setInterval(() => {
    left -= 1;
    $("#k-idle-count").textContent = left;
    if (left <= 0) resetKiosk();
  }, 1000);
}

function hideIdle() {
  clearInterval(idleCountdown);
  $("#k-idle").hidden = true;
  armIdle();
}

$("#k-idle-stay").addEventListener("click", hideIdle);
["pointerdown", "keydown", "input", "scroll"].forEach((ev) =>
  document.addEventListener(ev, () => { if ($("#k-idle").hidden) armIdle(); }, { passive: true, capture: true }));

/* ---------- full screen ---------- */
$("#k-fullscreen").addEventListener("click", () => {
  const el = document.documentElement;
  if (document.fullscreenElement) document.exitFullscreen?.();
  else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
});

/* ---------- toast ---------- */
function toast(text) {
  const t = $("#k-toast");
  t.textContent = text;
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), 1800);
}

/* ---------- start ---------- */
// Stop long-press menus and pinch zoom from getting in the way on the tablet.
document.addEventListener("contextmenu", (e) => { if (!e.target.closest("input, textarea")) e.preventDefault(); });
document.addEventListener("gesturestart", (e) => e.preventDefault());

renderGrid();
renderBadges();
go("browse");
armIdle();
