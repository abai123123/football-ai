// Themes: page colours (CSS), page effects and the look of every 3D scene.

export const THEMES = {
  dark: {
    name: "Ночной стадион", note: "Тёмная тема по умолчанию", swatch: "linear-gradient(135deg,#05070d,#13305a 60%,#3cf2a0)",
    scene: {
      sky: ["#01030a", "#0c1a38"], fog: "#050a16", fogDensity: 0.0032, ambient: 0.35, hemi: ["#a8c4ff", "#0b1220"],
      key: "#e6eeff", keyI: 2.6, flood: "#dfe9ff", grass: ["#1d7a3c", "#196b34"], line: "#f4f8ff", lineGlow: 0,
      stand: "#121a2c", crowd: 0.55, particles: "stars", accent: "#3cf2a0", exposure: 1.05, ground: "#060a12",
    },
  },
  light: {
    name: "Дневной матч", note: "Светлая тема", swatch: "linear-gradient(135deg,#ffffff,#9fd3ff 60%,#0aa86a)",
    scene: {
      sky: ["#7cc0ff", "#e8f5ff"], fog: "#d6ecff", fogDensity: 0.0022, ambient: 0.7, hemi: ["#ffffff", "#8aa37a"],
      key: "#fff4e0", keyI: 3.2, flood: "#ffffff", grass: ["#3fa34d", "#379345"], line: "#ffffff", lineGlow: 0,
      stand: "#d5dce8", crowd: 0.9, particles: "none", accent: "#0aa86a", exposure: 1.0, ground: "#9fb5a0",
    },
  },
  newyear: {
    name: "Новогодняя", note: "Снег, гирлянды, ёлки", swatch: "linear-gradient(135deg,#04101d,#c8102e 50%,#ffd166)",
    scene: {
      sky: ["#020815", "#14385e"], fog: "#0b1e33", fogDensity: 0.004, ambient: 0.45, hemi: ["#cfe6ff", "#10233a"],
      key: "#fff1d6", keyI: 2.4, flood: "#ffe7c2", grass: ["#2a7d4d", "#246f44"], line: "#ffffff", lineGlow: 0,
      stand: "#13263f", crowd: 0.6, particles: "snow", accent: "#ff3b4e", exposure: 1.1, ground: "#dfe9f5",
      decor: "newyear",
    },
  },
  halloween: {
    name: "Хэллоуин", note: "Тыквы, туман и летучие мыши", swatch: "linear-gradient(135deg,#07030c,#6a1bb3 50%,#ff7a1a)",
    scene: {
      sky: ["#040108", "#2a0f3d"], fog: "#1a0826", fogDensity: 0.0075, ambient: 0.25, hemi: ["#b46bff", "#1a0800"],
      key: "#ffb36b", keyI: 2.0, flood: "#ff9a3c", grass: ["#1f4d2a", "#1b4425"], line: "#ffd9b0", lineGlow: 0.2,
      stand: "#1a0c25", crowd: 0.4, particles: "embers", accent: "#ff7a1a", exposure: 1.0, ground: "#0b0610",
      decor: "halloween",
    },
  },
  neon: {
    name: "Неон", note: "Киберпанк-арена", swatch: "linear-gradient(135deg,#030008,#ff3cdc 50%,#00f0ff)",
    scene: {
      sky: ["#000000", "#1a0033"], fog: "#0a0018", fogDensity: 0.004, ambient: 0.25, hemi: ["#ff3cdc", "#00131a"],
      key: "#b9f6ff", keyI: 1.8, flood: "#ff3cdc", grass: ["#0b2230", "#0a1d29"], line: "#00f0ff", lineGlow: 1,
      stand: "#0d0221", crowd: 0.35, particles: "grid", accent: "#00f0ff", exposure: 1.15, ground: "#020008",
      decor: "neon",
    },
  },
};

export function currentTheme() {
  return document.documentElement.dataset.theme || "dark";
}

export function sceneTheme() {
  return (THEMES[currentTheme()] || THEMES.dark).scene;
}

