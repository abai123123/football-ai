// 3D footballer (built from simple shapes, with joints for animation), ball and helpers.
import { THREE, CSS2DObject, glowTexture } from "./stage.js";
import { inkFor } from "./i18n.js";

const SKIN = "#d6a27c";
const HAIR = "#2a1d15";

function numberTexture(num, color, ink, name) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 320;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 256, 320);
  g.textAlign = "center";
  g.fillStyle = ink;
  if (name) {
    g.font = "800 34px Unbounded, Arial, sans-serif";
    g.fillText(String(name).toUpperCase().slice(0, 12), 128, 60);
  }
  g.font = "900 190px Unbounded, Arial, sans-serif";
  g.lineWidth = 8;
  g.strokeStyle = color;
  g.strokeText(num ?? "", 128, 250);
  g.fillText(num ?? "", 128, 250);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function limb(r, len, mat, seg) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, seg), mat);
  m.position.y = -len / 2 - r * 0.3;
  m.castShadow = true;
  return m;
}

/**
 * Build a footballer.
 * opts: { kit, kit2, shorts, socks, number, name, detail: 'low'|'high', hat }
 * returns { group, parts, mats, animate(mode, dt), setKit() }
 */
export function makePlayer(opts = {}) {
  const hi = opts.detail === "high";
  const seg = hi ? 16 : 6;
  const kit = opts.kit || "#3cf2a0";
  const kit2 = opts.kit2 || "#ffffff";
  const mats = {
    kit: new THREE.MeshStandardMaterial({ color: kit, roughness: 0.55, metalness: 0.05 }),
    trim: new THREE.MeshStandardMaterial({ color: kit2, roughness: 0.55 }),
    shorts: new THREE.MeshStandardMaterial({ color: opts.shorts || kit2, roughness: 0.6 }),
    socks: new THREE.MeshStandardMaterial({ color: opts.socks || kit, roughness: 0.6 }),
    skin: new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.65 }),
    hair: new THREE.MeshStandardMaterial({ color: HAIR, roughness: 0.9 }),
    boot: new THREE.MeshStandardMaterial({ color: "#111318", roughness: 0.35, metalness: 0.3 }),
  };
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const hips = new THREE.Group();
  hips.position.y = 0.94;
  body.add(hips);

  const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.26, seg * 2), mats.shorts);
  shorts.position.y = -0.04;
  shorts.castShadow = true;
  hips.add(shorts);

  const torso = new THREE.Group();
  torso.position.y = 0.08;
  hips.add(torso);
  const jersey = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.36, 6, seg * 2), mats.kit);
  jersey.scale.set(1.2, 1, 0.72);
  jersey.position.y = 0.3;
  jersey.castShadow = true;
  torso.add(jersey);
  if (hi) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 8, 24), mats.trim);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.6;
    torso.add(collar);
  }
  // shirt number on the back (and small one on the front)
  const ink = inkFor(kit) === "#ffffff" ? "#ffffff" : "#0b1220";
  const numTex = numberTexture(opts.number, kit, opts.numberColor || ink, hi ? opts.name : null);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.42), new THREE.MeshBasicMaterial({ map: numTex, transparent: true, depthWrite: false }));
  back.position.set(0, 0.36, -0.158);
  back.rotation.y = Math.PI;
  torso.add(back);
  if (hi) {
    const front = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.15), new THREE.MeshBasicMaterial({ map: numberTexture(opts.number, kit, opts.numberColor || ink), transparent: true, depthWrite: false }));
    front.position.set(0.085, 0.44, 0.158);
    torso.add(front);
  }

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.1, seg), mats.skin);
  neck.position.y = 0.62;
  torso.add(neck);
  const head = new THREE.Group();
  head.position.y = 0.76;
  torso.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, seg * 2, seg * 2), mats.skin);
  skull.scale.set(0.92, 1.08, 1);
  skull.castShadow = true;
  head.add(skull);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.122, seg * 2, seg, 0, Math.PI * 2, 0, Math.PI * 0.5), mats.hair);
  hair.scale.set(0.95, 1.05, 1.04);
  hair.position.set(0, 0.012, -0.008);
  hair.rotation.x = -0.25;
  head.add(hair);
  if (hi) {
    for (const ex of [-0.04, 0.04]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), new THREE.MeshBasicMaterial({ color: "#1a1a1a" }));
      eye.position.set(ex, 0.01, 0.105);
      head.add(eye);
    }
    for (const ex of [-0.112, 0.112]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), mats.skin);
      ear.position.set(ex, 0, 0);
      ear.scale.set(0.5, 1, 0.8);
      head.add(ear);
    }
  }
  let hat = null;
  if (opts.hat === "santa") {
    hat = new THREE.Group();
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 24), new THREE.MeshStandardMaterial({ color: "#d61f2c", roughness: 0.7 }));
    cone.position.y = 0.2; cone.rotation.z = -0.35; cone.position.x = -0.04;
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.035, 10, 28), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1 }));
    brim.rotation.x = Math.PI / 2; brim.position.y = 0.075;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 12), brim.material);
    pom.position.set(-0.12, 0.31, 0);
    hat.add(cone, brim, pom);
    head.add(hat);
  }
  if (opts.hat === "witch") {
    hat = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: "#1d0b2b", roughness: 0.8 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.34, 24), m);
    cone.position.y = 0.25; cone.rotation.z = 0.25;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.015, 32), m);
    brim.position.y = 0.09;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.11, 0.04, 24), new THREE.MeshStandardMaterial({ color: "#ff7a1a", emissive: "#ff7a1a", emissiveIntensity: 0.5 }));
    band.position.y = 0.12;
    hat.add(cone, brim, band);
    head.add(hat);
  }

  // arms
  const arm = (side) => {
    const sh = new THREE.Group();
    sh.position.set(side * 0.255, 0.52, 0);
    torso.add(sh);
    const sleeve = limb(0.058, 0.16, mats.kit, seg);
    sh.add(sleeve);
    const upper = limb(0.048, 0.1, mats.skin, seg);
    upper.position.y = -0.24;
    sh.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -0.29;
    sh.add(elbow);
    elbow.add(limb(0.044, 0.2, mats.skin, seg));
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, seg, seg), mats.skin);
    hand.position.y = -0.3;
    elbow.add(hand);
    return [sh, elbow];
  };
  const [lSh, lEl] = arm(1);
  const [rSh, rEl] = arm(-1);

  // legs
  const leg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, -0.1, 0);
    hips.add(hip);
    hip.add(limb(0.082, 0.26, mats.skin, seg));
    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);
    const sock = limb(0.068, 0.26, mats.socks, seg);
    knee.add(sock);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.27), mats.boot);
    boot.position.set(0, -0.44, 0.05);
    boot.castShadow = true;
    knee.add(boot);
    return [hip, knee];
  };
  const [lHip, lKnee] = leg(1);
  const [rHip, rKnee] = leg(-1);

  const parts = { body, hips, torso, head, lSh, lEl, rSh, rEl, lHip, lKnee, rHip, rKnee, hat };
  const anim = { mode: "idle", t: Math.random() * 10, k: 0, speed: 1 };

  function animate(mode, dt, speed = 1) {
    if (mode !== anim.mode) { anim.mode = mode; anim.k = 0; }
    anim.t += dt;
    anim.k += dt;
    anim.speed = speed;
    pose(parts, anim);
  }
  return { group, parts, mats, animate, anim };
}

