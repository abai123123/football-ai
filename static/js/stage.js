// 3D stage: renderer, camera, stadium, pitch, lights, sky and theme effects.
// World units are yards. StatsBomb (x, y) -> world (x - 60, 0, y - 40).
import * as THREE from "three";
import { OrbitControls } from "three/addons/OrbitControls.js";
import { CSS2DRenderer, CSS2DObject } from "three/addons/CSS2DRenderer.js";
import { sceneTheme } from "./themes.js";

export { THREE, CSS2DObject };
export const W = (x, y) => new THREE.Vector3(x - 60, 0, y - 40);

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.25, "rgba(255,255,255,.55)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

// ------------------------------------------------------------------ pitch texture
const PX = 16, MARGIN = 8;
function drawPitch(t, linesOnly = false) {
  const w = (120 + MARGIN * 2) * PX, h = (80 + MARGIN * 2) * PX;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  if (!linesOnly) {
    const bands = 17;
    for (let i = 0; i < bands; i++) {
      g.fillStyle = t.grass[i % 2];
      g.fillRect((i * w) / bands, 0, w / bands + 1, h);
    }
    // subtle noise for a natural look
    const img = g.getImageData(0, 0, w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 14;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
    }
    g.putImageData(img, 0, 0);
  } else {
    g.fillStyle = "#000";
    g.fillRect(0, 0, w, h);
  }
  const X = (x) => (x + MARGIN) * PX, Y = (y) => (y + MARGIN) * PX;
  g.strokeStyle = linesOnly ? "#fff" : t.line;
  g.fillStyle = linesOnly ? "#fff" : t.line;
  g.lineWidth = 0.15 * PX * 1.3;
  g.globalAlpha = linesOnly ? 1 : 0.92;
  const rect = (x, y, ww, hh) => g.strokeRect(X(x), Y(y), ww * PX, hh * PX);
  const circ = (x, y, r, a0 = 0, a1 = Math.PI * 2) => { g.beginPath(); g.arc(X(x), Y(y), r * PX, a0, a1); g.stroke(); };
  const spot = (x, y) => { g.beginPath(); g.arc(X(x), Y(y), 0.35 * PX, 0, Math.PI * 2); g.fill(); };
  rect(0, 0, 120, 80);
  g.beginPath(); g.moveTo(X(60), Y(0)); g.lineTo(X(60), Y(80)); g.stroke();
  circ(60, 40, 10); spot(60, 40);
  rect(0, 18, 18, 44); rect(102, 18, 18, 44);
  rect(0, 30, 6, 20); rect(114, 30, 6, 20);
  spot(12, 40); spot(108, 40);
  const a = Math.acos(6 / 10);
  circ(12, 40, 10, -a, a); circ(108, 40, 10, Math.PI - a, Math.PI + a);
  circ(0, 0, 1, 0, Math.PI / 2); circ(120, 0, 1, Math.PI / 2, Math.PI);
  circ(0, 80, 1, -Math.PI / 2, 0); circ(120, 80, 1, Math.PI, Math.PI * 1.5);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ------------------------------------------------------------------ the stage
export class Stage {
  constructor(container, opts = {}) {
    this.opts = { stadium: true, pitch: true, shadows: true, labels: true, studio: false,
                  camera: [0, 48, 78], target: [0, 0, 0], autoRotate: false, ...opts };
    this.el = container;
    this.updaters = [];
    this.clock = new THREE.Clock();
    this.time = 0;
    this.visible = true;

    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }));
    r.setPixelRatio(Math.min(devicePixelRatio || 1, this.opts.studio ? 2 : 1.5));
    r.shadowMap.enabled = this.opts.shadows;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(r.domElement);

    if (this.opts.labels) {
      this.labels = new CSS2DRenderer();
      Object.assign(this.labels.domElement.style, { position: "absolute", inset: "0", pointerEvents: "none", overflow: "hidden" });
      container.appendChild(this.labels.domElement);
    }

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 2000);
    this.camera.position.set(...this.opts.camera);
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.target.set(...this.opts.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minDistance = this.opts.studio ? 2.5 : 12;
    this.controls.maxDistance = this.opts.studio ? 14 : 230;
    this.controls.autoRotate = this.opts.autoRotate;
    this.controls.autoRotateSpeed = 0.6;
    this.controls.addEventListener("start", () => { this.tween = null; });

    this.content = new THREE.Group();   // things the views add (players, arrows...)
    this.scene.add(this.content);
    this.buildEnv();

    this.onTheme = () => this.buildEnv();
    addEventListener("themechange", this.onTheme);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; });
    this.io.observe(container);
    this.resize();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  // -------------------------------------------------------------- environment (theme dependent)
  buildEnv() {
    const t = (this.theme = sceneTheme());
    if (this.env) { this.scene.remove(this.env); disposeTree(this.env); }
    const env = (this.env = new THREE.Group());
    this.envUpdaters = [];
    this.renderer.toneMappingExposure = t.exposure;
    this.scene.fog = new THREE.FogExp2(t.fog, this.opts.studio ? t.fogDensity * 6 : t.fogDensity);
    this.scene.background = new THREE.Color(t.sky[0]);

    // sky dome with a vertical gradient
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(t.sky[0]) }, bottom: { value: new THREE.Color(t.sky[1]) } },
      vertexShader: "varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "uniform vec3 top; uniform vec3 bottom; varying vec3 p; void main(){ float h = clamp(p.y*1.6+0.15,0.,1.); gl_FragColor = vec4(mix(bottom, top, h),1.); }",
    }));
    env.add(sky);

    // lights
    env.add(new THREE.HemisphereLight(t.hemi[0], t.hemi[1], t.ambient * 2.2));
    const key = new THREE.DirectionalLight(t.key, t.keyI);
    key.position.set(-50, 90, 60);
    if (this.opts.shadows) {
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      const s = this.opts.studio ? 6 : 75;
      Object.assign(key.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 10, far: 260 });
      key.shadow.bias = -0.0004;
      key.shadow.normalBias = 0.02;
    }
    env.add(key);
    const rim = new THREE.DirectionalLight(t.flood, t.keyI * 0.45);
    rim.position.set(60, 40, -70);
    env.add(rim);

    // ground beyond the pitch
    const ground = new THREE.Mesh(new THREE.CircleGeometry(700, 48), new THREE.MeshStandardMaterial({ color: t.ground, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    env.add(ground);

    if (this.opts.studio) this.buildStudio(env, t);
    else {
      if (this.opts.pitch) this.buildPitch(env, t);
      if (this.opts.stadium) this.buildStadium(env, t);
    }
    this.buildParticles(env, t);
    this.buildDecor(env, t);
    this.scene.add(env);
    this.onEnv && this.onEnv(t);
  }

  buildPitch(env, t) {
    const tex = drawPitch(t);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0 });
    if (t.lineGlow) {
      mat.emissiveMap = drawPitch(t, true);
      mat.emissive = new THREE.Color(t.line);
      mat.emissiveIntensity = t.lineGlow;
    }
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(120 + MARGIN * 2, 80 + MARGIN * 2), mat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.receiveShadow = true;
    env.add(pitch);
    // goals
    for (const side of [-1, 1]) env.add(makeGoal(side, t));
  }

  buildStudio(env, t) {
    // round grass pedestal with a centre circle
    const c = document.createElement("canvas");
    c.width = c.height = 1024;
    const g = c.getContext("2d");
    for (let i = 0; i < 12; i++) { g.fillStyle = t.grass[i % 2]; g.fillRect((i * 1024) / 12, 0, 1024 / 12 + 1, 1024); }
    g.strokeStyle = t.line; g.lineWidth = 10; g.globalAlpha = 0.9;
    g.beginPath(); g.arc(512, 512, 330, 0, 6.283); g.stroke();
    g.beginPath(); g.moveTo(512, 0); g.lineTo(512, 1024); g.stroke();
    g.beginPath(); g.arc(512, 512, 14, 0, 6.283); g.fillStyle = t.line; g.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.18, 64),
      [new THREE.MeshStandardMaterial({ color: t.stand, roughness: 0.5, metalness: 0.3 }),
       new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }),
       new THREE.MeshStandardMaterial({ color: t.stand })]);
    top.position.y = -0.09;
    top.receiveShadow = true;
    env.add(top);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.62, 0.035, 12, 96),
      new THREE.MeshBasicMaterial({ color: t.accent }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.02;
    env.add(ring);
    this.envUpdaters.push((dt, time) => { ring.material.color.setHSL(...hsl(t.accent, 0.5 + Math.sin(time * 2) * 0.12)); });
    // bokeh stadium lights in the background
    const mat = new THREE.SpriteMaterial({ map: glowTexture(), color: t.flood, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 });
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Sprite(mat);
      const a = (i / 26) * Math.PI * 2;
      s.position.set(Math.cos(a) * 30, 8 + Math.random() * 10, Math.sin(a) * 30);
      s.scale.setScalar(3 + Math.random() * 4);
      env.add(s);
    }
  }

  buildStadium(env, t) {
    const standMat = new THREE.MeshStandardMaterial({ color: t.stand, roughness: 0.8, metalness: 0.1 });
    const tiers = 6, step = 2.4, depth = 3.2;
    const sides = [
      { len: 150, rot: 0, off: 52 },             // far side (z -)
      { len: 150, rot: Math.PI, off: 52 },       // near side (z +)
      { len: 112, rot: -Math.PI / 2, off: 74 },  // right end (x +)
      { len: 112, rot: Math.PI / 2, off: 74 },   // left end (x -)
    ];
    const seats = [];
    const crowdColors = ["#ffffff", "#e9edf5", t.accent, "#4cc9ff", "#ff5470", "#ffd166", "#1f2937", "#9aa5b1"].map((c) => new THREE.Color(c));
    for (const s of sides) {
      const g = new THREE.Group();
      for (let i = 0; i < tiers; i++) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(s.len, step * (i + 1), depth), standMat);
        box.position.set(0, (step * (i + 1)) / 2, -(s.off + i * depth));
        box.receiveShadow = true;
        g.add(box);
        for (let r = 0; r < 2; r++) {
          for (let k = -s.len / 2 + 1.5; k < s.len / 2 - 1.5; k += 1.15) {
            if (Math.random() > t.crowd) continue;
            seats.push({ g, x: k + (Math.random() - 0.5) * 0.3, y: step * (i + 1) + 0.45, z: -(s.off + i * depth) + 0.8 - r * 1.5 });
          }
        }
      }
      // light strip on the roof edge
      const strip = new THREE.Mesh(new THREE.BoxGeometry(s.len, 0.4, 0.4), new THREE.MeshBasicMaterial({ color: t.accent }));
      strip.position.set(0, step * tiers + 0.6, -(s.off + tiers * depth - 1));
      g.add(strip);
      g.rotation.y = s.rot;
      g.userData.seats = true;
      env.add(g);
      s.group = g;
    }
    // crowd: one instanced mesh per side
    const geo = new THREE.BoxGeometry(0.55, 0.85, 0.45);
    const crowdMat = new THREE.MeshLambertMaterial();
    const bySide = new Map();
    for (const st of seats) { if (!bySide.has(st.g)) bySide.set(st.g, []); bySide.get(st.g).push(st); }
    this.crowd = [];
    const m = new THREE.Matrix4();
    for (const [g, list] of bySide) {
      const inst = new THREE.InstancedMesh(geo, crowdMat, list.length);
      list.forEach((st, i) => {
        m.makeTranslation(st.x, st.y, st.z);
        inst.setMatrixAt(i, m);
        inst.setColorAt(i, crowdColors[(Math.random() * crowdColors.length) | 0]);
      });
      inst.instanceColor.needsUpdate = true;
      g.add(inst);
      this.crowd.push(inst);
    }
    // floodlight towers
    for (const [x, z] of [[-80, -58], [80, -58], [-80, 58], [80, 58]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 40, 8), standMat);
      pole.position.set(x, 20, z);
      env.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(9, 4, 1), new THREE.MeshBasicMaterial({ color: t.flood }));
      head.position.set(x, 41, z);
      head.lookAt(0, 0, 0);
      env.add(head);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: t.flood, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85 }));
      glow.position.copy(head.position);
      glow.scale.setScalar(26);
      env.add(glow);
    }
    this.cheer = 0;
    this.envUpdaters.push((dt) => {
      if (this.cheer > 0) {
        this.cheer -= dt;
        const k = Math.max(0, this.cheer);
        for (const c of this.crowd) c.position.y = Math.abs(Math.sin(this.time * 14)) * 0.5 * Math.min(1, k);
      }
    });
  }

  buildParticles(env, t) {
    const R = this.opts.studio ? 16 : 110;
    if (t.particles === "stars") {
      const n = 900, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const th = Math.random() * Math.PI * 2, ph = Math.random() * Math.PI * 0.42;
        pos.set([Math.cos(th) * Math.sin(ph) * 800, Math.cos(ph) * 800, Math.sin(th) * Math.sin(ph) * 800], i * 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      env.add(new THREE.Points(g, new THREE.PointsMaterial({ color: "#cfe0ff", size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 })));
    }
    if (t.particles === "snow" || t.particles === "embers") {
      const snow = t.particles === "snow";
      const n = snow ? (this.opts.studio ? 700 : 3500) : (this.opts.studio ? 200 : 700);
      const pos = new Float32Array(n * 3), spd = new Float32Array(n);
      const H = this.opts.studio ? 10 : 60;
      for (let i = 0; i < n; i++) {
        pos.set([(Math.random() - 0.5) * R * 2, Math.random() * H, (Math.random() - 0.5) * R * 1.5], i * 3);
        spd[i] = 0.5 + Math.random();
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        map: glowTexture(), color: snow ? "#ffffff" : "#ff8a2a", size: snow ? (this.opts.studio ? 0.09 : 0.55) : (this.opts.studio ? 0.12 : 0.8),
        transparent: true, depthWrite: false, blending: snow ? THREE.NormalBlending : THREE.AdditiveBlending, opacity: snow ? 0.9 : 0.85,
      });
      const pts = new THREE.Points(g, mat);
      env.add(pts);
      this.envUpdaters.push((dt, time) => {
        const a = g.attributes.position.array;
        for (let i = 0; i < n; i++) {
          if (snow) {
            a[i * 3 + 1] -= spd[i] * dt * (this.opts.studio ? 0.6 : 3);
            a[i * 3] += Math.sin(time + i) * dt * 0.4;
            if (a[i * 3 + 1] < 0) a[i * 3 + 1] = H;
          } else {
            a[i * 3 + 1] += spd[i] * dt * (this.opts.studio ? 0.3 : 1.5);
            a[i * 3] += Math.sin(time * 2 + i) * dt * 0.3;
            if (a[i * 3 + 1] > H * 0.6) a[i * 3 + 1] = 0;
          }
        }
        g.attributes.position.needsUpdate = true;
      });
    }
    if (t.particles === "grid") {
      const grid = new THREE.GridHelper(this.opts.studio ? 60 : 900, this.opts.studio ? 30 : 90, "#ff3cdc", "#00f0ff");
      grid.position.y = this.opts.studio ? -0.2 : 0.01;
      grid.material.transparent = true;
      grid.material.opacity = 0.35;
      if (!this.opts.studio) {
        // keep the grid outside the pitch: lower it a bit and hide under pitch plane
        grid.position.y = -0.03;
      }
      env.add(grid);
      this.envUpdaters.push((dt, time) => { grid.material.opacity = 0.25 + Math.sin(time * 1.5) * 0.1; });
      // laser beams from the corners
      if (!this.opts.studio) {
        for (const [x, z, c] of [[-80, -58, "#ff3cdc"], [80, -58, "#00f0ff"], [-80, 58, "#00f0ff"], [80, 58, "#ff3cdc"]]) {
          const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 2.5, 140, 12, 1, true),
            new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
          beam.position.set(x, 40, z);
          const b = new THREE.Group();
          b.add(beam);
          b.position.set(0, 0, 0);
          env.add(b);
          beam.geometry.translate(0, 70, 0);
          beam.position.set(x, 0, z);
          this.envUpdaters.push((dt, time) => {
            beam.rotation.z = Math.sin(time * 0.7 + x) * 0.5;
            beam.rotation.x = Math.cos(time * 0.5 + z) * 0.4;
          });
        }
      }
    }
  }

  buildDecor(env, t) {
    const studio = this.opts.studio;
    if (t.decor === "newyear") {
      const spots = studio ? [[-4, -3], [4.2, -2.6], [-5.5, 1.5]] : [[-70, -48], [70, -48], [-70, 48], [70, 48], [0, -50]];
      for (const [x, z] of spots) env.add(makeTree(x, z, studio ? 0.12 : 1));
      // garland lights along the stands
      const n = studio ? 60 : 420, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
      const palette = ["#ff3b4e", "#ffd166", "#2ee6a6", "#4cc9ff"].map((c) => new THREE.Color(c));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const r = studio ? 2.75 : 1;
        if (studio) pos.set([Math.cos(a) * r, 0.02, Math.sin(a) * r], i * 3);
        else {
          // rectangle around the pitch at the first tier
          const p = (i / n) * 4, side = Math.floor(p), f = p - side;
          const xs = [[-75 + 150 * f, -51], [75, -51 + 102 * f], [75 - 150 * f, 51], [-75, 51 - 102 * f]][side];
          pos.set([xs[0], 3 + Math.sin(f * 40) * 0.6, xs[1]], i * 3);
        }
        palette[i % 4].toArray(col, i * 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      const mat = new THREE.PointsMaterial({ size: studio ? 0.16 : 1.6, vertexColors: true, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      env.add(new THREE.Points(g, mat));
      this.envUpdaters.push((dt, time) => { mat.opacity = 0.6 + 0.4 * (Math.sin(time * 4) > 0 ? 1 : 0.4); });
    }
    if (t.decor === "halloween") {
      const spots = studio ? [[-3.6, -2.4, 0.55], [3.8, -1.6, 0.4], [-4.6, 1.2, 0.35], [2.8, 2.8, 0.3]]
        : [[-66, -45, 3], [66, -45, 2.5], [-66, 45, 2.2], [66, 45, 3], [-70, 0, 2], [70, 8, 1.8], [20, -48, 2.4]];
      for (const [x, z, s] of spots) env.add(makePumpkin(x, z, s));
      const light = new THREE.PointLight("#ff7a1a", studio ? 6 : 900, studio ? 12 : 120, 2);
      light.position.set(0, studio ? 3 : 25, 0);
      env.add(light);
      this.envUpdaters.push((dt, time) => { light.intensity = (studio ? 6 : 900) * (0.75 + Math.random() * 0.25 + Math.sin(time * 9) * 0.05); });
      // moon
      const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: "#ffe2b8", fog: false, transparent: true, depthWrite: false }));
      moon.position.set(-300, 260, -500);
      moon.scale.setScalar(260);
      env.add(moon);
      // bats
      const bats = [];
      for (let i = 0; i < (studio ? 5 : 14); i++) {
        const bat = makeBat();
        bat.userData = { r: studio ? 3 + Math.random() * 3 : 40 + Math.random() * 60, h: studio ? 2 + Math.random() * 2.5 : 20 + Math.random() * 30, s: 0.3 + Math.random() * 0.5, p: Math.random() * 6 };
        bat.scale.setScalar(studio ? 0.25 : 2.2);
        bats.push(bat);
        env.add(bat);
      }
      this.envUpdaters.push((dt, time) => {
        for (const b of bats) {
          const u = b.userData, a = time * u.s + u.p;
          b.position.set(Math.cos(a) * u.r, u.h + Math.sin(time * 2 + u.p) * 1.5, Math.sin(a) * u.r);
          b.rotation.y = -a;
          const f = Math.sin(time * 18 + u.p) * 0.9;
          b.children[0].rotation.z = f; b.children[1].rotation.z = -f;
        }
      });
    }
  }

  // -------------------------------------------------------------- loop & helpers
  add(obj) { this.content.add(obj); return obj; }
  clear() { for (const c of [...this.content.children]) { this.content.remove(c); disposeTree(c); } }
  onUpdate(fn) { this.updaters.push(fn); return fn; }

  resize() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = w + "px";
    this.renderer.domElement.style.height = h + "px";
    this.labels && this.labels.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  flyTo(pos, target, dur = 1.4) {
    this.tween = { from: this.camera.position.clone(), fromT: this.controls.target.clone(),
      to: new THREE.Vector3(...pos), toT: new THREE.Vector3(...target), t: 0, dur };
  }

  loop() {
    this.raf = requestAnimationFrame(this.loop);
    if (!this.visible || document.hidden) { this.clock.getDelta(); return; }
    const dt = Math.min(this.clock.getDelta(), 0.1);
    this.time += dt;
    if (this.tween) {
      const tw = this.tween;
      tw.t += dt / tw.dur;
      const k = easeInOut(Math.min(1, tw.t));
      this.camera.position.lerpVectors(tw.from, tw.to, k);
      this.controls.target.lerpVectors(tw.fromT, tw.toT, k);
      if (tw.t >= 1) this.tween = null;
    }
    for (const f of this.envUpdaters) f(dt, this.time);
    for (const f of this.updaters) f(dt, this.time);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.labels && this.labels.render(this.scene, this.camera);
  }

  // which content object is under the mouse?
  pick(ev, objects) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(v, this.camera);
    const hit = ray.intersectObjects(objects, true)[0];
    if (!hit) return null;
    let o = hit.object;
    while (o && !o.userData.pick) o = o.parent;
    return o;
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    removeEventListener("themechange", this.onTheme);
    this.ro.disconnect();
    this.io.disconnect();
    this.controls.dispose();
    disposeTree(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.el.innerHTML = "";
  }
}