export function setTheme(name) {
  if (!THEMES[name]) name = "dark";
  document.documentElement.dataset.theme = name;
  try { localStorage.setItem("pitchlab-theme", name); } catch (e) { /* storage may be blocked */ }
  startEffects(name);
  window.dispatchEvent(new CustomEvent("themechange", { detail: name }));
}

export function buildThemeMenu(btn, menu) {
  const render = () => {
    const cur = currentTheme();
    menu.innerHTML = Object.entries(THEMES).map(([k, t]) => `
      <button class="theme-opt ${k === cur ? "active" : ""}" data-theme-name="${k}">
        <span class="sw" style="background:${t.swatch}"></span>
        <span><b>${t.name}</b><small>${t.note}</small></span>
      </button>`).join("");
  };
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    render();
    menu.hidden = !menu.hidden;
  });
  menu.addEventListener("click", (e) => {
    const b = e.target.closest("[data-theme-name]");
    if (!b) return;
    setTheme(b.dataset.themeName);
    menu.hidden = true;
  });
  document.addEventListener("click", (e) => { if (!menu.contains(e.target)) menu.hidden = true; });
  startEffects(currentTheme());
}

// ---------------------------------------------------------------- page effects
let fxStop = null;

function startEffects(name) {
  if (fxStop) fxStop();
  fxStop = null;
  const box = document.getElementById("theme-fx");
  box.innerHTML = "";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (name === "newyear" && !reduce) fxStop = snow(box);
  if (name === "halloween") fxStop = halloween(box, reduce);
}

function snow(box) {
  const c = document.createElement("canvas");
  c.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
  box.appendChild(c);
  const ctx = c.getContext("2d");
  let w, h, raf;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const flakes = Array.from({ length: 140 }, () => ({
    x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 2.4, s: 0.2 + Math.random() * 0.8, p: Math.random() * 6,
  }));
  const resize = () => { w = c.width = innerWidth * dpr; h = c.height = innerHeight * dpr; };
  resize();
  addEventListener("resize", resize);
  const loop = (t) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(255,255,255,.85)";
    for (const f of flakes) {
      f.y += f.s * 0.0012;
      f.x += Math.sin(t / 1600 + f.p) * 0.0004;
      if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
      ctx.globalAlpha = 0.4 + f.r / 4;
      ctx.beginPath();
      ctx.arc(f.x * w, f.y * h, f.r * dpr, 0, 6.283);
      ctx.fill();
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); removeEventListener("resize", resize); };
}

const WEB = `<svg viewBox="0 0 200 200" fill="none" stroke="currentColor" stroke-width="1.2" style="color:#ffb36b">
  ${[0, 18, 36, 54, 72, 90].map((a) => { const r = (a * Math.PI) / 180; return `<line x1="200" y1="0" x2="${200 - Math.cos(r) * 200}" y2="${Math.sin(r) * 200}"/>`; }).join("")}
  ${[40, 80, 120, 160].map((R) => `<path d="${[0, 18, 36, 54, 72, 90].map((a, i) => { const r = (a * Math.PI) / 180; return `${i ? "Q" + (200 - Math.cos(r - 0.16) * R * 0.86) + " " + Math.sin(r - 0.16) * R * 0.86 + " " : "M"}${200 - Math.cos(r) * R} ${Math.sin(r) * R}`; }).join(" ")}"/>`).join("")}
</svg>`;

function halloween(box, reduce) {
  box.insertAdjacentHTML("beforeend", `<div class="web">${WEB}</div><div class="web left">${WEB}</div>`);
  if (reduce) return null;
  const spawn = () => {
    const b = document.createElement("div");
    b.className = "bat";
    b.textContent = "🦇";
    b.style.setProperty("--x0", "-10vw");
    b.style.setProperty("--y0", 10 + Math.random() * 60 + "vh");
    b.style.animationDuration = 7 + Math.random() * 6 + "s";
    box.appendChild(b);
    setTimeout(() => b.remove(), 14000);
  };
  spawn();
  const id = setInterval(spawn, 4500);
  return () => clearInterval(id);
}
