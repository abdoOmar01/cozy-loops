// Yarn and hand movement, shared by the flat animations.
//
//   track()   moves something through a few keyed places without stopping at each
//   Rope      a loose length of yarn: it has weight, trails behind and settles
//   strand()  draws yarn along a list of points as twisted plies
//
// Points are [x, y].

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const mix = (p, q, k) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
export const r = (n) => Math.round(n * 10) / 10;

/** How a hand moves: it gathers speed and slows down gently, with no jerk at either end. */
export const ease = (t) => { const k = clamp(t); return k * k * k * (k * (k * 6 - 15) + 10); };
export const seg = (t, a, b) => ease((t - a) / (b - a));

// ---------- moving through keyed places ----------

/** One number through keys [[time, value], ...]: never overshoots a key, and is still at both ends. */
function track1(t, keys, get) {
  const n = keys.length - 1;
  if (t <= keys[0][0]) return get(keys[0][1]);
  if (t >= keys[n][0]) return get(keys[n][1]);
  let i = 0;
  while (t > keys[i + 1][0]) i += 1;
  const slope = (j) => (get(keys[j + 1][1]) - get(keys[j][1])) / (keys[j + 1][0] - keys[j][0]);
  const tangent = (j) => {
    if (j === 0 || j === n) return 0;
    const [a, b] = [slope(j - 1), slope(j)];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const h = keys[i + 1][0] - keys[i][0];
  const u = (t - keys[i][0]) / h;
  const [a, b] = [get(keys[i][1]), get(keys[i + 1][1])];
  return a * (1 + 2 * u) * (1 - u) ** 2 + tangent(i) * h * u * (1 - u) ** 2
    + b * u * u * (3 - 2 * u) + tangent(i + 1) * h * u * u * (u - 1);
}

/**
 * A number, a point or a pose ({ x, y, a }) at time t, through keys
 * [[time, value], ...]. It flows through the ones in the middle.
 */
export function track(t, keys) {
  const v = keys[0][1];
  if (typeof v === 'number') return track1(t, keys, (q) => q);
  const out = Array.isArray(v) ? [] : { ...v };
  for (const k of Object.keys(v)) if (typeof v[k] === 'number') out[k] = track1(t, keys, (q) => q[k]);
  return out;
}

// ---------- curves ----------

const mirror = (p, q) => [2 * p[0] - q[0], 2 * p[1] - q[1]];

/** An SVG path through points; sharp (0..1) straightens it into corners. */
export function curve(pts, sharp = 0) {
  const k = (1 - sharp) / 6;
  let d = `M${r(pts[0][0])},${r(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i - 1] || pts[i];
    const b = pts[i];
    const c = pts[i + 1];
    const e = pts[i + 2] || c;
    d += `C${r(b[0] + (c[0] - a[0]) * k)},${r(b[1] + (c[1] - a[1]) * k)} ${r(c[0] - (e[0] - b[0]) * k)},${r(c[1] - (e[1] - b[1]) * k)} ${r(c[0])},${r(c[1])}`;
  }
  return d;
}

/**
 * A smooth line through points, as many short pieces. at[i] is where point i
 * ended up, so the line can be cut there (part of it behind a needle, say).
 */
export function smooth(pts, sharp = 0, step = 6) {
  // drop points on top of each other: they make kinks
  const out = [pts[0]];
  const at = [0];
  for (let i = 0; i < pts.length - 1; i++) {
    const b = pts[i];
    const c = pts[i + 1];
    const len = Math.hypot(c[0] - b[0], c[1] - b[1]);
    if (len < 0.6) { at.push(out.length - 1); continue; }
    const a = pts[i - 1] || mirror(b, c);
    const e = pts[i + 2] || mirror(c, b);
    // tangents no longer than the piece itself, so uneven spacing doesn't loop
    const tan = (p, q) => {
      const v = [(q[0] - p[0]) / 2, (q[1] - p[1]) / 2];
      const l = Math.hypot(v[0], v[1]);
      const k = (1 - sharp) * (l > len ? len / l : 1);
      return [v[0] * k, v[1] * k];
    };
    const m = tan(a, c);
    const n = tan(b, e);
    const parts = Math.max(1, Math.ceil(len / step));
    for (let j = 1; j <= parts; j++) {
      const u = j / parts;
      const [h1, h2, h3, h4] = [(1 + 2 * u) * (1 - u) ** 2, u * (1 - u) ** 2, u * u * (3 - 2 * u), u * u * (u - 1)];
      out.push(sharp === 1 ? mix(b, c, u) : [0, 1].map((d) => h1 * b[d] + h2 * m[d] + h3 * c[d] + h4 * n[d]));
    }
    at.push(out.length - 1);
  }
  return { pts: out, at };
}

/** Round off a corner in a smooth() line at index i, over n pieces to either side. */
export function soften(pts, i, n = 6) {
  const out = pts.map((p) => [...p]);
  const [lo, hi] = [Math.max(1, i - n), Math.min(pts.length - 2, i + n)];
  for (let round = 0; round < n * 2; round++) {
    for (let j = lo; j <= hi; j++) out[j] = mix(out[j], mix(out[j - 1], out[j + 1], 0.5), 0.6);
  }
  return out;
}

export const pathLength = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);

/** The first part of a line, up to k (0..1) of its length. */
export function upTo(pts, k) {
  let left = pathLength(pts) * clamp(k);
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (d >= left) { out.push(mix(pts[i - 1], pts[i], d ? left / d : 0)); break; }
    left -= d;
    out.push(pts[i]);
  }
  return out;
}

const line = (pts) => `M${pts.map((p) => `${r(p[0])},${r(p[1])}`).join('L')}`;

/** The slanted marks between plies, a fixed distance apart along the yarn from its first point. */
function plies(pts, w, gap, from) {
  let d = '';
  let next = gap * 0.6 + from;
  let done = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const dx = pts[i][0] - ax;
    const dy = pts[i][1] - ay;
    const len = Math.hypot(dx, dy);
    if (!len) continue;
    const [tx, ty] = [dx / len, dy / len];
    while (next <= done + len) {
      const s = next - done;
      const [x, y] = [ax + tx * s, ay + ty * s];
      const h = w * 0.36; // half way across, leaning along the strand
      const l = w * 0.3;
      d += `M${r(x + ty * h - tx * l)},${r(y - tx * h - ty * l)}L${r(x - ty * h + tx * l)},${r(y + tx * h + ty * l)}`;
      next += gap;
    }
    done += len;
  }
  return d;
}

/**
 * Yarn along a line (from smooth()). `cls` picks its colour, `w` its thickness.
 * `op` fades it, `ply: false` leaves out the twist, `shadow` lays a soft one beneath.
 */
export function strand(pts, cls, { w = 5, op = 1, ply = true, shadow = false, from = 0 } = {}) {
  if (!pts || pts.length < 2 || op <= 0.01) return '';
  const d = line(pts);
  const s = (kind, width) => `<path class="y-${kind}" stroke-width="${r(width)}" d="${kind === 'ply' ? plies(pts, w, w * 1.05, from) : d}"/>`;
  return `<g class="y ${cls}"${op < 1 ? ` opacity="${r(op * 10) / 10}"` : ''}>${
    shadow ? `<path class="y-shadow" transform="translate(1.5 3)" stroke-width="${r(w + 1)}" d="${d}"/>` : ''
  }${s('edge', w + 1.6)}${s('body', w)}${ply ? s('ply', Math.max(0.7, w * 0.17)) : ''}</g>`;
}

// ---------- loose yarn ----------

const STEP = 1 / 120;

/**
 * Yarn hanging between two points that move. It keeps its length, falls, lags
 * behind and swings a little before it settles. update() is given the time since
 * the last frame, in seconds; without one (when jumping to a moment) it is
 * shown already settled.
 */
export class Rope {
  constructor(n = 14) {
    this.n = n;
    this.p = null;
  }

  /** slack: how much longer than the gap it is; weight: its pull downward; drag: 0 swings freely, 1 hardly; stiff: how much it resists bending. */
  update(a, b, dt, { slack = 0.06, weight = 700, drag = 0.35, stiff = 0.25 } = {}) {
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const want = dist * (1 + slack) + 1;
    this.stiff = stiff;
    const { p } = this;
    const jumped = p && Math.max(Math.hypot(p[0][0] - a[0], p[0][1] - a[1]), Math.hypot(p.at(-1)[0] - b[0], p.at(-1)[1] - b[1])) > 80;
    if (!p || dt == null || jumped) {
      this.len = want;
      const sag = Math.sqrt(0.375 * dist * (want - dist)) * (weight ? 1 : 0);
      this.p = Array.from({ length: this.n }, (_, i) => {
        const w = i / (this.n - 1);
        return [lerp(a[0], b[0], w), lerp(a[1], b[1], w) + 4 * w * (1 - w) * sag];
      });
      this.q = this.p.map((v) => [...v]);
      for (let i = 0; i < 140; i++) this.step(a, b, weight, 0.9);
      return this.p;
    }
    // yarn comes off the ball, or is taken up again, a little late
    this.len = Math.max(dist * 1.004, this.len + (want - this.len) * (1 - Math.exp(-dt / 0.14)));
    const [a0, b0] = [p[0].slice(), p.at(-1).slice()];
    this.left = Math.min(0.07, (this.left || 0) + dt);
    const steps = Math.floor(this.left / STEP);
    this.left -= steps * STEP;
    for (let i = 1; i <= steps; i++) this.step(mix(a0, a, i / steps), mix(b0, b, i / steps), weight, 1 - 0.09 * drag - 0.012);
    this.p[0] = [...a];
    this.p[this.n - 1] = [...b];
    return this.p;
  }

  step(a, b, weight, keep) {
    const { p, q, n } = this;
    for (let i = 1; i < n - 1; i++) {
      for (let d = 0; d < 2; d++) {
        const v = (p[i][d] - q[i][d]) * keep;
        q[i][d] = p[i][d];
        p[i][d] += v + (d ? weight * STEP * STEP : 0);
      }
    }
    p[0] = [...a];
    p[n - 1] = [...b];
    const rest = this.len / (n - 1);
    for (let round = 0; round < 14; round++) {
      for (let i = 0; i < n - 1; i++) {
        const dx = p[i + 1][0] - p[i][0];
        const dy = p[i + 1][1] - p[i][1];
        const d = Math.hypot(dx, dy) || 1e-6;
        const f = (d - rest) / d;
        const [wa, wb] = [i ? (i === n - 2 ? 1 : 0.5) : 0, i === n - 2 ? 0 : i ? 0.5 : 1];
        p[i][0] += dx * f * wa; p[i][1] += dy * f * wa;
        p[i + 1][0] -= dx * f * wb; p[i + 1][1] -= dy * f * wb;
      }
      // yarn doesn't like sharp bends: a point's neighbours keep their distance
      for (let i = 0; i < n - 2; i++) {
        const dx = p[i + 2][0] - p[i][0];
        const dy = p[i + 2][1] - p[i][1];
        const d = Math.hypot(dx, dy) || 1e-6;
        if (d >= rest * 1.96) continue;
        const f = ((d - rest * 1.96) / d) * this.stiff;
        if (i) { p[i][0] += dx * f * 0.5; p[i][1] += dy * f * 0.5; }
        if (i < n - 3) { p[i + 2][0] -= dx * f * 0.5; p[i + 2][1] -= dy * f * 0.5; }
      }
    }
  }
}
