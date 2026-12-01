// Match page: scoreboard + tabs (3D tactics, episodes, stats, lineups, AI, notes)
import { get, stream } from "./api.js";
import { esc, teamRu, flag, stageRu, dateRu, posShort, ratingColor, inkFor, kitColors, KIND, ERR, outRu, fmt, markdown, actionRu } from "./i18n.js";
import { loader, aiPanel } from "./ui.js";
import { compareBars, animateBars, xgRace, shotMap, formationSvg } from "./charts.js";
import { notesWidget } from "./notes.js";

const TABS = [
  ["tactics", "🧊 3D-тактика"], ["episodes", "🎬 Эпизоды и ошибки"], ["stats", "📊 Статистика"],
  ["lineups", "👕 Составы"], ["ai", "✨ AI-разбор"], ["ask", "💬 Спросить"], ["notes", "📝 Заметки"],
];

export async function matchPage(view, id, sub, params = new URLSearchParams()) {
  view.innerHTML = loader("Загружаем матч из базы…");
  let data;
  try { data = await get(`/matches/${id}`); } catch (e) { view.innerHTML = `<div class="empty panel">${esc(e.message)}</div>`; return; }
  const m = data.match;
  const [c1, c2] = kitColors({ c1: m.home_color, c2: m.home_color2 }, { c1: m.away_color, c2: m.away_color2 });
  const form = (side) => data.formations[side][0]?.formation || "—";
  view.innerHTML = `
    <div class="panel scoreboard" style="--c1:${c1};--c2:${c2}">
      <div class="sb-team"><span class="flag">${flag(m.home)}</span><div><h2>${esc(teamRu(m.home))}</h2><div class="sub">${form("home")} · ${esc(m.home_manager || "")}</div></div></div>
      <div class="sb-score"><div class="kicker">${esc(stageRu(m.stage))}</div><div class="big">${m.home_score} : ${m.away_score}</div>
        <div class="xg">xG ${m.home_xg.toFixed(2)} — ${m.away_xg.toFixed(2)}</div></div>
      <div class="sb-team away"><span class="flag">${flag(m.away)}</span><div><h2>${esc(teamRu(m.away))}</h2><div class="sub">${form("away")} · ${esc(m.away_manager || "")}</div></div></div>
      <div class="sb-meta"><span>📅 ${dateRu(m.match_date)}${m.kick_off ? " · " + m.kick_off.slice(0, 5) : ""}</span><span>🏟 ${esc(m.stadium || "")}</span><span>🧑‍⚖️ ${esc(m.referee || "")}</span><span>🏆 ${esc(m.competition)} ${esc(m.season_name)}</span></div>
    </div>
    <div class="tabs" id="tabs">${TABS.map(([k, v]) => `<button class="tab" data-tab="${k}">${v}</button>`).join("")}</div>
    <div id="tab-body"></div>`;
  const body = view.querySelector("#tab-body");
  let cleanup = null;
  const openPlayer = (pid) => { location.hash = `#/player/${pid}`; };

  async function show(tab) {
    if (cleanup) { cleanup(); cleanup = null; }
    view.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    if (tab !== sub) history.replaceState(null, "", `#/match/${id}/${tab}`);
    sub = null;
    body.innerHTML = "";
    body.className = "page-enter";
    if (tab === "tactics") cleanup = await tacticsTab(body, data, openPlayer);
    if (tab === "episodes") cleanup = await episodesTab(body, data, c1, c2, params.get("ep"));
    if (tab === "stats") statsTab(body, data, c1, c2);
    if (tab === "lineups") lineupsTab(body, data, c1, c2, openPlayer);
    if (tab === "ai") { const p = aiPanel(body, `/ai/match/${id}`, { title: "Тактический разбор матча", hint: "Итог, тактика команд, переломные моменты, ошибки" }); cleanup = p.abort; }
    if (tab === "ask") cleanup = await askTab(body, data);
    if (tab === "notes") notesWidget(body, { match_id: id });
  }
  view.querySelector("#tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) show(b.dataset.tab); });
  show(TABS.some(([k]) => k === sub) ? sub : "tactics");
  return () => cleanup && cleanup();
}

async function tacticsTab(body, data, openPlayer) {
  body.innerHTML = `<div class="stage-wrap tall"><div id="host" style="position:absolute;inset:0"></div><div class="stage-ui" id="ui"></div>
    <div id="ld" style="position:absolute;inset:0;display:grid;place-items:center">${loader("Строим 3D-стадион…")}</div></div>`;
  const id = data.match.match_id;
  const [tactics, replay, { TacticsView }] = await Promise.all([get(`/matches/${id}/tactics`), get(`/matches/${id}/replay`), import("./tactics3d.js")]);
  if (!body.isConnected) return null;
  body.querySelector("#ld").remove();
  let v;
  try {
    v = new TacticsView(body.querySelector("#host"), body.querySelector("#ui"), { ...data, tactics, replay }, { onPlayer: openPlayer });
  } catch (e) {
    body.innerHTML = `<div class="empty panel">3D не запустился: ${esc(e.message)}. Проверьте, что браузер поддерживает WebGL.</div>`;
    return null;
  }
  return () => v.dispose();
}

async function episodesTab(body, data, c1, c2, wantId) {
  const m = data.match;
  body.innerHTML = loader("Ищем голы, моменты и ошибки…");
  const eps = await get(`/matches/${m.match_id}/episodes`);
  if (!body.isConnected) return null;
  if (!eps.length) { body.innerHTML = `<div class="empty panel">В этом матче нет ключевых эпизодов.</div>`; return null; }
  body.innerHTML = `
    <div class="ep-layout">
      <div class="panel ep-list" id="list">${eps.map((e, i) => `
        <div class="ep-item" data-i="${i}">
          <div class="min">${e.minute}'</div>
          <div><div class="t"><span class="kind ${e.kind}">${KIND[e.kind]}</span>${esc(e.player || "")}</div>
          <div class="s"><span style="color:${e.side === "home" ? c1 : c2}">●</span> ${esc(teamRu(m[e.side]))}${e.xg != null ? ` · xG ${e.xg.toFixed(2)}` : ""}${e.outcome ? " · " + outRu(e.outcome) : ""}
          ${e.error ? `<br>⚠ ${esc(e.error.player)}: ${ERR[e.error.type] || "ошибка"}` : ""}</div></div>
        </div>`).join("")}</div>
      <div class="stage-wrap tall"><div id="host" style="position:absolute;inset:0"></div><div class="stage-ui" id="ui"></div></div>
      <div class="panel advice" id="adv"></div>
    </div>`;
  const { EpisodeView } = await import("./episode3d.js");
  if (!body.isConnected) return null;
  const adv = body.querySelector("#adv");
  const v = new EpisodeView(body.querySelector("#host"), body.querySelector("#ui"), {
    onSelect: (pid) => {
      adv.querySelectorAll(".adv").forEach((a) => a.classList.toggle("hl", a.dataset.pid == pid));
      adv.querySelector(`.adv[data-pid="${pid}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    },
  });
  let aiCtl;
  async function open(i) {
    body.querySelectorAll(".ep-item").forEach((x) => x.classList.toggle("active", +x.dataset.i === i));
    const e = eps[i];
    adv.innerHTML = loader("Разбираем эпизод…");
    let ep;
    try { ep = await get(`/episodes/${e.id}`); } catch (er) { adv.innerHTML = esc(er.message); return; }
    if (e.kind === "own_goal" || ep.type !== "Shot") {
      adv.innerHTML = `<h3 class="h-display" style="font-size:18px">Автогол</h3><p class="muted">Для автоголов в открытых данных нет расстановки игроков в момент удара.</p>`;
      return;
    }
    v.load(ep);
    const f = ep.facts;
    const group = (team, color, name) => {
      const list = ep.advice.filter((a) => a.team === team).sort((a, b) => ({ bad: 0, warn: 1, good: 2 }[a.status] - { bad: 0, warn: 1, good: 2 }[b.status]));
      return `<div class="adv-team"><i style="background:${color}"></i>${esc(teamRu(name))}</div>` + list.map((a) =>
        `<div class="adv ${a.status}" data-pid="${a.player_id}"><b>${a.jersey ? a.jersey + " · " : ""}${esc(a.name)}</b>${esc(a.text)}</div>`).join("");
    };
    adv.innerHTML = `
      <div class="kicker">${ep.shot.minute}' · ${KIND[e.kind]}</div>
      <h3 class="h-display" style="font-size:19px;margin:6px 0 12px">${esc(ep.shot.player)} — ${outRu(ep.shot.outcome)}</h3>
      <div class="adv-team">Как развивалась атака</div>
      <ol class="timeline">${ep.chain.filter((c) => c.type !== "Shot").map((c) => `<li style="--dot:${c.team === "att" ? ep.attack_color : ep.defend_color}">
        <span class="tm">${c.minute}:${String(c.second).padStart(2, "0")}</span><b>${esc(c.player || "")}</b> ${esc(actionRu(c))}${c.team === "def" ? " <span style=\"color:var(--bad)\">(соперник)</span>" : ""}</li>`).join("")}
        <li class="shot"><span class="tm">${ep.shot.minute}:${String(ep.shot.second).padStart(2, "0")}</span><b>${esc(ep.shot.player)}</b> удар · xG ${(ep.shot.xg ?? 0).toFixed(2)} · <b>${outRu(ep.shot.outcome)}</b></li></ol>
      <div class="facts">
        <div class="fact"><b>${(f.shot_xg ?? 0).toFixed(2)}</b><span>xG удара</span></div>
        <div class="fact"><b>${f.distance_m != null ? fmt(f.distance_m, 1) + " м" : "11 м"}</b><span>до ворот</span></div>
        <div class="fact"><b>${f.closest_defender_m != null ? fmt(f.closest_defender_m, 1) + " м" : "—"}</b><span>до ближайшего защитника</span></div>
        <div class="fact"><b>${f.blockers ?? 0}</b><span>перекрывали удар</span></div>
      </div>
      ${f.better_pass_to ? `<div class="adv warn"><b>💡 Лучший вариант</b>Пас на ${esc(f.better_pass_to)} (xG ≈ ${f.better_pass_xg})</div>` : ""}
      ${f.note ? `<div class="adv ${f.note.startsWith("Пенальти") ? "warn" : "bad"}"><b>${f.note.startsWith("Пенальти") ? "ℹ Пенальти" : "⚠ Оборона"}</b>${esc(f.note)}</div>` : ""}
      ${group("att", ep.attack_color, ep.attack_team)}
      ${group("def", ep.defend_color, ep.defend_team)}
      <div id="ep-ai" style="margin-top:14px"></div>`;
    adv.querySelectorAll(".adv[data-pid]").forEach((el) => el.addEventListener("click", () => v.highlight(+el.dataset.pid)));
    aiCtl?.abort();
    aiCtl = aiPanel(adv.querySelector("#ep-ai"), `/ai/episode/${e.id}`, { title: "Разбор тренера (AI)", hint: "Что каждый должен был сделать" });
  }
  body.querySelector("#list").addEventListener("click", (ev) => { const it = ev.target.closest(".ep-item"); if (it) open(+it.dataset.i); });
  const want = wantId ? eps.findIndex((e) => e.id === wantId) : -1;
  const first = want >= 0 ? want : eps.findIndex((e) => e.kind === "goal");
  open(first >= 0 ? first : 0);
  if (want >= 0) setTimeout(() => body.querySelector(".ep-item.active")?.scrollIntoView({ block: "center" }), 100);
  return () => { aiCtl?.abort(); v.dispose(); };
}

function statsTab(body, data, c1, c2) {
  const m = data.match, h = data.stats.home || {}, a = data.stats.away || {};
  const rows = [
    ["Владение, %", h.possession, a.possession], ["Удары", h.shots, a.shots], ["В створ", h.on_target, a.on_target],
    ["xG (ожидаемые голы)", h.xg, a.xg, (v) => (v ?? 0).toFixed(2)], ["Пасы", h.passes, a.passes],
    ["Точность пасов, %", h.pass_accuracy, a.pass_accuracy], ["Прессинг", h.pressures, a.pressures],
    ["Отборы", h.tackles, a.tackles], ["Перехваты", h.interceptions, a.interceptions], ["Обводки", h.dribbles, a.dribbles],
    ["Потери мяча", h.losses, a.losses], ["Угловые", h.corners, a.corners], ["Фолы", h.fouls, a.fouls],
  ];
  body.innerHTML = `
    ${probBlock(data, c1, c2)}
    <div class="two-col" style="margin-top:18px">
      <div class="panel pad"><div class="row" style="margin-bottom:16px"><b>${flag(m.home)} ${esc(teamRu(m.home))}</b><span class="spacer"></span><b>${esc(teamRu(m.away))} ${flag(m.away)}</b></div>
        ${compareBars(rows, c1, c2)}
        <h3 class="h-display" style="font-size:15px;margin:22px 0 10px">Откуда шли атаки (xG по каналам)</h3>
        ${lanes(data, c1, c2)}</div>
      <div class="grid">
        <div class="panel pad chart"><h3 class="h-display" style="font-size:16px;margin-bottom:10px">Гонка xG</h3>${xgRace(data.shots, m, c1, c2)}
          <p class="muted small">Ступеньки — накопленный xG (вероятность гола по качеству моментов). Большие точки — голы.</p></div>
        <div class="panel pad chart"><h3 class="h-display" style="font-size:16px;margin-bottom:10px">Карта ударов</h3>${shotMap(data.shots, c1, c2)}
          <p class="muted small">${esc(teamRu(m.home))} атакует вправо. Размер — xG, заливка — гол.</p></div>
      </div>
    </div>`;
  animateBars(body);
}

function probBlock(data, c1, c2) {
  const m = data.match, p = data.probabilities;
  const bar = (o) => `<div class="prob-bar">
      <div style="flex-grow:${o.home};background:${c1};color:${inkFor(c1)}">${o.home}%</div>
      <div class="draw" style="flex-grow:${o.draw}">${o.draw}%</div>
      <div style="flex-grow:${o.away};background:${c2};color:${inkFor(c2)}">${o.away}%</div></div>`;
  const best = Object.entries(p.post).sort((a, b) => b[1] - a[1])[0][0];
  const name = { home: `победа: ${teamRu(m.home)}`, away: `победа: ${teamRu(m.away)}`, draw: "ничья" };
  const diffH = m.home_score - m.home_xg, diffA = m.away_score - m.away_xg;
  const fin = (d, t) => d > 0.6 ? `${t}: забито на ${d.toFixed(1)} больше ожидаемого` : d < -0.6 ? `${t}: недобор ${(-d).toFixed(1)} гола от xG` : `${t}: реализация на уровне xG`;
  return `<div class="panel pad prob">
    <div class="row"><h3 class="h-display" style="font-size:17px">Ожидаемое vs реальное</h3><span class="spacer"></span>
      <span class="muted small">Каждый удар — отдельный шанс с вероятностью xG; считаем все комбинации</span></div>
    <div class="prob-head"><span>${flag(m.home)} ${esc(teamRu(m.home))}</span><span>Заслуженный результат по моментам</span><span>${esc(teamRu(m.away))} ${flag(m.away)}</span></div>
    ${bar(p.post)}
    <div class="prob-head"><span></span><span>Прогноз до матча по прошлым играм (${p.history.home} и ${p.history.away} матчей)</span><span></span></div>
    ${bar(p.pre)}
    <div class="verdict">Счёт <b>${m.home_score}:${m.away_score}</b>, xG <b>${m.home_xg.toFixed(2)} — ${m.away_xg.toFixed(2)}</b>.
      ${best === p.actual ? "Результат <b>заслуженный</b>." : `По моментам вероятнее был другой исход (<b>${esc(name[best])}</b>, ${p.post[best]}%).`}
      ${esc(fin(diffH, teamRu(m.home)))}; ${esc(fin(diffA, teamRu(m.away)))}.</div>
  </div>`;
}

const LANES = { left: "Левый фланг", center: "Центр", right: "Правый фланг" };
const KINDS = { positional: "Позиционные", counter: "Контратаки", set_piece: "Стандарты", penalty: "Пенальти" };
function lanes(data, c1, c2) {
  const m = data.match;
  return ["home", "away"].map((side) => {
    const s = data.scenarios[side], col = side === "home" ? c1 : c2;
    const max = Math.max(0.01, ...Object.values(s.channels).map((c) => c.xg));
    return `<div style="margin-bottom:12px"><div class="small" style="font-weight:800;margin-bottom:6px"><span style="color:${col}">●</span> ${esc(teamRu(m[side]))} · ${s.shots} ударов · xG ${s.xg}</div>
      <div class="lanes">${["left", "center", "right"].map((k) => { const c = s.channels[k] || { xg: 0, shots: 0, goals: 0 };
        return `<div class="lane" style="background:color-mix(in srgb, ${col} ${Math.round((c.xg / max) * 45)}%, transparent)"><b>${c.xg.toFixed(2)}</b>${LANES[k]}<br><span class="muted">${c.shots} ударов${c.goals ? " · " + "⚽".repeat(c.goals) : ""}</span></div>`; }).join("")}</div>
      <div class="chips" style="margin-top:6px">${Object.entries(s.kinds).map(([k, c]) => `<span class="chip">${KINDS[k]}: xG ${c.xg.toFixed(2)}</span>`).join("")}</div></div>`;
  }).join("");
}

// ---------------------------------------------------------------- chat with the match data
async function askTab(body, data) {
  const m = data.match;
  const quick = await get("/quick");
  body.innerHTML = `<div class="panel pad chat">
    <div class="ai-head" style="margin:0"><div class="ai-orb" id="orb"></div>
      <div><h3 class="h-display" style="font-size:20px">Спросить про матч</h3>
      <div class="muted small">Готовые вопросы считаются прямо из PostgreSQL (мгновенно, без AI). Свои вопросы — через локальную модель Ollama.</div></div></div>
    <div class="chips" id="quick">${Object.entries(quick).map(([k, q]) => `<button class="chip" data-q="${k}">${esc(q)}</button>`).join("")}</div>
    <div class="chat-log" id="log"><div class="msg bot">Привет! Спросите что угодно про матч ${esc(teamRu(m.home))} — ${esc(teamRu(m.away))}: кто лучше всех прессинговал, чьи ошибки привели к голам, почему результат такой.</div></div>
    <form class="chat-form" id="f"><input class="input" id="q" maxlength="300" placeholder="Например: кто из защитников чаще всех ошибался?" autocomplete="off">
      <button class="btn primary">Спросить</button></form>
  </div>`;
  const log = body.querySelector("#log"), orb = body.querySelector("#orb");
  let ctrl;
  const add = (cls, html) => { const d = document.createElement("div"); d.className = "msg " + cls; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; };
  body.querySelector("#quick").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-q]");
    if (!b) return;
    add("user", esc(b.textContent));
    const r = await get(`/matches/${m.match_id}/quick/${b.dataset.q}`);
    add("bot", markdown(r.answer.split("\n\n").slice(1).join("\n\n")) + `<div class="src">⚡ ПОСЧИТАНО ИЗ БАЗЫ ДАННЫХ</div>`);
  });
  body.querySelector("#f").addEventListener("submit", async (e) => {
    e.preventDefault();
    const inp = body.querySelector("#q"), q = inp.value.trim();
    if (q.length < 3) return;
    inp.value = "";
    add("user", esc(q));
    const out = add("bot", `<span class="muted cursor">Модель читает данные матча</span>`);
    orb.classList.add("busy");
    ctrl?.abort();
    ctrl = new AbortController();
    try {
      const res = await fetch(`/api/ai/ask/${m.match_id}`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }), signal: ctrl.signal });
      if (!res.ok) throw new Error((await res.json()).error);
      const reader = res.body.getReader(), dec = new TextDecoder();
      let text = "";
      for (;;) { const { value, done } = await reader.read(); if (done) break; text += dec.decode(value, { stream: true }); out.innerHTML = markdown(text); log.scrollTop = log.scrollHeight; }
      out.innerHTML += `<div class="src">🤖 ОТВЕТ ЛОКАЛЬНОЙ МОДЕЛИ ПО ДАННЫМ МАТЧА</div>`;
    } catch (er) { if (er.name !== "AbortError") out.innerHTML = `<span style="color:var(--bad)">${esc(er.message)}</span>`; }
    orb.classList.remove("busy");
  });
  return () => ctrl?.abort();
}

function lineupsTab(body, data, c1, c2, openPlayer) {
  const m = data.match;
  const col = (side, color) => {
    const list = data.lineups[side];
    const f = data.formations[side][0];
    const row = (p) => `<div class="lu-row" data-player="${p.player_id}">
        <div class="jersey" style="background:${color};color:${inkFor(color)}">${p.jersey_number ?? ""}</div>
        <div><div class="nm">${esc(p.nickname || p.name)}</div><div class="ps">${posShort(p.position_id)} · ${p.minutes_played}′${p.passes ? ` · пасы ${p.passes_completed}/${p.passes}` : ""}</div></div>
        <div class="icons">${"⚽".repeat(p.goals)}${"🅰".repeat(p.assists)}${"🟨".repeat(p.yellow_cards)}${"🟥".repeat(p.red_cards)}</div>
        <div class="rating" style="background:${ratingColor(p.rating)}">${p.rating.toFixed(1)}</div></div>`;
    return `<div class="panel pad">
      <div class="row"><span class="flag" style="font-size:30px">${flag(m[side])}</span><h3 class="h-display" style="font-size:18px">${esc(teamRu(m[side]))}</h3><span class="spacer"></span><span class="chip active">${f ? f.formation : ""}</span></div>
      <div style="max-width:320px;margin:14px auto">${f ? formationSvg(f.players, color, inkFor(color)) : ""}</div>
      ${list.filter((p) => p.is_starter).map(row).join("")}
      <div class="bench-title">Вышли на замену</div>${list.filter((p) => !p.is_starter).map(row).join("") || `<div class="muted small" style="padding:8px">—</div>`}
      </div>`;
  };
  body.innerHTML = `<div class="two-col">${col("home", c1)}${col("away", c2)}</div>
    <p class="muted small" style="margin-top:10px">Оценка — простая формула по событиям: голы, xG, ключевые пасы, отборы, точность пасов, потери и карточки.</p>`;
  body.addEventListener("click", (e) => { const r = e.target.closest("[data-player]"); if (r) openPlayer(r.dataset.player); });
}
