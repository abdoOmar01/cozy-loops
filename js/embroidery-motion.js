// Embroidery animations: a needle and thread going through fabric.
//
// prepare() turns a stitch's steps (js/embroidery.js) into clips, as js/motion.js
// does for crochet. Every thread on the surface is a list of points with a curve
// drawn through them, so pulling one snug just moves its points. The loose thread
// to the needle is a Rope (js/yarn.js): it drapes, trails after the needle and is
// drawn down into the stitch. Thread behind the fabric is a faint dashed line.
//
// A needle is a pose { x, y, a }: its tip, and the angle from the tip to the eye.

import { W, H, drawOverlay, setLayer } from './scene.js';
import { sequence } from './motion.js';
import { clamp, curve, ease, lerp, mix, pathLength, r, Rope, seg, smooth, strand, track, upTo } from './yarn.js';

const LEN = 76; // needle length
const EYE = 68; // the eye's distance from the tip
const RISE = -52; // the angle a needle comes up at

const mixAll = (a, b, k) => a.map((p, i) => mix(p, b[i], k));
const mixPose = (p, q, k) => ({ x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k), a: lerp(p.a, q.a, k) });
const along = (p, s) => {
  const a = (p.a * Math.PI) / 180;
  return [p.x + Math.cos(a) * s, p.y + Math.sin(a) * s];
};
/** A pose with the point at distance s along the needle placed at p. */
const placed = (p, s, a) => {
  const [x, y] = along({ x: p[0], y: p[1], a }, -s);
  return { x, y, a };
};

/** n points spaced evenly along a curve through pts. */
function resample(pts, n, sharp = 0) {
  const line = smooth(pts, sharp, 3).pts;
  const total = pathLength(line) || 1;
  const out = [line[0]];
  let done = 0;
  for (let i = 1; i < line.length && out.length < n; i++) {
    const len = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    while (out.length < n - 1 && done + len >= (total * out.length) / (n - 1)) {
      out.push(mix(line[i - 1], line[i], ((total * out.length) / (n - 1) - done) / len));
    }
    done += len;
  }
  while (out.length < n) out.push(line.at(-1));
  return out;
}

/** A straight thread, as n points. */
const straight = (from, to, n) => Array.from({ length: n }, (_, i) => mix(from, to, i / (n - 1)));

// ---------- state ----------

/** Resting beside the last hole, point down, ready for the next. */
const hover = (p) => {
  const x = p[0] + 22;
  // steeper near the right edge, so all of the needle stays in the picture
  const lean = (Math.acos(clamp((322 - x) / EYE, 0.05, 0.643)) * 180) / Math.PI;
  return { x, y: p[1] - 13, a: -lean };
};
/** A pose given by the needle's middle: turning about it is how fingers turn a needle. */
const byMiddle = (pose) => { const [x, y] = along(pose, LEN / 2); return { x, y, a: pose.a }; };
const fromMiddle = (m) => placed([m.x, m.y], LEN / 2, m.a);
/** The needle's way through poses [[time, pose], ...], flowing through the ones between. */
const travel = (t, keys) => fromMiddle(track(t, keys.map(([k, pose]) => [k, byMiddle(pose)])));
/** Held across the hole while thread is wound round it. */
const wrapPose = (p) => ({ x: p[0] - 22, y: p[1] - 2, a: -24 });
/** Part of the way up through the fabric (bullion). */
const heldPose = (p) => placed(p, 62, 180 + RISE);

function initialState(stitch) {
  return {
    els: (stitch.have || []).map((e, i) => ({ id: `have${i}`, z: 0, ...e })),
    backs: [], anchor: null, below: null, c: '', wraps: null, held: false, next: 1,
  };
}

