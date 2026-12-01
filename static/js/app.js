// PitchLab — single page app: router and pages
import { get, state } from "./api.js";
import { buildThemeMenu } from "./themes.js";
import { esc, teamRu, flag, stageRu, STAGES, dateRu, posShort, GROUPS, inkFor, fmt, pname, kitColors, SPOTS } from "./i18n.js";
import { loader, countUp, tilt, toast } from "./ui.js";
import { radar } from "./charts.js";
import { noteHtml, bindNoteActions } from "./notes.js";

const view = document.getElementById("view");
let cleanup = null;

// ------------------------------------------------------------------ shell
buildThemeMenu(document.getElementById("theme-btn"), document.getElementById("theme-menu"));
document.getElementById("burger").addEventListener("click", () => document.getElementById("nav").classList.toggle("open"));

async function health() {
  try {
    const h = await get("/health");
    document.getElementById("dot-db").className = "dot " + (h.database ? "on" : "off");
    document.getElementById("dot-ai").className = "dot " + (h.ai.online && h.ai.installed ? "on" : "off");
    document.getElementById("status").title = `База данных: ${h.database ? "работает" : "недоступна"}\nAI (${h.ai.model}): ${h.ai.online ? (h.ai.installed ? "готов" : "модель не скачана") : "Ollama не запущена"}`;
  } catch (e) {
    document.getElementById("dot-db").className = "dot off";
  }
}

async function loadCompetitions() {
  const sel = document.getElementById("competition");
  try {
    const comps = await get("/competitions");
    let saved = null;
    try { saved = localStorage.getItem("pitchlab-comp"); } catch (e) { /* ignore */ }
    sel.innerHTML = comps.map((c) => `<option value="${c.competition_id}:${c.season_id}">${esc(c.name === "FIFA World Cup" ? "ЧМ" : c.name === "UEFA Euro" ? "Евро" : c.name)} ${esc(c.season_name)} · ${c.matches} матчей</option>`).join("");
    if (saved && comps.some((c) => `${c.competition_id}:${c.season_id}` === saved)) sel.value = saved;
    const [c, s] = sel.value.split(":");
    state.competition = +c; state.season = +s;
  } catch (e) {
    toast(e.message, "err");
  }
  sel.addEventListener("change", () => {
    const [c, s] = sel.value.split(":");
    state.competition = +c; state.season = +s;
    try { localStorage.setItem("pitchlab-comp", sel.value); } catch (e) { /* ignore */ }
    route();
  });
}

