"use strict";
/* =====================================================
   چاره — صفحهٔ معماران
   فهرست معماران تاییدشده، ثبت‌نام معمار و درخواست طراحی (گیک)
   ===================================================== */

const byId = id => document.getElementById(id);
const fa = new Intl.NumberFormat("fa-IR");
const faPlain = new Intl.NumberFormat("fa-IR", { useGrouping: false });
const escapeHTML = value => String(value).replace(/[&<>"']/g, char =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));

const APPLY_KEY = "chare-architect-v1";
const GIGS_KEY = "chare-gigs-v1";
const load = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };

/* ---------- معماران نمونهٔ تاییدشده ---------- */

const architects = [
  { id: "a1", name: "نگار محمدی", specialty: "طراحی داخلی مسکونی", city: "تهران", rating: 4.9, projects: 64, tags: ["مینیمال", "ایرانی معاصر"], avatar: "media/arch-a1-avatar.jpg", portfolio: ["media/arch-a1-p1.jpg", "media/arch-a1-p2.jpg", "media/arch-a1-p3.jpg"] },
  { id: "a2", name: "آرش کیانی", specialty: "معمار داخلی", city: "اصفهان", rating: 4.8, projects: 51, tags: ["مدرن", "چوب گرم"], avatar: "media/arch-a2-avatar.jpg", portfolio: ["media/arch-a2-p1.jpg", "media/arch-a2-p2.jpg", "media/arch-a2-p3.jpg"] },
  { id: "a3", name: "سارا رستمی", specialty: "دکوراتور", city: "شیراز", rating: 4.9, projects: 47, tags: ["کلاسیک", "فرش ایرانی"], avatar: "media/arch-a3-avatar.jpg", portfolio: ["media/arch-a3-p1.jpg", "media/arch-a3-p2.jpg", "media/arch-a3-p3.jpg"] },
  { id: "a4", name: "بردیا احمدی", specialty: "طراحی داخلی", city: "تبریز", rating: 4.7, projects: 38, tags: ["اسکاندیناوی", "کم‌هزینه"], avatar: "media/arch-a4-avatar.jpg", portfolio: ["media/arch-a4-p1.jpg", "media/arch-a4-p2.jpg", "media/arch-a4-p3.jpg"] }
];

function stars(rating) {
  const full = Math.round(rating);
  return `<span class="stars" aria-label="امتیاز ${fa.format(rating)} از ۵">${"★".repeat(full)}${"☆".repeat(5 - full)}</span>`;
}

function renderArchitects() {
  byId("architects").innerHTML = architects.map(arch => `
    <article class="arch-card">
      <div class="arch-top">
        <img class="arch-avatar" src="${arch.avatar}" alt="تصویر ${escapeHTML(arch.name)}" loading="lazy">
        <div>
          <h3>${escapeHTML(arch.name)} <svg class="ui-icon verified" viewBox="0 0 24 24" aria-label="تاییدشده"><use href="#i-verified"/></svg></h3>
          <p>${escapeHTML(arch.specialty)} · ${escapeHTML(arch.city)}</p>
          <p class="arch-meta">${stars(arch.rating)} <bdi>${fa.format(arch.rating)}</bdi> · ${fa.format(arch.projects)} پروژه</p>
        </div>
      </div>
      <div class="arch-tags">${arch.tags.map(tag => `<span>${escapeHTML(tag)}</span>`).join("")}</div>
      <div class="arch-portfolio">${arch.portfolio.map(src => `<img src="${src}" alt="نمونه‌کار ${escapeHTML(arch.name)}" loading="lazy">`).join("")}</div>
      <button class="outline" data-pick="${arch.id}">درخواست همکاری با ${escapeHTML(arch.name.split(" ")[0])}</button>
    </article>`).join("");
}

/* ---------- فرم ثبت‌نام معمار ---------- */

const applyFormHTML = `
  <p class="panel-sub">بعد از بررسی نمونه‌کارها، حساب شما به‌عنوان معمار تایید می‌شود و گیک‌ها برایتان فعال می‌شود.</p>
  <form id="apply-form" novalidate>
    <div class="row">
      <label>نام و نام خانوادگی<input id="ap-name" maxlength="40" required></label>
      <label>شهر<input id="ap-city" maxlength="30" required></label>
    </div>
    <div class="row">
      <label>حوزهٔ تخصص
        <select id="ap-specialty" required>
          <option value="معمار داخلی">معمار داخلی</option>
          <option value="طراحی داخلی">طراحی داخلی</option>
          <option value="دکوراتور">دکوراتور</option>
        </select>
      </label>
      <label>سابقه (سال)<input id="ap-years" type="number" min="0" max="60" step="1" required></label>
    </div>
    <label>شمارهٔ تماس<input id="ap-phone" type="tel" dir="ltr" inputmode="tel" placeholder="09xxxxxxxxx" pattern="09[0-9]{9}" required></label>
    <label>لینک نمونه‌کار (وب‌سایت، اینستاگرام یا فایل)<input id="ap-portfolio" type="url" dir="ltr" placeholder="https://…" required></label>
    <label>دربارهٔ سبک کاری شما<textarea id="ap-about" rows="3" maxlength="400"></textarea></label>
    <button class="primary" type="submit">ارسال درخواست عضویت</button>
    <output id="apply-status" role="status"></output>
  </form>`;

function renderApplication() {
  const application = load(APPLY_KEY);
  const container = byId("apply-body");
  if (!application) {
    container.innerHTML = applyFormHTML;
    byId("apply-form").addEventListener("submit", submitApplication);
    return;
  }
  container.innerHTML = `
    <div class="status-card">
      <span class="badge pending">در انتظار تایید</span>
      <h3>${escapeHTML(application.name)}</h3>
      <p>${escapeHTML(application.specialty)} · ${escapeHTML(application.city)} · ${fa.format(application.years)} سال سابقه</p>
      <p class="ref">کد پیگیری: <bdi>${escapeHTML(application.ref)}</bdi></p>
      <p class="panel-sub">درخواست شما ثبت شد. نتیجهٔ بررسی نمونه‌کارها به شمارهٔ <bdi dir="ltr">${escapeHTML(application.phone)}</bdi> اطلاع‌رسانی می‌شود؛ پس از تایید، گیک‌های کاربران برایتان فعال می‌شود.</p>
      <button class="outline danger" id="apply-cancel" type="button">لغو درخواست عضویت</button>
    </div>`;
  byId("apply-cancel").addEventListener("click", () => {
    try { localStorage.removeItem(APPLY_KEY); } catch {}
    renderApplication();
  });
}

function submitApplication(event) {
  event.preventDefault();
  const form = event.target;
  if (!form.reportValidity()) return;
  const status = byId("apply-status");
  const application = {
    name: byId("ap-name").value.trim(),
    city: byId("ap-city").value.trim(),
    specialty: byId("ap-specialty").value,
    years: byId("ap-years").valueAsNumber,
    phone: byId("ap-phone").value.trim(),
    portfolio: byId("ap-portfolio").value.trim(),
    about: byId("ap-about").value.trim(),
    ref: "CH-" + faPlain.format(Math.floor(1000 + Math.random() * 9000)),
    date: new Date().toISOString()
  };
  if (!save(APPLY_KEY, application)) {
    status.textContent = "مرورگر اجازهٔ ذخیره نداد.";
    return;
  }
  renderApplication();
}

/* ---------- درخواست طراحی (گیک) ---------- */

function getGigs() { return load(GIGS_KEY) || []; }

function renderGigs() {
  const gigs = getGigs();
  byId("gig-list").innerHTML = gigs.length
    ? `<h3 class="gig-list-title">درخواست‌های من</h3>` + gigs.map((gig, index) => `
      <div class="gig-row">
        <div>
          <strong>${escapeHTML(gig.space)} · ${fa.format(gig.area)} متر مربع</strong>
          <p>${escapeHTML(gig.budget)} · معمار: ${escapeHTML(gig.architect)}</p>
          ${gig.note ? `<p class="gig-note">${escapeHTML(gig.note)}</p>` : ""}
        </div>
        <div class="gig-side">
          <span class="badge pending">در انتظار پذیرش معمار</span>
          <button class="outline danger" data-cancel-gig="${index}" type="button">لغو</button>
        </div>
      </div>`).join("")
    : "";
}

function submitGig(event) {
  event.preventDefault();
  const form = event.target;
  if (!form.reportValidity()) return;
  const status = byId("gig-status");
  const gig = {
    space: byId("gig-space").value,
    area: byId("gig-area").valueAsNumber,
    budget: byId("gig-budget").value,
    architect: byId("gig-architect").value,
    note: byId("gig-note").value.trim(),
    date: new Date().toISOString()
  };
  const gigs = [gig, ...getGigs()];
  if (!save(GIGS_KEY, gigs)) {
    status.textContent = "مرورگر اجازهٔ ذخیره نداد.";
    return;
  }
  form.reset();
  status.textContent = "درخواست شما ثبت شد؛ به‌محض پذیرش یک معمار، اطلاع‌رسانی می‌شود.";
  renderGigs();
}

/* ---------- رویدادها ---------- */

function init() {
  renderArchitects();
  byId("gig-architect").replaceChildren(
    new Option("مهم نیست؛ چاره پیشنهاد می‌دهد", "پیشنهاد چاره"),
    ...architects.map(arch => new Option(arch.name + " — " + arch.specialty, arch.name))
  );
  byId("architects").addEventListener("click", event => {
    const button = event.target.closest("[data-pick]");
    if (!button) return;
    const arch = architects.find(item => item.id === button.dataset.pick);
    if (!arch) return;
    byId("gig-architect").value = arch.name;
    byId("request").scrollIntoView({ behavior: "smooth", block: "start" });
    byId("gig-space").focus({ preventScroll: true });
  });
  byId("gig-form").addEventListener("submit", submitGig);
  byId("gig-list").addEventListener("click", event => {
    const button = event.target.closest("[data-cancel-gig]");
    if (!button) return;
    const gigs = getGigs();
    gigs.splice(Number(button.dataset.cancelGig), 1);
    save(GIGS_KEY, gigs);
    renderGigs();
  });
  renderApplication();
  renderGigs();
}

init();