/** The state after a step. */
function advance(pre, m) {
  const s = { ...pre, els: pre.els.map((e) => ({ ...e })), backs: [...pre.backs] };
  if (m.snug) {
    const el = s.els.find((e) => e.id === m.snug.id);
    el.pts = m.snug.to;
    el.sharp = m.snug.sharp || 0;
  }
  switch (m.a) {
    case 'up':
      if (s.below && s.belowC === (m.c || '')) s.backs.push([s.below, m.at]);
      s.anchor = m.at;
      s.below = null;
      s.c = m.c || '';
      s.held = !!m.hold;
      break;
    case 'down':
      if (m.knot) s.els.push({ id: `k${s.next++}`, z: 2, knot: m.knot, at: mix(s.anchor, m.at, 0.5) });
      else if (!m.short) s.els.push({ id: m.id || `t${s.next++}`, z: 0, c: s.c, open: m.open, pts: m.shape || straight(s.anchor, m.at, 3) });
      s.below = m.at;
      s.belowC = s.c;
      s.anchor = null;
      s.wraps = null;
      break;
    case 'wrap':
      s.wraps = { n: m.n, style: m.style || 'coil' };
      s.slack = s.held ? s.els.find((e) => e.id === 'slack').pts : null;
      s.els = s.els.filter((e) => e.id !== 'slack');
      break;
    case 'roll':
      s.els.push({ id: `r${s.next++}`, z: 2, coil: s.wraps.n, from: s.anchor, to: m.to, k: 1 });
      s.anchor = m.to;
      s.wraps = null;
      s.held = false;
      s.slack = null;
      break;
    case 'under':
      m.adds.forEach((e) => s.els.push({ id: `u${s.next++}`, c: s.c, ...e }));
      s.anchor = m.adds.at(-1).pts.at(-1);
      break;
    default: break;
  }
  return s;
}

// ---------- clips ----------
//
// Each returns a scene: { els, backs, needle: { pose, from, to, under }, thread, ... }.
// The needle shows between `from` and `to` along its length; the rest is behind
// the fabric. `loose` is the working thread from the surface to the eye ({ from, to,
// slack }); with a `shape` it is on its way to becoming that stitch, `k` of the way.

const base = (stitch, st, o = {}) => ({ stitch, els: st.els, backs: st.backs, c: st.c, marks: 1, ...o });

/** Where the needle rests between steps. */
function rest(st) {
  if (!st.anchor) return null;
  if (st.held) return { pose: heldPose(st.anchor), from: 0, to: 62 };
  return { pose: st.wraps ? wrapPose(st.anchor) : hover(st.anchor), from: 0, to: LEN };
}

/** Pull a named thread from its old shape to its new one. */
function snugged(pre, post, m, k) {
  if (!m.snug) return post.els;
  const old = pre.els.find((e) => e.id === m.snug.id);
  return post.els.map((e) => (e.id === m.snug.id ? { ...e, pts: mixAll(old.pts, e.pts, k), sharp: (e.sharp || 0) * k } : e));
}

function clipUp(stitch, pre, post, t, m) {
  const p = m.at;
  const show = m.hold ? 62 : LEN;
  const a = m.hold ? seg(t, 0.12, 0.8) : seg(t, 0.1, 0.52); // the needle comes through
  const out = (s) => placed(p, s, 180 + RISE);
  const backs = post.backs === pre.backs ? post.backs : post.backs.map((l, i) => (i >= pre.backs.length ? { line: l, p: seg(t, 0, 0.35) } : l));
  const free = !m.hold && t > 0.5;
  // drawn clear, it is turned over in the fingers, ready to go down again
  const over = { x: p[0] + 62, y: p[1] - 66, a: 212 };
  const pose = free ? travel(t, [[0.5, out(LEN)], [0.74, over], [1, { ...hover(p), a: 360 + hover(p).a }]]) : out(a * show);
  const eye = along(pose, EYE);
  return base(stitch, post, {
    backs, els: snugged(pre, post, m, seg(t, 0.5, 1)),
    needle: a > 0 ? { pose, from: 0, to: free ? LEN : a * show, hole: free ? null : p } : null,
    // the thread follows the eye out of the hole
    loose: free ? { from: p, to: eye, slack: 0.02 + 0.16 * seg(t, 0.6, 1) } : null,
  });
}

