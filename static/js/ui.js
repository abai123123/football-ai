// Shared small UI helpers
import { stream } from "./api.js";
import { markdown, esc } from "./i18n.js";

let toastTimer;
export function toast(msg, type = "") {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.className = `toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = "toast"; }, 3600);
}

export const loader = (text = "Загружаем данные…") => `<div class="loader"><span class="ball">⚽</span>${esc(text)}</div>`;

export function countUp(el, target, { decimals = 0, dur = 1200 } = {}) {
  const t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = (target * e).toLocaleString("ru-RU", { maximumFractionDigits: decimals, minimumFractionDigits: decimals });
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// AI panel: button -> streamed text from Ollama (cached in the database)
export function aiPanel(root, path, { title, hint }) {
  root.innerHTML = `
    <div class="panel ai-box">
      <div class="ai-head">
        <div class="ai-orb" id="orb"></div>
        <div><h3 class="h-display" style="font-size:20px">${esc(title)}</h3>
          <div class="muted small">${esc(hint)} · локальная модель Ollama, ответ сохраняется в таблицу ai_reports</div></div>
        <span class="spacer"></span>
        <button class="btn primary" id="ai-go">✨ Сгенерировать</button>
        <button class="btn ghost" id="ai-re" hidden>↻ Заново</button>
      </div>
      <div class="md" id="ai-out"><p class="muted">Нажмите «Сгенерировать» — модель прочитает реальные цифры из базы и напишет разбор.</p></div>
    </div>`;
  const out = root.querySelector("#ai-out"), orb = root.querySelector("#orb");
  const go = root.querySelector("#ai-go"), re = root.querySelector("#ai-re");
  let ctrl;
  async function run(refresh) {
    ctrl?.abort();
    ctrl = new AbortController();
    go.disabled = re.disabled = true;
    orb.classList.add("busy");
    out.innerHTML = `<p class="muted cursor">Модель думает</p>`;
    try {
      await stream(path, (text) => { out.innerHTML = markdown(text); out.classList.add("cursor"); }, { refresh, signal: ctrl.signal });
    } catch (e) {
      if (e.name !== "AbortError") out.innerHTML = `<p style="color:var(--bad)">${esc(e.message)}</p>`;
    }
    out.classList.remove("cursor");
    orb.classList.remove("busy");
    go.disabled = re.disabled = false;
    go.hidden = true; re.hidden = false;
  }
  go.addEventListener("click", () => run(false));
  re.addEventListener("click", () => run(true));
  return { abort: () => ctrl?.abort() };
}

// subtle 3D tilt on hover for cards
export function tilt(container, selector) {
  container.addEventListener("pointermove", (e) => {
    const c = e.target.closest(selector);
    if (!c) return;
    const r = c.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    c.style.transform = `perspective(700px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateY(-4px)`;
  });
  container.addEventListener("pointerout", (e) => {
    const c = e.target.closest(selector);
    if (c && !c.contains(e.relatedTarget)) c.style.transform = "";
  });
}
