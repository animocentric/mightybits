/* ============================================================
   MightyBits — single-product order page (order.html)
   ------------------------------------------------------------
   Each printed QR code opens order.html?item=<id>, where <id> is
   a product id from products.js. The product is filled in; the
   customer picks pack size and number of packs, enters name,
   phone and address, and sends the order on WhatsApp.
   ============================================================ */

const DEFAULT_SIZE = "100g";
const itemId = new URLSearchParams(location.search).get("item");
const product = productById(itemId);

const clampQty = (v) => {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(MAX_QTY, n);
};

if (product) showProduct(product);
else showPicker();

/* ---------- product page ---------- */
function showProduct(p) {
  document.title = `Order ${p.name} microgreens — MightyBits`;
  $("#quick-card").hidden = false;
  $("#q-img").onerror = () => photoFallback($("#q-img"));
  $("#q-img").src = `assets/products/${p.id}.jpg`;
  $("#q-img").alt = `${p.name} microgreens`;
  $("#q-name").textContent = p.name;
  $("#q-taste").textContent = p.taste;
  $("#q-use").textContent = p.goodFor;

  $("#q-sizes").innerHTML = PACK_SIZES.map((s) => `
    <label class="size-option">
      <input type="radio" name="size" value="${s}" ${s === DEFAULT_SIZE ? "checked" : ""} />
      <span>${s}<small>${rupees(p.prices[s])}</small></span>
    </label>`).join("");

  const form = $("#quick-form");
  const qty = $("#q-qty");
  const send = $("#q-send");
  const size = () => new FormData(form).get("size") || DEFAULT_SIZE;
  const updateTotal = () => { $("#q-total").textContent = rupees(p.prices[size()] * clampQty(qty.value)); };

  form.addEventListener("click", (e) => {
    const step = e.target.closest("[data-step]");
    if (!step) return;
    qty.value = clampQty(Number(qty.value) + Number(step.dataset.step));
    updateTotal();
  });
  form.addEventListener("change", (e) => {
    if (e.target === qty) qty.value = clampQty(qty.value);
    updateTotal();
  });
  qty.addEventListener("input", updateTotal);
  form.addEventListener("submit", (e) => { e.preventDefault(); send.click(); });

  // The send button is a real link (works where window.open is blocked).
  // On click we validate, then point its href at the filled-in message.
  send.addEventListener("click", (e) => {
    const err = $("#q-error");
    const data = Object.fromEntries(new FormData(form).entries());
    Object.keys(data).forEach((k) => (data[k] = String(data[k]).trim()));

    if (!data.name || !data.phone || !data.address) {
      e.preventDefault();
      err.textContent = "Please fill in your name, phone number and delivery address.";
      return;
    }
    if (data.phone.replace(/\D/g, "").length < 10) {
      e.preventDefault();
      err.textContent = "Please enter a valid phone number (at least 10 digits).";
      return;
    }
    err.textContent = "";

    const s = size();
    const n = clampQty(qty.value);
    qty.value = n;
    const total = p.prices[s] * n;

    const message = [
      "Hi MightyBits! I'd like to order:",
      "",
      `• ${p.name} (${s}) × ${n} = ${rupees(total)}`,
      "",
      `Estimated total: ${rupees(total)} + delivery charges`,
      "",
      `Name: ${data.name}`,
      `Phone: ${data.phone}`,
      `Address: ${data.address}`,
      data.notes ? `Notes: ${data.notes}` : null,
      "",
      "(Ordered by scanning the QR code)",
    ].filter((x) => x !== null).join("\n");

    send.href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
  });

  updateTotal();
}

/* ---------- no product / unknown product ---------- */
function showPicker() {
  $("#quick-pick").hidden = false;
  $("#quick-pick-list").innerHTML = PRODUCTS.map((p) => `
    <li>
      <a href="order.html?item=${encodeURIComponent(p.id)}" class="quick-pick-item">
        <img src="assets/products/${p.id}.jpg" alt="" width="640" height="480" loading="lazy" onerror="photoFallback(this)" />
        <span><strong>${escapeHtml(p.name)}</strong><small>from ${rupees(p.prices["50g"])}</small></span>
      </a>
    </li>`).join("");
}
