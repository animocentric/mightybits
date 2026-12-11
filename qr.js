/* ============================================================
   MightyBits — order links and QR codes (qr.html)
   ------------------------------------------------------------
   For each product: its order link (copy / share) and its QR code
   (download as PNG or SVG, or print all as cards).
   QR images in assets/qr/ are made by tools/make_qr.py.
   ============================================================ */

const qrSrc = (id) => `assets/qr/${id}.svg`;
const picker = $("#mk-product");
const statusEl = $("#mk-status");
const current = () => productById(picker.value);

/* ---------- copy to clipboard (with a fallback for older phones) ---------- */
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const t = document.createElement("textarea");
    t.value = text;
    t.style.position = "fixed";
    t.style.opacity = "0";
    document.body.appendChild(t);
    t.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { /* not supported */ }
    t.remove();
    return ok;
  }
}

function say(text) {
  statusEl.textContent = text;
  clearTimeout(say.timer);
  say.timer = setTimeout(() => (statusEl.textContent = ""), 2500);
}

/* ---------- single product maker ---------- */
picker.innerHTML = PRODUCTS.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join("");
const startId = new URLSearchParams(location.search).get("item");
if (productById(startId)) picker.value = startId;

function updateMaker() {
  const p = current();
  const link = orderLink(p.id);
  $("#mk-link").value = link;
  $("#mk-open").href = link;
  $("#mk-wa").href = "https://wa.me/?text=" +
    encodeURIComponent(`Order fresh ${p.name} microgreens from MightyBits: ${link}`);
  $("#mk-qr").src = qrSrc(p.id);
  $("#mk-qr").alt = `QR code to order ${p.name}`;
  $("#mk-svg").href = qrSrc(p.id);
  $("#mk-svg").download = `mightybits-${p.id}-qr.svg`;
}
picker.addEventListener("change", updateMaker);

function showTab(which) {
  for (const name of ["link", "qr"]) {
    const on = name === which;
    $(`#tab-${name}`).setAttribute("aria-selected", String(on));
    $(`#panel-${name}`).hidden = !on;
  }
}
$("#tab-link").addEventListener("click", () => showTab("link"));
$("#tab-qr").addEventListener("click", () => showTab("qr"));

$("#mk-link").addEventListener("focus", (e) => e.target.select());
$("#mk-copy").addEventListener("click", async () => {
  say((await copyText($("#mk-link").value)) ? "Link copied." : "Couldn't copy. Select the link and copy it.");
});

// Draw the SVG on a white canvas and save it as a PNG (easy to send on WhatsApp).
$("#mk-png").addEventListener("click", () => {
  const p = current();
  const img = new Image();
  img.onload = () => {
    const size = 1024;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, size, size);
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `mightybits-${p.id}-qr.png`;
    a.click();
    say("QR code downloaded.");
  };
  img.onerror = () => say("Couldn't load the QR code image.");
  img.src = qrSrc(p.id);
});

updateMaker();

/* ---------- all products: link list ---------- */
$("#qr-links").innerHTML = PRODUCTS.map((p) => `
  <li data-id="${p.id}">
    <strong>${escapeHtml(p.name)}</strong>
    <a href="${orderLink(p.id)}" target="_blank" rel="noopener" class="qr-link-url">${escapeHtml(orderLink(p.id))}</a>
    <span class="qr-link-actions">
      <button type="button" class="btn btn-ghost btn-sm" data-copy>Copy link</button>
      <button type="button" class="btn btn-ghost btn-sm" data-show-qr>QR code</button>
    </span>
  </li>`).join("");

$("#qr-links").addEventListener("click", async (e) => {
  const li = e.target.closest("li");
  if (!li) return;
  if (e.target.closest("[data-copy]")) {
    const ok = await copyText(orderLink(li.dataset.id));
    e.target.textContent = ok ? "Copied!" : "Copy failed";
    setTimeout(() => (e.target.textContent = "Copy link"), 1800);
  }
  if (e.target.closest("[data-show-qr]")) {
    picker.value = li.dataset.id;
    updateMaker();
    showTab("qr");
    $(".qr-maker").scrollIntoView({ behavior: "smooth" });
  }
});

/* ---------- all products: print cards ---------- */
$("#qr-sheet").innerHTML = PRODUCTS.map((p) => `
  <section class="qr-card">
    <div class="qr-brand">
      <img src="assets/logo-mark.png" alt="" />
      <span>MightyBits</span>
    </div>
    <h2>${escapeHtml(p.name)}</h2>
    <p class="qr-taste">${escapeHtml(p.taste)}</p>
    <img class="qr-code" src="${qrSrc(p.id)}" alt="QR code to order ${escapeHtml(p.name)}" />
    <p class="qr-cta">Scan to order on WhatsApp</p>
    <p class="qr-url">${escapeHtml(orderLink(p.id).replace(/^https?:\/\//, ""))}</p>
  </section>`).join("");