// ------------------------------------------------------------------ router
async function route() {
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  const [path, query] = location.hash.slice(1).split("?");
  const parts = (path || "/").split("/").filter(Boolean);
  const params = new URLSearchParams(query || "");
  const page = parts[0] || "home";
  document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("active", a.dataset.route === (page === "match" ? "matches" : page === "player" ? "players" : page)));
  document.getElementById("nav").classList.remove("open");
  view.className = "view page-enter";
  void view.offsetWidth;
  scrollTo({ top: 0 });
  try {
    if (page === "home") cleanup = await home();
    else if (page === "matches") cleanup = await matchesPage(params);
    else if (page === "match") { const { matchPage } = await import("./match.js"); cleanup = await matchPage(view, +parts[1], parts[2], params); }
    else if (page === "players") cleanup = await playersPage();
    else if (page === "insights") cleanup = await insightsPage();
    else if (page === "player") { const { playerPage } = await import("./player.js"); cleanup = await playerPage(view, +parts[1]); }
    else if (page === "compare") cleanup = await comparePage(params);
    else if (page === "notes") cleanup = await notesPage();
    else view.innerHTML = `<div class="empty panel">Страница не найдена. <a href="#/">На главную</a></div>`;
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="empty panel"><h3>Не получилось загрузить</h3><p>${esc(e.message)}</p><button class="btn" onclick="location.reload()">Обновить</button></div>`;
  }
}
addEventListener("hashchange", route);

// ------------------------------------------------------------------ home
async function home() {
  view.innerHTML = loader("Загружаем турнир…");
  const s = await get("/summary");
  const f = s.featured;
  const t = s.totals;
  const leader = (list, key, unit, dec = 0) => {
    const max = Math.max(...list.map((p) => (key === "def" ? p.tackles + p.interceptions : p[key])), 1);
    return list.map((p, i) => {
      const v = key === "def" ? p.tackles + p.interceptions : p[key];
      return `<div class="leader" data-player="${p.player_id}">
        <span class="pos">${i + 1}</span>
        <span class="jersey" style="background:${p.color_primary};color:${inkFor(p.color_primary)}">${p.jersey ?? ""}</span>
        <span><div class="nm">${esc(pname(p))}</div><div class="sub">${flag(p.team)} ${esc(teamRu(p.team))}${key === "goals" ? ` · xG ${p.xg.toFixed(1)}` : ""}</div>
          <div class="bar"><i style="width:0" data-w="${(v / max) * 100}"></i></div></span>
        <span class="val">${fmt(v, dec)}<small class="muted" style="font-size:11px"> ${unit}</small></span></div>`;
    }).join("");
  };
  view.innerHTML = `
    <section class="hero">
      <div class="hero-canvas" id="hero3d"></div>
      <div class="hero-content">
        <div class="kicker">Реальные данные · ${esc(f ? f.competition : "")} ${esc(f ? f.season_name : "")}</div>
        <h1>Футбол в <span class="grad">3D</span><br>до каждого касания</h1>
        <p class="lead">${fmt(t.events)} событий из ${t.matches} матчей: тактика в 3D, повтор матча, разбор ошибок для каждого игрока и AI-аналитик, работающий прямо на вашем ноутбуке.</p>
        <div class="row">
          ${f ? `<a class="btn primary" href="#/match/${f.match_id}">🏆 Разобрать финал</a>` : ""}
          <a class="btn" href="#/matches">Все матчи →</a>
        </div>
      </div>
      ${f ? `<div class="panel hero-badge" onclick="location.hash='#/match/${f.match_id}'">
        <span style="font-size:30px">${flag(f.home)}</span><div><div class="kicker">${esc(stageRu(f.stage))}</div>
        <div class="score">${f.home_score} : ${f.away_score}</div></div><span style="font-size:30px">${flag(f.away)}</span></div>` : ""}
    </section>
    <div class="stats-strip">
      ${[[t.matches, "матчей"], [t.goals, "голов"], [t.shots, "ударов"], [t.xg, "суммарный xG", 1], [t.passes, "передач"], [t.players, "игроков"]]
        .map(([v, l, d]) => `<div class="panel stat-tile"><b data-count="${v}" data-dec="${d || 0}">0</b><span>${l}</span></div>`).join("")}
    </div>
    <h2 class="section-title"><span class="tag">Лидеры</span>Звёзды турнира</h2>
    <div class="boards">
      <div class="panel pad board"><h3>⚽ Бомбардиры</h3>${leader(s.top_scorers, "goals", "")}</div>
      <div class="panel pad board"><h3>🎯 Ожидаемые голы (xG)</h3>${leader(s.top_xg, "xg", "xG", 2)}</div>
      <div class="panel pad board"><h3>🪄 Ключевые передачи</h3>${leader(s.top_creators, "key_passes", "")}</div>
      <div class="panel pad board"><h3>🛡 Отборы + перехваты</h3>${leader(s.top_defenders, "def", "")}</div>
    </div>
    <h2 class="section-title"><span class="tag">Матчи</span>Самые яркие игры</h2>
    <div class="matches-grid" id="wild">${s.wild.map(matchCard).join("")}</div>
    <h2 class="section-title"><span class="tag">Как это работает</span>От данных до 3D</h2>
    <div class="how">
      ${[["📥", "Открытые данные", "StatsBomb Open Data: каждое касание с координатами, xG и расстановкой в момент удара."],
         ["🐘", "PostgreSQL", "Импорт в нормализованную базу: 12 таблиц, внешние ключи, представление со статистикой."],
         ["🧮", "Анализ", "Python считает средние позиции, сети передач и находит ошибки в эпизодах."],
         ["🧊", "3D (Three.js)", "Стадион, игроки, повтор матча и «как надо было» прямо в браузере."],
         ["🤖", "Ollama", "Локальная модель пишет разборы матчей, игроков и эпизодов на русском."]]
        .map(([i, b, d]) => `<div class="panel step"><span class="ico">${i}</span><b>${b}</b><span class="muted small">${d}</span></div>`).join("")}
    </div>`;
  view.querySelectorAll("[data-count]").forEach((el) => countUp(el, +el.dataset.count, { decimals: +el.dataset.dec }));
  requestAnimationFrame(() => view.querySelectorAll("[data-w]").forEach((i) => { i.style.width = i.dataset.w + "%"; }));
  view.addEventListener("click", (e) => { const p = e.target.closest("[data-player]"); if (p) location.hash = `#/player/${p.dataset.player}`; });
  bindMatchCards(view.querySelector("#wild"));
  return f ? await heroScene(view.querySelector("#hero3d"), f) : null;
}

