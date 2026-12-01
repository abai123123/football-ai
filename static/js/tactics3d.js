// Match tactics in 3D: formation, average positions, pass network, shots, heatmap and a replay
// reconstructed from the event data (positions between events are estimated).
import { Stage, THREE, W } from "./stage.js";
import { makePlayer, makeBall, ballStyle, label, ring, glow, arc, gkColor, groundArrow } from "./figures.js";
import { SPOTS, short, evRu, evIcon, outRu, esc, teamRu, kitColors } from "./i18n.js";
import { currentTheme } from "./themes.js";

const FIG_SCALE = 1.55;
const BALL_R = 0.3; // real ball 0.12 yd × player scale, slightly enlarged to stay visible
const CAMS = {
  broadcast: [[0, 50, 80], [0, 0, 4]],
  top: [[0, 128, 0.1], [0, 0, 0]],
  left: [[-98, 26, 0], [5, 0, 0]],
  right: [[98, 26, 0], [-5, 0, 0]],
  corner: [[-78, 58, 66], [0, 0, 0]],
};
const BASE_MIN = { 1: 0, 2: 45, 3: 90, 4: 105 };

export class TacticsView {
  constructor(host, ui, data, { onPlayer } = {}) {
    this.data = data;
    this.ui = ui;
    this.onPlayer = onPlayer;
    const m = data.match;
    [this.c1, this.c2] = kitColors({ c1: m.home_color, c2: m.home_color2 }, { c1: m.away_color, c2: m.away_color2 });
    this.gk = [gkColor(this.c1, this.c2), gkColor(this.c2, this.c1) === gkColor(this.c1, this.c2) ? "#111827" : gkColor(this.c2, this.c1)];
    this.stage = new Stage(host, { camera: CAMS.broadcast[0], target: CAMS.broadcast[1] });
    this.layers = { mode: "avg", network: false, shots: false, heat: false, pressure: false, risk: false, scen: false, team: "both", labels: true };
    this.groups = { net: new THREE.Group(), shots: new THREE.Group(), heat: new THREE.Group(), pressure: new THREE.Group(),
                    risk: new THREE.Group(), scen: new THREE.Group(), figs: new THREE.Group() };
    this.cinema = true;
    Object.values(this.groups).forEach((g) => this.stage.add(g));
    this.buildRoster();
    this.buildFigures();
    this.buildNetwork();
    this.buildShots();
    this.buildHeat();
    this.buildZones();
    this.buildScenarios();
    this.ball = makeBall(BALL_R, ballStyle(currentTheme()));
    this.ball.visible = false;
    this.stage.add(this.ball);
    this.ballGlow = glow("#ffffff", 1.6);
    this.ball.add(this.ballGlow);
    this.renderUI();
    this.applyLayers();
    this.stage.onUpdate((dt) => this.update(dt));
    this.onTheme = () => {
      this.stage.content.remove(this.ball);
      const vis = this.ball.visible, p = this.ball.position.clone();
      this.ball = makeBall(BALL_R, ballStyle(currentTheme()));
      this.ball.visible = vis; this.ball.position.copy(p);
      this.ball.add(this.ballGlow);
      this.stage.add(this.ball);
    };
    addEventListener("themechange", this.onTheme);

    const canvas = this.stage.renderer.domElement;
    canvas.addEventListener("pointermove", (e) => this.hover(e));
    canvas.addEventListener("click", (e) => {
      const f = this.stage.pick(e, this.groups.figs.children);
      if (f && this.onPlayer) this.onPlayer(f.userData.pid);
    });
  }

  // ------------------------------------------------------------ data
  buildRoster() {
    const m = this.data.match;
    this.roster = new Map();
    for (const side of ["home", "away"]) {
      for (const p of this.data.lineups[side]) {
        this.roster.set(p.player_id, { ...p, side, starter: p.is_starter });
      }
    }
    // starting formation spots
    for (const side of ["home", "away"]) {
      const f = this.data.formations[side][0];
      if (!f) continue;
      for (const p of f.players) {
        const r = this.roster.get(p.player_id);
        if (r) r.spotId = p.position_id;
      }
    }
    this.avg = new Map(this.data.tactics.average.map((a) => [a.player_id, a]));
    this.subs = [];
    if (this.data.replay) {
      const R = this.data.replay;
      this.periodOff = {};
      let off = 0;
      for (const p of R.periods) { this.periodOff[p.period] = off; off += p.length + 2; }
      this.total = off;
      this.ev = R.events.map((e) => ({
        period: e[0], t: e[1], dur: e[2], type: e[3], subtype: e[4], outcome: e[5], side: e[6] ? "away" : "home",
        pid: e[7], rid: e[8], x: e[9], y: e[10], ex: e[11], ey: e[12], ez: e[13], xg: e[14], height: e[15],
        minute: e[16], second: e[17], T: this.periodOff[e[0]] + e[1],
      })).sort((a, b) => a.T - b.T);
      for (const e of this.ev) if (e.type === "Substitution") this.subs.push(e);
    }
  }