export function disposeTree(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
      for (const k of ["map", "emissiveMap"]) if (m[k] && m[k] !== glowTex) m[k].dispose();
      m.dispose();
    });
    if (o.element && o.element.remove) o.element.remove();
  });
}

function hsl(hex, l) {
  const c = new THREE.Color(hex), o = {};
  c.getHSL(o);
  return [o.h, o.s, l];
}

// ------------------------------------------------------------------ props
function makeGoal(side, t) {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.3, emissive: t.lineGlow ? t.line : "#000", emissiveIntensity: t.lineGlow });
  const H = 2.67, Wd = 8, D = 2.2;
  const post = new THREE.CylinderGeometry(0.08, 0.08, H, 10);
  for (const z of [-Wd / 2, Wd / 2]) {
    const p = new THREE.Mesh(post, white);
    p.position.set(0, H / 2, z);
    p.castShadow = true;
    g.add(p);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, Wd, 10), white);
  bar.rotation.x = Math.PI / 2;
  bar.position.y = H;
  g.add(bar);
  // net
  const pts = [];
  const step = 0.5;
  // the net goes OUTSIDE the pitch: local +x points away from the field
  for (let z = -Wd / 2; z <= Wd / 2 + 0.01; z += step) { pts.push(0, H, z, D, H * 0.8, z, D, H * 0.8, z, D, 0, z); }
  for (let y = 0; y <= H * 0.8 + 0.01; y += step) pts.push(D, y, -Wd / 2, D, y, Wd / 2);
  for (let x = 0; x <= D + 0.01; x += step) pts.push(x, H - (H * 0.2 * x) / D, -Wd / 2, x, H - (H * 0.2 * x) / D, Wd / 2);
  for (const z of [-Wd / 2, Wd / 2]) {
    for (let x = 0; x <= D + 0.01; x += step) pts.push(x, 0, z, x, H - (H * 0.2 * x) / D, z);
    for (let y = 0; y <= H; y += step) pts.push(0, y, z, D, Math.min(y, H * 0.8), z);
  }
  pts.push(0, 0, -Wd / 2, D, 0, -Wd / 2, D, 0, -Wd / 2, D, 0, Wd / 2, D, 0, Wd / 2, 0, 0, Wd / 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.35 })));
  g.position.set(side * 60, 0, 0);
  if (side < 0) g.rotation.y = Math.PI;
  return g;
}