async function heroScene(host, f) {
  const [{ Stage, W }, { makePlayer, makeBall, ballStyle, ring }, { currentTheme }, data] = await Promise.all([
    import("./stage.js"), import("./figures.js"), import("./themes.js"), get(`/matches/${f.match_id}`)]);
  if (!host.isConnected) return null;
  const stage = new Stage(host, { camera: [-55, 34, 62], target: [8, 0, 0], autoRotate: true, labels: false });
  stage.controls.enableZoom = false;
  stage.controls.autoRotateSpeed = 0.35;
  const [c1, c2] = kitColors({ c1: f.home_color, c2: f.home_color2 }, { c1: f.away_color, c2: f.away_color2 });
  const figs = [];
  for (const [side, col] of [["home", c1], ["away", c2]]) {
    const form = data.formations[side][0];
    if (!form) continue;
    for (const p of form.players) {
      const [x, y] = SPOTS[p.position_id] || [30, 40];
      const m = makePlayer({ kit: p.position_id === 1 ? "#f5e663" : col, kit2: "#fff", number: p.jersey, detail: "low" });
      m.group.scale.setScalar(1.7);
      m.group.position.copy(side === "home" ? W(x * 0.8, y) : W(120 - x * 0.8, 80 - y));
      m.group.rotation.y = side === "home" ? Math.PI / 2 : -Math.PI / 2;
      const r = ring(col, 1.2); r.scale.setScalar(1 / 1.7); m.group.add(r);
      stage.add(m.group);
      figs.push(m);
    }
  }
  let ball = makeBall(0.4, ballStyle(currentTheme()));
  stage.add(ball);
  const onTheme = () => { stage.content.remove(ball); ball = makeBall(0.4, ballStyle(currentTheme())); stage.add(ball); };
  addEventListener("themechange", onTheme);
  stage.onUpdate((dt, t) => {
    figs.forEach((m) => m.animate("idle", dt));
    ball.position.set(Math.sin(t * 0.7) * 3, 0.6 + Math.abs(Math.sin(t * 3)) * 2.2, Math.cos(t * 0.9) * 2);
    ball.rotation.x += dt * 3;
  });
  return () => { removeEventListener("themechange", onTheme); stage.dispose(); };
}

// ------------------------------------------------------------------ matches
function matchCard(m, i = 0) {
  const [c1, c2] = kitColors({ c1: m.home_color, c2: m.home_color2 }, { c1: m.away_color, c2: m.away_color2 });
  const tot = m.home_xg + m.away_xg || 1;
  return `<div class="panel mcard" data-match="${m.match_id}" style="--c1:${c1};--c2:${c2};animation-delay:${Math.min(i, 20) * 0.03}s">
    <div class="meta"><span>${esc(stageRu(m.stage))}</span><span>${dateRu(m.match_date)}</span></div>
    <div class="teams">
      <div class="team"><span class="flag">${flag(m.home)}</span>${esc(teamRu(m.home))}</div>
      <div class="score">${m.home_score}:${m.away_score}</div>
      <div class="team"><span class="flag">${flag(m.away)}</span>${esc(teamRu(m.away))}</div>
    </div>
    <div class="xgrow"><span>xG ${m.home_xg.toFixed(2)}</span><span>${esc(m.stadium || "")}</span><span>${m.away_xg.toFixed(2)}</span></div>
    <div class="xgbar"><i style="width:${(m.home_xg / tot) * 100}%;background:${c1}"></i><i style="width:${(m.away_xg / tot) * 100}%;background:${c2}"></i></div>
  </div>`;
}

function bindMatchCards(root) {
  root.addEventListener("click", (e) => { const c = e.target.closest("[data-match]"); if (c) location.hash = `#/match/${c.dataset.match}`; });
  tilt(root, ".mcard");
}

async function matchesPage(params = new URLSearchParams()) {
  view.innerHTML = loader("Загружаем матчи…");
  const [matches, teams] = await Promise.all([get("/matches"), get("/teams")]);
  const stages = Object.keys(STAGES).filter((s) => matches.some((m) => m.stage === s));
  const f = { stage: "", team: params.get("team") || "", q: "" };
  view.innerHTML = `
    <div class="page-head"><div><div class="kicker">${matches.length} матчей</div><h1>Матчи</h1></div></div>
    <div class="toolbar">
      <input class="input" id="q" placeholder="🔍 Поиск по команде или стадиону…">
      <select class="select" id="team"><option value="">Все команды</option>${teams.map((t) => `<option value="${esc(t.name)}">${flag(t.name)} ${esc(teamRu(t.name))}</option>`).join("")}</select>
    </div>
    <div class="chips" id="stages"><button class="chip active" data-s="">Все стадии</button>${stages.map((s) => `<button class="chip" data-s="${s}">${stageRu(s)}</button>`).join("")}</div>
    <div id="list"></div>`;
  const list = view.querySelector("#list");
  const render = () => {
    const q = f.q.toLowerCase();
    const rows = matches.filter((m) => (!f.stage || m.stage === f.stage) && (!f.team || m.home === f.team || m.away === f.team)
      && (!q || [m.home, m.away, teamRu(m.home), teamRu(m.away), m.stadium].join(" ").toLowerCase().includes(q)));
    if (!rows.length) { list.innerHTML = `<div class="empty">Ничего не найдено</div>`; return; }
    list.innerHTML = [...stages].reverse().map((s) => {
      const ms = rows.filter((m) => m.stage === s);
      return ms.length ? `<div class="stage-title">${stageRu(s)}</div><div class="matches-grid">${ms.map(matchCard).join("")}</div>` : "";
    }).join("");
  };
  view.querySelector("#q").addEventListener("input", (e) => { f.q = e.target.value; render(); });
  view.querySelector("#team").addEventListener("change", (e) => { f.team = e.target.value; render(); });
  view.querySelector("#stages").addEventListener("click", (e) => {
    const b = e.target.closest("[data-s]");
    if (!b) return;
    f.stage = b.dataset.s;
    view.querySelectorAll("#stages .chip").forEach((c) => c.classList.toggle("active", c === b));
    render();
  });
  bindMatchCards(list);
  view.querySelector("#team").value = f.team;
  render();
  return null;
}

