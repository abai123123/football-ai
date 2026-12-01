// One episode in 3D, told step by step:
//   1) "Ход атаки"  — who touched the ball, where, in order (numbered ghost players + ball path)
//   2) "Удар"       — all players at the moment of the shot (real positions from the data), ball flight
//   3) "Как надо было" — verdict rings, arrows to better positions, suggested pass
import { Stage, THREE, W } from "./stage.js";
import { makePlayer, makeBall, ballStyle, label, ring, glow, arc, groundArrow, dashed, gkColor } from "./figures.js";
import { short, kitColors, actionRu, outRu, esc } from "./i18n.js";
import { currentTheme } from "./themes.js";

const S = 1.55;
const BALL_R = 0.3;
const STATUS = { good: "#3cf2a0", warn: "#ffc24b", bad: "#ff5470" };
const NUM = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩", "⑪", "⑫"];

export class EpisodeView {
  constructor(host, ui, { onSelect } = {}) {
    this.ui = ui;
    this.onSelect = onSelect;
    this.stage = new Stage(host, { camera: [10, 40, 60], target: [30, 0, 0] });
    this.stage.onUpdate((dt) => this.update(dt));
    this.figs = new Map();
    this.ui.innerHTML = `
      <div class="panel stage-legend" id="ep-legend"></div>
      <div class="panel ep-caption" id="ep-cap"></div>
      <div class="panel ep-steps">
        <button class="btn sm" data-step="build">① Ход атаки</button>
        <button class="btn sm" data-step="shot">② Удар</button>
        <button class="btn sm" data-step="fix">③ Как надо было</button>
        <button class="btn sm ghost" data-step="replay">↻ Сначала</button>
      </div>`;
    ui.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => this.play(b.dataset.step)));
    const canvas = this.stage.renderer.domElement;
    canvas.addEventListener("click", (e) => {
      const f = this.stage.pick(e, [...this.figs.values()].map((x) => x.g));
      if (f) { this.highlight(f.userData.pid); this.onSelect && this.onSelect(f.userData.pid); }
    });
    canvas.addEventListener("pointermove", (e) => {
      const f = this.stage.pick(e, [...this.figs.values()].map((x) => x.g));
      canvas.style.cursor = f ? "pointer" : "";
    });
  }

  caption(html) { this.ui.querySelector("#ep-cap").innerHTML = html; }

  load(ep) {
    this.ep = ep;
    this.cheered = false;
    this.stage.clear();
    this.figs.clear();
    this.ghosts = [];
    const [ca, cd] = kitColors({ c1: ep.attack_color, c2: "#ffffff" }, { c1: ep.defend_color, c2: "#1d2333" });
    this.ca = ca; this.cd = cd;
    const gkA = gkColor(ca, cd), gkD = gkColor(cd, ca) === gkA ? "#111827" : gkColor(cd, ca);
    this.ui.querySelector("#ep-legend").innerHTML =
      `<span><i style="background:${ca}"></i>Атака</span><span><i style="background:${cd}"></i>Оборона</span>
       <span><i style="background:${STATUS.good}"></i>верно</span><span><i style="background:${STATUS.warn}"></i>можно лучше</span><span><i style="background:${STATUS.bad}"></i>ошибка</span>`;

    this.layer = { chain: new THREE.Group(), fix: new THREE.Group(), shot: new THREE.Group(), actors: new THREE.Group() };
    Object.values(this.layer).forEach((g) => this.stage.add(g));
    const advice = new Map(ep.advice.map((a) => [a.player_id, a]));
    const s = ep.shot;

    const kitOf = (team, pos) => (pos === 1 ? (team === "att" ? gkA : gkD) : team === "att" ? ca : cd);
    const place = (pid, name, x, y, team, pos, jersey, ghost = false) => {
      const p = makePlayer({ kit: kitOf(team, pos), kit2: "#ffffff", shorts: team === "att" ? "#f2f4f8" : "#1d2333", number: jersey, detail: "low" });
      const g = p.group;
      g.scale.setScalar(S);
      g.position.copy(W(x, y));
      const toGoal = W(120, 40).sub(g.position);
      const toBall = W(s.x ?? 110, s.y ?? 40).sub(g.position);
      g.rotation.y = team === "att" ? Math.atan2(toGoal.x, toGoal.z) : Math.atan2(toBall.x, toBall.z);
      g.userData = { pick: true, pid };
      const a = advice.get(pid);
      const rg = ring(a ? STATUS[a.status] : team === "att" ? ca : cd, 1.25, 0.95);
      rg.scale.setScalar(1 / S);
      g.add(rg);
      const lb = label(`${jersey ?? ""} ${short(name)}`, a ? a.status : "");
      lb.position.set(0, 2.3, 0);
      g.add(lb);
      if (ghost) setOpacity(p, 0.35);
      this.stage.add(g);
      this.figs.set(pid, { g, p, rg, lb, a, mode: pos === 1 ? "keeper" : "idle", pulse: a && a.status === "bad" });
      return g;
    };

    // players at the moment of the shot (real positions from the freeze frame)
    for (const f of ep.frame) place(f.player_id, f.name, f.x, f.y, f.teammate ? "att" : "def", f.position_id, f.jersey_number);
    if (s.x != null) {
      place(s.player_id, s.player, s.x, s.y, "att", null, null);
      this.shooter = this.figs.get(s.player_id);
      this.shooter.lb.element.classList.add("big");
    }
    for (const a of ep.advice) if (a.ghost && !this.figs.has(a.player_id)) place(a.player_id, a.name, a.x, a.y, "def", null, null, true);

    // the attack, step by step: numbered ghost of the player at each touch + ball path
    const chain = ep.chain.filter((c) => c.x != null && c.type !== "Shot");
    this.steps = chain.map((c, i) => {
      const a = W(c.x, c.y), b = c.end_x != null ? W(c.end_x, c.end_y) : null;
      const team = c.team;
      const col = team === "att" ? ca : cd;
      const actor = makePlayer({ kit: col, kit2: "#ffffff", shorts: team === "att" ? "#f2f4f8" : "#1d2333", detail: "low" });
      setOpacity(actor, 0.55);
      actor.group.scale.setScalar(S);
      actor.group.position.copy(a);
      const dir = (b || W(team === "att" ? 120 : 0, 40)).clone().sub(a);
      actor.group.rotation.y = Math.atan2(dir.x, dir.z);
      const text = `${NUM[i] || i + 1} ${short(c.player)} · ${actionRu(c)}`;
      const lb = label(text, team === "att" ? "" : "bad");
      lb.position.set(0, 2.4, 0);
      actor.group.add(lb);
      const rg = ring(col, 1.1, 0.9);
      rg.scale.setScalar(1 / S);
      actor.group.add(rg);
      actor.group.visible = false;
      this.layer.actors.add(actor.group);
      this.ghosts.push(actor);
      let line = null, curve = null, dur = 0.8;
      if ((c.type === "Pass" || c.type === "Carry" || c.type === "Clearance") && b) {
        const high = c.height === "High Pass" || c.type === "Clearance";
        line = arc(a.clone().setY(0.25), b.clone().setY(0.25), {
          color: col, radius: c.type === "Carry" ? 0.07 : 0.11, opacity: c.type === "Carry" ? 0.55 : 0.85,
          height: c.type === "Carry" ? 0.2 : high ? Math.min(7, a.distanceTo(b) * 0.2) : 0.9,
        });
        line.visible = false;
        this.layer.chain.add(line);
        curve = line.userData.curve;
        dur = Math.min(1.6, 0.5 + a.distanceTo(b) / 30);
      }
      return { c, a, curve, line, actor, dur, text };
    });

    // shot trajectory (the end point has a height, so the ball flies into the goal at the right spot)
    this.shotCurve = null;
    if (s.x != null && s.end_x != null) {
      const a = W(s.x, s.y).setY(BALL_R), b = W(s.end_x, s.end_y).setY(Math.max(BALL_R, s.end_z ?? BALL_R));
      const goal = s.outcome === "Goal";
      const t = arc(a, b, { color: goal ? "#ffd166" : "#ffffff", radius: 0.1, opacity: 0.95, height: (s.end_z ?? 0.5) + a.distanceTo(b) * 0.05 });
      this.layer.shot.add(t);
      this.shotCurve = t.userData.curve;
      if (goal) { const gl = glow("#ffd166", 5); gl.position.copy(b); this.layer.shot.add(gl); }
    }
    // the fix: arrows + ghosts at better positions + suggested pass
    this.fixGhosts = [];
    for (const a of ep.advice) {
      if (!a.target) continue;
      const from = W(a.x, a.y), to = W(a.target[0], a.target[1]);
      if (a.player_id === s.player_id) {
        this.layer.fix.add(dashed(from, to, "#ffd166", 2.5));
        const gl = glow("#ffd166", 4); gl.position.copy(to).setY(0.5); this.layer.fix.add(gl);
        const lb = label("💡 лучший пас", "warn"); lb.position.copy(from.clone().lerp(to, 0.5)).setY(3.2); this.layer.fix.add(lb);
      } else {
        this.layer.fix.add(groundArrow(from, to, STATUS[a.status] || "#3cf2a0"));
        const f = this.figs.get(a.player_id);
        if (f) {
          const gp = makePlayer({ kit: f.p.mats.kit.color.getStyle(), kit2: "#fff", number: a.jersey, detail: "low" });
          setOpacity(gp, 0.38);
          gp.group.scale.setScalar(S);
          gp.group.position.copy(to);
          gp.group.rotation.y = f.g.rotation.y;
          this.layer.fix.add(gp.group);
          this.fixGhosts.push(gp);
        }
      }
    }

    this.ball = makeBall(BALL_R, ballStyle(currentTheme()));
    this.stage.add(this.ball);
    // camera: fit the whole attack (first touch ... goal) into the view
    this.attackPts = [...chain.map((c) => W(c.x, c.y)), W(s.x ?? 100, s.y ?? 40), W(120, 40)];
    // close view for the shot: shooter, goal and the players near them
    const sp = W(s.x ?? 100, s.y ?? 40);
    this.shotPts = [sp, W(120, 36), W(120, 44), ...ep.frame.map((f) => W(f.x, f.y)).filter((v) => v.distanceTo(sp) < 22)];
    this.play("replay");
  }

  fit(pts) {
    const box = new THREE.Box3().setFromPoints(pts);
    const c = box.getCenter(new THREE.Vector3());
    const r = Math.max(14, box.getSize(new THREE.Vector3()).length() / 2 + 6);
    const cam = this.stage.camera;
    const vfov = (cam.fov * Math.PI) / 180;
    const fov = Math.min(vfov, 2 * Math.atan(Math.tan(vfov / 2) * cam.aspect));
    const dist = r / Math.sin(fov / 2) * 0.85;
    const dir = new THREE.Vector3(-0.3, 0.85, 0.75).normalize();
    this.stage.flyTo(c.clone().addScaledVector(dir, dist).toArray(), c.toArray(), 1.4);
  }

  // dim the shot-moment players while the earlier part of the attack is shown;
  // show labels only where they matter, so they do not pile up
  fadeFrame(on, step) {
    const sid = this.ep.shot.player_id;
    for (const [pid, f] of this.figs) {
      setOpacity(f.p, on ? 0.22 : 1);
      f.rg.visible = !on;
      const important = pid === sid || f.mode === "keeper" || (step === "fix" && f.a && f.a.status !== "good");
      f.lb.element.classList.toggle("hide", on || (!important && !f.hl));
    }
  }

  play(step) {
    if (!this.ep) return;
    if (step === "replay") { this.seq = ["build", "shot", "fix"]; step = this.seq.shift(); }
    else this.seq = [];
    this.step = step;
    this.k = 0;
    this.seg = -1;
    const s = this.ep.shot;
    const build = step === "build";
    this.fadeFrame(build, step);
    this.fit(build ? this.attackPts : this.shotPts);
    this.layer.actors.visible = build;
    this.ghosts.forEach((g) => { g.group.visible = false; });
    this.layer.chain.visible = step !== "fix";
    this.steps.forEach((st) => { if (st.line) st.line.visible = !build; });
    this.layer.shot.visible = step !== "build";
    this.layer.fix.visible = step === "fix";
    if (this.shooter) this.shooter.mode = step === "shot" ? "kick" : "idle";
    if (build && !this.steps.length) { this.next(); return; }
    if (build) this.nextSeg();
    if (step === "shot") {
      this.caption(`<b>② Удар</b> · ${esc(s.player)} · xG ${(s.xg ?? 0).toFixed(2)} · <b>${outRu(s.outcome)}</b>
        <span class="muted">— игроки показаны там, где они стояли в момент удара (реальные данные)</span>`);
    }
    if (step === "fix") {
      if (this.shotCurve) this.ball.position.copy(this.shotCurve.getPoint(1));
      this.caption(`<b>③ Как надо было</b> · <span style="color:${STATUS.bad}">ошибка</span> / <span style="color:${STATUS.warn}">можно лучше</span> · стрелка — куда сместиться · клик — совет`);
    }
    this.ui.querySelectorAll("[data-step]").forEach((b) => b.classList.toggle("primary", b.dataset.step === step));
  }

  nextSeg() {
    this.seg++;
    this.k = 0;
    const st = this.steps[this.seg];
    if (!st) return;
    st.actor.group.visible = true;
    if (st.line) st.line.visible = true;
    // earlier ghosts fade a bit so the current one stands out
    this.steps.forEach((o, i) => {
      if (i < this.seg) setOpacity(o.actor, 0.25);
      const lb = o.actor.group.children.find((ch) => ch.isCSS2DObject);
      if (lb) lb.element.classList.toggle("hide", i < this.seg - 1); // keep only the current and previous labels
    });
    setOpacity(st.actor, 0.7);
    const c = st.c;
    this.caption(`<b>① Ход атаки · шаг ${this.seg + 1} из ${this.steps.length}</b> · ${c.minute}:${String(c.second).padStart(2, "0")} ·
      <span style="color:${c.team === "att" ? this.ca : this.cd}">●</span> <b>${esc(c.player || "")}</b> ${esc(actionRu(c))}${c.under_pressure ? " (под давлением)" : ""}`);
  }

  highlight(pid) {
    for (const [id, f] of this.figs) f.hl = id === pid;
    if (this.step !== "build") this.fadeFrame(false, this.step === "done" ? "shot" : this.step);
  }

  update(dt) {
    if (!this.ep) return;
    const t = this.stage.time;
    for (const f of this.figs.values()) {
      f.p.animate(f.mode, dt);
      const s = (f.hl ? 1.5 + Math.sin(t * 6) * 0.15 : f.pulse ? 1 + Math.sin(t * 5) * 0.12 : 1) / S;
      f.rg.scale.setScalar(s);
    }
    this.fixGhosts?.forEach((g) => g.animate("idle", dt));
    this.ghosts?.forEach((g) => g.animate("idle", dt));
    this.k += dt;
    if (this.step === "build") {
      const st = this.steps[this.seg];
      if (!st) { if (this.k > 0.4) this.next(); return; }
      if (st.curve) {
        const q = Math.min(1, this.k / st.dur);
        const p = st.curve.getPoint(q);
        this.ball.position.set(p.x, p.y + BALL_R, p.z);
        this.ball.rotation.x += dt * 10;
        if (q >= 1 && this.k > st.dur + 0.25) this.nextSeg();
      } else {
        this.ball.position.copy(st.a).setY(BALL_R);
        if (this.k > 0.8) this.nextSeg();
      }
    } else if (this.step === "shot") {
      if (!this.shotCurve) { this.next(); return; }
      if (this.k < 0.7) this.ball.position.copy(W(this.ep.shot.x, this.ep.shot.y)).setY(BALL_R);
      else {
        const q = Math.min(1, (this.k - 0.7) / 0.6);
        this.ball.position.copy(this.shotCurve.getPoint(q));
        this.ball.rotation.x += dt * 20;
        if (q >= 1 && this.k > 2.6) {
          if (this.ep.shot.outcome === "Goal" && !this.cheered) { this.stage.cheer = 2.5; this.cheered = true; }
          this.next();
        }
      }
    }
  }

  next() {
    if (this.seq.length) this.play(this.seq.shift());
    else if (this.step === "shot") { this.step = "done"; if (this.shooter) this.shooter.mode = "idle"; }
  }

  dispose() { this.stage.dispose(); }
}

function setOpacity(p, opacity) {
  for (const m of Object.values(p.mats)) {
    m.transparent = opacity < 1;
    m.opacity = opacity;
    m.depthWrite = opacity >= 1;
  }
  p.group.traverse((o) => { if (o.isMesh && o.material && o.material.map && o.material.isMeshBasicMaterial) { o.material.transparent = true; o.material.opacity = opacity; } });
  p.group.traverse((o) => { if (o.isMesh) o.castShadow = opacity >= 1; });
}