function clipDown(stitch, pre, post, t, m) {
  const from = pre.anchor;
  const q = m.at;
  const go = seg(t, 0, 0.4); // to the hole
  const sink = seg(t, 0.36, 0.76); // through it
  const tight = seg(t, 0.58, 1); // the thread is drawn down
  const enter = { x: q[0], y: q[1], a: -58 };
  const start = rest(pre).pose;
  // over the cloth in a low arc, coming down on the hole
  const lift = { x: lerp(start.x, enter.x, 0.55), y: Math.min(start.y, enter.y) - 9, a: lerp(start.a, enter.a, 0.4) };
  const pose = t < 0.4 && sink <= 0 ? travel(t, [[0, start], [0.2, lift], [0.38, enter]]) : placed(q, sink * LEN, -58);
  const eye = sink * LEN < EYE ? along(pose, EYE) : q;
  const el = post.els.at(-1);
  const needle = sink < 1 ? { pose, from: sink * LEN, to: LEN, hole: sink > 0 ? q : null } : null;
  const slack = lerp(0.18, 0.1, go);

  if (m.knot) {
    const s0 = lerp(30, 5, go); // the wraps slide to the tip
    const at = el.at;
    const k = seg(t, 0.55, 0.9);
    const coilAt = sink > 0 ? q : null;
    return base(stitch, post, {
      els: [...post.els.slice(0, -1), { ...el, k }],
      needle,
      coils: k < 0.6 ? { ...pre.wraps, p: 1, s: s0, pose: coilAt ? { ...enter } : pose, gather: go } : null,
      foot: k < 0.6 ? [from, along(sink > 0 ? enter : pose, s0)] : null,
      loose: sink < 1 ? { from: mix(along(pose, s0), at, seg(t, 0.2, 0.5)), to: eye, slack: 0.5 * (1 - go) + 0.1 } : null,
    });
  }
  if (m.short) return base(stitch, post, { needle, loose: sink < 1 ? { from, to: eye, slack } : null });
  if (tight >= 1) return base(stitch, post, { needle });
  return base(stitch, post, {
    els: post.els.slice(0, -1), needle,
    loose: { from, to: eye, slack: lerp(slack, 0.3, seg(t, 0.4, 0.7)), shape: el, k: tight },
  });
}

function clipWrap(stitch, pre, post, t, m) {
  const k = seg(t, 0, 0.25);
  const p = lerp(clamp((t - 0.2) / 0.76), ease((t - 0.2) / 0.76), 0.6);
  const to = rest(post);
  const pose = mixPose(rest(pre).pose, to.pose, k);
  const eye = along(pose, EYE);
  const s = pre.held ? 26 : 30;
  const coils = { n: m.n, style: m.style || 'coil', p, s, pose };
  if (pre.held) {
    // the loose loop is used up as it goes round
    const slack = post.slack;
    const last = along(pose, s + coilGap(coils) * m.n * p);
    const pulled = slack.map((q, i) => mix(q, mix(last, slack.at(-1), i / (slack.length - 1)), 0.25 + 0.45 * p));
    pulled[0] = p > 0 ? last : pre.anchor;
    pulled[pulled.length - 1] = slack.at(-1);
    return base(stitch, post, { needle: { ...to, pose }, coils: p > 0 ? coils : null, tail: pulled, foot: p > 0 ? [pre.anchor, along(pose, s)] : null });
  }
  // the hand's end of the thread goes round and round the needle
  const w = ((pose.a + 90) * Math.PI) / 180;
  const round = 7 * Math.cos(2 * Math.PI * m.n * p);
  const mid = along(pose, s + coilGap(coils) * m.n * p);
  const end = [mid[0] + Math.cos(w) * round, mid[1] + Math.sin(w) * round];
  return base(stitch, post, {
    needle: { ...to, pose }, coils: p > 0 ? coils : null,
    foot: p > 0 ? [pre.anchor, along(pose, s)] : null,
    loose: { from: p > 0 ? end : pre.anchor, to: eye, slack: 0.18 + 0.5 * seg(t, 0, 0.4) },
  });
}