  spotOf(r) {
    const [x, y] = SPOTS[r.spotId || r.position_id] || [30, 40];
    return r.side === "home" ? [x * 0.8, y] : [120 - x * 0.8, 80 - y];
  }

  avgOf(r) {
    const a = this.avg.get(r.player_id);
    return a ? [a.x, a.y] : this.spotOf(r);
  }

  buildFigures() {
    this.figs = new Map();
    for (const r of this.roster.values()) {
      const gk = r.position_id === 1;
      const kit = gk ? this.gk[r.side === "home" ? 0 : 1] : r.side === "home" ? this.c1 : this.c2;
      const p = makePlayer({ kit, kit2: "#ffffff", shorts: r.side === "home" ? "#f2f4f8" : "#1d2333", number: r.jersey_number, detail: "low" });
      const g = p.group;
      g.scale.setScalar(FIG_SCALE);
      g.userData = { pick: true, pid: r.player_id };
      const rg = ring(r.side === "home" ? this.c1 : this.c2, 1.2);
      rg.scale.setScalar(1 / FIG_SCALE);
      g.add(rg);
      const lb = label(r.jersey_number ?? "", "num");
      lb.position.set(0, 2.2, 0);
      g.add(lb);
      const [x, y] = this.avgOf(r);
      g.position.copy(W(x, y));
      g.rotation.y = r.side === "home" ? Math.PI / 2 : -Math.PI / 2;
      g.visible = r.starter;
      this.groups.figs.add(g);
      this.figs.set(r.player_id, { r, p, g, lb, pos: g.position.clone(), target: g.position.clone(), vel: 0 });
    }
  }

  buildNetwork() {
    const g = this.groups.net;
    const max = Math.max(1, ...this.data.tactics.network.map((n) => n.n));
    for (const n of this.data.tactics.network) {
      const a = this.figs.get(n.a), b = this.figs.get(n.b);
      if (!a || !b || !a.r.starter || !b.r.starter) continue;
      const pa = W(...this.avgOf(a.r)), pb = W(...this.avgOf(b.r));
      const col = n.side === "home" ? this.c1 : this.c2;
      const t = arc(pa, pb, { color: col, radius: 0.08 + (n.n / max) * 0.42, opacity: 0.25 + (n.n / max) * 0.65, height: 1.5 + (n.n / max) * 5 });
      t.userData.side = n.side;
      g.add(t);
    }
  }

