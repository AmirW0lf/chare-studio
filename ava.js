"use strict";
/* =====================================================
   آوا — راهنمای صوتی صفحهٔ اصلی
   چیپ موضوع + حباب گفت‌وگو + پیام صوتی با موج
   ===================================================== */

const avaTopics = {
  intro: {
    bubble: "سلام! من آوا هستم. اینجا می‌تونی پلان خونه‌ات رو بسازی، مبلمان رو توی اتاقت امتحان کنی و قبل از خرید، نتیجه رو سه‌بعدی ببینی.",
    transcript: "سلام! من آوا هستم، راهنمای چاره. اینجا می‌تونی پلان خونه‌ات رو بسازی، مبلمان و فرش رو توی اتاقت امتحان کنی و قبل از خرید، نتیجه رو سه‌بعدی ببینی. برای شروع، روی «شروع طراحی» بزن. اگر پلان رو روی کاغذ کشیدی، گزینهٔ «وارد کردن عکس پلان» رو انتخاب کن."
  },
  plan: {
    bubble: "پلان داری؟ از بالای کاغذش عکس بگیر و وارد کن؛ دیوارها خودکار تشخیص داده می‌شن. نداری؟ توی استودیو با ابزار «رسم اتاق» بکشش.",
    transcript: "برای ساخت پلان، توی استودیو ابزار «رسم اتاق» رو انتخاب کن و از یک گوشه تا گوشهٔ روبه‌رو بکش. می‌تونی در و پنجره هم اضافه کنی. اگر پلان کاغذی داری، از بالای کاغذ عکس بگیر. عکس رو وارد کن، پیش‌نمایش رو بررسی کن، عرض کلی طرح رو به متر بنویس و روی «افزودن به پروژه» بزن."
  },
  furniture: {
    bubble: "از کاتالوگ هر وسیله رو انتخاب کن و روی «امتحان در پلان» بزن؛ بعد توی استودیو جابه‌جاش کن، بچرخونش و متریالش رو عوض کن.",
    transcript: "از کاتالوگ، مبل، میز یا فرش مورد علاقه‌ات رو انتخاب کن و روی «امتحان در پلان» بزن. توی استودیو، وسیله رو جابه‌جا کن یا بچرخون. برای تغییر متریال، روی وسیله، کف یا دیوار بزن. بعد، نمای سه‌بعدی رو باز کن و اگر از نتیجه راضی بودی، چیدمان رو روی همین دستگاه ذخیره کن."
  }
};

const avaGuide = document.querySelector(".ava-guide");
const avaBubble = document.getElementById("ava-bubble");
const avaAudio = document.getElementById("ava-audio");
const avaStatus = document.getElementById("ava-status");
const avaPlay = document.getElementById("ava-play");
const avaPlayIcon = document.getElementById("ava-play-icon");
const avaProgress = document.getElementById("ava-progress");
const avaTime = document.getElementById("ava-time");
const avaWave = document.getElementById("ava-wave");
const avaDigits = new Intl.NumberFormat("fa-IR", { useGrouping: false, minimumIntegerDigits: 2 });

const ICONS = {
  play: "M8 5.5v13l11-6.5z",
  pause: "M7 5.5h3.6v13H7zM13.4 5.5H17v13h-3.6z"
};

/* موج تزئینی پیام صوتی */
const waveBars = [];
for (let i = 0; i < 26; i++) {
  const bar = document.createElement("span");
  bar.style.setProperty("--h", (22 + Math.round(58 * Math.abs(Math.sin(i * 1.7) * .7 + Math.sin(i * .6) * .3))) + "%");
  bar.style.setProperty("--i", i);
  avaWave.appendChild(bar);
  waveBars.push(bar);
}

function updateAvaPlayer() {
  const playing = !avaAudio.paused;
  avaPlay.setAttribute("aria-label", playing ? "مکث پیام صوتی" : "پخش پیام صوتی آوا");
  avaPlayIcon.setAttribute("d", playing ? ICONS.pause : ICONS.play);
  const time = Math.floor(avaAudio.currentTime || 0);
  avaTime.textContent = Math.floor(time / 60).toLocaleString("fa-IR") + ":" + avaDigits.format(time % 60);
  avaProgress.value = avaAudio.duration ? avaAudio.currentTime / avaAudio.duration : 0;
  avaGuide.classList.toggle("is-speaking", playing);
}

function updateAvaTopic(topic) {
  const data = avaTopics[topic];
  if (!data) return;
  document.querySelectorAll("[data-topic]").forEach(button =>
    button.setAttribute("aria-pressed", String(button.dataset.topic === topic)));
  avaAudio.pause();
  avaAudio.src = `media/ava-${topic}.mp3`;
  avaBubble.textContent = data.bubble;
  document.getElementById("ava-transcript").textContent = data.transcript;
  avaStatus.textContent = "";
  updateAvaPlayer();
}

document.querySelectorAll("[data-topic]").forEach(button =>
  button.addEventListener("click", () => updateAvaTopic(button.dataset.topic)));

avaPlay.addEventListener("click", async () => {
  if (!avaAudio.paused) { avaAudio.pause(); return; }
  avaStatus.textContent = "";
  try { await avaAudio.play(); }
  catch (error) {
    if (error.name !== "AbortError") avaStatus.textContent = "پخش صدا ممکن نشد. متن راهنما در دسترس است.";
  }
});

for (const event of ["play", "pause", "ended", "timeupdate", "loadedmetadata", "emptied"]) {
  avaAudio.addEventListener(event, updateAvaPlayer);
}
avaAudio.addEventListener("error", () => {
  avaStatus.textContent = "پخش صدا ممکن نشد. متن این راهنما در پایین در دسترس است.";
});

updateAvaTopic("intro");