function makeTree(x, z, s) {
  const g = new THREE.Group();
  const green = new THREE.MeshStandardMaterial({ color: "#0f6b3f", roughness: 0.8 });
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(4.2 - i * 0.9, 4.2, 10), green);
    c.position.y = 3 + i * 2.4;
    c.castShadow = true;
    g.add(c);
  }
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 2), new THREE.MeshStandardMaterial({ color: "#5a3a22" }));
  trunk.position.y = 1;
  g.add(trunk);
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.8), new THREE.MeshBasicMaterial({ color: "#ffd166" }));
  star.position.y = 13;
  g.add(star);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: "#ffd166", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.position.y = 13;
  glow.scale.setScalar(6);
  g.add(glow);
  const cols = ["#ff3b4e", "#ffd166", "#4cc9ff", "#ffffff"];
  for (let i = 0; i < 26; i++) {
    const h = 2 + Math.random() * 9, r = (4.4 - (h - 2) * 0.42) * 0.85, a = Math.random() * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color: cols[i % 4] }));
    b.position.set(Math.cos(a) * r, h, Math.sin(a) * r);
    g.add(b);
  }
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  return g;
}

function makePumpkin(x, z, s) {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 32, 20);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const vx = p.getX(i), vz = p.getZ(i), a = Math.atan2(vz, vx);
    const k = 1 + Math.cos(a * 8) * 0.06;
    p.setXYZ(i, vx * k, p.getY(i) * 0.78, vz * k);
  }
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: "#ff7a1a", roughness: 0.55, emissive: "#ff5a00", emissiveIntensity: 0.35 }));
  body.position.y = 0.78;
  body.castShadow = true;
  g.add(body);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.4, 6), new THREE.MeshStandardMaterial({ color: "#3d5a1a" }));
  stem.position.y = 1.65;
  stem.rotation.z = 0.2;
  g.add(stem);
  // glowing face
  const face = new THREE.MeshBasicMaterial({ color: "#ffd36b" });
  for (const ex of [-0.32, 0.32]) {
    const eye = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.26, 3), face);
    eye.position.set(ex, 1.02, 0.86);
    eye.rotation.x = Math.PI / 2;
    g.add(eye);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.07, 6, 16, Math.PI), face);
  mouth.position.set(0, 0.68, 0.88);
  mouth.rotation.z = Math.PI;
  g.add(mouth);
  g.position.set(x, 0, z);
  g.rotation.y = Math.atan2(-x, -z);
  g.scale.setScalar(s);
  return g;
}

function makeBat() {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: "#0a0410", side: THREE.DoubleSide });
  const shape = new THREE.Shape();
  shape.moveTo(0, 0); shape.quadraticCurveTo(0.6, 0.5, 1.4, 0.3); shape.lineTo(1.1, 0); shape.lineTo(1.2, -0.25);
  shape.lineTo(0.8, -0.1); shape.lineTo(0.6, -0.3); shape.lineTo(0.3, -0.1); shape.lineTo(0, 0);
  const wing = new THREE.ShapeGeometry(shape);
  const l = new THREE.Mesh(wing, mat), r = new THREE.Mesh(wing, mat);
  r.scale.x = -1;
  l.rotation.x = r.rotation.x = -Math.PI / 2;
  const lw = new THREE.Group(); lw.add(l);
  const rw = new THREE.Group(); rw.add(r);
  g.add(lw, rw);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), mat);
  body.scale.set(1, 0.8, 1.6);
  g.add(body);
  return g;
}
