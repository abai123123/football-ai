// Player page: 3D model on a pedestal, stats, radar, heatmap, matches, AI scouting report, notes
import { get } from "./api.js";
import { esc, teamRu, flag, posRu, stageRu, ratingColor, fmt, pname } from "./i18n.js";
import { loader, aiPanel, countUp } from "./ui.js";
import { radar, heatmap } from "./charts.js";
import { notesWidget } from "./notes.js";
import { currentTheme } from "./themes.js";

export async function playerPage(view, id) {
  view.innerHTML = loader("Загружаем игрока…");
  let d;
  try { d = await get(`/players/${id}`); } catch (e) { view.innerHTML = `<div class="empty panel">${esc(e.message)}</div>`; return; }
  const p = d.player;
  const c1 = p.color_primary, c2 = p.color_secondary;
  view.innerHTML = `
    <div class="player-layout">
      <div class="stage-wrap model-stage"><div id="host" style="position:absolute;inset:0"></div>
        <div class="stage-ui">
          <div class="panel model-controls" id="anim">
            <button class="btn sm primary" data-a="idle">🧍 Стойка</button>
            <button class="btn sm" data-a="run">🏃 Бег</button>
            <button class="btn sm" data-a="kick">🦶 Удар</button>
            <button class="btn sm" data-a="juggle">⚽ Жонглирование</button>
            <button class="btn sm" data-a="celebrate">🙌 Гол!</button>
            <button class="btn sm ghost" data-a="rotate">↻ Вращение</button>
          </div>
        </div>
      </div>
      <div class="grid">
        <div class="panel p-hero" style="background:linear-gradient(135deg, color-mix(in srgb, ${c1} 22%, transparent), transparent 60%)">
          <div class="bignum">${p.jersey ?? ""}</div>
          <div class="kicker">${flag(p.team)} ${esc(teamRu(p.team))} · ${esc(posRu(p.position_id))}</div>
          <h1>${esc(pname(p))}</h1>
          <div class="muted">${esc(p.name)}${p.country ? " · " + esc(p.country) : ""}</div>
          <div class="kpis">
            ${[["apps", "Матчи"], ["minutes", "Минуты"], ["goals", "Голы"], ["xg", "xG", 2], ["assists", "Голевые пасы"], ["key_passes", "Ключевые пасы"],
              ["dribbles", "Обводки"], [p.group === "GK" ? "saves" : "tackles", p.group === "GK" ? "Сейвы" : "Отборы"]]
              .map(([k, l, dec]) => `<div class="kpi"><b data-count="${p[k]}" data-dec="${dec || 0}">0</b><span>${l}</span></div>`).join("")}
          </div>
          <div class="row" style="margin-top:16px">
            <a class="btn" href="#/compare?a=${p.player_id}">⚖ Сравнить</a>
            <a class="btn ghost" href="#/players">← Все игроки</a>
          </div>
        </div>
        <div class="two-col">
          <div class="panel pad chart"><h3 class="h-display" style="font-size:16px">Профиль за 90 минут</h3>
            <p class="muted small" style="margin:4px 0 0">Процентиль среди ${d.peers} игроков той же линии (≥180 мин)</p>
            ${radar([{ color: c1 === "#f4f4f4" ? "var(--accent)" : c1, values: d.radar }])}</div>
          <div class="panel pad"><h3 class="h-display" style="font-size:16px;margin-bottom:10px">Тепловая карта и удары</h3>
            <canvas class="heat-canvas" id="heat"></canvas>
            <p class="muted small">Все касания за турнир. Кружки — удары (размер = xG, золотые — голы).</p></div>
        </div>
        <div class="panel pad"><h3 class="h-display" style="font-size:16px;margin-bottom:10px">Матчи турнира</h3>
          <div class="table-wrap"><table class="games-table"><thead><tr><th>Матч</th><th>Стадия</th><th>Мин</th><th>Голы</th><th>xG</th><th>Пасы</th><th>Ключ.</th><th>Отб+Пер</th><th>Оценка</th></tr></thead>
          <tbody>${d.games.map((g) => `<tr data-match="${g.match_id}">
            <td><b>${esc(teamRu(g.home))} ${g.home_score}:${g.away_score} ${esc(teamRu(g.away))}</b></td><td>${esc(stageRu(g.stage))}</td>
            <td>${g.minutes_played}</td><td>${g.goals ? "⚽".repeat(g.goals) : "—"}</td><td>${g.xg.toFixed(2)}</td>
            <td>${g.passes_completed}/${g.passes}</td><td>${g.key_passes}</td><td>${g.tackles + g.interceptions}</td>
            <td><span class="rating" style="background:${ratingColor(g.rating)}">${g.rating.toFixed(1)}</span></td></tr>`).join("")}</tbody></table></div></div>
        <div id="ai"></div>
        <div><h3 class="section-title" style="margin-top:10px">Заметки об игроке</h3><div id="notes"></div></div>
      </div>
    </div>`;
  view.querySelectorAll("[data-count]").forEach((el) => countUp(el, +el.dataset.count, { decimals: +el.dataset.dec }));
  const heat = view.querySelector("#heat");
  const drawHeat = () => heatmap(heat, d.heat, d.shots);
  requestAnimationFrame(drawHeat);
  addEventListener("themechange", drawHeat);
  view.querySelector("tbody").addEventListener("click", (e) => { const r = e.target.closest("[data-match]"); if (r) location.hash = `#/match/${r.dataset.match}`; });
  const ai = aiPanel(view.querySelector("#ai"), `/ai/player/${p.player_id}`, { title: "Скаутский отчёт", hint: "Роль, сильные и слабые стороны, совет тренеру" });
  notesWidget(view.querySelector("#notes"), { player_id: p.player_id });

  const model = await showcase(view.querySelector("#host"), p);
  view.querySelector("#anim").addEventListener("click", (e) => {
    const b = e.target.closest("[data-a]");
    if (!b) return;
    if (b.dataset.a === "rotate") { model.toggleRotate(); b.classList.toggle("primary"); return; }
    view.querySelectorAll("#anim [data-a]:not([data-a=rotate])").forEach((x) => x.classList.toggle("primary", x === b));
    model.setMode(b.dataset.a);
  });
  return () => { ai.abort(); model.dispose(); removeEventListener("themechange", drawHeat); };
}