function clipRoll(stitch, pre, post, t, m) {
  const a = seg(t, 0, 0.5); // the needle leaves
  const b = seg(t, 0.4, 0.9); // the coil is laid down
  const from = pre.anchor;
  const pose = mixPose(heldPose(from), { ...hover(m.to), a: 310 }, seg(t, 0.55, 1));
  const out = a < 1 ? placed(from, 62 - a * 92, 180 + RISE) : null;
  const len = Math.hypot(m.to[0] - from[0], m.to[1] - from[1]);
  const ang = (lerp(RISE, 0, b) * Math.PI) / 180;
  const tip = [from[0] + Math.cos(ang) * len, from[1] + Math.sin(ang) * len];
  const el = post.els.at(-1);
  // the needle slides up out of the wraps, then swings round to rest
  const lift = along({ x: from[0], y: from[1], a: RISE }, 62 + a * 70);
  const free = { x: lift[0], y: lift[1], a: 180 + RISE };
  const p = t < 0.55 ? free : mixPose(free, pose, seg(t, 0.55, 1));
  const end = b > 0 ? tip : along({ x: from[0], y: from[1], a: RISE }, 62);
  return base(stitch, post, {
    els: [...post.els.slice(0, -1), { ...el, to: tip }],
    needle: { pose: out && a < 0.05 ? heldPose(from) : p, from: 0, to: a < 0.2 ? 62 + a * 70 : LEN },
    loose: a > 0.3 ? { from: end, to: along(p, EYE), slack: 0.15 } : null,
  });
}

function clipUnder(stitch, pre, post, t, m) {
  const a = seg(t, 0, 0.25); // lines up beside the stitch
  const b = seg(t, 0.25, 0.7); // slides under
  const c = seg(t, 0.7, 1); // comes away
  const { from: p, to: q } = m;
  const ang = (Math.atan2(p[1] - q[1], p[0] - q[0]) * 180) / Math.PI;
  const near = (deg, ref) => deg + 360 * Math.round((ref - deg) / 360);
  const start = rest(pre).pose;
  const lined = { x: p[0], y: p[1], a: near(ang, start.a) };
  const past = { ...placed(q, LEN - 12, lined.a) };
  const restPose = hover(post.anchor);
  const away = { ...restPose, a: near(restPose.a, past.a) };
  const pose = b <= 0 ? travel(t, [[0, start], [0.25, lined]]) : c <= 0 ? mixPose(lined, past, b)
    : travel(t, [[0.7, past], [1, away]]);
  const n = m.adds.length;
  const fresh = post.els.slice(-n);
  const done = clamp((t - 0.55) / 0.45) * n;
  const shown = fresh.map((e, i) => ({ ...e, p: clamp(done - i) })).filter((e) => e.p > 0);
  const cur = shown.at(-1);
  const end = cur ? pointAt(cur.pts, cur.p) : pre.anchor;
  return base(stitch, post, {
    els: [...post.els.slice(0, -n), ...shown],
    needle: { pose, from: 0, to: LEN, under: b > 0 && c < 0.15 },
    loose: { from: end, to: along(pose, EYE), slack: 0.14 },
  });
}

function pointAt(pts, k) {
  const x = clamp(k) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(x));
  return mix(pts[i], pts[i + 1], x - i);
}

const DUR = { up: 1500, down: 1700, wrap: 1500, roll: 2400, under: 2000 };
const PLAY = { up: clipUp, down: clipDown, wrap: clipWrap, roll: clipRoll, under: clipUnder };

