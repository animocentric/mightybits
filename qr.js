/* ============================================================
   MightyBits — order links and QR codes (qr.html)
   ------------------------------------------------------------
   For each product: its order link (copy / share) and its QR code
   (download as PNG or SVG, or print all as cards).
   QR codes are drawn in the browser by vendor/qrcode.js, so a new
   product in products.js gets its link and QR code automatically.
   ============================================================ */

const QR_BORDER = 2; // quiet zone around the code, in modules

// Returns the code's modules for a text: { size, dark(row, col) }.
function qrModules(text) {
  const q = qrcode(0, "M"); // 0 = smallest version that fits, M = ~15% error correction
  q.addData(text);
  q.make();
  return { size: q.getModuleCount(), dark: (r, c) => q.isDark(r, c) };
}

// SVG markup for a text's QR code (sharp at any print size).
function qrSvg(text) {
  const { size, dark } = qrModules(text);
  const full = size + QR_BORDER * 2;
  let d = "";
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++)
      if (dark(r, c)) d += `M${c + QR_BORDER},${r + QR_BORDER}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges">` +
    `<rect width="${full}" height="${full}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
const qrSrc = (id) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(qrSvg(orderLink(id)));

function download(href, filename) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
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

// PNG: draw the modules on a white canvas (easy to send on WhatsApp).
$("#mk-png").addEventListener("click", () => {
  const p = current();
  const { size, dark } = qrModules(orderLink(p.id));
  const scale = Math.ceil(1024 / (size + QR_BORDER * 2));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = (size + QR_BORDER * 2) * scale;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000";
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++)
      if (dark(r, c)) ctx.fillRect((c + QR_BORDER) * scale, (r + QR_BORDER) * scale, scale, scale);
  download(canvas.toDataURL("image/png"), `mightybits-${p.id}-qr.png`);
  say("QR code downloaded.");
});

// SVG: sharp at any size, best for printing.
$("#mk-svg").addEventListener("click", () => {
  const p = current();
  const url = URL.createObjectURL(new Blob([qrSvg(orderLink(p.id))], { type: "image/svg+xml" }));
  download(url, `mightybits-${p.id}-qr.svg`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  say("QR code downloaded.");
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