// ------------------------------------------------------------------ players
const SORTS = [["goals", "Голы"], ["xg", "xG"], ["assists", "Голевые"], ["key_passes", "Ключевые пасы"], ["passes_completed", "Точные пасы"],
  ["dribbles", "Обводки"], ["tackles", "Отборы"], ["interceptions", "Перехваты"], ["pressures", "Прессинг"], ["saves", "Сейвы"], ["minutes", "Минуты"]];

async function playersPage() {
  view.innerHTML = loader("Загружаем игроков…");
  const teams = await get("/teams");
  const f = { q: "", team: "", group: "", sort: "goals" };
  view.innerHTML = `
    <div class="page-head"><div><div class="kicker">Статистика из событий матчей</div><h1>Игроки</h1></div></div>
    <div class="toolbar">
      <input class="input" id="q" placeholder="🔍 Имя игрока…">
      <select class="select" id="team"><option value="">Все сборные</option>${teams.map((t) => `<option value="${t.team_id}">${flag(t.name)} ${esc(teamRu(t.name))}</option>`).join("")}</select>
      <select class="select" id="sort">${SORTS.map(([k, v]) => `<option value="${k}">Сортировка: ${v}</option>`).join("")}</select>
    </div>
    <div class="chips" id="groups" style="margin-bottom:18px"><button class="chip active" data-g="">Все</button>${Object.entries(GROUPS).map(([k, v]) => `<button class="chip" data-g="${k}">${v}</button>`).join("")}</div>
    <div class="players-grid" id="grid"></div>`;
  const grid = view.querySelector("#grid");
  let timer;
  const load = async () => {
    grid.innerHTML = Array.from({ length: 8 }, () => `<div class="skeleton" style="height:170px"></div>`).join("");
    const rows = await get("/players", { q: f.q, team: f.team, group: f.group, sort: f.sort, limit: 120 });
    const key = SORTS.find(([k]) => k === f.sort);
    grid.innerHTML = rows.length ? rows.map((p, i) => `
      <div class="panel pcard" data-player="${p.player_id}" style="--c1:${p.color_primary};--c2:${p.color_secondary};animation-delay:${Math.min(i, 24) * 0.025}s">
        <div class="stripe"></div><div class="num">${p.jersey ?? ""}</div>
        <div class="top"><span class="jersey" style="background:${p.color_primary};color:${inkFor(p.color_primary)}">${p.jersey ?? ""}</span>
          <div><h3>${esc(pname(p))}</h3><div class="muted small">${flag(p.team)} ${esc(teamRu(p.team))} · ${posShort(p.position_id)}</div></div></div>
        <div class="pstats">
          <div><b>${fmt(p[f.sort], f.sort === "xg" ? 2 : 0)}</b><span>${key[1]}</span></div>
          <div><b>${p.apps}</b><span>матчей</span></div>
          <div><b>${fmt(p.minutes)}</b><span>минут</span></div>
        </div></div>`).join("") : `<div class="empty">Никого не нашли</div>`;
  };
  view.querySelector("#q").addEventListener("input", (e) => { f.q = e.target.value; clearTimeout(timer); timer = setTimeout(load, 250); });
  view.querySelector("#team").addEventListener("change", (e) => { f.team = e.target.value; load(); });
  view.querySelector("#sort").addEventListener("change", (e) => { f.sort = e.target.value; load(); });
  view.querySelector("#groups").addEventListener("click", (e) => {
    const b = e.target.closest("[data-g]");
    if (!b) return;
    f.group = b.dataset.g;
    view.querySelectorAll("#groups .chip").forEach((c) => c.classList.toggle("active", c === b));
    load();
  });
  grid.addEventListener("click", (e) => { const c = e.target.closest("[data-player]"); if (c) location.hash = `#/player/${c.dataset.player}`; });
  load();
  return null;
}

