"use strict";
/* =====================================================
   چاره — منطق صفحهٔ فروشگاه
   کاتالوگ، سبد خرید، گفت‌وگوی محصول و ویدئوی اسکرولی
   ===================================================== */

const byId = id => document.getElementById(id);
const format = new Intl.NumberFormat("fa-IR");
const money = number => format.format(number) + " تومان";
const priceLabel = item => money(item.price) + (item.per === "sqm" ? " / متر مربع" : "");
const dimensions = item => item.per === "sqm"
  ? "قیمت برای هر متر مربع"
  : format.format(item.width) + " × " + format.format(item.depth) + " متر";
const escapeHTML = value => String(value).replace(/[&<>"']/g, char =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const normalize = value => value.toLowerCase()
  .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[‌\s]+/g, " ").trim();

const catalog = homeCatalog;
const products = byId("products"), dialog = byId("dialog"), body = byId("dialog-body");
const storageKey = "dream-home-basket-v1";

let basket = {};
let category = "all";
let toastTimer;
try { basket = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch {}

/* ---------- سبد خرید ---------- */

function updateBasket() {
  const count = Object.values(basket).reduce((sum, quantity) => sum + quantity, 0);
  byId("count").textContent = format.format(count);
  try { localStorage.setItem(storageKey, JSON.stringify(basket)); } catch {}
}

function changeQuantity(id, delta) {
  const quantity = (basket[id] || 0) + delta;
  if (quantity > 0) basket[id] = quantity;
  else delete basket[id];
  updateBasket();
}

function notify(message) {
  clearTimeout(toastTimer);
  const toast = byId("feedback");
  toast.textContent = message;
  toast.classList.remove("pop");
  void toast.offsetWidth; /* اجرای دوبارهٔ انیمیشن */
  toast.classList.add("pop");
  toastTimer = setTimeout(() => { toast.textContent = ""; }, 2600);
}

/* ---------- کاتالوگ ---------- */

function visual(item) {
  return `<img src="${item.image}" alt="" loading="lazy" decoding="async">`;
}

function renderProducts() {
  const query = normalize(byId("search").value).split(" ").filter(Boolean);
  const visible = Object.entries(catalog).filter(([, item]) =>
    (category === "all" || item.category === category) &&
    query.every(word => normalize(item.label + " " + item.finish).includes(word)));
  byId("result-count").textContent = format.format(visible.length) + " محصول";
  products.innerHTML = visible.length ? visible.map(([id, item]) => `
    <article class="card">
      <button class="product-media" data-detail="${id}" aria-label="جزئیات ${escapeHTML(item.label)}">${visual(item)}</button>
      <div class="card-info">
        <h3>${escapeHTML(item.label)}</h3>
        <p>${escapeHTML(item.finish)} · ${dimensions(item)}</p>
        <strong>${priceLabel(item)}</strong>
        <div class="actions">
          <button class="primary" data-add="${id}">افزودن به سبد</button>
          <a class="outline" href="studio.html?product=${id}">امتحان در پلان</a>
        </div>
      </div>
    </article>`).join("") : "<p>محصولی پیدا نشد.</p>";
}

/* ---------- گفت‌وگوها ---------- */

function show(title) {
  byId("dialog-title").textContent = title;
  if (!dialog.open) dialog.showModal();
}

function details(id) {
  const item = catalog[id];
  body.innerHTML = `
    <div class="product-media dialog-media">${visual(item)}</div>
    <p>${escapeHTML(item.finish)} · ${dimensions(item)}</p>
    <p class="total">${priceLabel(item)} · قیمت نمونه</p>
    <div class="actions">
      <button class="primary" data-add="${id}">افزودن به سبد</button>
      <a class="outline" href="studio.html?product=${id}">امتحان در پلان</a>
    </div>`;
  show(item.label);
}

function showBasket() {
  const lines = Object.entries(basket).filter(([id, quantity]) => Object.hasOwn(catalog, id) && quantity > 0);
  const total = lines.reduce((sum, [id, quantity]) => sum + catalog[id].price * quantity, 0);
  body.innerHTML = lines.length
    ? lines.map(([id, quantity]) => `
      <div class="cart-row">
        <div><strong>${escapeHTML(catalog[id].label)}</strong><p>${money(catalog[id].price * quantity)}</p></div>
        <div class="actions">
          <button class="outline" data-less="${id}" aria-label="کاهش تعداد">−</button>
          <span>${format.format(quantity)}</span>
          <button class="outline" data-more="${id}" aria-label="افزایش تعداد">+</button>
        </div>
      </div>`).join("") +
      `<p class="total">جمع سبد ${money(total)}</p>
       <button class="primary" id="checkout">پیش‌نمایش تسویه</button>`
    : "<p>سبد خرید خالی است.</p>";
  show("سبد خرید");
}

/* ---------- رویدادهای سراسری ---------- */

document.addEventListener("click", event => {
  const target = event.target.closest("button");
  if (!target) return;
  const data = target.dataset;
  if (data.category) {
    category = data.category;
    document.querySelectorAll("[data-category]").forEach(button =>
      button.setAttribute("aria-pressed", String(button === target)));
    renderProducts();
  }
  if (data.detail) details(data.detail);
  if (data.add) {
    changeQuantity(data.add, 1);
    notify(catalog[data.add].label + " به سبد اضافه شد.");
    if (dialog.open) showBasket();
  }
  if (data.more || data.less) {
    changeQuantity(data.more || data.less, data.more ? 1 : -1);
    showBasket();
  }
  if (target.id === "checkout") {
    body.innerHTML = `
      <p>این سبد برای آزمایش است. پرداخت و ثبت سفارش بعد از اتصال فروشگاه فعال می‌شود.</p>
      <p class="total"><button class="outline" id="back-to-basket">بازگشت به سبد</button></p>`;
    show("پیش‌نمایش تسویه");
  }
  if (target.id === "basket" || target.id === "back-to-basket") showBasket();
  if (target.id === "close") dialog.close();
});
byId("search").addEventListener("input", renderProducts);
updateBasket();
renderProducts();

/* ---------- ویدئوی قهرمان: پیشروی با اسکرول ---------- */

const film = byId("room-film");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let filmQueued = false;

function syncFilm() {
  filmQueued = false;
  if (motion.matches || !Number.isFinite(film.duration) || film.seeking) return;
  const frame = film.getBoundingClientRect();
  if (frame.bottom < 0 || frame.top > innerHeight) return;
  const progress = Math.max(0, Math.min(1, scrollY / Math.max(frame.height, 1)));
  const time = progress * Math.max(0, film.duration - 0.05);
  if (Math.abs(film.currentTime - time) > 0.075) film.currentTime = time;
}
function queueFilm() {
  if (filmQueued) return;
  filmQueued = true;
  requestAnimationFrame(syncFilm);
}
film.addEventListener("loadedmetadata", queueFilm);
film.addEventListener("seeked", queueFilm);
motion.addEventListener("change", queueFilm);
addEventListener("scroll", queueFilm, { passive: true });
addEventListener("resize", queueFilm);
