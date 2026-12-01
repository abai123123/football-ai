// SVG / canvas charts
import { esc, SPOTS, short } from "./i18n.js";

const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

// ---------------------------------------------------------------- radar (one or two players)
export function radar(series, { size = 360 } = {}) {
  const n = series[0].values.length, cx = size / 2, cy = size / 2, R = size * 0.34;
  const pt = (i, v) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v];
  };
  let s = `<svg viewBox="0 0 ${size} ${size}" class="radar">`;
  for (const lv of [0.25, 0.5, 0.75, 1]) {
    s += `<polygon points="${series[0].values.map((_, i) => pt(i, lv).join(",")).join(" ")}" fill="none" stroke="${css("--line-strong")}" stroke-dasharray="${lv === 1 ? 0 : 3}"/>`;
  }
  series[0].values.forEach((v, i) => {
    const [x, y] = pt(i, 1);
    s += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="${css("--line")}"/>`;
    const [lx, ly] = pt(i, 1.2);
    const anchor = Math.abs(lx - cx) < 10 ? "middle" : lx > cx ? "start" : "end";
    s += `<text x="${lx}" y="${ly}" text-anchor="${anchor}" dominant-baseline="middle">${esc(v.label)}</text>`;
  });
  series.forEach((sr, k) => {
    const pts = sr.values.map((v, i) => pt(i, Math.max(0.04, v.pct / 100)).join(",")).join(" ");
    s += `<polygon class="radar-shape" points="${pts}" fill="${sr.color}" fill-opacity=".22" stroke="${sr.color}" stroke-width="2.5" stroke-linejoin="round"
          style="transform-origin:${cx}px ${cy}px;animation:radarIn .9s ${k * 0.15}s cubic-bezier(.2,.7,.2,1) both"/>`;
    sr.values.forEach((v, i) => {
      const [x, y] = pt(i, Math.max(0.04, v.pct / 100));
      s += `<circle cx="${x}" cy="${y}" r="4" fill="${sr.color}"><title>${esc(v.label)}: ${v.per90} за 90 мин · лучше ${v.pct}% игроков</title></circle>`;
    });
  });
  return s + `</svg><style>@keyframes radarIn{from{transform:scale(0);opacity:0}to{transform:none;opacity:1}}</style>`;
}

// ---------------------------------------------------------------- comparison bars
export function compareBars(rows, c1, c2) {
  return `<div class="cmp">${rows.map(([label, a, b, fmt = (v) => v]) => {
    const t = (Number(a) || 0) + (Number(b) || 0) || 1;
    return `<div class="cmp-row">
      <div class="lbls"><span>${fmt(a)}</span><span>${esc(label)}</span><span>${fmt(b)}</span></div>
      <div class="cmp-bar"><div><i style="width:0;background:${c1}" data-w="${(a / t) * 100}"></i></div>
      <div><i style="width:0;background:${c2}" data-w="${(b / t) * 100}"></i></div></div></div>`;
  }).join("")}</div>`;
}
export function animateBars(root) {
  requestAnimationFrame(() => root.querySelectorAll("[data-w]").forEach((i) => { i.style.width = i.dataset.w + "%"; }));
}

// ---------------------------------------------------------------- xG race
export function xgRace(shots, m, c1, c2) {
  const W = 760, H = 260, P = 34;
  const end = Math.max(95, ...shots.map((s) => s.minute + 2));
  const X = (min) => P + (min / end) * (W - P * 2);
  const series = { home: [[0, 0]], away: [[0, 0]] };
  const tot = { home: 0, away: 0 };
  for (const s of shots) {
    tot[s.side] += s.xg || 0;
    series[s.side].push([s.minute + s.second / 60, tot[s.side], s]);
  }
  const maxY = Math.max(1, tot.home, tot.away) * 1.15;
  const Y = (v) => H - P - (v / maxY) * (H - P * 2);
  const path = (arr) => {
    let d = `M${X(0)},${Y(0)}`;
    let prev = 0;
    for (const [mi, v] of arr.slice(1)) { d += ` L${X(mi)},${Y(prev)} L${X(mi)},${Y(v)}`; prev = v; }
    return d + ` L${X(end)},${Y(prev)}`;
  };
  let s = `<svg viewBox="0 0 ${W} ${H}">`;
  for (let v = 0; v <= maxY; v += maxY > 3 ? 1 : 0.5) {
    s += `<line x1="${P}" x2="${W - P}" y1="${Y(v)}" y2="${Y(v)}" stroke="${css("--line")}"/><text x="${P - 8}" y="${Y(v) + 4}" text-anchor="end">${v.toFixed(1)}</text>`;
  }
  for (const mi of [0, 15, 30, 45, 60, 75, 90, 105, 120].filter((x) => x <= end)) {
    s += `<text x="${X(mi)}" y="${H - 10}" text-anchor="middle">${mi}'</text>`;
  }
  s += `<line x1="${X(45)}" x2="${X(45)}" y1="${P}" y2="${H - P}" stroke="${css("--line-strong")}" stroke-dasharray="4 4"/>`;
  for (const [side, col] of [["home", c1], ["away", c2]]) {
    s += `<path d="${path(series[side])}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round"
          stroke-dasharray="2000" stroke-dashoffset="2000" style="animation:draw 1.6s ease-out forwards"/>`;
    for (const [mi, v, sh] of series[side].slice(1)) {
      const goal = sh.outcome === "Goal";
      s += `<circle cx="${X(mi)}" cy="${Y(v)}" r="${goal ? 8 : 3 + (sh.xg || 0) * 8}" fill="${goal ? col : css("--bg")}" stroke="${col}" stroke-width="2">
            <title>${sh.minute}' ${esc(sh.player)} — xG ${sh.xg}${goal ? " — ГОЛ" : ""}</title></circle>`;
      if (goal) s += `<text x="${X(mi)}" y="${Y(v) - 14}" text-anchor="middle" style="fill:${css("--text")};font-weight:800">⚽ ${esc(short(sh.player))}</text>`;
    }
  }
  return s + `</svg><style>@keyframes draw{to{stroke-dashoffset:0}}</style>`;
}