// ------------------------------------------------------------------ insights: expected vs real
async function insightsPage() {
  view.innerHTML = loader("Считаем xG всего турнира…");
  const d = await get("/insights");
  const T = d.teams;
  // scatter: xG (x) vs goals (y)
  const W = 640, H = 420, P = 44;
  const max = Math.ceil(Math.max(...T.map((t) => Math.max(t.xg, t.goals)))) + 1;
  const X = (v) => P + (v / max) * (W - P * 2), Y = (v) => H - P - (v / max) * (H - P * 2);
  let sc = `<svg viewBox="0 0 ${W} ${H}">`;
  for (let v = 0; v <= max; v += 2) sc += `<line x1="${P}" x2="${W - P}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${P - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text><text x="${X(v)}" y="${H - P + 18}" text-anchor="middle">${v}</text>`;
  sc += `<line x1="${X(0)}" y1="${Y(0)}" x2="${X(max)}" y2="${Y(max)}" stroke="var(--accent)" stroke-dasharray="6 6" opacity=".7"/>
    <text x="${X(max) - 6}" y="${Y(max) + 16}" text-anchor="end" style="fill:var(--accent)">голы = xG</text>
    <text x="${W / 2}" y="${H - 6}" text-anchor="middle">xG — сколько «должны» были забить</text>
    <text x="14" y="${H / 2}" text-anchor="middle" transform="rotate(-90 14 ${H / 2})">Забили голов</text>`;
  for (const t of T) {
    sc += `<g class="dot" data-team="${esc(t.name)}"><circle cx="${X(t.xg)}" cy="${Y(t.goals)}" r="10" fill="${t.color}" stroke="#fff" stroke-width="1.5" opacity=".9">
      <title>${esc(teamRu(t.name))}: голы ${t.goals}, xG ${t.xg} (${t.finishing > 0 ? "+" : ""}${t.finishing})</title></circle>
      <text x="${X(t.xg)}" y="${Y(t.goals) + 4}" text-anchor="middle" style="font-size:11px">${flag(t.name)}</text></g>`;
  }
  sc += "</svg>";
  const diffList = (rows, sign) => {
    const m = Math.max(...rows.map((r) => Math.abs(r.diff)), 0.1);
    return rows.map((r) => `<div class="diff-row" data-player="${r.player_id}">
      <span><b>${esc(pname(r))}</b> <span class="muted small">${flag(r.team)} · ${r.goals} гол. при xG ${r.xg.toFixed(2)}</span></span>
      <div class="diff-bar"><i style="left:0;width:${(Math.abs(r.diff) / m) * 100}%;background:${sign > 0 ? "var(--good)" : "var(--bad)"}"></i></div>
      <span class="${sign > 0 ? "pos-v" : "neg-v"}">${r.diff > 0 ? "+" : ""}${r.diff.toFixed(2)}</span></div>`).join("");
  };
  const fair = [...T].sort((a, b) => b.xpoints - b.points - (a.xpoints - a.points));
  const lanesOf = (t) => ["left", "center", "right"].map((k) => (t.scenarios.channels[k]?.xg || 0));
  view.innerHTML = `
    <div class="page-head"><div><div class="kicker">Ожидаемое против реального</div><h1>Аналитика турнира</h1></div></div>
    <div class="two-col">
      <div class="panel pad scatter"><h3 class="h-display" style="font-size:16px">Голы против xG по командам</h3>
        <p class="muted small">Выше линии — команда забила больше, чем «заслуживала» по моментам (хорошая реализация или удача). Ниже — транжирила моменты.</p>${sc}</div>
      <div class="grid">
        <div class="panel pad"><h3 class="h-display" style="font-size:16px;margin-bottom:8px">🎯 Перебили свой xG</h3>${diffList(d.clinical, 1)}</div>
        <div class="panel pad"><h3 class="h-display" style="font-size:16px;margin-bottom:8px">🙈 Транжирили моменты</h3>${diffList(d.wasteful, -1)}</div>
      </div>
    </div>
    <h2 class="section-title"><span class="tag">Справедливость</span>Очки реальные и «по xG»</h2>
    <div class="panel pad table-wrap"><table class="fair-table">
      <thead><tr><th>Команда</th><th>Матчи</th><th>Голы</th><th>xG</th><th>Пропущено</th><th>xG соперников</th><th>Очки</th><th>Очки по xG</th><th>Разница</th><th>Атаки: лев · центр · прав (xG)</th></tr></thead>
      <tbody>${fair.map((t) => { const dlt = t.points - t.xpoints; const l = lanesOf(t);
        return `<tr data-team="${esc(t.name)}"><td><b>${flag(t.name)} ${esc(teamRu(t.name))}</b></td><td>${t.matches}</td><td>${t.goals}</td><td>${t.xg.toFixed(1)}</td>
        <td>${t.conceded}</td><td>${t.xga.toFixed(1)}</td><td><b>${t.points}</b></td><td>${t.xpoints.toFixed(1)}</td>
        <td class="${dlt >= 0 ? "pos-v" : "neg-v"}">${dlt > 0 ? "+" : ""}${dlt.toFixed(1)}</td><td>${l.map((v) => v.toFixed(1)).join(" · ")}</td></tr>`; }).join("")}</tbody></table>
      <p class="muted small">«Очки по xG» — сумма ожидаемых очков: в каждом матче 3 × P(победы) + 1 × P(ничьей), где вероятности посчитаны по xG всех ударов. Плюс — команда набрала больше, чем заслуживала по моментам.</p></div>`;
  view.addEventListener("click", (e) => {
    const p = e.target.closest("[data-player]");
    if (p) location.hash = `#/player/${p.dataset.player}`;
    const t = e.target.closest("[data-team]");
    if (t) location.hash = `#/matches?team=${encodeURIComponent(t.dataset.team)}`;
  });
  return null;
}