const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k);

function reset(p) {
  for (const k of ["lSh", "rSh", "lEl", "rEl", "lHip", "rHip", "lKnee", "rKnee", "torso", "head", "hips", "body"]) {
    p[k].rotation.set(0, 0, 0);
  }
  p.body.position.y = 0;
}

function pose(p, a) {
  reset(p);
  const t = a.t;
  if (a.mode === "idle") {
    const b = Math.sin(t * 2.2);
    p.torso.scale.y = 1 + b * 0.012;
    p.lSh.rotation.z = 0.14 + b * 0.02; p.rSh.rotation.z = -0.14 - b * 0.02;
    p.lEl.rotation.x = -0.25; p.rEl.rotation.x = -0.25;
    p.hips.rotation.z = Math.sin(t * 0.8) * 0.03;
    p.head.rotation.y = Math.sin(t * 0.5) * 0.25;
    p.lHip.rotation.z = 0.03; p.rHip.rotation.z = -0.03;
  } else if (a.mode === "run") {
    const ph = t * 10 * Math.max(0.5, a.speed);
    const s = Math.sin(ph);
    p.lHip.rotation.x = -s * 0.75; p.rHip.rotation.x = s * 0.75;
    p.lKnee.rotation.x = Math.max(0, s) * 1.3 + 0.15; p.rKnee.rotation.x = Math.max(0, -s) * 1.3 + 0.15;
    p.lSh.rotation.x = s * 0.7; p.rSh.rotation.x = -s * 0.7;
    p.lSh.rotation.z = 0.12; p.rSh.rotation.z = -0.12;
    p.lEl.rotation.x = -1.3; p.rEl.rotation.x = -1.3;
    p.torso.rotation.x = 0.16;
    p.body.position.y = Math.abs(Math.cos(ph)) * 0.06;
  } else if (a.mode === "kick") {
    const k = a.k % 2.2;
    p.lSh.rotation.z = 0.9; p.rSh.rotation.z = -0.7;
    p.lKnee.rotation.x = 0.25; p.lHip.rotation.x = -0.15;
    if (k < 0.6) { // wind-up
      const q = smooth(k / 0.6);
      p.rHip.rotation.x = lerp(0, 0.95, q); p.rKnee.rotation.x = lerp(0.1, 1.5, q);
      p.torso.rotation.x = lerp(0, -0.15, q); p.torso.rotation.y = lerp(0, 0.35, q);
    } else if (k < 0.8) { // strike
      const q = smooth((k - 0.6) / 0.2);
      p.rHip.rotation.x = lerp(0.95, -1.35, q); p.rKnee.rotation.x = lerp(1.5, 0.05, q);
      p.torso.rotation.x = lerp(-0.15, 0.2, q); p.torso.rotation.y = lerp(0.35, -0.3, q);
    } else { // follow-through and back
      const q = smooth(Math.min(1, (k - 0.8) / 1.0));
      p.rHip.rotation.x = lerp(-1.35, 0, q); p.rKnee.rotation.x = lerp(0.05, 0.1, q);
      p.torso.rotation.x = lerp(0.2, 0, q); p.torso.rotation.y = lerp(-0.3, 0, q);
    }
  } else if (a.mode === "juggle") {
    const ph = (t * 1.7) % 1;
    const up = ph < 0.3 ? Math.sin((ph / 0.3) * Math.PI) : 0;
    p.rHip.rotation.x = -up * 0.75; p.rKnee.rotation.x = 0.35 - up * 0.3;
    p.lKnee.rotation.x = 0.15;
    p.lSh.rotation.z = 0.55; p.rSh.rotation.z = -0.55;
    p.lEl.rotation.x = -0.4; p.rEl.rotation.x = -0.4;
    p.head.rotation.x = 0.35;
    p.torso.rotation.x = 0.06;
  } else if (a.mode === "celebrate") {
    const j = Math.abs(Math.sin(t * 4.5));
    p.body.position.y = j * 0.32;
    p.lSh.rotation.z = 2.7 + Math.sin(t * 9) * 0.15; p.rSh.rotation.z = -2.7 - Math.sin(t * 9) * 0.15;
    p.lEl.rotation.x = -0.2; p.rEl.rotation.x = -0.2;
    p.lKnee.rotation.x = (1 - j) * 0.6; p.rKnee.rotation.x = (1 - j) * 0.6;
    p.lHip.rotation.x = -(1 - j) * 0.3; p.rHip.rotation.x = -(1 - j) * 0.3;
    p.head.rotation.x = -0.35;
  } else if (a.mode === "keeper") {
    p.lHip.rotation.z = 0.3; p.rHip.rotation.z = -0.3;
    p.lKnee.rotation.x = 0.5; p.rKnee.rotation.x = 0.5;
    p.lHip.rotation.x = -0.3; p.rHip.rotation.x = -0.3;
    p.body.position.y = -0.08;
    p.torso.rotation.x = 0.3;
    p.lSh.rotation.z = 0.7; p.rSh.rotation.z = -0.7;
    p.lSh.rotation.x = -0.6; p.rSh.rotation.x = -0.6;
  }
}