// ---------------------------------------------------------------- 2D pitch (SVG)
function pitchSvg(inner, { w = 120, h = 80, cls = "" } = {}) {
  const l = css("--line-strong");
  return `<svg viewBox="-2 -2 ${w + 4} ${h + 4}" class="${cls}">
    <rect x="0" y="0" width="${w}" height="${h}" rx="1" fill="${css("--panel-2")}" stroke="${l}" stroke-width=".4"/>
    <line x1="60" y1="0" x2="60" y2="80" stroke="${l}" stroke-width=".4"/>
    <circle cx="60" cy="40" r="10" fill="none" stroke="${l}" stroke-width=".4"/>
    <rect x="0" y="18" width="18" height="44" fill="none" stroke="${l}" stroke-width=".4"/>
    <rect x="102" y="18" width="18" height="44" fill="none" stroke="${l}" stroke-width=".4"/>
    <rect x="0" y="30" width="6" height="20" fill="none" stroke="${l}" stroke-width=".4"/>
    <rect x="114" y="30" width="6" height="20" fill="none" stroke="${l}" stroke-width=".4"/>
    ${inner}</svg>`;
}

// formation on half a pitch (vertical)
export function formationSvg(players, color, ink) {
  let s = "";
  for (const p of players) {
    const [x, y] = SPOTS[p.position_id] || [40, 40];
    const cx = 80 - y, cy = 120 - x * 1.5; // vertical layout: own goal at the bottom
    s += `<g style="cursor:pointer" data-player="${p.player_id}"><circle cx="${cx}" cy="${cy}" r="5.2" fill="${color}" stroke="#fff" stroke-width=".6"/>
      <text x="${cx}" y="${cy + 1.8}" text-anchor="middle" style="font:800 5px Unbounded, sans-serif;fill:${ink}">${p.jersey ?? ""}</text>
      <text x="${cx}" y="${cy + 10}" text-anchor="middle" style="font:700 3.6px Manrope, sans-serif;fill:${css("--text")}">${esc(short(p.name))}</text></g>`;
  }
  const l = css("--line-strong");
  return `<svg viewBox="-2 -2 84 128"><rect x="0" y="0" width="80" height="124" rx="2" fill="${css("--panel-2")}" stroke="${l}" stroke-width=".4"/>
    <rect x="18" y="97" width="44" height="27" fill="none" stroke="${l}" stroke-width=".4"/>
    <rect x="30" y="115" width="20" height="9" fill="none" stroke="${l}" stroke-width=".4"/>
    <path d="M30 0 A10 10 0 0 0 50 0" fill="none" stroke="${l}" stroke-width=".4"/>${s}</svg>`;
}