// ------------------------------------------------------------------ Cmd/Ctrl + K search
let searchIndex = null;
// Cyrillic query -> Latin, so «месси» finds «Messi»
const TR = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n",
  о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya" };
const translit = (q) => [...q].map((c) => TR[c] ?? c).join("");
async function openPalette() {
  if (document.querySelector(".palette-bg")) return;
  const bg = document.createElement("div");
  bg.className = "palette-bg";
  bg.innerHTML = `<div class="palette" role="dialog" aria-label="Поиск"><input placeholder="Матч, игрок или гол… например «Месси», «Франция», «финал»" autofocus>
    <div class="results"></div><div class="foot"><span><kbd>↑↓</kbd> выбор</span><span><kbd>Enter</kbd> открыть</span><span><kbd>Esc</kbd> закрыть</span></div></div>`;
  document.body.appendChild(bg);
  const inp = bg.querySelector("input"), res = bg.querySelector(".results");
  inp.focus();
  if (!searchIndex) { res.innerHTML = loader("Загружаем индекс…"); searchIndex = await get("/search-index"); }
  let items = [], sel = 0;
  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const render = () => {
    const q = norm(inp.value.trim());
    const tq = translit(q);
    const hit = (...xs) => !q || xs.some((x) => { const n = norm(x); return n.includes(q) || (tq !== q && n.includes(tq)); });
    const ms = searchIndex.matches.filter((m) => hit(m.home, m.away, teamRu(m.home), teamRu(m.away), stageRu(m.stage), m.stage)).slice(0, q ? 6 : 4)
      .map((m) => ({ ic: "⚽", t: `${flag(m.home)} ${teamRu(m.home)} ${m.home_score}:${m.away_score} ${teamRu(m.away)} ${flag(m.away)}`, s: `${stageRu(m.stage)} · ${dateRu(m.match_date)}`, href: `#/match/${m.match_id}`, g: "Матчи" }));
    const ps = searchIndex.players.filter((p) => q && hit(p.name, p.nickname, p.team, teamRu(p.team))).sort((a, b) => b.goals - a.goals).slice(0, 6)
      .map((p) => ({ ic: "👤", t: pname(p), s: `${flag(p.team)} ${teamRu(p.team)} · ${posShort(p.position_id)} · голов: ${p.goals}`, href: `#/player/${p.player_id}`, g: "Игроки" }));
    const gs = searchIndex.goals.filter((g) => q && hit(g.player, g.home, g.away, teamRu(g.home), teamRu(g.away))).slice(0, 6)
      .map((g) => ({ ic: "🥅", t: `Гол ${g.player}, ${g.minute}'`, s: `${teamRu(g.home)} — ${teamRu(g.away)} · открыть эпизод в 3D`, href: `#/match/${g.match_id}/episodes?ep=${g.id}`, g: "Голы (эпизоды)" }));
    const pages = [["Аналитика турнира", "#/insights", "📈"], ["Сравнение игроков", "#/compare", "⚖"], ["Заметки", "#/notes", "📝"]]
      .filter(([t]) => hit(t)).map(([t, href, ic]) => ({ ic, t, s: "Раздел сайта", href, g: "Разделы" }));
    items = [...ms, ...ps, ...gs, ...pages];
    sel = 0;
    let g0 = "";
    res.innerHTML = items.length ? items.map((it, i) => (it.g !== g0 ? `<div class="grp">${(g0 = it.g)}</div>` : "") +
      `<div class="it ${i === 0 ? "sel" : ""}" data-i="${i}"><span class="ic">${it.ic}</span><div><div>${esc(it.t)}</div><div class="sub">${esc(it.s)}</div></div></div>`).join("")
      : `<div class="empty">Ничего не найдено</div>`;
  };
  const close = () => bg.remove();
  const go = (i) => { if (items[i]) { location.hash = items[i].href; close(); } };
  const mark = () => res.querySelectorAll(".it").forEach((el) => { el.classList.toggle("sel", +el.dataset.i === sel); if (+el.dataset.i === sel) el.scrollIntoView({ block: "nearest" }); });
  inp.addEventListener("input", render);
  inp.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { sel = Math.min(items.length - 1, sel + 1); mark(); e.preventDefault(); }
    if (e.key === "ArrowUp") { sel = Math.max(0, sel - 1); mark(); e.preventDefault(); }
    if (e.key === "Enter") go(sel);
    if (e.key === "Escape") close();
  });
  res.addEventListener("click", (e) => { const it = e.target.closest(".it"); if (it) go(+it.dataset.i); });
  bg.addEventListener("click", (e) => { if (e.target === bg) close(); });
  render();
}
addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(); }
  if (e.key === "/" && !e.target.closest("input,textarea,select")) { e.preventDefault(); openPalette(); }
});
document.getElementById("search-btn").addEventListener("click", openPalette);