/** Frames for a stitch: one per step plus a final "done" frame, each with dur (ms) and scene(t). */
export function prepare(stitch) {
  let state = initialState(stitch);
  const play = (m) => {
    const pre = state;
    const post = advance(pre, m);
    state = post;
    return { dur: DUR[m.a] + (m.a === 'wrap' ? m.n * 350 : 0), scene: (t) => PLAY[m.a](stitch, pre, post, clamp(t), m) };
  };
  const frames = stitch.steps.map((step, index) => {
    if (step.a !== 'seq') return { step, index, ...play(step) };
    const clips = step.sub.map(play);
    const times = step.times || 1;
    return { step, index, ...sequence(clips, clips.length / times, times, { word: step.word, counter: times > 1, minSpeed: 1.3 }) };
  });
  const last = state;
  frames.push({
    step: { a: 'done' }, index: stitch.steps.length, dur: 1500,
    scene: (t) => ({ ...base(stitch, last), marks: 1 - seg(t, 0, 0.6), backs: last.backs.map((line) => ({ line, p: 1, op: 1 - seg(t, 0, 0.6) })) }),
  });
  return frames;
}

// ---------- drawing ----------

// how thick each kind of thread is
const WIDTH = { thin: 3.2, laid: 9.5 };

/** A stitched thread; p (0..1) is how much of it is there yet. */
function thread(pts, c = '', { p = 1, sharp = 0, w = WIDTH[c] || 5, shadow = false } = {}) {
  const line = smooth(pts, sharp, 4).pts;
  return strand(p < 1 ? upTo(line, p) : line, c === 'two' || c === 'laid' ? 'wool' : 'new', { w, shadow });
}

function knot(el) {
  const k = el.k ?? 1;
  if (k < 0.1) return '';
  const [x, y] = el.at;
  const ring = Array.from({ length: 10 }, (_, i) => { const a = -2.4 + (i / 9) * Math.PI * 2.1; return [Math.cos(a) * 6, Math.sin(a) * 5.2]; });
  const lines = el.knot === 'colonial'
    ? thread(ring) + thread([[-7, 3], [-3, -4], [2, 2], [7, -3]], '', { w: 4.6 })
    : thread(ring) + thread([[-5.5, 1.5], [-1, -3], [4, -1.5], [6, 2]], '', { w: 4.6 });
  // it draws in and tightens
  const size = lerp(1.35, el.knot === 'colonial' ? 1.12 : 0.98, k);
  return `<g transform="translate(${r(x)} ${r(y)}) rotate(${r((1 - k) * -70)}) scale(${size.toFixed(3)})" opacity="${r(clamp(k * 3))}"><ellipse class="knot-shadow" cx="1.5" cy="3" rx="9.5" ry="8.5"/>${lines}</g>`;
}

/** A bullion's coil lying from one hole to the other. */
function bullion(el) {
  const len = Math.hypot(el.to[0] - el.from[0], el.to[1] - el.from[1]);
  const deg = (Math.atan2(el.to[1] - el.from[1], el.to[0] - el.from[0]) * 180) / Math.PI;
  const step = len / el.coil;
  let s = '';
  for (let i = 0; i < el.coil; i++) {
    const x = step * (i + 0.5);
    s += thread([[x - 1.8, 7], [x - 1.2, 3], [x + 1.2, -3], [x + 1.8, -7]], '', { w: step * 0.92 });
  }
  return `<g transform="translate(${r(el.from[0])} ${r(el.from[1])}) rotate(${r(deg)})"><rect class="knot-shadow" x="0" y="-4" width="${r(len)}" height="15" rx="7"/>${s}</g>`;
}

function element(el) {
  if (el.knot) return knot(el);
  if (el.coil) return bullion(el);
  if (el.open) {
    // two halves of a thread, parted in the middle where a needle splits it
    const pts = resample(el.pts, 7);
    const half = (side) => pts.map(([x, y], i) => [x, y + side * el.open * Math.sin((i / 6) * Math.PI)]);
    return thread(half(-1), 'thin') + thread(half(1), 'thin');
  }
  return thread(el.pts, el.c, { sharp: el.sharp, p: el.p ?? 1 });
}