// ------------------------------------------------------------------ ball
export function makeBall(radius = 0.11, style = "classic") {
  if (style === "pumpkin") {
    const geo = new THREE.SphereGeometry(radius, 24, 16);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.cos(a * 8) * 0.07;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.85, p.getZ(i) * k);
    }
    geo.computeVertexNormals();
    const g = new THREE.Group();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: "#ff7a1a", emissive: "#ff4d00", emissiveIntensity: 0.4, roughness: 0.5 }));
    m.castShadow = true;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.08, radius * 0.13, radius * 0.4, 6), new THREE.MeshStandardMaterial({ color: "#3d5a1a" }));
    stem.position.y = radius * 0.95;
    g.add(m, stem);
    return g;
  }
  const geo = new THREE.IcosahedronGeometry(radius, 2).toNonIndexed();
  const ico = new THREE.IcosahedronGeometry(1, 0);
  const verts = [];
  const ip = ico.attributes.position;
  for (let i = 0; i < ip.count; i++) {
    const v = new THREE.Vector3(ip.getX(i), ip.getY(i), ip.getZ(i)).normalize();
    if (!verts.some((u) => u.distanceTo(v) < 0.01)) verts.push(v);
  }
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const base = new THREE.Color(style === "ornament" ? "#d61f2c" : style === "neon" ? "#0b0b1a" : "#ffffff");
  const spot = new THREE.Color(style === "ornament" ? "#ffd166" : style === "neon" ? "#00f0ff" : "#14161c");
  for (let i = 0; i < pos.count; i += 3) {
    const c = new THREE.Vector3();
    for (let j = 0; j < 3; j++) c.add(new THREE.Vector3(pos.getX(i + j), pos.getY(i + j), pos.getZ(i + j)));
    c.normalize();
    const near = verts.some((v) => v.angleTo(c) < 0.32);
    for (let j = 0; j < 3; j++) (near ? spot : base).toArray(colors, (i + j) * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: style === "ornament" ? 0.6 : 0.05,
    emissive: style === "neon" ? "#00f0ff" : "#000000", emissiveIntensity: style === "neon" ? 0.25 : 0 });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}