// ------------------------------------------------------------------ compare (head to head)
const H2H = [["goals", "Голы"], ["xg", "xG", 2], ["shots", "Удары"], ["assists", "Голевые передачи"], ["key_passes", "Ключевые передачи"],
  ["passes_completed", "Точные передачи"], ["pass_acc", "Точность передач, %"], ["dribbles", "Обводки"], ["tackles", "Отборы"],
  ["interceptions", "Перехваты"], ["pressures", "Прессинг"], ["ball_losses", "Потери", 0, true], ["rating", "Оценка", 1]];

async function comparePage(params) {
  view.innerHTML = loader("Загружаем игроков…");
  const all = await get("/players", { sort: "minutes", limit: 1000 });
  const opts = all.map((p) => `<option value="${esc(pname(p))} — ${esc(teamRu(p.team))}"></option>`).join("");
  const byLabel = new Map(all.map((p) => [`${pname(p)} — ${teamRu(p.team)}`, p.player_id]));
  const label = (id) => { const p = all.find((x) => x.player_id === +id); return p ? `${pname(p)} — ${teamRu(p.team)}` : ""; };
  const ids = { a: +params.get("a") || (all.find((p) => p.name.includes("Messi")) || all[0]).player_id,
                b: +params.get("b") || (all.find((p) => p.name.includes("Mbapp")) || all[1]).player_id };
  view.innerHTML = `
    <div class="page-head"><div><div class="kicker">Лицом к лицу</div><h1>Сравнение игроков</h1></div></div>
    <datalist id="pl">${opts}</datalist>
    <div class="panel pad cmp-pick">
      <input class="input" list="pl" id="pa" value="${esc(label(ids.a))}" placeholder="Первый игрок">
      <span class="vs">VS</span>
      <input class="input" list="pl" id="pb" value="${esc(label(ids.b))}" placeholder="Второй игрок">
    </div>
    <div id="cmp-body" style="margin-top:18px"></div>`;
  let model;
  const body = view.querySelector("#cmp-body");
  async function render() {
    model?.dispose();
    body.innerHTML = loader("Сравниваем…");
    const [A, B] = await Promise.all([get(`/players/${ids.a}`), get(`/players/${ids.b}`)]);
    const ca = A.player.color_primary, cb = B.player.color_primary === ca ? B.player.color_secondary : B.player.color_primary;
    const common = A.games.filter((g) => B.games.some((h) => h.match_id === g.match_id));
    body.innerHTML = `
      <div class="two-col">
        <div class="stage-wrap cmp-stage"><div id="host" style="position:absolute;inset:0"></div>
          <div class="stage-ui"><div class="panel model-controls" id="anim">
            <button class="btn sm primary" data-a="idle">🧍</button><button class="btn sm" data-a="run">🏃</button>
            <button class="btn sm" data-a="kick">🦶</button><button class="btn sm" data-a="juggle">⚽</button><button class="btn sm" data-a="celebrate">🙌</button></div></div></div>
        <div class="panel pad chart">${radar([{ color: ca, values: A.radar }, { color: cb, values: B.radar }], { size: 380 })}
          <div class="row" style="justify-content:center"><span><b style="color:${ca}">●</b> ${esc(pname(A.player))}</span><span><b style="color:${cb}">●</b> ${esc(pname(B.player))}</span></div></div>
      </div>
      <div class="panel pad" style="margin-top:18px">
        <div class="row" style="margin-bottom:14px"><h3 class="h-display" style="font-size:17px">Ключевые метрики</h3><span class="spacer"></span>
          <select class="select" id="scope"><option value="t90">Турнир · за 90 минут</option><option value="t">Турнир · всего</option>
            ${common.map((g) => `<option value="m${g.match_id}">Очная встреча: ${esc(teamRu(g.home))} ${g.home_score}:${g.away_score} ${esc(teamRu(g.away))}</option>`).join("")}</select></div>
        <div class="row small" style="margin-bottom:8px"><b style="color:${ca}">${esc(pname(A.player))}</b><span class="spacer"></span><b style="color:${cb}">${esc(pname(B.player))}</b></div>
        <div class="h2h" id="h2h"></div>
        ${common.length ? `<p class="muted small" style="margin-top:10px">Игроки встречались в матче — выберите «Очная встреча», чтобы сравнить их прямо в той игре.</p>` : ""}
      </div>`;
    const pick = (P, G, scope) => {
      if (scope.startsWith("m")) {
        const g = G.find((x) => x.match_id === +scope.slice(1)) || {};
        return { ...g, pressures: null, dribbles: null, pass_acc: g.passes ? (100 * g.passes_completed) / g.passes : 0, minutes: g.minutes_played };
      }
      const k = scope === "t90" && P.minutes ? 90 / P.minutes : 1;
      const o = { pass_acc: P.passes ? (100 * P.passes_completed) / P.passes : 0, rating: G.length ? G.reduce((s, g) => s + g.rating, 0) / G.length : 0 };
      for (const [key] of H2H) if (!(key in o)) o[key] = (P[key] ?? 0) * k;
      return o;
    };
    const draw = () => {
      const scope = body.querySelector("#scope").value;
      const a = pick(A.player, A.games, scope), b = pick(B.player, B.games, scope);
      const dec = (d, v) => (v == null ? "—" : fmt(v, d ?? (scope === "t90" ? 2 : 0)));
      body.querySelector("#h2h").innerHTML = H2H.filter(([k]) => a[k] != null && b[k] != null).map(([k, l, d, lowBetter]) => {
        const va = +a[k] || 0, vb = +b[k] || 0, m = Math.max(va, vb, 0.001);
        const win = va === vb ? "" : (va > vb) !== !!lowBetter ? "win-a" : "win-b";
        const dd = ["pass_acc"].includes(k) ? 0 : d;
        return `<div class="h2h-row ${win}"><span class="v">${dec(dd, va)}</span>
          <div class="bar l"><i style="width:0;background:${ca}" data-w="${(va / m) * 100}"></i></div>
          <span class="lbl2">${l}</span>
          <div class="bar"><i style="width:0;background:${cb}" data-w="${(vb / m) * 100}"></i></div>
          <span class="v r">${dec(dd, vb)}</span></div>`;
      }).join("");
      requestAnimationFrame(() => body.querySelectorAll("#h2h [data-w]").forEach((i) => { i.style.width = i.dataset.w + "%"; }));
    };
    body.querySelector("#scope").addEventListener("change", draw);
    draw();
    const { showcase } = await import("./player.js");
    if (!body.isConnected) return;
    model = await showcase(body.querySelector("#host"), { ...A.player }, { extra: [{ ...B.player }] });
    body.querySelector("#anim").addEventListener("click", (e) => {
      const b = e.target.closest("[data-a]");
      if (!b) return;
      body.querySelectorAll("#anim [data-a]").forEach((x) => x.classList.toggle("primary", x === b));
      model.setMode(b.dataset.a);
    });
  }
  const pickInput = (k) => (e) => {
    const id = byLabel.get(e.target.value);
    if (!id) return;
    ids[k] = id;
    history.replaceState(null, "", `#/compare?a=${ids.a}&b=${ids.b}`);
    render();
  };
  view.querySelector("#pa").addEventListener("change", pickInput("a"));
  view.querySelector("#pb").addEventListener("change", pickInput("b"));
  await render();
  return () => model?.dispose();
}