// 3D player on a grass pedestal (also used on the compare page)
export async function showcase(host, p, { offsetX = 0, extra = [] } = {}) {
  const [{ Stage, THREE }, { makePlayer, makeBall, ballStyle }] = await Promise.all([import("./stage.js"), import("./figures.js")]);
  const stage = new Stage(host, { studio: true, camera: [1.6, 1.7, 4.2], target: [0, 1.0, 0], labels: false, autoRotate: false });
  const people = [p, ...extra].map((pl, i) => ({ pl, x: [p, ...extra].length > 1 ? (i ? 1.1 : -1.1) : offsetX }));
  let models = [], ball, mode = "idle", kickT = 0;

  function build() {
    models.forEach((m) => stage.content.remove(m.group));
    if (ball) stage.content.remove(ball);
    const theme = currentTheme();
    models = people.map(({ pl, x }) => {
      const m = makePlayer({ kit: pl.color_primary, kit2: pl.color_secondary, shorts: pl.color_secondary, socks: pl.color_primary,
        number: pl.jersey, name: (pl.nickname || pl.name).split(" ").slice(-1)[0], detail: "high",
        hat: theme === "newyear" ? "santa" : theme === "halloween" ? "witch" : null });
      m.group.position.x = x;
      m.group.rotation.y = people.length > 1 ? (x < 0 ? 0.35 : -0.35) : -0.5;
      stage.add(m.group);
      return m;
    });
    ball = makeBall(0.11, ballStyle(theme));
    stage.add(ball);
  }
  build();
  addEventListener("themechange", build);
  if (people.length > 1) stage.flyTo([0, 1.6, 5.6], [0, 1, 0], 0.01);

  stage.onUpdate((dt, t) => {
    for (const m of models) m.animate(mode, dt);
    const m0 = models[0];
    const fx = m0.group.position.x, rot = m0.group.rotation.y;
    const fwd = (d) => [fx + Math.sin(rot) * d, Math.cos(rot) * d];
    if (mode === "juggle") {
      const ph = (m0.anim.t * 1.7) % 1;
      const h = ph < 0.3 ? 0.35 : 0.35 + Math.sin(((ph - 0.3) / 0.7) * Math.PI) * 0.9;
      const [x, z] = fwd(0.3);
      ball.position.set(x, h, z);
      ball.rotation.x += dt * 6;
    } else if (mode === "kick") {
      const k = m0.anim.k % 2.2;
      if (k < 0.72) { const [x, z] = fwd(0.32); ball.position.set(x, 0.11, z); }
      else {
        const q = (k - 0.72) / 1.2;
        const [x, z] = fwd(0.32 + q * 9);
        ball.position.set(x, 0.11 + Math.sin(Math.min(1, q) * Math.PI) * 1.4 + q * 0.6, z);
        ball.rotation.x += dt * 25;
      }
    } else if (mode === "run") {
      const [x, z] = fwd(0.45);
      ball.position.set(x, 0.11 + Math.abs(Math.sin(t * 5)) * 0.05, z);
      ball.rotation.x += dt * 9;
      stage.content.position.z = 0;
    } else {
      const [x, z] = fwd(0.42);
      ball.position.set(x + 0.18, 0.11, z);
    }
  });

  return {
    setMode(m) { mode = m; models.forEach((x) => { x.anim.k = 0; }); },
    toggleRotate() { stage.controls.autoRotate = !stage.controls.autoRotate; },
    dispose() { removeEventListener("themechange", build); stage.dispose(); },
  };
}