const coilGap = (c) => (c.style === 'eight' ? 9 : c.n > 4 ? 5.2 : 6);

/** Thread wound on the needle: the part behind it and the part in front. */
function coils(c) {
  if (!c) return { back: '', front: '' };
  const gap = coilGap(c) * (1 - 0.35 * (c.gather || 0));
  let back = '';
  let front = '';
  for (let i = 0; i < c.n; i++) {
    const p = clamp(c.p * c.n - i);
    if (p <= 0) break;
    const x = r(c.s + gap * i);
    const lean = c.style === 'eight' ? (i % 2 ? -7 : 7) : 3;
    const at = (pts, q) => thread(upTo(smooth(pts, 0, 2).pts, q), '', { w: 4.6 });
    back += at([[x, 7], [x + lean * 0.5 + 2, 0], [x + lean, -7]], clamp(p * 2));
    if (p > 0.5) front += at([[x + lean, -7], [x + lean * 0.5 - 3, 0], [x + gap * 0.5, 7]], p * 2 - 1);
  }
  const tf = `transform="translate(${r(c.pose.x)} ${r(c.pose.y)}) rotate(${r(c.pose.a)})"`;
  return { back: `<g ${tf}>${back}</g>`, front: `<g ${tf}>${front}</g>` };
}

function needleShape(n) {
  if (!n || n.to - n.from < 1) return '';
  const w = (s) => (s < 24 ? lerp(0.35, 2.3, Math.sin((s / 24) * (Math.PI / 2))) : s > EYE - 10 ? lerp(2.9, 2.1, clamp((s - EYE - 2) / 6)) : 2.3);
  const stops = [n.from, ...[6, 12, 24, EYE - 10, EYE - 6, EYE + 2, LEN - 2].filter((s) => s > n.from && s < n.to), n.to];
  const outline = [...stops.map((s) => `${r(s)},${r(-w(s))}`), ...[...stops].reverse().map((s) => `${r(s)},${r(w(s))}`)];
  const eye = n.from < EYE - 6 && n.to >= EYE + 5 ? `<ellipse class="eye" cx="${EYE}" cy="0" rx="4.5" ry="1.1"/>` : '';
  const shine = n.to - n.from > 10 ? `<path class="pin-shine" d="M${r(Math.max(n.from, 8) + 2)},-0.8H${r(n.to - 4)}"/>` : '';
  // the shadow falls away from the needle where it stands off the cloth
  const [a, b] = [along(n.pose, n.from), along(n.pose, n.to)];
  const low = n.hole && Math.hypot(a[0] - n.hole[0], a[1] - n.hole[1]) < 2 ? [0, 9] : n.hole ? [9, 0] : [6, 8];
  const shadow = n.under ? '' : `<path class="pin-shadow" d="M${r(a[0] + low[0] * 0.5)},${r(a[1] + low[0])}L${r(b[0] + low[1] * 0.5)},${r(b[1] + low[1])}"/>`;
  const dimple = n.hole ? `<ellipse class="dimple" cx="${r(n.hole[0])}" cy="${r(n.hole[1])}" rx="5.5" ry="3.6"/>` : '';
  return `${dimple}${shadow}<g transform="translate(${r(n.pose.x)} ${r(n.pose.y)}) rotate(${r(n.pose.a)})"><polygon class="pin" points="${outline.join(' ')}"/>${shine}${eye}</g>`;
}

/** The loose thread between the cloth and the needle's eye. */
function looseThread(sc, cache, dt) {
  const l = sc.loose;
  if (!l) { cache.rope = null; return ''; }
  cache.rope ||= new Rope(10);
  let pts = cache.rope.update(l.from, l.to, dt, { slack: l.slack, weight: l.weight || 1000, drag: 0.5, stiff: 0.5 });
  let sharp = 0;
  if (l.shape) {
    // it lies down into its stitch, and is drawn snug
    sharp = (l.shape.sharp || 0) * l.k;
    const goal = resample(l.shape.pts, pts.length, l.shape.sharp);
    pts = pts.map((p, i) => mix(p, goal[i], l.k));
  }
  return thread(pts, l.shape ? l.shape.c : sc.c, { sharp, shadow: !(l.k > 0.9) });
}

