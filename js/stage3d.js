// The 3D view of a scene (see js/scene.js for what a scene is).
//
// Everything made of yarn is a tube along a list of points, given in scene
// coordinates: x and y as in the flat picture (y down), z toward you. Tubes are
// pooled and their geometry is rewritten in place, and only when they move, so
// a frame costs little. One canvas and WebGL context is shared by all stitches.

import * as T from './vendor/three.js';
import { W, H, LAYOUTS, POST_H, targetX, depth, shaftDir3, airLinkPos } from './scene.js';

const SHAFT = 5.2; // hook radius
const GRIP_AT = 205; // where the handle's grip starts
const HOOK_LEN = 285;
const YARN = 3; // yarn radius
const FOV = 28;
const HOME = { yaw: -14, pitch: 24 }; // the view a stitch opens with, in degrees
const PITCH = [-25, 75];

// ---------- small vector helpers (points are [x, y, z]) ----------

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (t) => { const k = clamp(t); return k * k * (3 - 2 * k); };
const xyz = (p) => [p.x, p.y, p.z || 0];

/** n points along a smooth curve through pts (Catmull-Rom). */
function curve(pts, n, closed = false) {
  const m = pts.length;
  const at = (i) => (closed ? pts[(i + m) % m] : pts[clamp(i, 0, m - 1)]);
  const out = [];
  for (let k = 0; k < n; k++) {
    const u = closed ? (k / n) * m : (k / (n - 1)) * (m - 1);
    const i = Math.min(Math.floor(u), closed ? m - 1 : m - 2);
    const t = u - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push([0, 1, 2].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t
      + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
  }
  return out;
}

/** n points around an ellipse with centre c and half-axes a and b; a0..a1 in turns. */
function arc(c, a, b, n, a0 = 0, a1 = 1) {
  const full = a1 - a0 === 1;
  return Array.from({ length: n }, (_, k) => {
    const th = (a0 + (a1 - a0) * (k / (full ? n : n - 1))) * Math.PI * 2;
    return add(add(c, a, Math.cos(th)), b, Math.sin(th));
  });
}

// ---------- tubes ----------

const RADIAL = 8;
const CAP = [90, 55, 25].map((d) => (d * Math.PI) / 180); // rounded ends
const COS = Array.from({ length: RADIAL + 1 }, (_, j) => Math.cos((j / RADIAL) * Math.PI * 2));
const SIN = Array.from({ length: RADIAL + 1 }, (_, j) => Math.sin((j / RADIAL) * Math.PI * 2));
const indexCache = new Map();

function tubeIndex(rings) {
  if (!indexCache.has(rings)) {
    const idx = [];
    for (let i = 0; i < rings - 1; i++) {
      for (let j = 0; j < RADIAL; j++) {
        const a = i * (RADIAL + 1) + j;
        const b = a + RADIAL + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    indexCache.set(rings, new T.BufferAttribute(new Uint16Array(idx), 1));
  }
  return indexCache.get(rings);
}

/** A tube mesh with a fixed number of points, whose shape can be rewritten. */
class Tube {
  constructor(n, closed) {
    this.n = n;
    this.closed = closed;
    this.rings = closed ? n + 1 : n + CAP.length * 2;
    const verts = this.rings * (RADIAL + 1);
    const g = new T.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
      g.setAttribute(name, new T.BufferAttribute(new Float32Array(verts * size), size).setUsage(T.DynamicDrawUsage));
    }
    g.setIndex(tubeIndex(this.rings));
    this.mesh = new T.Mesh(g);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.last = null;
  }

  /** pts: n points in scene coordinates; radius: a number, or one per point. */
  shape(pts, radius) {
    const { n, closed, last } = this;
    if (last && last.radius === radius && last.pts.every((p, i) => Math.abs(p[0] - pts[i][0]) + Math.abs(p[1] - pts[i][1]) + Math.abs(p[2] - pts[i][2]) < 0.02)) return;
    this.last = { pts, radius };
    const w = pts.map((p) => [p[0] - W / 2, H / 2 - p[1], p[2]]);
    const rad = (i) => (typeof radius === 'number' ? radius : radius[i % n]);
    const tan = w.map((_, i) => unit(add(closed ? w[(i + 1) % n] : w[Math.min(i + 1, n - 1)], closed ? w[(i - 1 + n) % n] : w[Math.max(i - 1, 0)], -1)));

    // carry one normal along the curve so the tube doesn't twist
    let nor = Math.abs(tan[0][2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
    const normals = [];
    for (let i = 0; i < n; i++) {
      nor = unit(add(nor, tan[i], -dot(nor, tan[i])));
      normals.push(nor);
    }
    let turn = 0; // on a closed tube, spread the leftover twist along it
    if (closed) {
      const back = unit(add(nor, tan[0], -dot(nor, tan[0])));
      turn = Math.atan2(dot(cross(back, normals[0]), tan[0]), dot(back, normals[0]));
    }

    const { position, normal, uv } = this.mesh.geometry.attributes;
    let v = 0;
    const ring = (c, t, nn, r, tip, len, extra = 0) => {
      const bi = cross(t, nn);
      const cs = Math.cos(extra);
      const sn = Math.sin(extra);
      const ct = Math.cos(tip);
      const st = Math.sin(tip);
      for (let j = 0; j <= RADIAL; j++) {
        const x = COS[j] * cs - SIN[j] * sn;
        const y = SIN[j] * cs + COS[j] * sn;
        const nx = (nn[0] * x + bi[0] * y) * ct + t[0] * st;
        const ny = (nn[1] * x + bi[1] * y) * ct + t[1] * st;
        const nz = (nn[2] * x + bi[2] * y) * ct + t[2] * st;
        position.setXYZ(v, c[0] + nx * r, c[1] + ny * r, c[2] + nz * r);
        normal.setXYZ(v, nx, ny, nz);
        uv.setXY(v, len / 11, j / RADIAL);
        v += 1;
      }
    };
    let len = 0;
    if (!closed) CAP.forEach((a) => ring(w[0], tan[0], normals[0], rad(0), -a, 0));
    for (let i = 0; i < n; i++) {
      if (i) len += Math.hypot(...add(w[i], w[i - 1], -1));
      ring(w[i], tan[i], normals[i], rad(i), 0, len, (turn * i) / n);
    }
    if (closed) {
      len += Math.hypot(...add(w[0], w[n - 1], -1));
      ring(w[0], tan[0], normals[0], rad(0), 0, len, 0);
    } else [...CAP].reverse().forEach((a) => ring(w[n - 1], tan[n - 1], normals[n - 1], rad(n - 1), a, len));
    position.needsUpdate = true;
    normal.needsUpdate = true;
    uv.needsUpdate = true;
  }
}

// ---------- textures and colours ----------

/** Two small tiling textures that make a tube look like plied yarn. */
function yarnTextures() {
  const N = 64;
  const shade = new Uint8Array(N * N * 4);
  const bump = new Uint8Array(N * N * 4);
  const height = (x, y) => Math.abs(Math.sin(Math.PI * ((x + 2 * y) / N))) ** 0.6; // plies winding round the strand
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      const fibre = ((x * 37 + y * 101 + ((x * y) % 13) * 17) % 23) / 23;
      const c = 150 + 95 * height(x, y) + 10 * fibre;
      shade.set([c, c, c, 255], i);
      const dx = height(x - 1, y) - height(x + 1, y);
      const dy = height(x, y - 1) - height(x, y + 1);
      const l = Math.hypot(dx * 2.2, dy * 2.2, 1);
      bump.set([127 + (dx * 2.2 / l) * 127, 127 + (dy * 2.2 / l) * 127, 127 + 127 / l, 255], i);
    }
  }
  return [shade, bump].map((data, k) => {
    const t = new T.DataTexture(data, N, N);
    t.wrapS = T.RepeatWrapping;
    t.wrapT = T.RepeatWrapping;
    t.magFilter = T.LinearFilter;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    if (k === 0) t.colorSpace = T.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  });
}

// what each kind of yarn is coloured with (CSS variables from styles.css)
const ROLES = {
  row: '--row', line: '--row-line', accent: '--accent', yarn: '--yarn', sage: '--sage', hook: '--hook', grip: '--hook-dark',
  lit: ['--row', '--accent'], // the post a stitch goes around: a half-way tint, so new yarn stands out on it
};

// ---------- the stage ----------

class Stage {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'stage-3d';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.renderer = new T.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.camera = new T.PerspectiveCamera(FOV, W / H, 40, 2000);
    this.scene = new T.Scene();

    this.scene.add(new T.HemisphereLight(0xffffff, 0xcbb8a8, 2.0));
    const sun = new T.DirectionalLight(0xfff4e6, 2.3);
    sun.position.set(-170, 260, 300);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -230, right: 260, top: 200, bottom: -200, near: 50, far: 900 });
    sun.shadow.bias = -0.002;
    sun.shadow.normalBias = 0.8;
    this.sun = sun;
    this.scene.add(sun, sun.target);
    const fill = new T.DirectionalLight(0xffffff, 0.7); // keeps the back readable
    fill.position.set(200, 80, -300);
    this.scene.add(fill);

    const [map, normalMap] = yarnTextures();
    this.mats = {};
    for (const role of Object.keys(ROLES)) {
      const metal = role === 'hook' || role === 'grip';
      this.mats[role] = new T.MeshStandardMaterial(metal
        ? { roughness: role === 'hook' ? 0.28 : 0.5, metalness: 0.15 }
        : { roughness: 0.95, metalness: 0, map, normalMap });
    }
    this.faded = new Map(); // role -> materials for see-through yarn
    this.pools = new Map();
    this.used = new Map();
    this.buildHook();
    this.buildBall();

    this.view = { ...HOME };
    this.sizes = new ResizeObserver(() => this.resize());
    this.sizes.observe(this.canvas);
    const recolour = () => { this.recolour(); this.render(); };
    new MutationObserver(recolour).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-mode'] });
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolour);
    this.canvas.addEventListener('webglcontextrestored', () => this.render());
    this.recolour();
  }

  recolour() {
    const css = getComputedStyle(document.documentElement);
    for (const [role, names] of Object.entries(ROLES)) {
      const [c, c2] = [names].flat().map((n) => new T.Color(css.getPropertyValue(n).trim() || '#c8643b'));
      if (c2) c.lerp(c2, 0.4);
      this.mats[role].color.copy(c);
      (this.faded.get(role) || []).forEach((m) => m.color.copy(c));
    }
  }

  // ----- fixed objects -----

  /** The hook, lying along +x from its tip, with the throat facing down. */
  buildHook() {
    const group = new T.Group();
    const part = (prof, mat) => {
      const tube = new Tube(prof.length, false);
      tube.shape(prof.map(([x, , dy]) => [x + W / 2, H / 2 - (dy || 0), 0]), prof.map(([, r]) => r));
      const mesh = tube.mesh;
      mesh.material = mat;
      group.add(mesh);
      return mesh;
    };
    // [distance from the tip, radius, how far up the middle sits]
    part([[-3, 2.2], [-1, 4], [2, 5], [5, 5.1], [7, 4.4, 0.6], [9, 3.2, 1.8], [12, 3, 2], [15, 3.3, 1.7], [19, 4.4, 0.7],
      [24, SHAFT], [60, SHAFT], [120, SHAFT], [180, SHAFT], [GRIP_AT + 4, SHAFT]], this.mats.hook);
    part([[GRIP_AT, 6], [GRIP_AT + 5, 7.6], [GRIP_AT + 25, 8.4], [GRIP_AT + 50, 7.6], [HOOK_LEN - 8, 8.2], [HOOK_LEN, 7]], this.mats.grip);
    this.hook = group;
    this.scene.add(group);
  }

  /** The ball the working yarn comes from. It sits outside the opening view. */
  buildBall() {
    this.ball = new T.Group();
    const c = [452, 196, -70];
    const core = new T.Mesh(new T.SphereGeometry(27, 24, 16), this.mats.yarn);
    core.position.set(c[0] - W / 2, H / 2 - c[1], c[2]);
    core.castShadow = true;
    core.receiveShadow = true;
    this.ball.add(core);
    for (let k = 0; k < 21; k++) {
      // bands of yarn wound in three directions
      const dir = Math.floor(k / 7);
      const off = ((k % 7) - 3) * 6.4;
      const axis = unit([[0.3, 1, 0.2], [1, -0.4, 0.5], [-0.4, 0.3, 1]][dir]);
      const u = unit(cross(axis, [0.31, 0.2, 0.93]));
      const v = cross(axis, u);
      const r = Math.sqrt(28.5 ** 2 - off ** 2);
      const tube = new Tube(28, true);
      tube.shape(arc(add(c, axis, off), u.map((q) => q * r), v.map((q) => q * r), 28), 3);
      tube.mesh.material = this.mats.yarn;
      this.ball.add(tube.mesh);
    }
    this.scene.add(this.ball);
  }

  // ----- drawing yarn -----

  /** Draw a tube through points already sampled along the curve. */
  tube(pts, role, { r = YARN, closed = false, op = 1 } = {}) {
    if (op <= 0.02) return;
    const key = `${pts.length}${closed ? 'c' : ''}`;
    if (!this.pools.has(key)) this.pools.set(key, []);
    const pool = this.pools.get(key);
    const i = this.used.get(key) || 0;
    this.used.set(key, i + 1);
    if (!pool[i]) {
      pool[i] = new Tube(pts.length, closed);
      this.scene.add(pool[i].mesh);
    }
    const { mesh } = pool[i];
    pool[i].shape(pts, r);
    mesh.visible = true;
    mesh.castShadow = op > 0.6;
    mesh.material = op > 0.98 ? this.mats[role] : this.fadedMat(role, op);
  }

  fadedMat(role, op) {
    if (!this.faded.has(role)) this.faded.set(role, []);
    const list = this.faded.get(role);
    const i = this.fadedUsed[role] || 0;
    this.fadedUsed[role] = i + 1;
    if (!list[i]) {
      list[i] = this.mats[role].clone();
      list[i].transparent = true;
    }
    list[i].opacity = op;
    return list[i];
  }

  /**
   * Move yarn off the hook: any point closer to the shaft than a strand can be
   * is pushed along `way` until it clears it, so yarn drapes over the hook.
   */
  clear(pts, way, r = YARN) {
    const h = this.h;
    if (!h) return pts;
    const reach = SHAFT + r + 0.4;
    return pts.map((p, i) => {
      const w = typeof way === 'function' ? way(p, i) : way;
      if (!w) return p;
      const rel = add(p, h.tip, -1);
      const s = dot(rel, h.dir);
      if (s < -5 || s > HOOK_LEN) return p;
      const need = s < 0 ? reach * Math.sqrt(1 - (s / 5) ** 2) : reach;
      const d = add(rel, h.dir, -s);
      const gap = dot(d, d) - need * need;
      if (gap >= 0) return p;
      const f = add(w, h.dir, -dot(w, h.dir)); // the part of the push that leads away from the shaft
      const ff = dot(f, f);
      if (ff < 0.05) return p;
      const b = dot(d, f);
      return add(p, w, (-b + Math.sqrt(b * b - ff * gap)) / ff);
    });
  }

  // ----- the hook, its loops and the working yarn -----

  /** Directions around the shaft: along it, up, and to the side that faces you. */
  static frame(d) {
    const v = shaftDir3(d);
    const dir = [v.x, v.y, v.z];
    const up = unit(add([0, -1, 0], dir, dir[1]));
    let side = cross(dir, up);
    if (side[2] < 0) side = side.map((q) => -q);
    return { tip: [d.x, d.y, d.z], dir, up, side };
  }

  /** A point on a loop around the shaft; turn 0 is the top, 0.25 the front, 0.5 the bottom. */
  static onLoop(f, s, turn, size = 1) {
    const th = turn * Math.PI * 2;
    const R = (SHAFT + YARN + 0.3) * size;
    const y = Math.cos(th) * (Math.cos(th) < 0 ? 1.45 : 1); // loops hang down a little
    return add(add(add(f.tip, f.dir, s), f.side, Math.sin(th) * R), f.up, y * R);
  }

  static loop(f, s, size = 1) {
    return Array.from({ length: 24 }, (_, k) => Stage.onLoop(f, s, k / 24, size));
  }

  drawHook(sc) {
    const d = depth(sc.pose);
    const f = Stage.frame(d);
    this.h = sc.faded ? null : f;
    this.f = f;
    this.off = d.off;
    const flip = ([x, y, z]) => new T.Vector3(x, -y, z);
    const x = flip(f.dir);
    const y = flip(f.up);
    const m = new T.Matrix4().makeBasis(x, y, new T.Vector3().crossVectors(x, y));
    m.setPosition(f.tip[0] - W / 2, H / 2 - f.tip[1], f.tip[2]);
    this.hook.matrixAutoUpdate = false;
    this.hook.matrix.copy(m);
    this.hook.visible = !sc.faded;

    const role = { new: 'accent', through: 'sage' };
    const spot = (l) => l.s + (l.off ?? d.off);
    for (const l of sc.loops) {
      this.tube(Stage.loop(f, spot(l), l.scale ?? 1), role[l.kind] || 'line', { closed: true, op: l.op ?? 1 });
    }

    // the loop nearest the tip, which the yarn runs to
    const first = sc.loops.length ? sc.loops.reduce((a, l) => (l.s < a.s ? l : a)) : null;
    let from = first && Stage.onLoop(f, spot(first), 0.44);
    if (sc.wrap) {
      // the yarn goes up behind the hook, over the top and down the front
      const { p } = sc.wrap;
      const s = sc.wrap.s + (sc.wrap.off || 0);
      const wound = Array.from({ length: 24 }, (_, k) => {
        const q = (k / 23) * p;
        return Stage.onLoop(f, s + 4 * (1 - q), 0.5 + q);
      });
      const inWork = (sc.wrap.off || 0) < 0 && first;
      if (inWork) {
        // the yarn waits behind the work, and comes over the top from the last loop
        const at = add(f.tip, f.dir, s);
        const { x, y, th } = this.into;
        const edge = th.startsWith('post') ? y - 6 : th === 'ring' ? y - 50 : th === 'spike' ? LAYOUTS.rows.top - 9 : y - 10;
        const back = Math.sign(f.dir[2]);
        this.tube(curve([from, [x + 27, edge + 6, 16 * back], [x + 25, edge, 0], [x + 18, (edge + at[1]) / 2 + 4, at[2]], wound[0]], 32), 'yarn');
      } else if (first) this.tube(curve([from, mix(from, wound[0], 0.5), wound[0]], 8), 'accent');
      this.tube(wound, 'accent');
      from = wound[23];
    }
    this.firstLoop = first ? spot(first) : sc.wrap ? sc.wrap.s : null;
    if (!from && sc.free?.length && sc.free[0].d3) from = this.freeLoop(sc.free[0])[12];
    if (!from && sc.yarnFrom) from = [sc.yarnFrom.x, sc.yarnFrom.y, 0];
    if (from) {
      const behind = Math.min(-26, from[2] - 6);
      const [dx, dy] = this.swing(from);
      this.tube(curve([from, [from[0] + 22 + dx * 0.4, from[1] + 17 + dy * 0.4, behind], [from[0] + (330 - from[0]) * 0.55 + dx, Math.max(from[1] + 34, 212) + dy, -44], [350, 230, -52], [428, 214, -66]], 48), 'yarn');
    }
  }

  /**
   * How far the middle of the loose yarn is behind its end: it follows on a soft
   * spring, so it trails the hook and swings a little before it settles.
   */
  swing(from) {
    const dt = this.dt;
    const jumped = this.lag && Math.hypot(from[0] - this.lag.x, from[1] - this.lag.y) > 90;
    if (dt == null || !this.lag || jumped) {
      this.lag = { x: from[0], y: from[1], vx: 0, vy: 0 };
      return [0, 0];
    }
    const l = this.lag;
    const steps = Math.ceil(dt / 0.008);
    for (let i = 0; i < steps; i++) {
      const h = dt / steps;
      l.vx += ((from[0] - l.x) * 90 - l.vx * 9) * h;
      l.vy += ((from[1] - l.y) * 90 - l.vy * 9) * h;
      l.x += l.vx * h;
      l.y += l.vy * h;
    }
    return [l.x - from[0], l.y - from[1]];
  }

  /** A loop off the hook: where it hangs, or on its way to what it becomes. */
  freeLoop(l) {
    const { at, s, k = 0, to, onto, morph } = l.d3;
    const f = Stage.frame(at);
    const start = Stage.loop(f, s);
    if (onto) {
      const end = Stage.loop(Stage.frame(onto.at), onto.s);
      return start.map((p, i) => mix(p, end[i], k));
    }
    if (!to) return start.map((p) => add(p, [0, 2, 0]));
    const c = xyz(to);
    const end = morph
      ? arc(c, [0, -morph.ry, 0], [morph.rx, 0, 0], 24)
      : start.map((p) => add(c, add(p, add(f.tip, f.dir, s), -1), 0.6));
    return start.map((p, i) => mix(p, end[i], k));
  }

  /** The path yarn takes through the work at an anchor, front to back. side is -1 or 1. */
  static path(anchor, side) {
    const { x, y } = anchor;
    const at = (list) => list.map(([dx, dy, z]) => [x + dx, y + dy, z]);
    switch (anchor.th) {
      case 'front': return at([[side * 3, -7, 17], [side * 2, 5, 12], [0, -3, 2]]);
      case 'back': return at([[side * 3, -4, 2], [side * 2, 11, -9], [0, 5, -16]]);
      case 'third': return at([[side * 3, -5, 17], [side * 2, 6, 11], [0, 0, 2]]);
      case 'link': return at([[side * 3, -7, 8], [side * 2, 0, 0], [0, -3, -8]]);
      case 'ring': return at([[side * 3, -40, 9], [side * 2, -28, 0], [0, -36, -9]]);
      case 'post-front': return at([[side * 13, -8, 6], [side * 12, 0, -5], [0, 2, -11]]);
      case 'post-back': return at([[side * 13, -8, -6], [side * 12, 0, 5], [0, 2, 11]]);
      case 'cap': return at([[side * 3, -2, 12], [side * 2, 8, 7], [0, 9, -6]]);
      case 'spike': return at([[side * 4, -56, 21], [side * 3, -5, 18], [side * 2, 11, 9], [0, 12, -8]]);
      case 'both': return at([[side * 3, -5, 17], [side * 2, 11, 10], [0, 12, -8]]);
      default: return at([[side * 3, -2, 0], [0, 2, 0]]);
    }
  }

  /** The stitch being made: yarn from each anchor up to the newest loop. */
  drawLegs(sc) {
    if (!sc.legs?.length || this.firstLoop == null) return;
    for (const g of sc.legs) {
      for (const side of [-1, 1]) {
        const end = Stage.onLoop(this.f, this.firstLoop, 0.5 - side * 0.09);
        const path = Stage.path(g, side);
        const back = path.at(-1);
        // until the new loop has come out of the stitch, its yarn stays behind it
        const outward = Math.sign(path[0][2] - back[2]) || 1;
        const out = Math.abs(back[2]) < 3 ? 1 : smooth(((end[2] - back[2]) * outward + 4) / 22);
        const pts = path.map((p) => mix(back, p, out)).reverse();
        const last = pts.at(-1);
        const mid = mix(last, end, 0.5);
        this.tube(curve([...pts, [mid[0] + side * 3, mid[1], mid[2]], end], 32), 'accent', { op: sc.legsOp });
      }
    }
  }

  /** The live loop's own yarn, from the last finished stitch up to the hook. */
  drawNecks(sc) {
    const held = sc.free?.find((l) => l.d3 && !l.d3.to);
    const live = sc.loops.filter((l) => l.kind !== 'through');
    for (const { from, op, old } of sc.necks || []) {
      // the oldest loop is the one farthest from the tip, unless it's sliding off
      const pool = old && sc.loops.some((l) => l.kind === 'through') ? sc.loops : live;
      const l = pool.length ? pool.reduce((a, b) => ((old ? b.s > a.s : b.s < a.s) ? b : a)) : null;
      if (!l && !held) continue;
      const role = l && l.kind !== 'new' ? 'line' : 'accent';
      for (const side of [-1, 1]) {
        const end = l ? Stage.onLoop(this.f, l.s + (l.off ?? this.off), 0.5 - side * 0.09) : this.freeLoop(held)[12 + side];
        const start = [from.x + side * 5, from.y, from.z || 0];
        const mid = mix(start, end, 0.5);
        this.tube(curve([[from.x, from.y + 4, from.z || 0], start, [mid[0] + side * 2, mid[1], mid[2]], end], 20), role, { op });
      }
    }
  }

  // ----- the work -----

  drawFound(d, sc) {
    switch (d.type) {
      case 'row': this.drawRow(d, sc); break;
      case 'chain': {
        const x0 = 210 - d.shift * 24;
        const y = LAYOUTS.chain.top;
        const end = d.made ? x0 - (d.made - 1) * 24 - 13 : 218;
        const ty = d.made ? y : y + 6;
        this.tube(curve([[end, ty, 0], [end - 14, ty + 3, -4], [end - 26, ty + 14, -2], [end - 34, ty + 28, 3]], 16), 'yarn');
        for (let k = 0; k < d.made; k++) this.link({ x: x0 - k * 24, y }, 14, 7.5, 0, 'line', 1);
        for (const p of d.base) this.link(p, 14, 7.5, 0, 'line', 1);
        break;
      }
      case 'ring': this.drawRing(d); break;
      case 'built': d.after.forEach((b, i) => this.drawBuilt(b, d.before[i], d.k)); break;
      case 'air':
        for (let k = 0; k < d.count; k++) {
          if (d.airDx) this.link(airLinkPos(d, k), 17, 7, 0, 'accent', d.op);
          else this.link(airLinkPos(d, k), 10, 6.5, -90, 'accent', d.op);
        }
        break;
      case 'strands': this.drawStrands(d); break;
      default: break; // the flat view's "in front of the hook" pieces: real depth does that here
    }
  }

  /** One chain: a teardrop loop lying along `deg`, tucked under the next one. */
  link(p, len, wide, deg, role, op) {
    const a = (deg * Math.PI) / 180;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const aim = this.into;
    const isAim = aim?.th === 'link' && Math.hypot(aim.x - p.x, aim.y - p.y) < 6;
    let pts = Array.from({ length: 24 }, (_, k) => {
      const th = (k / 24) * Math.PI * 2;
      const u = Math.cos(th) * len;
      const v = Math.sin(th) * wide * (0.82 - 0.3 * Math.cos(th));
      return [p.x + u * c - v * s, p.y + u * s + v * c, (p.z || 0) - Math.cos(th) * 3.6];
    });
    pts = this.clear(pts, (q) => {
      const v = -(q[0] - p.x) * s + (q[1] - p.y) * c;
      return Math.abs(v) < 0.5 ? null : [-s * Math.sign(v), c * Math.sign(v), 0];
    });
    this.tube(pts, isAim ? 'accent' : role, { closed: true, op, r: 2.7 });
  }

  /** The two loops on top of a stitch. `lit` is null, 'all', 'front' or 'back'. */
  top(x, y, lit, th) {
    const c = [x, y, 0];
    const half = (front) => this.clear(
      arc(c, [20.5, 0, 0], [0, 0, 11], 18, front ? 0 : 0.5, front ? 0.5 : 1),
      // the loops the hook goes under lift over it; one it doesn't is pushed aside
      front ? (th === 'back' ? [0, 1, 0] : [0, -1, 0]) : (th === 'front' || th === 'third' ? [0, 0, -1] : [0, -1, 0]),
    );
    if (lit === 'front' || lit === 'back') {
      this.tube(half(true), lit === 'front' ? 'accent' : 'line');
      this.tube(half(false), lit === 'back' ? 'accent' : 'line');
    } else {
      this.tube([...half(true).slice(0, -1), ...half(false).slice(0, -1)], lit ? 'accent' : 'line', { closed: true });
    }
  }

  /** The post under a stitch top: two strands that open into a gap below the loops. */
  post(x, y, len, lit, way) {
    for (const side of [-1, 1]) {
      const pts = [[x + side * 18, y + 1, 0], [x + side * 16, y + 14, side * 2], [x + side * 6, y + 27, side * 3]];
      const twists = Math.max(1, Math.round((len - 27) / 17));
      for (let k = 1; k <= twists; k++) {
        const s = side * (k % 2 ? -1 : 1);
        pts.push([x + s * 4.2, y + 27 + ((len - 27) * k) / twists, k === twists ? 0 : side * 3.4 * (k % 2 ? -1 : 1)]);
      }
      this.tube(this.clear(curve(pts, 28), way || [side, 0, 0], 4), lit ? 'lit' : 'row', { r: 4 });
    }
  }

  drawRow({ targets, aim, loop }, sc) {
    const { stitch } = sc;
    const f = stitch.foundation;
    const only = loop || stitch.loopOnly;
    const th = this.into?.th;
    const around = th === 'post-front' || th === 'post-back';
    const push = th === 'post-front' ? 1 : -1;
    for (let i = -2; i <= 2; i++) {
      const x = targetX(i);
      const isT = targets.includes(i);
      if (f === 'rows') {
        const { top, below } = LAYOUTS.rows;
        this.post(x, below, 56, false);
        this.top(x, below, isT ? 'all' : null, 'both');
        this.post(x, top, below - top, false, [0, 0, -1]);
        this.top(x, top, null, 'back');
        continue;
      }
      const tall = f === 'post';
      const top = LAYOUTS[f].top;
      const len = tall ? POST_H : 58;
      const byPost = tall && aim !== 'insert';
      // the hook lifts the post it goes behind; the posts beside it give way
      const way = around ? [0, 0, isT ? push : -push] : null;
      this.post(x, top, len, isT && byPost, way);
      this.top(x, top + len + 2, null, 'both');
      this.top(x, top, !isT || byPost ? null : only === 'front' || only === 'back' ? only : only ? null : 'all', isT ? only || 'both' : 'both');
      if (stitch.loopOnly === 'third') {
        const bar = curve([[x - 18, top + 9, 3], [x - 12, top + 14, 11], [x, top + 16, 13], [x + 12, top + 14, 11], [x + 18, top + 9, 3]], 20);
        this.tube(this.clear(bar, [0, -1, 0]), isT ? 'accent' : 'line');
      }
    }
  }

  drawRing({ radius, draw, sc, pull, highlight }) {
    const [cx, cy] = [W / 2, LAYOUTS.ring.top];
    const role = highlight ? 'accent' : 'line';
    const r = 3.4;
    if (draw >= 0.999) this.tube(arc([cx, cy, 0], [radius, 0, 0], [0, radius, 0], 40), role, { closed: true, r });
    else if (draw > 0.02) this.tube(arc([cx, cy, 0], [radius, 0, 0], [0, radius, 0], 40, 0, draw), role, { r });
    const [tx, ty] = [cx - radius * 0.55, cy + radius * 0.85];
    this.tube(curve([[tx, ty, 2], [tx - 24, ty + 12 + pull * 4, 8], [tx - 80 - pull * 60, ty + 26 + pull * 10, 6]], 20), 'yarn');
    for (let k = 0; k < sc; k++) {
      const a = -Math.PI / 2 + (k / 6) * Math.PI * 2;
      const out = [Math.cos(a), Math.sin(a), 0];
      const along = [-out[1], out[0], 0];
      const at = (d, t, z) => add(add([cx, cy, z], out, d), along, t);
      const R = radius + 15;
      for (const s of [-1, 1]) {
        this.tube(curve([at(radius - 7, 0, 0), at(radius - 3, s * 2, s * 6), at(radius + 6, s * 4, s * 5), at(R, s * 8, 0)], 14), 'yarn', { r: 2.7 });
      }
      this.tube(arc(at(R, 0, 0), along.map((q) => q * 9), [0, 0, 6], 20), 'accent', { closed: true, r: 2.7 });
    }
  }

  drawStrands({ n, gather, lastOp }) {
    const cx = targetX(0);
    const { top } = LAYOUTS.row;
    for (let k = 0; k < n; k++) {
      const op = k === n - 1 ? lastOp : 1;
      const y = top - 9 - k * 8 - (1 - op) * 14;
      const pinch = y + (top - 14 - y) * gather;
      const cy = y - 1 - gather * (6 + k * 5);
      const z = 15 + (1 - gather) * k * 1.5;
      const pts = curve([[cx - 74, top - 3, 8], [cx - 40, cy, z], [cx, pinch, z - 5 * gather], [cx + 40, cy, z], [cx + 74, top - 3, 8]], 60);
      // a strand of chains: thicker where each one bulges
      const radii = pts.map((_, i) => 2.5 + 1.5 * Math.abs(Math.sin((i / 59) * Math.PI * 9)));
      this.tube(this.clear(pts, [0, -1, 0], 4), 'yarn', { r: radii, op });
    }
  }

  // ----- finished stitches -----

  drawBuilt(b, before, k) {
    const op = before ? 1 : k;
    if (op <= 0.02) return;
    const a0 = xyz(b.anchors[0]);
    const top = before ? mix(xyz(before.top), xyz(b.top), k) : xyz(b.top);
    const z = before ? (before.z || 0) + ((b.z || 0) - (before.z || 0)) * k : b.z || 0;
    const o = { op };
    switch (b.kind) {
      case 'slst':
        this.link({ x: a0[0], y: a0[1] - 5, z: 8 }, 11, 6, 0, 'accent', op);
        break;
      case 'picot':
        this.tube(curve([a0, mix(a0, top, 0.5), add(top, [0, 8, 0])], 8), 'accent', o);
        for (const deg of [-150, -90, -30]) {
          const a = (deg * Math.PI) / 180;
          this.link({ x: top[0] + Math.cos(a) * 10, y: top[1] + Math.sin(a) * 10, z: deg === -90 ? 3 : 0 }, 8.5, 5.5, deg + 90, 'accent', op);
        }
        break;
      case 'longloop':
        for (const s of [-1, 1]) {
          const my = (a0[1] + top[1]) / 2;
          const mx = (a0[0] + top[0]) / 2;
          const pts = curve([[a0[0] + s * 2, a0[1], s * 2], [mx + s * 9, my, s * 7], [top[0] + s * 5, top[1] + 14, s * 6], top], 28);
          this.tube(this.clear(pts, [s, 0, 0]), 'accent', o);
        }
        break;
      case 'cluster': {
        const axis = add(top, a0, -1);
        const out = unit([axis[1], -axis[0], 0]);
        for (let j = 0; j < 7; j++) {
          const th = (j / 7) * Math.PI * 2 + 0.4;
          const way = add(out.map((q) => q * Math.cos(th) * 14), [0, 0, 11 * Math.sin(th)]);
          const at = (s, w) => add(add(a0, axis, s), way, w);
          this.tube(curve([at(0.02, 0.15), at(0.25, 0.85), at(0.55, 1), at(0.85, 0.7), at(1, 0.25)], 20), 'yarn', { r: 4.4, op });
        }
        this.cap(top, [out[0] * 10, out[1] * 10, 0], op);
        break;
      }
      case 'coil': {
        const turns = 9;
        const pts = Array.from({ length: turns * 14 }, (_, i) => {
          const q = i / (turns * 14 - 1);
          const th = q * turns * Math.PI * 2;
          return add(mix(a0, top, 0.04 + q * 0.92), [Math.cos(th) * 8, 0, Math.sin(th) * 8]);
        });
        this.tube(pts, 'yarn', { r: 3.1, op });
        this.tube(curve([a0, mix(a0, top, 0.5), top], 8), 'accent', { r: 4, op });
        this.cap(top, [10, 0, 0], op);
        break;
      }
      default:
        this.drawColumn(b, top, z, op);
    }
  }

  cap(top, along, op) {
    this.tube(this.clear(arc(top, along, [0, 0, 7], 24), [0, -1, 0]), 'accent', { closed: true, op, r: 2.8 });
  }

  /** A plain stitch: two twisted strands from around its anchor(s) up to its two top loops. */
  drawColumn(b, top, z, op) {
    let along = [1, 0, 0];
    const wide = b.wide || 11;
    const slim = wide / 11; // 1 for a stitch on its own, less in a crowded fan
    for (const anchor of b.anchors) {
      const th = anchor.th;
      const base = xyz(anchor);
      const dir = unit(add(top, base, -1));
      along = b.anchors.length > 1 ? [1, 0, 0] : unit([-dir[1], dir[0], 0]);
      const len = Math.hypot(top[0] - base[0], top[1] - base[1]);
      const twists = Math.max(1, Math.round(len / 24));
      const wraps = slim < 0.8 ? 0 : Math.min(3, Math.max(0, Math.floor(b.h || 1) - 2));
      const mid = (s) => add(mix(base, top, s), [0, 0, 1], z * Math.min(1, 4 * s * (1 - s) + (z && !b.top.z ? 0.35 : 0)));
      for (const side of [-1, 1]) {
        const path = Stage.path(anchor, side);
        // stitches worked over both loops straddle them, one strand each side
        const straddles = th === 'both' || th === 'cap';
        const foot = straddles
          ? [path.at(-1).map((q, j) => (j === 2 ? 0 : q)), [path[1][0], path[1][1] - 3, side * 13], [path[0][0], path[0][1], side * 15]]
          : [...path].reverse();
        const pts = [...foot];
        for (let k = 0; k <= twists; k++) {
          const s = 0.3 + (0.45 * k) / twists;
          const q = side * (k % 2 ? -1 : 1);
          pts.push(add(add(mid(s), along, q * 3 * slim), [0, 0, 1], side * 2.4));
        }
        pts.push(add(top, along, side * 8 * slim));
        this.tube(this.clear(curve(pts, 40), [0, 0, this.h && this.h.dir[2] < 0 ? 1 : -1]), 'yarn', { op, r: YARN * (0.4 + 0.6 * slim) });
      }
      // each yarn over leaves a slanted wrap across the post
      for (let k = 0; k < wraps; k++) {
        const c = mid(0.62 - (k * 0.32) / Math.max(1, wraps - 0.5));
        this.tube(arc(c, add(along.map((q) => q * 7.5), dir, 4), [0, 0, 7], 20), 'accent', { closed: true, r: 2.5, op });
      }
    }
    this.cap(top, along.map((q) => q * wide), op);
  }

  // ----- a frame -----

  draw(sc, dt) {
    this.dt = dt;
    this.used.clear();
    this.fadedUsed = {};
    this.into = sc.into;
    this.drawHook(sc);
    for (const d of [...sc.found, ...sc.over]) this.drawFound(d, sc);
    this.drawLegs(sc);
    this.drawNecks(sc);
    for (const l of sc.free || []) {
      if (l.d3) this.tube(this.freeLoop(l), l.kind === 'through' ? 'sage' : 'accent', { closed: true, op: l.op ?? 1 });
    }
    for (const [key, pool] of this.pools) {
      for (let i = this.used.get(key) || 0; i < pool.length; i++) pool[i].mesh.visible = false;
    }
    this.render();
  }

  // ----- the view -----

  /** Put the canvas in an element and frame a stitch, in the opening view unless given an angle. */
  attach(el, stitch, angle) {
    el.prepend(this.canvas);
    this.zoom = stitch.zoom || { s: 1.06, x: W / 2, y: 130 };
    this.setView(angle || HOME);
    this.resize();
  }

  detach() {
    this.canvas.remove();
  }

  setView({ yaw, pitch }) {
    this.view = { yaw: ((yaw + 540) % 360) - 180, pitch: clamp(pitch, ...PITCH) };
  }

  turn(dYaw, dPitch) {
    this.setView({ yaw: this.view.yaw + dYaw, pitch: this.view.pitch + dPitch });
    this.render();
  }

  home() {
    this.setView(HOME);
    this.render();
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.render();
  }

  render() {
    if (!this.canvas.isConnected || !this.zoom) return;
    const { s, x, y } = this.zoom;
    const yaw = (this.view.yaw * Math.PI) / 180;
    const pitch = (this.view.pitch * Math.PI) / 180;
    const dist = H / 2 / Math.tan((FOV * Math.PI) / 360) / s;
    const target = new T.Vector3(x - W / 2, H / 2 - y, 0);
    this.camera.position.set(
      target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      target.y + Math.sin(pitch) * dist,
      target.z + Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    this.camera.lookAt(target);
    this.renderer.render(this.scene, this.camera);
  }
}

let stage = null;

/** The shared 3D stage, or null if this device can't show it. */
export function getStage() {
  if (!stage) {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) return null;
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    stage = new Stage();
  }
  return stage;
}
