// Embroidery animations: a needle and thread going through fabric.
//
// prepare() turns a stitch's steps (js/embroidery.js) into clips, as js/motion.js
// does for crochet. Every thread on the surface is a list of points with a curve
// drawn through them, so pulling one snug just moves its points. Thread behind
// the fabric is shown faintly, as a dashed line.
//
// A needle is a pose { x, y, a }: its tip, and the angle from the tip to the eye.

import { W, H, drawOverlay, setLayer } from './scene.js';
import { sequence } from './motion.js';

const LEN = 76; // needle length
const EYE = 68; // the eye's distance from the tip
const RISE = -52; // the angle a needle comes up at

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t) => { const k = clamp(t); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
const seg = (t, a, b) => ease(clamp((t - a) / (b - a)));
const lerp = (a, b, k) => a + (b - a) * k;
const mix = (p, q, k) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
const mixAll = (a, b, k) => a.map((p, i) => mix(p, b[i], k));
const r = (n) => Math.round(n * 10) / 10;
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

/** An SVG path through points; sharp (0..1) straightens it into corners. */
function curve(pts, sharp = 0) {
  const k = (1 - sharp) / 6;
  let d = `M${r(pts[0][0])},${r(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i - 1] || pts[i];
    const b = pts[i];
    const c = pts[i + 1];
    const e = pts[i + 2] || c;
    d += ` C${r(b[0] + (c[0] - a[0]) * k)},${r(b[1] + (c[1] - a[1]) * k)} ${r(c[0] - (e[0] - b[0]) * k)},${r(c[1] - (e[1] - b[1]) * k)} ${r(c[0])},${r(c[1])}`;
  }
  return d;
}

/** The loose thread from the fabric to the needle's eye, as n points with some slack. */
function slackLine(from, eye, n = 5, sag = 16) {
  return Array.from({ length: n }, (_, i) => {
    const w = i / (n - 1);
    const p = mix(from, eye, w);
    return [p[0], p[1] + Math.sin(w * Math.PI) * sag];
  });
}

// ---------- state ----------

/** Resting beside the last hole, point down, ready for the next. */
const hover = (p) => ({ x: p[0] + 26, y: p[1] - 12, a: -50 });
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
      else if (!m.short) s.els.push({ id: m.id || `t${s.next++}`, z: 0, c: s.c, open: m.open, pts: m.shape || slackLine(s.anchor, m.at, 3, 0) });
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
// the fabric. `thread` is the working thread from the surface to the eye.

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
  const a = seg(t, 0.12, 0.6); // the needle comes through
  const b = m.hold ? 0 : seg(t, 0.6, 1); // and is drawn clear
  const out = placed(p, a * show, 180 + RISE);
  const backs = post.backs === pre.backs ? post.backs : post.backs.map((l, i) => (i >= pre.backs.length ? { line: l, p: seg(t, 0, 0.35) } : l));
  const pose = b > 0 ? mixPose({ ...out, a: 180 + RISE }, { ...hover(p), a: 310 }, b) : out;
  // the thread follows the eye out of the hole
  const eye = along(pose, EYE);
  return base(stitch, post, {
    backs, els: snugged(pre, post, m, seg(t, 0.55, 1)),
    needle: a > 0 ? { pose, from: 0, to: b > 0 ? LEN : a * show } : null,
    thread: b > 0 ? slackLine(p, eye, 5, 16 * b) : null,
  });
}

function clipDown(stitch, pre, post, t, m) {
  const from = pre.anchor;
  const q = m.at;
  const go = seg(t, 0, 0.38); // to the hole
  const sink = seg(t, 0.38, 0.75); // through it
  const tight = seg(t, 0.6, 1); // the thread is drawn down
  const enter = { x: q[0], y: q[1], a: -58 };
  const start = rest(pre).pose;
  const pose = sink > 0 ? placed(q, sink * LEN, -58) : mixPose(start, enter, go);
  const eye = sink * LEN < EYE ? along(pose, EYE) : q;
  const el = post.els.at(-1);
  const needle = sink < 1 ? { pose, from: sink * LEN, to: LEN } : null;

  if (m.knot) {
    const s0 = lerp(30, 5, go); // the wraps slide to the tip
    const at = el.at;
    const k = seg(t, 0.55, 1);
    const coilAt = sink > 0 ? q : null;
    return base(stitch, post, {
      els: [...post.els.slice(0, -1), { ...el, k }],
      needle,
      coils: k < 0.6 ? { ...pre.wraps, p: 1, s: s0, pose: coilAt ? { ...enter } : pose, gather: go } : null,
      foot: k < 0.6 ? [from, along(sink > 0 ? enter : pose, s0)] : null,
      thread: sink < 1 ? slackLine(at, eye, 5, 14 * (1 - tight)) : null,
    });
  }
  if (m.short) {
    return base(stitch, post, { needle, thread: sink < 1 ? slackLine(from, eye, 5, 12 * (1 - tight)) : null });
  }
  const shape = el.pts;
  const n = shape.length;
  const loose = shape.map((p, i) => {
    const w = i / (n - 1);
    const bow = Math.sin(w * Math.PI) * 14 * (1 - tight);
    return [p[0] + (eye[0] - q[0]) * w ** 1.6, p[1] + (eye[1] - q[1]) * w ** 1.6 + bow];
  });
  const pts = go < 1 ? mixAll(slackLine(from, eye, n, 16), loose, go) : loose;
  return base(stitch, post, { els: [...post.els.slice(0, -1), { ...el, pts }], needle });
}

function clipWrap(stitch, pre, post, t, m) {
  const k = seg(t, 0, 0.25);
  const p = clamp((t - 0.2) / 0.75);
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
  const end = along(pose, s + coilGap(coils) * m.n * p);
  return base(stitch, post, {
    needle: { ...to, pose }, coils: p > 0 ? coils : null,
    foot: p > 0 ? [pre.anchor, along(pose, s)] : null,
    // the hand's end of the thread: from the last wrap, out in a loop, back to the eye
    thread: p > 0
      ? [end, [end[0] + 10, end[1] + 34], [end[0] + 58, end[1] + 30], [eye[0] + 26, eye[1] + 20], eye]
      : slackLine(pre.anchor, eye),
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
    thread: a > 0.3 ? slackLine(end, along(p, EYE), 5, 14) : null,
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
  let pose = mixPose(start, lined, a);
  if (b > 0) pose = mixPose(lined, past, b);
  if (c > 0) pose = mixPose(past, { ...restPose, a: near(restPose.a, past.a) }, c);
  const n = m.adds.length;
  const fresh = post.els.slice(-n);
  const done = clamp((t - 0.55) / 0.45) * n;
  const shown = fresh.map((e, i) => ({ ...e, p: clamp(done - i) })).filter((e) => e.p > 0);
  const cur = shown.at(-1);
  const end = cur ? pointAt(cur.pts, cur.p) : pre.anchor;
  return base(stitch, post, {
    els: [...post.els.slice(0, -n), ...shown],
    needle: { pose, from: 0, to: LEN, under: b > 0 && c < 0.15 },
    thread: slackLine(end, along(pose, EYE), 5, 12),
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

/** One thread: a body, and a fine line that gives it some twist. */
function thread(d, c = '', p = 1) {
  const reveal = p < 1 ? ` pathLength="1" style="stroke-dasharray:1 2;stroke-dashoffset:${r(100 - p * 100) / 100}"` : '';
  return `<path class="floss-edge ${c}"${reveal} d="${d}"/><path class="floss ${c}"${reveal} d="${d}"/>${p < 1 ? '' : `<path class="floss-twist ${c}" d="${d}"/>`}`;
}

function knot(el) {
  const k = el.k ?? 1;
  if (k < 0.1) return '';
  const big = el.knot === 'colonial' ? 1.2 : 1;
  const [x, y] = el.at;
  const lines = el.knot === 'colonial'
    ? '<path class="knot-line" d="M-6,-3 C-2,-9 3,3 7,-2 M-7,2 C-2,8 3,-2 6,5"/>'
    : '<path class="knot-line" d="M-7,-1 A7,5.5 0 0 1 7,-1 M-5,4 A6,5 0 0 0 7,2 M-2,1 A3,2.4 0 1 1 2,2"/>';
  return `<g transform="translate(${r(x)} ${r(y)}) scale(${r(k * big * 10) / 10})"><ellipse class="knot" rx="9.5" ry="8.5"/>${lines}</g>`;
}

/** A bullion's coil lying from one hole to the other. */
function bullion(el) {
  const len = Math.hypot(el.to[0] - el.from[0], el.to[1] - el.from[1]);
  const deg = (Math.atan2(el.to[1] - el.from[1], el.to[0] - el.from[0]) * 180) / Math.PI;
  const step = len / el.coil;
  let s = '';
  for (let i = 0; i < el.coil; i++) s += `<ellipse class="coil" cx="${r(step * (i + 0.5))}" cy="0" rx="${r(step * 0.62)}" ry="8.5" transform="rotate(10 ${r(step * (i + 0.5))} 0)"/>`;
  return `<g transform="translate(${r(el.from[0])} ${r(el.from[1])}) rotate(${r(deg)})">${s}</g>`;
}

function element(el) {
  if (el.knot) return knot(el);
  if (el.coil) return bullion(el);
  if (el.open) {
    // two halves of a thread, parted in the middle where a needle splits it
    const n = el.pts.length - 1;
    const half = (side) => curve(el.pts.map(([x, y], i) => [x, y + side * el.open * Math.sin((i / n) * Math.PI)]));
    return thread(half(-1), 'thin') + thread(half(1), 'thin');
  }
  return thread(curve(el.pts, el.sharp), el.c, el.p ?? 1);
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
    const dash = (q) => `pathLength="1" style="stroke-dasharray:1 2;stroke-dashoffset:${r(100 - q * 100) / 100}"`;
    back += `<path class="floss" ${dash(clamp(p * 2))} d="M${x},7 Q${r(x + lean + 3)},0 ${r(x + lean)},-7"/>`;
    if (p > 0.5) front += `<path class="floss-edge" ${dash(p * 2 - 1)} d="M${r(x + lean)},-7 Q${r(x - 3)},0 ${r(x + gap * 0.5)},7"/><path class="floss" ${dash(p * 2 - 1)} d="M${r(x + lean)},-7 Q${r(x - 3)},0 ${r(x + gap * 0.5)},7"/>`;
  }
  const tf = `transform="translate(${r(c.pose.x)} ${r(c.pose.y)}) rotate(${r(c.pose.a)})"`;
  return { back: `<g ${tf}>${back}</g>`, front: `<g ${tf}>${front}</g>` };
}

function needleShape(n) {
  if (!n || n.to - n.from < 1) return '';
  const w = (s) => (s < 22 ? lerp(0.4, 2.6, s / 22) : s > LEN - 5 ? 2.2 : 2.6);
  const stops = [n.from, ...[22, LEN - 5].filter((s) => s > n.from && s < n.to), n.to];
  const outline = [...stops.map((s) => `${r(s)},${r(-w(s))}`), ...[...stops].reverse().map((s) => `${r(s)},${r(w(s))}`)];
  const eye = n.from < EYE - 6 && n.to >= EYE + 5 ? `<ellipse class="eye" cx="${EYE}" cy="0" rx="4.5" ry="1.1"/>` : '';
  return `<g transform="translate(${r(n.pose.x)} ${r(n.pose.y)}) rotate(${r(n.pose.a)})"><polygon class="pin" points="${outline.join(' ')}"/>${eye}</g>`;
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
export function draw(svg, sc, cache) {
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
  const loose = (pts) => (pts ? thread(curve(pts), sc.c) : '');
  setLayer(svg, cache, 'found', ground(sc.stitch, sc.marks) + backs + m.holes);
  setLayer(svg, cache, 'back', low + (under ? pin : '') + high + m.letters);
  setLayer(svg, cache, 'hook', loose(sc.foot) + loose(sc.tail) + c.back + (under ? '' : pin) + c.front + loose(sc.thread));
  setLayer(svg, cache, 'over', '');
  drawOverlay(svg, sc, cache);
}

export const badge = () => '';