const SIDE = { n: [0, -10], s: [0, 21], e: [13, 5], w: [-13, 5] };

/** Fabric, guide lines and lettered holes; all but the fabric fade once the stitch is done. */
function ground(stitch, op) {
  let s = `<defs><pattern id="weave" width="8" height="8" patternUnits="userSpaceOnUse"><path class="weave" d="M0,2 H8 M0,6 H8 M2,0 V8 M6,0 V8"/></pattern></defs>
    <rect class="cloth" x="-60" y="-60" width="${W + 120}" height="${H + 120}"/><rect fill="url(#weave)" x="-60" y="-60" width="${W + 120}" height="${H + 120}"/>`;
  if (stitch.grid) {
    const g = stitch.grid;
    let d = '';
    for (let i = 0; i <= g.n; i++) d += `M${g.x + i * g.s},${g.y - 14} V${g.y + g.s + 14} `;
    for (const y of [g.y, g.y + g.s]) d += `M${g.x - 14},${y} H${g.x + g.n * g.s + 14} `;
    s += `<path class="guide" opacity="${r(op)}" d="${d}"/>`;
  }
  let extra = '';
  for (const g of [stitch.guide, stitch.guide2]) if (g) extra += `<path class="guide" d="M${g.map((p) => p.join(',')).join(' L')}"/>`;
  if (stitch.outline) extra += `<path class="guide" d="${curve([...stitch.outline, stitch.outline[0]])}"/>`;
  return `${s}<g opacity="${r(op)}">${extra}</g>`;
}

/** The lettered holes, under the thread, and their letters, over it. */
function marks(stitch, op) {
  let holes = '';
  let letters = '';
  for (const [name, [x, y, side]] of Object.entries(stitch.marks || {})) {
    const [dx, dy] = SIDE[side];
    holes += `<circle class="hole" cx="${r(x)}" cy="${r(y)}" r="2.2"/>`;
    letters += `<text class="mark" x="${r(x + dx)}" y="${r(y + dy)}" text-anchor="middle">${name}</text>`;
  }
  const fade = (html) => (op > 0 ? `<g opacity="${r(op)}">${html}</g>` : '');
  return { holes: fade(holes), letters: fade(letters) };
}

/** Draw a scene into the player's SVG layers. */
export function draw(svg, sc, cache, dt) {
  const backs = sc.backs.map((b) => {
    const { line, p, op = 1 } = b.line ? b : { line: b, p: 1 };
    const to = mix(line[0], line[1], p);
    return `<g opacity="${r(op)}"><path class="behind-cloth" d="M${line[0].map(r).join(',')} L${to.map(r).join(',')}"/></g>`;
  }).join('');
  const els = [...sc.els].sort((a, b) => (a.z || 0) - (b.z || 0));
  const low = els.filter((e) => (e.z || 0) < 0).map(element).join('');
  const high = els.filter((e) => (e.z || 0) >= 0).map(element).join('');
  const m = marks(sc.stitch, sc.marks);
  const pin = needleShape(sc.needle);
  const under = sc.needle?.under;
  const c = coils(sc.coils);
  const loose = (pts) => (pts ? thread(pts, sc.c) : '');
  const working = looseThread(sc, cache, dt);

  setLayer(svg, cache, 'found', ground(sc.stitch, sc.marks) + backs + m.holes);
  setLayer(svg, cache, 'back', low + (under ? pin : '') + high + (sc.loose?.shape ? working : '') + m.letters);
  setLayer(svg, cache, 'hook', loose(sc.foot) + loose(sc.tail) + c.back + (under ? '' : pin) + c.front + (sc.loose?.shape ? '' : working));
  setLayer(svg, cache, 'over', '');
  drawOverlay(svg, sc, cache);
}

export const badge = () => '';