// shots on a 2D pitch, home attacks right
export function shotMap(shots, c1, c2) {
  const inner = shots.map((s) => {
    const goal = s.outcome === "Goal";
    const col = s.side === "home" ? c1 : c2;
    return `<circle cx="${s.x}" cy="${s.y}" r="${1 + (s.xg || 0) * 5}" fill="${goal ? col : "none"}" stroke="${col}" stroke-width=".6" opacity=".9">
      <title>${s.minute}' ${esc(s.player)} — xG ${s.xg}${goal ? " — ГОЛ" : ""}</title></circle>`;
  }).join("");
  return pitchSvg(inner);
}

// ---------------------------------------------------------------- heatmap (canvas)
export function heatmap(canvas, grid, shots = []) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const W = canvas.clientWidth * dpr || 600, H = (W * 2) / 3;
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d");
  const sx = W / 120, sy = H / 80;
  g.fillStyle = css("--panel-solid");
  g.fillRect(0, 0, W, H);
  const max = Math.max(1, ...grid.flat());
  const accent = css("--accent"), accent2 = css("--accent-2");
  g.globalCompositeOperation = "lighter";
  grid.forEach((row, by) => row.forEach((n, bx) => {
    if (!n) return;
    const k = n / max;
    const x = (bx * 5 + 2.5) * sx, y = (by * 5 + 2.5) * sy, r = 11 * sx;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, hexA(k > 0.6 ? accent : accent2, 0.15 + k * 0.6));
    grd.addColorStop(1, hexA(accent2, 0));
    g.fillStyle = grd;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }));
  g.globalCompositeOperation = "source-over";
  g.strokeStyle = css("--line-strong");
  g.lineWidth = 1.5 * dpr;
  const R = (x, y, w, h) => g.strokeRect(x * sx, y * sy, w * sx, h * sy);
  R(0, 0, 120, 80); R(0, 18, 18, 44); R(102, 18, 18, 44); R(0, 30, 6, 20); R(114, 30, 6, 20);
  g.beginPath(); g.moveTo(60 * sx, 0); g.lineTo(60 * sx, H); g.stroke();
  g.beginPath(); g.arc(60 * sx, 40 * sy, 10 * sx, 0, 6.283); g.stroke();
  for (const s of shots) {
    g.beginPath();
    g.arc(s.x * sx, s.y * sy, (2 + (s.xg || 0) * 8) * dpr, 0, 6.283);
    if (s.outcome === "Goal") { g.fillStyle = css("--gold"); g.fill(); }
    g.strokeStyle = s.outcome === "Goal" ? "#fff" : css("--text");
    g.lineWidth = 1.5 * dpr;
    g.stroke();
  }
  g.fillStyle = css("--muted");
  g.font = `700 ${11 * dpr}px Manrope, sans-serif`;
  g.fillText("направление атаки →", 8 * dpr, H - 8 * dpr);
}

function hexA(hex, a) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