// ------------------------------------------------------------------ notes
async function notesPage() {
  view.innerHTML = `
    <div class="page-head"><div><div class="kicker">Создание · чтение · изменение · удаление</div><h1>Заметки аналитика</h1></div></div>
    <p class="muted">Заметки к матчам, игрокам и эпизодам. Добавлять их удобнее со страницы матча или игрока; здесь — все сразу.</p>
    <div class="chips" id="tags" style="margin:14px 0"><button class="chip active" data-t="">Все</button>
      <button class="chip" data-t="idea">💡 Идеи</button><button class="chip" data-t="mistake">❌ Ошибки</button><button class="chip" data-t="tactic">🧠 Тактика</button><button class="chip" data-t="star">⭐ Звёзды</button></div>
    <div id="all" class="notes-list">${loader()}</div>`;
  const box = view.querySelector("#all");
  let rows = [], tag = "";
  const render = () => {
    const list = rows.filter((n) => !tag || n.tag === tag);
    box.innerHTML = list.length ? list.map(noteHtml).join("") : `<div class="empty panel">Заметок пока нет. Откройте <a href="#/matches" style="color:var(--accent)">матч</a> → вкладка «Заметки».</div>`;
  };
  const load = async () => { rows = await get("/notes"); render(); };
  await load();
  view.querySelector("#tags").addEventListener("click", (e) => {
    const b = e.target.closest("[data-t]");
    if (!b) return;
    view.querySelectorAll("#tags .chip").forEach((c) => c.classList.toggle("active", c === b));
    tag = b.dataset.t;
    render();
  });
  bindNoteActions(box, load);
  return null;
}

// ------------------------------------------------------------------ start
(async () => {
  await loadCompetitions();
  health();
  setInterval(health, 15000);
  route();
})();