export function ballStyle(theme) {
  return { halloween: "pumpkin", newyear: "ornament", neon: "neon" }[theme] || "classic";
}

// ------------------------------------------------------------------ helpers for analysis layers
export function label(text, cls = "") {
  const div = document.createElement("div");
  div.className = "lbl " + cls;
  div.textContent = text;
  return new CSS2DObject(div);
}

export function ring(color, r = 1.3, opacity = 0.9) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.72, r, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.04;
  return m;
}

export function glow(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size);
  return s;
}

// curved tube between two ground points (pass network, pass lines)
export function arc(a, b, { color = "#fff", radius = 0.15, height = null, opacity = 0.85, segments = 40 } = {}) {
  const mid = a.clone().add(b).multiplyScalar(0.5);
  mid.y = height ?? Math.min(12, a.distanceTo(b) * 0.22);
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 8, false),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  m.userData.curve = curve;
  return m;
}

// flat arrow on the ground: "move here"
export function groundArrow(from, to, color = "#3cf2a0") {
  const g = new THREE.Group();
  const dir = to.clone().sub(from);
  const len = dir.length();
  if (len < 0.5) return g;
  const shaft = new THREE.Mesh(new THREE.PlaneGeometry(0.45, Math.max(0.1, len - 1.4)),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  shaft.rotation.x = -Math.PI / 2;
  shaft.position.z = (len - 1.4) / 2;
  const headShape = new THREE.Shape();
  headShape.moveTo(-0.9, 0); headShape.lineTo(0.9, 0); headShape.lineTo(0, 1.5); headShape.lineTo(-0.9, 0);
  const head = new THREE.Mesh(new THREE.ShapeGeometry(headShape), shaft.material);
  head.rotation.x = Math.PI / 2;
  head.position.z = len - 1.5;
  const inner = new THREE.Group();
  inner.add(shaft, head);
  g.add(inner);
  g.position.copy(from).setY(0.08);
  g.rotation.y = Math.atan2(dir.x, dir.z);
  return g;
}

// dashed line (suggested pass)
export function dashed(a, b, color = "#ffd166", height = 1) {
  const mid = a.clone().add(b).multiplyScalar(0.5);
  mid.y = height;
  const pts = new THREE.QuadraticBezierCurve3(a.clone().setY(0.4), mid, b.clone().setY(0.4)).getPoints(40);
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const line = new THREE.Line(geo, new THREE.LineDashedMaterial({ color, dashSize: 0.8, gapSize: 0.5, linewidth: 2 }));
  line.computeLineDistances();
  return line;
}

export function gkColor(a, b) {
  const opts = ["#f5e663", "#22d3ee", "#a855f7", "#f472b6", "#111827", "#84cc16"];
  const d = (x, y) => {
    const p = new THREE.Color(x), q = new THREE.Color(y);
    return Math.hypot(p.r - q.r, p.g - q.g, p.b - q.b);
  };
  return opts.sort((x, y) => Math.min(d(y, a), d(y, b)) - Math.min(d(x, a), d(x, b)))[0];
}