  buildShots() {
    const g = this.groups.shots;
    for (const s of this.data.shots) {
      const col = s.side === "home" ? this.c1 : this.c2;
      const goal = s.outcome === "Goal";
      const p = W(s.x, s.y);
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.45 + (s.xg || 0) * 2.2, 20, 14),
        new THREE.MeshStandardMaterial({ color: goal ? "#ffd166" : col, emissive: goal ? "#ffb000" : col, emissiveIntensity: goal ? 0.8 : 0.25, transparent: true, opacity: 0.9 }));
      m.position.copy(p).setY(0.6);
      m.userData.side = s.side;
      g.add(m);
      if (s.end_x != null) {
        const end = W(s.end_x, s.end_y).setY(s.end_z ?? 0.4);
        const t = arc(p.clone().setY(0.5), end, { color: goal ? "#ffd166" : col, radius: goal ? 0.14 : 0.06, opacity: goal ? 0.95 : 0.4, height: (s.end_z ?? 0.5) + p.distanceTo(end) * 0.06 });
        t.userData.side = s.side;
        g.add(t);
      }
      if (goal) {
        const gl = glow("#ffd166", 7);
        gl.position.copy(m.position);
        gl.userData.side = s.side;
        g.add(gl);
        const lb = label(`⚽ ${s.minute}' ${short(s.player)}`, "big");
        lb.position.copy(m.position).setY(3.2);
        lb.userData.side = s.side;
        g.add(lb);
      }
    }
  }

  buildHeat() {
    for (const side of ["home", "away"]) {
      const grid = this.data.tactics.heat[side];
      const c = document.createElement("canvas");
      c.width = 960; c.height = 640;
      const g = c.getContext("2d");
      const max = Math.max(1, ...grid.flat());
      const col = new THREE.Color(side === "home" ? this.c1 : this.c2);
      const rgb = `${(col.r * 255) | 0},${(col.g * 255) | 0},${(col.b * 255) | 0}`;
      grid.forEach((row, by) => row.forEach((n, bx) => {
        if (!n) return;
        const k = n / max, x = (bx * 5 + 2.5) * 8, y = (by * 5 + 2.5) * 8, r = 90;
        const grd = g.createRadialGradient(x, y, 0, x, y, r);
        grd.addColorStop(0, `rgba(${rgb},${0.08 + k * 0.5})`);
        grd.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = grd;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }));
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(120, 80), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.06;
      mesh.userData.side = side;
      this.groups.heat.add(mesh);
    }
  }

  heatPlane(grid, color, cellPx, alpha = 0.55) {
    const c = document.createElement("canvas");
    c.width = 960; c.height = 640;
    const g = c.getContext("2d");
    const max = Math.max(1, ...grid.flat());
    const col = new THREE.Color(color);
    const rgb = `${(col.r * 255) | 0},${(col.g * 255) | 0},${(col.b * 255) | 0}`;
    const cell = 960 / grid[0].length;
    grid.forEach((row, by) => row.forEach((n, bx) => {
      if (!n) return;
      const k = n / max, x = (bx + 0.5) * cell, y = (by + 0.5) * cell, r = cell * 2.2;
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, `rgba(${rgb},${0.08 + k * alpha})`);
      grd.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = grd;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }));
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(120, 80), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.07;
    return mesh;
  }

  // pressing density (where the team pressed) and risk zones (ball losses before an opponent shot)
  buildZones() {
    const z = this.data.tactics.zones;
    if (!z) return;
    for (const side of ["home", "away"]) {
      const top = z.risk[side].flat().filter(Boolean).sort((a, b) => b - a)[2] || 1;
      const pl = this.heatPlane(z.pressure[side], side === "home" ? "#b28dff" : "#ff4fd8", 40, 0.7);
      pl.userData.side = side;
      this.groups.pressure.add(pl);
      z.risk[side].forEach((row, by) => row.forEach((n, bx) => {
        if (!n) return;
        const h = 2 + n * 4;
        const col = new THREE.Mesh(new THREE.BoxGeometry(8.4, h, 8.4), new THREE.MeshStandardMaterial({
          color: "#ff3355", emissive: "#ff2244", emissiveIntensity: 0.55, transparent: true, opacity: 0.55, depthWrite: false }));
        col.position.copy(W(bx * 10 + 5, by * 10 + 5)).setY(h / 2);
        col.userData = { side, h, pulse: Math.random() * 6 };
        this.groups.risk.add(col);
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(col.geometry), new THREE.LineBasicMaterial({ color: "#ff8899" }));
        col.add(edge);
        if (n >= Math.max(2, top)) {  // label only the most dangerous zones
          const lb = label(`⚠ ${n} потери · xG ${z.risk_xg[side][by][bx].toFixed(2)}`, "bad");
          lb.position.set(0, h / 2 + 1.4, 0);
          col.add(lb);
        }
      }));
    }
  }

  // attack channels: left / centre / right flow arrows sized by xG
  buildScenarios() {
    const sc = this.data.tactics.scenarios;
    if (!sc) return;
    const names = { left: "Левый фланг", center: "Центр", right: "Правый фланг" };
    for (const side of ["home", "away"]) {
      const s = sc[side];
      const total = Math.max(0.01, ...Object.values(s.channels).map((c) => c.xg));
      for (const [ch, laneY] of [["left", 12], ["center", 40], ["right", 68]]) {
        const c = s.channels[ch];
        if (!c) continue;
        const off = side === "home" ? 2.5 : -2.5;
        let y = laneY + off;
        let from = [52, y], to = [106, y];
        if (side === "away") { y = 80 - laneY + off; from = [68, y]; to = [14, y]; }
        const col = side === "home" ? this.c1 : this.c2;
        const a = groundArrow(W(...from), W(...to), col);
        a.children[0].scale.x = 2 + (c.xg / total) * 9;
        a.position.y = 0.12;
        a.userData.side = side;
        const lb = label(`${names[ch]} · xG ${c.xg.toFixed(2)}${c.goals ? " " + "⚽".repeat(c.goals) : ""}`, "");
        lb.position.copy(W((from[0] + to[0]) / 2, y)).setY(2.5);
        lb.userData.side = side;
        this.groups.scen.add(a, lb);
      }
    }
  }

  // ------------------------------------------------------------ UI
  renderUI() {
    const m = this.data.match;
    this.ui.innerHTML = `
      <div class="panel layer-panel ${innerWidth < 900 ? "collapsed" : ""}" id="lp">
        <button class="btn sm lp-head" id="lp-toggle">☰ Слои и повтор</button>
        <h4>Расстановка</h4>
        <div class="seg" data-k="mode" style="margin-bottom:10px">
          <button data-v="avg" class="active">Реальная</button><button data-v="shape">Схема</button>
        </div>
        <h4>Слои</h4>
        <label class="toggle"><input type="checkbox" data-k="network"><span class="sw"></span>Сеть передач</label>
        <label class="toggle"><input type="checkbox" data-k="shots"><span class="sw"></span>Удары и xG</label>
        <label class="toggle"><input type="checkbox" data-k="heat"><span class="sw"></span>Тепловая карта</label>
        <label class="toggle"><input type="checkbox" data-k="pressure"><span class="sw"></span>Зоны прессинга</label>
        <label class="toggle"><input type="checkbox" data-k="risk"><span class="sw"></span>Зоны риска (потери)</label>
        <label class="toggle"><input type="checkbox" data-k="scen"><span class="sw"></span>Каналы атак</label>
        <label class="toggle"><input type="checkbox" data-k="labels" checked><span class="sw"></span>Номера</label>
        <h4 style="margin-top:12px">Команда</h4>
        <div class="seg" data-k="team">
          <button data-v="both" class="active">Обе</button><button data-v="home">${esc(teamRu(m.home).slice(0, 10))}</button><button data-v="away">${esc(teamRu(m.away).slice(0, 10))}</button>
        </div>
        <button class="btn primary sm" id="rp-toggle" style="margin-top:14px;width:100%">▶ Повтор матча</button>
        <p class="muted small" style="margin:10px 0 0">«Реальная» — средние позиции игроков по всем их действиям в матче. Наведите на игрока, клик — профиль.</p>
      </div>
      <div class="cam-panel">
        <button class="btn sm" data-cam="broadcast">📺 Трансляция</button>
        <button class="btn sm" data-cam="top">🗺 Сверху</button>
        <button class="btn sm" data-cam="corner">🎥 С угла</button>
        <button class="btn sm" data-cam="left">🥅 Слева</button>
        <button class="btn sm" data-cam="right">🥅 Справа</button>
      </div>
      <div class="panel stage-legend"><span><i style="background:${this.c1}"></i>${esc(teamRu(m.home))}</span><span><i style="background:${this.c2}"></i>${esc(teamRu(m.away))}</span></div>
      <div class="ticker" id="ticker" hidden></div>
      <div class="panel replay-bar" id="rp-bar" hidden>
        <button class="icon-btn" id="rp-play">⏸</button>
        <div class="clock" id="rp-clock">0:00</div>
        <input type="range" id="rp-seek" min="0" max="${Math.round(this.total || 1)}" value="0" step="1">
        <div class="replay-score" id="rp-score"></div>
        <div class="seg speed-seg" id="rp-speed" title="Скорость повтора">
          <button data-v="1">1×</button><button data-v="4" class="active">4×</button><button data-v="10">10×</button><button data-v="25">25×</button><button data-v="60">60×</button>
        </div>
        <div class="rp-row">
          <select class="select" id="rp-pov"><option value="">👁 Глазами игрока…</option></select>
          <label class="toggle"><input type="checkbox" id="rp-cinema" checked><span class="sw"></span>🎬 Кино на голах</label>
          <label class="toggle"><input type="checkbox" id="rp-follow" checked><span class="sw"></span>🎥 За мячом</label>
          <span class="muted small rp-note">Позиции между событиями восстановлены приблизительно</span>
        </div>
      </div>`;
    const ui = this.ui;
    ui.querySelector("#lp-toggle").addEventListener("click", () => ui.querySelector("#lp").classList.toggle("collapsed"));
    ui.querySelectorAll(".seg[data-k]").forEach((seg) => seg.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      seg.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
      this.layers[seg.dataset.k] = b.dataset.v;
      this.applyLayers();
    }));
    ui.querySelectorAll("input[data-k]").forEach((i) => i.addEventListener("change", () => {
      this.layers[i.dataset.k] = i.checked;
      this.applyLayers();
    }));
    ui.querySelectorAll("[data-cam]").forEach((b) => b.addEventListener("click", () => {
      const [p, t] = CAMS[b.dataset.cam];
      this.follow = false;
      this.stage.flyTo(p, t);
    }));
    ui.querySelector("#rp-toggle").addEventListener("click", () => this.toggleReplay());
    ui.querySelector("#rp-play").addEventListener("click", () => {
      this.playing = !this.playing;
      ui.querySelector("#rp-play").textContent = this.playing ? "⏸" : "▶";
    });
    ui.querySelector("#rp-seek").addEventListener("input", (e) => this.seek(+e.target.value));
    ui.querySelector("#rp-speed").addEventListener("click", (e) => {
      const b = e.target.closest("[data-v]");
      if (!b || this.cineTimer && this.speed < 1) return; // ignore during the slow-motion goal replay
      this.setSpeed(+b.dataset.v);
    });
    ui.querySelector("#rp-cinema").addEventListener("change", (e) => { this.cinema = e.target.checked; });
    ui.querySelector("#rp-follow").addEventListener("change", (e) => { this.follow = e.target.checked; });
    const pov = ui.querySelector("#rp-pov");
    pov.innerHTML += ["home", "away"].map((side) => `<optgroup label="${esc(teamRu(m[side]))}">` +
      [...this.roster.values()].filter((r) => r.side === side)
        .map((r) => `<option value="${r.player_id}">${r.jersey_number ?? ""} ${esc(r.nickname || r.name)}${r.starter ? "" : " (зам.)"}</option>`).join("") + "</optgroup>").join("");
    pov.addEventListener("change", () => this.setPov(+pov.value || null));
  }

  applyLayers() {
    const L = this.layers;
    const showSide = (s) => L.team === "both" || L.team === s;
    for (const f of this.figs.values()) {
      if (!this.replay) {
        const [x, y] = L.mode === "avg" ? this.avgOf(f.r) : this.spotOf(f.r);
        f.target.copy(W(x, y));
        f.g.visible = showSide(f.r.side) && (L.mode === "shape" ? !!f.r.spotId : f.r.starter);
      }
      f.lb.element.classList.toggle("hide", !L.labels);
    }
    this.groups.net.visible = L.network && !this.replay;
    this.groups.net.children.forEach((c) => { c.visible = showSide(c.userData.side); });
    this.groups.shots.visible = L.shots;
    this.groups.shots.children.forEach((c) => { c.visible = showSide(c.userData.side); });
    this.groups.pressure.visible = L.pressure;
    this.groups.pressure.children.forEach((c) => { c.visible = L.team === "both" ? c.userData.side === "home" : showSide(c.userData.side); });
    this.groups.risk.visible = L.risk;
    this.groups.risk.children.forEach((c) => { c.visible = showSide(c.userData.side); });
    this.groups.scen.visible = L.scen && !this.replay;
    this.groups.scen.children.forEach((c) => { c.visible = showSide(c.userData.side); });
    this.groups.heat.visible = L.heat;
    this.groups.heat.children.forEach((c) => { c.visible = L.team === "both" ? c.userData.side === "home" : showSide(c.userData.side); });
  }

  hover(e) {
    const f = this.stage.pick(e, this.groups.figs.children);
    const id = f ? f.userData.pid : null;
    if (id === this.hoverId) return;
    if (this.hoverId) {
      const o = this.figs.get(this.hoverId);
      if (o) { o.lb.element.textContent = o.r.jersey_number ?? ""; o.lb.element.classList.remove("big"); }
    }
    this.hoverId = id;
    this.stage.renderer.domElement.style.cursor = id ? "pointer" : "";
    if (id) {
      const o = this.figs.get(id);
      o.lb.element.textContent = `${o.r.jersey_number ?? ""} · ${o.r.nickname || o.r.name}`;
      o.lb.element.classList.add("big");
      o.lb.element.classList.remove("hide");
    }
  }

  // ------------------------------------------------------------ replay
  toggleReplay() {
    this.replay = !this.replay;
    const btn = this.ui.querySelector("#rp-toggle");
    btn.textContent = this.replay ? "■ Выйти из повтора" : "▶ Повтор матча";
    this.ui.querySelector("#rp-bar").hidden = !this.replay;
    this.ui.querySelector("#ticker").hidden = !this.replay;
    this.ball.visible = this.replay;
    if (!this.replay) this.setPov(null);
    if (this.replay) {
      this.speed = this.userSpeed = 4;
      this.setSpeed(4);
      this.follow = true;
      this.playing = true;
      this.ui.querySelector("#rp-play").textContent = "⏸";
      this.seek(0);
      this.stage.flyTo([0, 42, 66], [0, 0, 0]);
    }
    this.applyLayers();
  }

  seek(T) {
    this.T = T;
    this.snap = true; // place players at once after jumping in time
    let lo = 0, hi = this.ev.length - 1, idx = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (this.ev[mid].T <= T) { idx = mid; lo = mid + 1; } else hi = mid - 1; }
    this.idx = idx;
    this.score = { home: 0, away: 0 };
    for (let i = 0; i <= idx; i++) this.countGoal(this.ev[i]);
    this.ui.querySelector("#ticker").innerHTML = "";
    this.updateScore();
  }

  countGoal(e) {
    if (e.type === "Shot" && e.outcome === "Goal") { this.score[e.side]++; return true; }
    if (e.type === "Own Goal Against") { this.score[e.side === "home" ? "away" : "home"]++; return true; }
    return false;
  }

  updateScore() {
    const m = this.data.match;
    this.ui.querySelector("#rp-score").textContent = `${teamRu(m.home)} ${this.score.home} : ${this.score.away} ${teamRu(m.away)}`;
  }

  onPitchAt(T) {
    const on = new Set([...this.roster.values()].filter((r) => r.starter).map((r) => r.player_id));
    for (const s of this.subs) {
      if (s.T > T) break;
      on.delete(s.pid);
      if (s.rid) on.add(s.rid);
    }
    return on;
  }

  tick(e) {
    const important = ["Shot", "Own Goal Against", "Substitution", "Foul Committed", "Interception", "Goal Keeper"].includes(e.type)
      || (e.type === "Dribble" && e.outcome === "Complete");
    const r = this.roster.get(e.pid);
    if (r) {
      const f = this.figs.get(e.pid);
      if (f && this.layers.labels) {
        f.lb.element.textContent = short(r.nickname || r.name);
        clearTimeout(f.lbTimer);
        f.lbTimer = setTimeout(() => { if (this.hoverId !== e.pid) f.lb.element.textContent = r.jersey_number ?? ""; }, 1200);
      }
    }
    if (!important) return;
    const goal = this.countGoal(e);
    const box = this.ui.querySelector("#ticker");
    const name = r ? short(r.nickname || r.name) : "";
    const extra = e.type === "Substitution" && this.roster.get(e.rid) ? ` → ${short(this.roster.get(e.rid).nickname || this.roster.get(e.rid).name)}`
      : e.type === "Shot" ? ` · xG ${e.xg ?? "—"} · ${outRu(e.outcome)}` : "";
    const el = document.createElement("div");
    el.className = "tick" + (goal ? " goal" : "");
    el.innerHTML = `<b>${e.minute}'</b><span style="color:${e.side === "home" ? this.c1 : this.c2}">●</span> ${evIcon(e.type)} ${goal ? "<strong>ГОЛ!</strong> " : esc(evRu(e.type))} ${esc(name)}${esc(extra)}`;
    box.prepend(el);
    while (box.children.length > 5) box.lastChild.remove();
    if (goal) {
      this.updateScore();
      this.stage.cheer = 3;
      if (this.cinema && e.type === "Shot" && !this.pov) this.cinematic(e);
      const s = document.createElement("div");
      s.className = "goal-splash";
      s.textContent = "ГОЛ!";
      this.ui.appendChild(s);
      setTimeout(() => s.remove(), 2300);
    }
  }

  setSpeed(v) {
    this.speed = this.userSpeed = v;
    this.ui.querySelectorAll("#rp-speed [data-v]").forEach((b) => b.classList.toggle("active", +b.dataset.v === v));
  }

  // slow motion + camera behind the shooter looking at the goal
  cinematic(e) {
    clearTimeout(this.cineTimer);
    const prev = this.userSpeed || 4;
    this.speed = 0.6;
    this.follow = false;
    const shot = W(e.x, e.y), end = W(e.ex ?? (e.side === "home" ? 120 : 0), e.ey ?? 40);
    const dir = shot.clone().sub(end).setY(0).normalize();
    const cam = shot.clone().add(dir.multiplyScalar(14)).setY(7);
    cam.x += 3;
    this.stage.flyTo(cam.toArray(), end.clone().setY(1.2).toArray(), 0.7);
    this.ui.querySelector("#rp-speed").classList.add("locked");
    this.cineTimer = setTimeout(() => {
      this.speed = prev;
      this.follow = this.ui.querySelector("#rp-follow").checked;
      this.ui.querySelector("#rp-speed").classList.remove("locked");
      this.cineTimer = null;
      if (!this.pov) this.stage.flyTo([0, 42, 66], [0, 0, 0], 1.6);
    }, 5200);
  }

  // first-person camera from a player's head
  setPov(pid) {
    const old = this.pov && this.figs.get(this.pov);
    if (old) { old.p.parts.body.visible = true; old.lb.element.classList.remove("hide"); }
    this.pov = pid;
    const sel = this.ui.querySelector("#rp-pov");
    if (sel && +sel.value !== (pid || 0)) sel.value = pid || "";
    const cam = this.stage.camera;
    if (pid) {
      const f = this.figs.get(pid);
      f.p.parts.body.visible = false;
      f.lb.element.classList.add("hide");
      this.stage.controls.enabled = false;
      this.stage.tween = null;
      cam.fov = 72;
    } else {
      this.stage.controls.enabled = true;
      cam.fov = 42;
      if (this.replay) this.stage.flyTo([0, 42, 66], [0, 0, 0], 1);
    }
    cam.updateProjectionMatrix();
  }

  updatePov(dt) {
    const f = this.figs.get(this.pov);
    if (!f) return;
    const head = f.g.position.clone().setY(2.75);
    const look = this.ball.position.clone();
    if (!f.g.visible) look.copy(head).add(new THREE.Vector3(f.r.side === "home" ? 10 : -10, -1, 0));
    const cam = this.stage.camera, c = this.stage.controls;
    cam.position.lerp(head, Math.min(1, dt * 10));
    c.target.lerp(look, Math.min(1, dt * 6));
    cam.lookAt(c.target);
  }

  ballAt(T) {
    const ev = this.ev, i = this.idx;
    if (i < 0) return { x: 60, y: 40, z: 0 };
    const e = ev[i];
    const dur = Math.max(e.dur || 0, e.type === "Shot" ? 0.8 : 0.5);
    if (e.ex != null && T - e.T <= dur) {
      const k = Math.min(1, (T - e.T) / dur);
      const len = Math.hypot(e.ex - e.x, e.ey - e.y);
      let h = 0;
      if (e.type === "Pass") h = e.height === "High Pass" ? Math.min(9, len * 0.22) : e.height === "Low Pass" ? 1.4 : 0;
      if (e.type === "Shot") return { x: e.x + (e.ex - e.x) * k, y: e.y + (e.ey - e.y) * k, z: (e.ez ?? 0.5) * k + 4 * k * (1 - k) * Math.min(4, len * 0.08) };
      if (e.type === "Clearance") h = Math.min(10, len * 0.25);
      return { x: e.x + (e.ex - e.x) * k, y: e.y + (e.ey - e.y) * k, z: 4 * k * (1 - k) * h };
    }
    const sx = e.ex ?? e.x, sy = e.ey ?? e.y;
    const n = ev[i + 1];
    if (n && n.x != null && n.period === e.period) {
      const t0 = e.T + dur, k = Math.max(0, Math.min(1, (T - t0) / Math.max(0.2, n.T - t0)));
      return { x: sx + (n.x - sx) * k, y: sy + (n.y - sy) * k, z: 0 };
    }
    return { x: sx, y: sy, z: 0 };
  }

  update(dt) {
    if (this.groups.risk.visible) {
      const t = this.stage.time;
      for (const c of this.groups.risk.children) c.material.emissiveIntensity = 0.4 + Math.sin(t * 3 + c.userData.pulse) * 0.25;
    }
    if (this.replay && this.ev) {
      if (this.playing) {
        this.T = Math.min(this.total, this.T + dt * this.speed);
        if (this.T >= this.total) { this.playing = false; this.ui.querySelector("#rp-play").textContent = "▶"; }
      }
      while (this.idx + 1 < this.ev.length && this.ev[this.idx + 1].T <= this.T) {
        this.idx++;
        if (this.speed <= 30 || this.ev[this.idx].type === "Shot") this.tick(this.ev[this.idx]);
        else this.countGoal(this.ev[this.idx]) && this.updateScore();
      }
      const b = this.ballAt(this.T);
      this.ball.position.set(b.x - 60, BALL_R + b.z, b.y - 40);
      this.ball.rotation.x += dt * this.speed * 2;
      // clock
      const e = this.ev[Math.max(0, this.idx)];
      const sec = this.T - (this.periodOff[e.period] || 0);
      const min = BASE_MIN[e.period] + Math.floor(sec / 60);
      this.ui.querySelector("#rp-clock").textContent = `${min}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
      const seek = this.ui.querySelector("#rp-seek");
      if (document.activeElement !== seek) seek.value = Math.round(this.T);
      // player targets: team shape follows a SMOOTHED ball, players are pulled to their own actions
      const gdt = dt * (this.playing ? this.speed : 0); // game seconds this frame
      if (!this.shapeBall || this.snap) this.shapeBall = { x: b.x, y: b.y };
      const kb = 1 - Math.exp(-gdt * 0.8);
      this.shapeBall.x += (b.x - this.shapeBall.x) * kb;
      this.shapeBall.y += (b.y - this.shapeBall.y) * kb;
      const sb = this.shapeBall;
      const on = this.onPitchAt(this.T);
      const pull = new Map(); // player -> [x, y, weight]
      const W_SEC = 3;
      for (let j = Math.max(0, this.idx - 20); j < Math.min(this.ev.length, this.idx + 10); j++) {
        const q = this.ev[j];
        if (q.x == null) continue;
        const near = (pid, x, y, w) => {
          if (!pid || w <= 0) return;
          const old = pull.get(pid);
          if (!old || w > old[2]) pull.set(pid, [x, y, w]);
        };
        near(q.pid, q.x, q.y, 1 - Math.abs(q.T - this.T) / W_SEC);
        if (q.type === "Carry" && q.ex != null && this.T >= q.T && this.T <= q.T + (q.dur || 0)) {
          const k = (this.T - q.T) / Math.max(0.1, q.dur);
          near(q.pid, q.x + (q.ex - q.x) * k, q.y + (q.ey - q.y) * k, 1.01); // carrying the ball
        }
        if (q.type === "Pass" && q.rid && q.ex != null) near(q.rid, q.ex, q.ey, 1 - Math.abs(q.T + (q.dur || 1) - this.T) / W_SEC);
      }
      const smooth = (w) => w * w * (3 - 2 * w);
      for (const f of this.figs.values()) {
        const vis = on.has(f.r.player_id) && (this.layers.team === "both" || this.layers.team === f.r.side);
        f.g.visible = vis;
        if (!vis) continue;
        let [x, y] = this.avgOf(f.r);
        if (f.r.position_id !== 1) {
          x += (sb.x - 60) * 0.42;
          y += (sb.y - y) * 0.18;
        } else {
          y += (sb.y - 40) * 0.12;
        }
        const pl = pull.get(f.r.player_id);
        if (pl) {
          const w = smooth(Math.min(1, pl[2]));
          x += (pl[0] - x) * w;
          y += (pl[1] - y) * w;
        }
        f.target.copy(W(Math.max(1, Math.min(119, x)), Math.max(1, Math.min(79, y))));
      }
      if (this.pov) this.updatePov(dt);
      else if (this.follow !== false && !this.stage.tween) {
        // camera travels with the ball (keeps its angle)
        const c = this.stage.controls;
        const prev = c.target.clone();
        c.target.lerp(new THREE.Vector3((b.x - 60) * 0.7, 0, (b.y - 40) * 0.4), Math.min(1, dt * 1.5));
        this.stage.camera.position.add(c.target.clone().sub(prev));
      }
    }
    // move figures: limited running speed in game time, no teleports except after a seek
    const gdt = this.replay ? dt * (this.playing ? this.speed : 0) : dt;
    const ballPos = this.ball.position;
    for (const f of this.figs.values()) {
      if (!f.g.visible) continue;
      const pos = f.g.position;
      const to = f.target.clone().sub(pos).setY(0);
      const dist = to.length();
      let moved = 0;
      if (this.snap) { pos.copy(f.target); }
      else if (this.replay) {
        const maxStep = 8.5 * gdt; // ~8.5 yards per second: a sprinting footballer
        moved = Math.min(dist, maxStep, dist * Math.min(1, gdt * 3));
        if (dist > 1e-4) pos.addScaledVector(to.normalize(), moved);
      } else {
        moved = dist * Math.min(1, dt * 3);
        if (dist > 1e-4) pos.addScaledVector(to.normalize(), moved);
      }
      const v = this.replay ? (gdt > 0 ? moved / gdt : 0) : moved / Math.max(dt, 1e-3); // yards per (game) second
      f.vel = f.vel * 0.8 + v * 0.2;
      if (!f.running && f.vel > 1.8) f.running = true;
      else if (f.running && f.vel < 0.7) f.running = false;
      if (f.running && dist > 0.05) {
        f.g.rotation.y = lerpAngle(f.g.rotation.y, Math.atan2(to.x, to.z), Math.min(1, dt * 7));
      } else if (this.replay) {
        const dir = ballPos.clone().sub(pos);
        f.g.rotation.y = lerpAngle(f.g.rotation.y, Math.atan2(dir.x, dir.z), Math.min(1, dt * 3));
      }
      const animSpeed = Math.min(1.8, 0.6 + f.vel / 9) * (this.replay ? Math.min(1.6, Math.sqrt(this.speed || 1) / 2) : 1);
      f.p.animate(f.running ? "run" : f.r.position_id === 1 && this.replay ? "keeper" : "idle", dt, animSpeed);
    }
    this.snap = false;
  }

  dispose() {
    clearTimeout(this.cineTimer);
    removeEventListener("themechange", this.onTheme);
    this.stage.dispose();
  }
}

function lerpAngle(a, b, k) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}
