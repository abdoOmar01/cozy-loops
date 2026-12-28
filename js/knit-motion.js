// Knitting animations: two needles, the stitches on them and the fabric below.
//
// prepare() turns a stitch's steps (js/knitting.js) into clips, as js/motion.js
// does for crochet. The state between two movements is plain data: which stitches
// are on the left needle, the right needle and the cable needle, and the columns
// of fabric they stand on. layout() places a state in the picture, and a clip
// blends the layout before a movement into the one after it. The yarn to the ball is
// a Rope (js/yarn.js), so it trails behind and settles.
//
// A needle is a pose { x, y, a }: its tip, and the angle of the shaft from the tip
// toward the handle. A stitch sits at a distance `s` along the shaft. Needles are
// rigid: they have a knob at the end and grain along the shaft, so when one slides
// through its stitches you see it slide.

import { chartCard, drawOverlay, setLayer } from './scene.js';
import { sequence } from './motion.js';
import { movements } from './knitting.js';
import { clamp, ease, lerp, mix, pathLength, r, Rope, seg, smooth, soften, strand, track } from './yarn.js';

const G = 22; // spacing between stitches
const FIRST = 18; // first stitch's distance from the needle tip
const ROW = 14; // height of one row of fabric
const MID = 180; // where the two needles meet
const NEEDLE_Y = 88;
const DROP = 26; // from the needle down to the fabric
const REACH = 38; // how far the right needle goes through a stitch
const NEEDLE = 184; // length of a needle, to its knob
const ROWS = 11; // rows of fabric: enough to run out of the picture
const WRAP = 14; // where along the right needle new yarn is caught

const mixPt = (p, q, k) => ({ x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k) });
const mixPose = (p, q, k) => ({ ...mixPt(p, q, k), a: lerp(p.a, q.a, k) });
const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length;

/** The point at distance s along a needle. */
const along = (p, s) => {
  const a = (p.a * Math.PI) / 180;
  return { x: p.x + Math.cos(a) * s, y: p.y + Math.sin(a) * s };
};
/** The same, `side` away from the middle of the shaft, as [x, y]. */
const beside = (p, s, side) => {
  const a = (p.a * Math.PI) / 180;
  return [p.x + Math.cos(a) * s - Math.sin(a) * side, p.y + Math.sin(a) * s + Math.cos(a) * side];
};
const xy = (p) => [p.x, p.y];
/** How far the needle's tip is past point g, measured along the needle. */
const past = (pose, g) => {
  const a = (pose.a * Math.PI) / 180;
  return (g.x - pose.x) * Math.cos(a) + (g.y - pose.y) * Math.sin(a);
};

// ---------- state ----------

const TEXTURE = {
  k: () => 'k',
  p: () => 'p',
  s: (i) => (i % 2 ? 'p' : 'k'),
  z: (i) => (i % 2 ? 'k' : 'p'),
  g: (i) => (i % 2 ? 'k' : 'p'),
};

function initialState(stitch) {
  const { left, right, yarn = 'back' } = stitch.setup;
  const st = { left: [], right: [], held: [], pend: [], cols: {}, pan: 0, yarn, tgt: null, wrapped: false, next: 1, co: null };
  // stitches on the right needle have already been worked in this row, so they're a row taller
  const add = (ch, idx) => {
    const id = st.next++;
    st.cols[id] = { idx, z: 0, rows: Array.from({ length: idx < 0 ? ROWS + 1 : ROWS }, (_, i) => ({ tex: TEXTURE[ch](i) })) };
    return { id, roots: [id], kind: 'old' };
  };
  st.left = [...left].map((ch, i) => add(ch, i));
  st.right = [...right].map((ch, i) => add(ch, -1 - i));
  return st;
}

const cloneState = (s) => ({
  ...s,
  left: s.left.map((l) => ({ ...l })),
  right: s.right.map((l) => ({ ...l })),
  held: s.held.map((l) => ({ ...l })),
  pend: s.pend.map((l) => ({ ...l })),
  cols: Object.fromEntries(Object.entries(s.cols).map(([k, c]) => [k, { ...c, rows: [...c.rows] }])),
});

/** The state after a movement. */
function advance(pre, m) {
  const s = cloneState(pre);
  const n = m.n || 1;
  switch (m.a) {
    case 'insert': s.tgt = { how: m.how, n }; break;
    case 'wrap': s.wrapped = true; break;
    case 'pull': {
      const roots = s.left.slice(0, s.tgt.n).flatMap((l) => l.roots);
      s.pend.unshift({ id: s.next++, roots, kind: 'new', purl: s.tgt.how === 'purl', made: !roots.length });
      s.wrapped = false;
      s.tgt = { ...s.tgt, out: true };
      break;
    }
    case 'off': {
      const old = s.left.splice(0, s.tgt.n);
      const tex = s.tgt.how === 'purl' ? 'p' : m.twist ? 'x' : 'k';
      // the stitches just let go become the top row of the fabric
      old.forEach((l) => l.roots.forEach((id) => s.cols[id].rows.unshift({ tex, fresh: l.kind === 'new' })));
      if (s.held.length) old.flatMap((l) => l.roots).forEach((id) => { s.cols[id].cross = true; });
      s.pan += new Set(old.flatMap((l) => l.roots)).size;
      s.right = [...s.pend, ...s.right];
      s.pend = [];
      s.tgt = null;
      break;
    }
    case 'slip': {
      const moved = s.left.splice(0, s.tgt?.n || n);
      if (m.how === 'knit') moved.forEach((l) => { l.twist = !l.twist; });
      s.pan += moved.flatMap((l) => l.roots).length;
      s.right = [...moved.reverse(), ...s.right];
      s.tgt = null;
      break;
    }
    case 'unslip': {
      const moved = s.right.splice(0, n);
      s.pan -= moved.flatMap((l) => l.roots).length;
      s.left = [...moved.reverse(), ...s.left];
      s.tgt = { how: 'tbl', n };
      break;
    }
    case 'yarn': s.yarn = m.to; break;
    case 'yo':
      s.right.unshift({ id: s.next++, roots: [], kind: 'new', yo: true });
      s.yarn = 'back';
      break;
    case 'lift': s.left.unshift({ id: s.next++, roots: [], kind: 'new', bar: true, twist: m.from === 'back' }); break;
    case 'pass': {
      const [old] = s.right.splice(1, 1);
      if (m.merge) s.right[0].roots = [...s.right[0].roots, ...old.roots];
      else old.roots.forEach((id) => { s.cols[id].bound = true; });
      break;
    }
    case 'hold':
      s.held = s.left.splice(0, n);
      s.heldAt = m.at;
      s.held.flatMap((l) => l.roots).forEach((id) => { Object.assign(s.cols[id], { z: m.at === 'front' ? 1 : -1, cross: true }); });
      break;
    case 'unhold':
      s.left = [...s.held, ...s.left];
      s.held = [];
      break;
    case 'turn': {
      const flip = { k: 'p', p: 'k' };
      s.left = s.right;
      s.right = [];
      s.pan = 0;
      s.yarn = s.yarn === 'back' ? 'front' : 'back';
      s.left.forEach((l, i) => l.roots.forEach((id) => {
        s.cols[id].idx = i;
        s.cols[id].rows = s.cols[id].rows.map((row) => ({ tex: flip[row.tex] || row.tex }));
      }));
      s.left.forEach((l) => { l.kind = 'old'; });
      break;
    }
    case 'co-knot':
    case 'co-tight': {
      const id = s.next++;
      Object.values(s.cols).forEach((c) => { c.idx -= 1; });
      s.cols[id] = { idx: -1, z: 0, rows: [{ tex: 'co' }] };
      s.right.unshift({ id, roots: [id], kind: 'new' });
      s.co = 'rest';
      break;
    }
    case 'co-thumb': s.co = 'thumb'; break;
    case 'co-finger': s.co = 'finger'; break;
    case 'co-through': s.co = 'through'; break;
    default: break;
  }
  return s;
}

// ---------- placing a state in the picture ----------

const REST_L = { x: MID - 6, y: NEEDLE_Y, a: 174 };
const REST_R = { x: MID + 8, y: NEEDLE_Y, a: 6 };
const WORK_L = { x: MID - 2, y: NEEDLE_Y - 6, a: 166 };

// the long-tail cast on: where the thumb, finger and needle tip are
const THUMB = { x: 76, y: 172 };
const FINGER = { x: 76, y: 52 };
// For each stage: the needle, how far the stitches have slid back along it, and
// where along it the thumb's loop goes round it (below 0: not in the loop).
const CO = {
  rest: { x: 172, y: 100, a: 4, off: 0, loop: -30 },
  below: { x: 142, y: 194, a: 24, off: 24, loop: -6 },
  thumb: { x: 112, y: 150, a: 36, off: 48, loop: 44 },
  over: { x: 116, y: 26, a: 58, off: 124, loop: 148 },
  finger: { x: 104, y: 46, a: 54, off: 108, loop: 128 },
  back: { x: 122, y: 138, a: 38, off: 40, loop: 34 },
  through: { x: 146, y: 172, a: 24, off: 12, loop: 1 },
};
const mixCo = (p, q, k) => ({ ...mixPose(p, q, k), off: lerp(p.off, q.off, k), loop: lerp(p.loop, q.loop, k) });

/** Where the right needle goes through the target stitches: under the left needle. */
function gap(tgt) {
  const p = along(WORK_L, FIRST + G * (tgt.n - 1));
  return { x: p.x - 1, y: p.y + 14 };
}

/** The right needle, its tip d past the gap. */
function inPose(tgt, d) {
  const p = gap(tgt);
  const a = tgt.how === 'purl' ? 20 : 26;
  return { ...along({ ...p, a }, -d), a };
}

function throughPose(tgt) {
  const p = gap(tgt);
  return { x: p.x - 15, y: p.y - (tgt.how === 'purl' ? 24 : 12), a: 14 };
}

/** Needles, and each stitch's needle and distance along it. */
function layout(st) {
  const tgt = st.tgt;
  let L = REST_L;
  let R = REST_R;
  let off = 0;
  if (tgt) {
    L = WORK_L;
    R = tgt.out ? throughPose(tgt) : inPose(tgt, REACH);
    off = tgt.out ? 0 : REACH + 14 - FIRST;
  }
  if (st.co) { R = CO[st.co]; off = R.off; }
  const at = {};
  // stitches bunch up when there are many on a needle
  const place = (list, on, from) => {
    const gap = Math.min(G, (NEEDLE - 18 - from) / Math.max(1, list.length - 1));
    list.forEach((l, i) => { at[l.id] = { on, s: from + gap * i }; });
  };
  place(st.left, 'L', FIRST);
  place([...st.pend, ...st.right], 'R', FIRST + off);
  const heldX = st.held.length ? mean(st.held.map((l) => colX(st.cols[l.roots[0]], st.pan))) : MID;
  const H = { x: heldX + 34, y: st.heldAt === 'back' ? 66 : 114, a: st.heldAt === 'back' ? 176 : 184 };
  st.held.forEach((l, i) => { at[l.id] = { on: 'H', s: 23 + G * i }; });
  return { L, R, H, at };
}

const colX = (col, pan) => MID - G / 2 - G * col.idx + G * pan;

/**
 * Build a scene from a state and overrides:
 *   L, R, H    needle poses
 *   pos        { stitchId: point } for stitches being moved
 *   pan        how far the fabric has moved along
 *   order      how the needles cross: 'knit' (right needle's tip, up to `split`,
 *              behind the left), 'purl' (in front), 'tbl' (behind), 'left' (left in front)
 *   weight     { stitchId: 0..1 }, how much a stitch holds up its columns
 *   foot       { stitchId: point } for stitches not standing on their columns yet
 *   op         { stitchId: 0..1 }
 *   grow       { cols, k } columns whose top row is new, and how tall it is so far (0..1)
 *   wind       yarn on its way round the right needle, from wind(): the loop it makes
 *              ({ front, back }), where it leaves for the ball, and what is `behind`
 *   ball       where the yarn leaves the picture; `side` 1 puts it in front of the work
 */
function build(stitch, st, o = {}) {
  const base = layout(st);
  const L = o.L || base.L;
  const R = o.R || base.R;
  const H = o.H || base.H;
  const needles = { L, R, H };
  const pan = o.pan ?? st.pan;
  const drop = stitch.setup.drop || DROP;
  const all = [...st.left, ...st.held, ...st.pend, ...st.right, ...(o.extra || [])];

  const pos = {};
  const on = {};
  for (const l of all) {
    const at = o.at?.[l.id] || base.at[l.id];
    pos[l.id] = o.pos?.[l.id] || along(needles[at.on], at.s);
    on[l.id] = at?.on || 'L';
  }

  // the top of each column hangs from the stitches standing on it
  const tops = {};
  for (const [id, col] of Object.entries(st.cols)) {
    const x = colX(col, pan);
    let sum = 0;
    const p = { x: 0, y: 0 };
    for (const l of all) {
      const k = l.roots.indexOf(Number(id));
      if (k < 0) continue;
      const w = o.weight?.[l.id] ?? (st.pend.includes(l) ? 0 : 1);
      if (w <= 0) continue;
      const side = ((l.roots.length - 1) / 2 - k) * G * 0.5 * (l.flip ? -1 : 1);
      const q = pos[l.id];
      const reach = on[l.id] === 'H' ? (st.heldAt === 'back' ? 62 : 24) : drop;
      p.x += w * lerp(q.x + side, x, col.cross ? 0.1 : 0.4);
      p.y += w * (q.y + reach);
      sum += w;
    }
    tops[id] = sum > 0.01 ? { x: p.x / sum, y: p.y / sum } : { x, y: NEEDLE_Y + drop + 4 };
  }

  // a lifted bar still runs from the stitch before it to the one after
  const edge = (list, dx) => {
    const root = list.find((l) => l.roots.length)?.roots[0];
    return root && { x: tops[root].x + dx, y: tops[root].y + 4 };
  };
  const loops = all.map((l) => {
    const p = pos[l.id];
    const feet = l.bar ? { left: edge(st.left, 9), right: edge(st.right, -9) } : null;
    let foot = o.foot?.[l.id];
    if (!foot) {
      if (l.roots.length) foot = { x: mean(l.roots.map((id) => tops[id].x)), y: mean(l.roots.map((id) => tops[id].y)) };
      else foot = { x: p.x, y: p.y + 19 };
      if (st.pend.includes(l)) foot = gap(st.tgt || { n: 1 });
    }
    return { ...l, ...p, foot, feet, on: on[l.id], op: o.op?.[l.id] ?? 1, z: l.roots.length ? Math.max(...l.roots.map((id) => st.cols[id].z)) : 0, scale: o.scale?.[l.id] ?? 1 };
  });

  const sc = {
    stitch, st, L, R, H, loops, tops, pan,
    order: o.order || (st.tgt ? (st.tgt.out && st.tgt.how === 'purl' ? 'tbl' : st.tgt.out ? 'knit' : st.tgt.how) : 'purl'),
    split: o.split ?? (st.tgt?.how === 'knit' && !st.tgt.out ? REACH : 0),
    grow: o.grow || { cols: [], k: 1 },
    ball: o.ball || (st.yarn === 'front' ? BALL.front : BALL.back),
    side: o.side ?? (st.yarn === 'front' ? 1 : 0),
    showHeld: !!st.held.length || !!o.showHeld,
    co: o.co,
    fx: o.fx || '',
    flip: o.flip ?? 1,
    count: o.count ?? st.left.length + st.right.length + st.held.length,
    slack: o.slack ?? 0.05,
    spread: o.spread ?? (st.tgt && !st.tgt.out ? 1 : 0),
    link: o.link ?? (st.pend.length ? 1 : 0),
  };
  if (o.skip) sc.skip = o.skip;
  sc.wind = o.wind ? o.wind(sc) : st.wrapped ? wind(sc, wrapGuide(sc, 1), 1) : null;
  return sc;
}

// ---------- the working yarn ----------

// where the yarn leaves the picture: up behind the work, or down in front of it
const BALL = { back: [272, -10], front: [244, 252] };

/** From behind the work to the front (k = 0..1): round the needle tips, never through the stitches. */
const swing = (k) => track(k, [[0, BALL.back], [0.36, [116, -16]], [0.56, [-14, 70]], [0.76, [70, 254]], [1, BALL.front]]);
const SWUNG = 0.36; // the moment it passes between the tips

/** Where the working yarn leaves the last stitch made. */
function yarnStart(sc) {
  const last = sc.st.pend[0] || sc.st.right[0];
  const l = last && sc.loops.find((q) => q.id === last.id && q.op > 0.4);
  if (l) return [l.foot.x - (l.yo ? 4 : 5), l.foot.y - (l.yo ? 4 : 0)];
  return beforeLast(sc);
}

/** Where the yarn comes from: the last stitch on the needle, leaving out any in `skip`. */
function beforeLast(sc, skip = sc.skip) {
  const list = [...sc.st.pend, ...sc.st.right].filter((l) => !skip?.includes(l.id));
  const l = list.length && sc.loops.find((q) => q.id === list[0].id);
  if (l) return [l.foot.x - 5, l.foot.y];
  const first = Object.entries(sc.st.cols).sort(([, a], [, b]) => a.idx - b.idx)[0];
  return first ? [sc.tops[first[0]].x + 10, sc.tops[first[0]].y + 3] : [MID, NEEDLE_Y + DROP];
}

/**
 * Where the hand guiding the yarn is, during a wrap (t = 0..1). To knit, it takes the
 * yarn behind the needle, round the tip and back over the front. To purl, it goes over
 * the top from the front and comes back underneath.
 */
function wrapGuide(sc, t) {
  const a = beforeLast(sc);
  const [x, y] = xy(along(sc.R, WRAP));
  const keys = sc.st.tgt?.how === 'purl'
    ? [[0, a], [0.14, [a[0] + 2, a[1] + 26]], [0.34, [x - 22, y + 38]], [0.5, [x - 38, y - 26]], [0.64, [x - 24, y + 12]], [1, [x + 34, y + 62]]]
    : [[0, a], [0.16, [a[0] - 2, a[1] - 52]], [0.34, [x + 2, y - 50]], [0.5, [x - 40, y - 15]], [0.68, [x - 6, y - 44]], [1, [x + 48, y - 40]]];
  return track(t, keys);
}

/**
 * Yarn going round the right needle, from the last stitch to the guide q.
 * kc (0..1): how far it has closed on the needle, from a straight strand.
 * m (0..1): how far that loop has become the stitch `to`, drawn through or let down.
 */
function wind(sc, q, kc, { m = 0, to = null, s = WRAP, purl = sc.st.tgt?.how === 'purl' } = {}) {
  const a = beforeLast(sc);
  const { R } = sc;
  const low = beside(R, s, 6.5);
  const top = beside(R, s + (purl ? 0 : 3), -6.8);
  const front = [a, mix(a, low, 0.55), low, beside(R, s + 1.5, 0), top];
  const back = purl
    ? [top, beside(R, s - 5, -1), beside(R, s - 4, 7), mix(beside(R, s - 4, 7), q, 0.5), q]
    : [top, mix(top, q, 0.25), mix(top, q, 0.5), mix(top, q, 0.75), q];
  const flat = (i) => mix(a, q, i / 8);
  const shape = { front: front.map((p, i) => mix(flat(i), p, kc)), back: back.map((p, i) => mix(flat(i + 4), p, kc)) };
  if (to) {
    const end = legs(to);
    shape.front = shape.front.map((p, i) => mix(p, end.front[i], m));
    shape.back = shape.back.map((p, i) => mix(p, end.back[i], m));
  }
  return { ...shape, from: a, id: to?.id, s, behind: kc <= 0 && !purl, before: kc <= 0 && purl };
}

// ---------- clips ----------

const targets = (st) => st.left.slice(0, st.tgt.n);

/** Blend everything from the layout before a movement to the one after. */
function blend(stitch, pre, post, k, o = {}) {
  const a = layout(pre);
  const b = layout(post);
  const L = o.L || mixPose(a.L, b.L, k);
  const R = o.R || mixPose(a.R, b.R, k);
  const H = o.H || (pre.held.length && post.held.length ? mixPose(a.H, b.H, k) : post.held.length ? b.H : a.H);
  const at = {};
  const pos = { ...o.pos };
  for (const id of Object.keys(b.at)) {
    const p = a.at[id];
    const q = b.at[id];
    if (!p) at[id] = q;
    else if (p.on === q.on) at[id] = { on: q.on, s: lerp(p.s, q.s, k) };
    else {
      at[id] = k < 0.5 ? p : q;
      const n = { L, R, H };
      const m = mixPt(along(n[p.on], p.s), along(n[q.on], q.s), k);
      pos[id] ||= { x: m.x, y: m.y - 5 * Math.sin(Math.PI * k) };
    }
  }
  return build(stitch, post, { pan: lerp(pre.pan, post.pan, k), ...o, L, R, H, at: { ...at, ...o.at }, pos });
}

function clipInsert(stitch, pre, post, t) {
  const tgt = post.tgt;
  const from = layout(pre);
  const ready = inPose(tgt, 0);
  if (tgt.how === 'tbl') ready.y += 2;
  // draws back a touch, dips to the stitch and slides through, all in one go
  const R = track(t, [
    [0, from.R],
    [0.16, { x: from.R.x + 5, y: from.R.y + 1, a: from.R.a + 3 }],
    [0.54, ready],
    [1, inPose(tgt, REACH)],
  ]);
  const d = clamp(past(R, gap(tgt)), 0, REACH);
  const k = t > 0.3 ? d / REACH : 0;
  return blend(stitch, pre, post, k, {
    L: mixPose(from.L, WORK_L, seg(t, 0.05, 0.75)),
    R,
    split: tgt.how === 'knit' ? d * (t > 0.3 ? 1 : 0) : 0,
    order: tgt.how,
    spread: seg(t, 0.5, 0.95),
  });
}

function clipWrap(stitch, pre, post, t) {
  // the needle leans into the yarn as it comes round
  const lean = Math.sin(Math.PI * seg(t, 0.3, 1));
  const { R } = layout(post);
  return build(stitch, post, {
    R: { x: R.x - lean, y: R.y + 1.5 * lean, a: R.a - 2 * lean },
    wind: (sc) => wind(sc, wrapGuide(sc, t), seg(t, 0.47, 0.72)),
    slack: 0.05 + 0.07 * Math.sin(Math.PI * t),
  });
}

function clipPull(stitch, pre, post, t) {
  const tgt = pre.tgt;
  const purl = tgt.how === 'purl';
  const from = layout(pre);
  const to = layout(post);
  const fresh = post.pend[0];
  const R = track(t, [[0, from.R], [0.56, inPose(tgt, 5)], [1, to.R]]);
  const d = t < 0.56 ? clamp(past(R, gap(tgt)), 0, REACH) : 0;
  const a = clamp((REACH - d) / (REACH - 5));
  const at = { [fresh.id]: { on: 'R', s: lerp(WRAP, FIRST, seg(t, 0.3, 1)) } };
  [...pre.pend, ...pre.right].forEach((l) => { at[l.id] = { on: 'R', s: lerp(from.at[l.id].s, to.at[l.id].s, a) }; });
  const m = seg(t, 0, 0.62);
  const guide = wrapGuide(build(stitch, pre), 1);
  return build(stitch, post, {
    R, at,
    split: tgt.how === 'knit' ? d : 0,
    order: purl ? (a < 0.8 ? 'purl' : 'tbl') : tgt.how === 'tbl' && a < 0.85 ? 'tbl' : 'knit',
    wind: (sc) => (m < 1 ? wind(sc, guide, 1, { m, to: sc.loops.find((l) => l.id === fresh.id), s: at[fresh.id].s, purl }) : null),
    skip: [fresh.id],
    link: m,
    spread: 1 - seg(t, 0.4, 1),
  });
}

function clipOff(stitch, pre, post, t) {
  const old = targets(pre);
  const a = seg(t, 0, 0.5);
  const k = seg(t, 0.22, 1);
  const from = layout(pre);
  const L = track(t, [[0, from.L], [0.3, { ...from.L, x: from.L.x - 7, y: from.L.y + 1 }], [1, REST_L]]);
  const R = track(t, [[0, from.R], [0.4, { x: from.R.x + 9, y: from.R.y - 5, a: from.R.a - 3 }], [1, REST_R]]);
  const at = {};
  const weight = {};
  const foot = {};
  old.forEach((l, i) => {
    at[l.id] = { on: 'L', s: lerp(FIRST + G * i, -5 - 3 * (old.length - 1 - i), a) };
    weight[l.id] = 1 - k;
  });
  const g = gap(pre.tgt);
  const oldPos = old.map((l) => along(L, at[l.id].s));
  pre.pend.forEach((l) => {
    weight[l.id] = Math.max(0.001, k);
    if (k < 1) foot[l.id] = { x: lerp(g.x, mean(oldPos.map((p) => p.x)), a), y: lerp(g.y, g.y + 6, a) };
  });
  const sc = blend(stitch, pre, post, k, { L, R, extra: old, at, weight, grow: { cols: old.flatMap((l) => l.roots), k }, count: t > 0.5 ? undefined : pre.left.length + pre.right.length + pre.held.length, order: pre.tgt.how === 'purl' && a < 0.75 ? 'tbl' : 'knit', split: 0 });
  sc.fresh = pre.pend.map((l) => l.id);
  sc.link = 1 - k;
  const drop = seg(t, 0.4, 0.86);
  sc.loops.forEach((l) => {
    // the new stitch's feet move from the old loop to the top of the fabric
    if (foot[l.id]) l.foot = mixPt(foot[l.id], l.foot, k);
    // let go, the old loop drops and closes round the foot of the new one
    if (old.some((o) => o.id === l.id)) {
      Object.assign(l, mixPt(l, { x: l.foot.x, y: l.foot.y + 5 }, drop));
      l.op = 1 - seg(t, 0.66, 0.9);
      l.scale = lerp(1, 0.8, drop);
    }
  });
  return sc;
}

function clipMove(stitch, pre, post, t) {
  return blend(stitch, pre, post, ease(t));
}

/** Purlwise and knitwise slips: the stitch rides over on the right needle. */
function clipSlip(stitch, pre, post, t) {
  const k = ease(t);
  return blend(stitch, pre, post, k, { order: pre.tgt?.how === 'knit' && k < 0.5 ? 'knit' : 'purl', split: 0 });
}

function clipHold(stitch, pre, post, t) {
  return blend(stitch, pre, post, ease(t), { showHeld: true });
}

function clipYarn(stitch, pre, post, t) {
  const from = pre.yarn === 'front' ? 1 : 0;
  const to = post.yarn === 'front' ? 1 : 0;
  const k = lerp(from, to, from === to ? 0 : ease(t));
  return build(stitch, post, { ball: swing(k), side: k > SWUNG ? 1 : 0, slack: 0.1 });
}

function clipYo(stitch, pre, post, t) {
  const fresh = post.right[0];
  const from = pre.yarn === 'front' ? 1 : 0;
  const ball = swing(from * (1 - seg(t, 0, 0.7)));
  const kc = seg(t, 0.36, 0.62);
  const m = seg(t, 0.55, 1);
  const { R } = layout(post);
  const lean = Math.sin(Math.PI * t);
  return blend(stitch, pre, post, seg(t, 0, 0.45), {
    R: { x: R.x, y: R.y + 2 * lean, a: R.a - 2 * lean },
    skip: m < 1 ? [fresh.id] : null,
    ball, side: kc <= 0 ? from : 0, slack: 0.08,
    op: { [fresh.id]: m < 1 ? 0 : 1 },
    count: t > 0.75 ? undefined : post.right.length + post.left.length - 1,
    wind: (sc) => {
      if (m >= 1) return null;
      const a = beforeLast(sc);
      const w = wind(sc, mix(a, ball, 0.36), kc, { m, to: { ...sc.loops.find((l) => l.id === fresh.id) }, s: FIRST, purl: false });
      return { ...w, behind: false, before: kc <= 0 };
    },
  });
}

function clipLift(stitch, pre, post, t) {
  const bar = post.left[0];
  const k = seg(t, 0.35, 1);
  const L = track(t, [[0, REST_L], [0.36, { x: REST_L.x + 13, y: REST_L.y + 23, a: REST_L.a + 5 }], [1, REST_L]]);
  const to = along(REST_L, FIRST);
  const from = { x: MID + 2, y: NEEDLE_Y + DROP + 14 };
  return blend(stitch, pre, post, k, {
    L,
    pos: { [bar.id]: mixPt(from, { x: along(L, FIRST).x, y: lerp(from.y, to.y, k) }, k) },
    order: 'left',
  });
}

function clipPass(stitch, pre, post, t) {
  const [front, old] = pre.right;
  const a = seg(t, 0, 0.3); // the left needle reaches the second stitch
  const b = seg(t, 0.3, 0.75); // and lifts it over the first
  const c = seg(t, 0.75, 1); // needles settle
  const s1 = along(REST_R, FIRST + G);
  const s0 = along(REST_R, FIRST);
  const reachPose = { x: s1.x + 7, y: s1.y + 5, a: 170 };
  const overPose = { x: s0.x - 18, y: s0.y - 20, a: 172 };
  const L = track(t, [[0, REST_L], [0.3, reachPose], [0.46, { x: s1.x - 6, y: s1.y - 19, a: 169 }], [0.72, overPose], [1, REST_L]]);
  const lifted = c > 0 ? mixPt(along(L, 6), { x: s0.x, y: s0.y + 16 }, seg(c, 0, 0.7)) : b > 0 ? mixPt(s1, along(L, 6), seg(b, 0, 0.35)) : s1;
  const before = pre.right.length + pre.left.length;
  const after = before - 1;
  // left stitches stay put near the tip while it works
  const sc = blend(stitch, pre, post, c, {
    L, order: 'left', extra: [{ ...old }],
    pos: { [old.id]: lifted },
    weight: { [old.id]: 1 - c },
    op: { [old.id]: 1 - seg(c, 0.55, 1) },
    count: c > 0.4 ? after : before,
  });
  if (c < 0.9) Object.assign(sc, { hideBound: old.roots });
  return sc;
}

function clipTurn(stitch, pre, post, t) {
  const k = ease(t);
  // the yarn stays with the ball, so it ends up on the other side of the work
  const side = post.yarn === 'front' ? k : 1 - k;
  const ball = track(side, [[0, BALL.back], [0.5, [396, 120]], [0.75, [372, 262]], [1, BALL.front]]);
  const sc = build(stitch, k < 0.5 ? pre : post, { ball, slack: 0.09 });
  // needles and all, seen edge-on half way; never exactly 1, so it's drawn as one piece all through
  sc.flip = clamp(Math.abs(Math.cos(Math.PI * k)), 0.02, 0.999);
  return sc;
}

function clipCast(stitch, pre, post, t, m) {
  const k = ease(t);
  if (m.a === 'co-knot') {
    const id = post.right[0].id;
    return build(stitch, post, { op: { [id]: clamp(t * 3) }, scale: { [id]: 0.4 + 0.6 * k }, co: { hand: seg(t, 0.4, 1) }, count: 1 });
  }
  if (m.a === 'co-tight') {
    const fresh = post.right[0];
    const R = mixCo(CO.through, CO.rest, k);
    const from = along(R, 8);
    const sc = blend(stitch, pre, post, k, {
      R, co: { hand: 1, open: seg(t, 0.6, 1), closed: seg(t, 0, 0.5) },
      pos: { [fresh.id]: mixPt(from, along(R, FIRST), k) },
      op: { [fresh.id]: seg(t, 0, 0.35) },
      weight: { [fresh.id]: 1 },
      count: t > 0.5 ? undefined : pre.right.length,
    });
    return sc;
  }
  const way = {
    'co-thumb': [CO.rest, CO.below, CO.thumb],
    'co-finger': [CO.thumb, CO.over, CO.finger],
    'co-through': [CO.finger, CO.back, CO.through],
  }[m.a];
  const R = track(t, [[0, way[0]], [0.5, way[1]], [1, way[2]]]);
  const at = {};
  post.right.forEach((l, j) => { at[l.id] = { on: 'R', s: FIRST + R.off + G * j }; });
  return build(stitch, post, { R, at, co: { hand: 1, caught: m.a === 'co-through' ? 1 : m.a === 'co-finger' ? seg(t, 0.62, 0.92) : 0 } });
}

const DUR = {
  insert: 1450, wrap: 1500, pull: 1450, off: 1300, slip: 1200, unslip: 1500, yarn: 1300, yo: 1900,
  lift: 1700, pass: 2400, hold: 1600, unhold: 1400, turn: 1700,
  'co-knot': 1300, 'co-thumb': 1500, 'co-finger': 1700, 'co-through': 1500, 'co-tight': 1500,
};

function clip(stitch, pre, m) {
  const post = advance(pre, m);
  const idle = m.a === 'yarn' && pre.yarn === post.yarn;
  const play = {
    insert: clipInsert, wrap: clipWrap, pull: clipPull, off: clipOff, slip: clipSlip,
    unslip: clipMove, yarn: clipYarn, yo: clipYo, lift: clipLift, pass: clipPass,
    hold: clipHold, unhold: clipHold, turn: clipTurn,
  }[m.a] || clipCast;
  return { post, dur: idle ? 1 : DUR[m.a], scene: (t) => play(stitch, pre, post, clamp(t), m) };
}

/** Frames for a stitch: one per step plus a final "done" frame, each with dur (ms) and scene(t). */
export function prepare(stitch) {
  let state = initialState(stitch);
  const play = (m) => {
    const c = clip(stitch, state, m);
    state = c.post;
    return c;
  };
  const frames = stitch.steps.map((step, index) => {
    const clips = movements(step).map(play);
    if (clips.length === 1) return { step, index, dur: clips[0].dur, scene: clips[0].scene };
    const times = step.times || 1;
    return {
      step, index,
      ...sequence(clips, clips.length / times, times, { word: step.word || 'Stitch', counter: times > 1, minSpeed: times > 1 ? 1.5 : 1.15 }),
    };
  });
  const last = state;
  const settled = last.co ? { co: { hand: 1 } } : {};
  frames.push({
    step: { a: 'done' }, index: stitch.steps.length, dur: 1500,
    scene: (t) => build(stitch, last, { ...settled, fx: last.co ? '' : chartCard(stitch, ease(clamp((t - 0.1) / 0.9))) }),
  });
  return frames;
}

// ---------- drawing ----------

/** A needle, from s0 to s1 along it. A cable needle is short, with a point at each end. */
function needleShape(p, { s0 = 0, s1 = NEEDLE, cable = false } = {}) {
  const w = (s) => {
    const tip = Math.min(s, cable ? s1 - s : Infinity);
    return tip < 20 ? lerp(1.3, 4.6, Math.sin((tip / 20) * (Math.PI / 2))) : 4.6;
  };
  const stops = [s0, 3, 7, 12, 20, ...(cable ? [s1 - 20, s1 - 12, s1 - 7, s1 - 3] : []), s1].filter((s, i) => i === 0 || (s > s0 && s <= s1));
  const outline = [...stops.map((s) => `${r(s)},${r(-w(s))}`), ...[...stops].reverse().map((s) => `${r(s)},${r(w(s))}`)];
  const knob = !cable && s1 === NEEDLE ? `<ellipse class="needle-knob" cx="${NEEDLE + 2}" cy="0" rx="5" ry="9"/><ellipse class="needle-shine" cx="${NEEDLE + 1}" cy="-3.5" rx="1.2" ry="2.6"/>` : '';
  // grain, fixed to the wood
  let grain = '';
  for (let s = 26; s < s1 - 14; s += 23) {
    if (s < s0) continue;
    const n = (s * 7) % 5;
    grain += `M${s},${r(1.2 - n * 0.5)}h${8 + n * 2}M${s + 11},${r(2.6 - n * 0.2)}h${5 + n}`;
  }
  const from = Math.max(s0, 12);
  return `<g transform="translate(${r(p.x)} ${r(p.y)}) rotate(${r(p.a)})">${s0 === 0 ? '<circle class="needle" cx="0.8" r="1.5"/>' : ''}
    <polygon class="needle" points="${outline.join(' ')}"/>${from < s1 ? `<path class="needle-shade" d="M${from},2.9H${s1 - (cable ? 12 : 0)}"/><path class="needle-grain" d="${grain}"/><path class="needle-shine" d="M${from},-2.2H${s1 - (cable ? 12 : 1)}"/>` : ''}${knob}</g>`;
}

/** What a needle's shadow falls on is the fabric just below it. */
const needleShadow = (p) => `<path class="needle-shadow" transform="translate(${r(p.x)} ${r(p.y + 8)}) rotate(${r(p.a)})" d="M6,0H${NEEDLE}"/>`;

/**
 * The two legs of a stitch, each a list of 5 points: the back one goes behind the
 * needle, up to the top, and the front one comes over it. In both the first point is
 * where the yarn comes in and the last where it leaves.
 */
function legs(l) {
  const f = l.foot;
  const m = l.twist ? -1 : 1; // a stitch turned round has its left leg in front
  const k = l.scale;
  const { x, y } = l;
  const e = l.spread || 0; // opened up by the other needle going through
  const top = [x, y - 7.2 * k];
  if (l.feet?.left && l.feet.right) {
    const { left, right } = l.feet;
    const up = clamp(((left.y + right.y) / 2 - y) / 24); // it lies flat until it's lifted
    const leg = (q, s) => [[q.x, q.y], [lerp(q.x, x, 0.45), lerp(q.y, y, 0.3)], [x + 7 * s, lerp(q.y, y, 0.72)], [x + 6 * s, y - 2 * up], [x, y - 7.2 * up]];
    return { front: leg(m > 0 ? right : left, m), back: leg(m > 0 ? left : right, -m).reverse() };
  }
  const leg = (s, w) => [
    [f.x + 5 * s * k, f.y],
    [lerp(f.x, x, 0.3) + (w + 1 + 2 * e) * s * k, lerp(f.y, y, 0.33)],
    [lerp(f.x, x, 0.75) + (w + 1 + 3 * e) * s * k, lerp(f.y, y, 0.7)],
    [x + (w - 1 + e) * s * k, y - 1.5 * k],
    top,
  ];
  return { front: leg(m, 7.5), back: leg(-m, 7).reverse() };
}

/** A stitch on a needle, as the part behind it and the part in front. */
function loopMarkup(l) {
  const { front, back } = legs(l);
  const cls = `${l.kind === 'new' ? 'new' : 'wool'}${l.target ? ' target' : ''}`;
  const draw = (pts) => strand(smooth(pts, 0, 4).pts, cls, { op: l.op, from: 2 });
  const bump = l.purl && l.op > 0.5
    ? strand(smooth([[l.foot.x - 9, l.foot.y + 3], [l.foot.x, l.foot.y - 2], [l.foot.x + 9, l.foot.y + 3]]).pts, cls) : '';
  return { front: draw(front) + bump, back: draw(back) };
}

/** One knitted stitch in the fabric, h tall, as path data. */
function rowShape(tex, x, y, h) {
  switch (tex) {
    case 'p': return `M${r(x - 10)},${r(y + h * 0.78)}C${r(x - 7)},${r(y - h * 0.02)} ${r(x + 7)},${r(y - h * 0.02)} ${r(x + 10)},${r(y + h * 0.78)}`;
    case 'co': return `M${r(x - 9)},${r(y + 3)}Q${r(x)},${r(y + 10)} ${r(x + 9)},${r(y + 3)}`;
    case 'x': return `M${r(x - 7)},${r(y)}C${r(x - 6)},${r(y + h * 0.6)} ${r(x + 4)},${r(y + h * 0.6)} ${r(x + 3)},${r(y + h * 1.1)}`
      + `M${r(x + 7)},${r(y)}C${r(x + 6)},${r(y + h * 0.6)} ${r(x - 4)},${r(y + h * 0.6)} ${r(x - 3)},${r(y + h * 1.1)}`;
    default: return `M${r(x - 7.2)},${r(y - h * 0.08)}C${r(x - 7.4)},${r(y + h * 0.42)} ${r(x - 4.4)},${r(y + h * 0.78)} ${r(x - 1.9)},${r(y + h * 1.06)}`
      + `M${r(x + 7.2)},${r(y - h * 0.08)}C${r(x + 7.4)},${r(y + h * 0.42)} ${r(x + 4.4)},${r(y + h * 0.78)} ${r(x + 1.9)},${r(y + h * 1.06)}`;
  }
}
const stitchPath = (d, fresh, op = 1) => (d ? `<g class="kst${fresh ? ' fresh' : ''}"${op < 1 ? ` opacity="${r(op)}"` : ''}><path class="kst-edge" d="${d}"/><path class="kst-body" d="${d}"/><path class="kst-lit" transform="translate(-0.9 -0.9)" d="${d}"/></g>` : '');

function fabric(sc) {
  const cols = Object.entries(sc.st.cols).sort(([, a], [, b]) => a.z - b.z || b.idx - a.idx);
  const level = NEEDLE_Y + (sc.stitch.setup.drop || DROP) + 3; // where the tops are when the needles are level
  let html = '';
  // columns that don't cross are drawn a row at a time
  const layers = new Map();
  for (const [id, col] of cols) {
    const key = col.cross ? `x${id}` : `z${col.z}`;
    if (!layers.has(key)) layers.set(key, []);
    layers.get(key).push([id, col]);
  }
  for (const [, list] of layers) {
    let body = '';
    let bounds = '';
    const rows = [];
    for (const [id, col] of list) {
      const top = sc.tops[id];
      const x = colX(col, sc.pan);
      const drift = col.cross ? [1, 0.86, 0.5, 0.14, 0] : [1, 0.68, 0.42, 0.22, 0.09, 0];
      const at = (j) => lerp(x, top.x, drift[Math.min(j, drift.length - 1)]);
      const off = top.y - level;
      let y = top.y;
      const pts = [];
      const down = col.rows.length > 1 || col.rows[0].tex !== 'co';
      col.rows.forEach((row, i) => {
        // a tilted needle pulls the rows near it along; further down the fabric hangs level
        const h = (i === 0 && sc.grow.cols.includes(Number(id)) ? ROW * sc.grow.k : ROW) - (off > 0 ? Math.min(5, off * 0.09) : Math.max(-3, off * 0.09));
        pts.push([at(i), y]);
        rows[i] ||= { old: '', fresh: '' };
        if (h > 2) rows[i][row.fresh ? 'fresh' : 'old'] += rowShape(row.tex, (at(i) + at(i + 1)) / 2, y, h);
        y += Math.max(0, h);
        if (i === col.rows.length - 1) pts.push([at(i + 1), y + 3]);
      });
      const half = G / 2 + 0.6;
      if (down) body += `<path class="kfabric${col.cross && col.z === (sc.st.heldAt === 'front' ? 1 : 0) ? ' over' : ''}" d="M${[...pts.map(([px, py]) => `${r(px - half)},${r(py)}`), ...pts.reverse().map(([px, py]) => `${r(px + half)},${r(py)}`)].join('L')}Z"/>`;
      if (col.bound && !sc.hideBound?.includes(Number(id))) {
        bounds += strand(smooth([[top.x + 11, top.y - 6], [top.x + 1, top.y - 9], [top.x - 8, top.y - 4], [top.x + 1, top.y], [top.x + 11, top.y]]).pts, 'new', { w: 4.4 });
      }
    }
    html += body + rows.reverse().map((row) => stitchPath(row.old) + stitchPath(row.fresh, true)).join('') + bounds;
  }
  return html;
}

/**
 * The yarn to the ball, and the part of it round the needle: what goes behind the
 * work, what in front, and the `loop` on the needle ({ front, back }) if there is one.
 */
function yarnParts(sc, cache, dt) {
  const w = sc.wind;
  const lead = w ? [...w.front, ...w.back.slice(1)] : [yarnStart(sc)];
  cache.rope ||= new Rope();
  const rope = cache.rope.update(lead.at(-1), sc.ball, dt, { slack: sc.slack, weight: 900 });
  const { pts: raw, at } = smooth([...lead, ...rope.slice(1)], 0, 4);
  const pts = w ? soften(raw, at[lead.length - 1], 10) : raw;
  let back = '';
  let front = '';
  let loop = null;
  let from = 0;
  if (w && !w.behind && !w.before) {
    const [i, j] = [at[4], at[8]];
    loop = {
      front: strand(pts.slice(0, i + 1), 'new'),
      back: strand(pts.slice(i, j + 1), 'new', { from: pathLength(pts.slice(0, i + 1)) }),
    };
    from = j;
  }
  const tail = strand(pts.slice(from), 'new', { shadow: sc.side === 1 });
  if (sc.side && !w?.behind) front += tail;
  else back += tail;
  // the short strand across from the stitch before
  if (sc.link > 0.01) {
    const to = (sc.st.pend.length ? sc.st.pend.at(-1).id : sc.fresh?.at(-1));
    const l = sc.loops.find((q) => q.id === to);
    const a = beforeLast(sc, [...(sc.fresh || []), ...sc.st.pend.map((q) => q.id)]);
    if (l) back += strand(smooth([w?.from || a, w && !w.behind ? w.front[0] : [l.foot.x + 5, l.foot.y]]).pts, 'new', { op: Math.min(1, sc.link * 2), w: 4.4 });
  }
  return { back, front, loop };
}

/** Hands and strands of the long-tail cast on. */
function castOn(sc, cache, dt) {
  const c = sc.co;
  const opening = c.open != null;
  const last = sc.st.right[opening ? 1 : 0];
  const l = last && sc.loops.find((q) => q.id === last.id);
  const f = l ? l.foot : { x: 190, y: 132 };
  const g = opening ? sc.loops.find((q) => q.id === sc.st.right[0].id).foot : f;
  const op = c.hand;
  const finger = (x, y, deg, label) => `<g transform="translate(${x} ${y}) rotate(${deg})"><path class="khand" d="M-130,-17C-90,-15 -60,-17 -30,-15C-6,-15 14,-15 15,0C15,14 -4,16 -30,15C-60,17 -90,18 -130,20Z"/><path class="knail" d="M-3,-10C7,-10 12,-6 12,0C12,3 9,4 5,3C0,2 -5,2 -6,-2C-7,-6 -6,-10 -3,-10Z"/><path class="kcrease" d="M-34,-9q-3,7 0,15M-38,-7q-2,5 0,11"/><text class="klabel" x="-60" y="4" text-anchor="middle">${label}</text></g>`;
  const hand = `<g opacity="${r(op)}">${finger(THUMB.x - 6, THUMB.y + 1, -37, 'thumb')}${finger(FINGER.x - 6, FINGER.y - 1, 29, 'finger')}</g>`;
  const tip = along(sc.R, 5);
  // the finger strand, pulled along by the needle once it is caught
  const over = [[FINGER.x + 11, FINGER.y - 5], [FINGER.x - 4, FINGER.y - 17], [FINGER.x - 26, FINGER.y - 6]];
  const free = [lerp(f.x - 4, FINGER.x + 11, 0.5) + 2, lerp(f.y, FINGER.y - 5, 0.5) + 3];
  const held = opening ? 1 - c.closed : c.caught || 0;
  const via = mix(free, [tip.x - 1, tip.y - 4], held);
  const start = opening ? mix([f.x - 4, f.y], [g.x - 4, g.y], c.closed) : [f.x - 4, f.y];
  const fingerStrand = strand(smooth([start, mix(start, via, 0.5), via, mix(via, over[0], 0.5), ...over]).pts, 'new', { op });
  // the thumb's loop: one strand from the stitch, round the thumb, and the tail.
  // It passes behind the needle on the way there, and in front on the way back.
  const k = opening ? 0 : clamp(((sc.R.loop ?? -30) + 6) / 20);
  const cross = along(sc.R, Math.max(4, sc.R.loop || 0));
  const bend = mix([128, 200], [cross.x + 3, cross.y + 3], k);
  // let go by the thumb, it draws up small round the new stitch; then the thumb takes the tail again
  const u = opening ? Math.max(1 - c.closed, c.open) : 1;
  const home = [g.x - 1, g.y + 4];
  const pull = (p) => mix(home, p, u);
  const root = opening && c.closed >= 1 ? [g.x - 2, g.y + 2] : [f.x - 2, f.y + 2];
  const near = [root, pull([(f.x + THUMB.x) / 2 + 8, Math.min(f.y, THUMB.y) - 8]), pull([THUMB.x + 10, THUMB.y - 15])];
  const round = [pull([THUMB.x - 8, THUMB.y - 14]), pull([THUMB.x - 13, THUMB.y + 1]), pull([THUMB.x - 4, THUMB.y + 16])];
  const far = [pull([lerp(104, (THUMB.x + bend[0]) / 2, k), lerp(190, Math.max(THUMB.y + 14, bend[1] + 6), k)]), pull(bend)];
  cache.rope ||= new Rope(9);
  const end = mix([158, 262], [Math.max(158, cross.x - 6), 262], k);
  const tail = cache.rope.update(far[1], end, dt, { slack: 0.05, weight: 500 });
  const line = smooth([...near, ...round, ...far, ...tail.slice(1)]);
  const at = line.at[near.length - 1];
  const tailOp = opening ? 1 : c.hand;
  return {
    back: hand + fingerStrand + strand(line.pts.slice(0, at + 1), 'tail', { op: tailOp }),
    front: strand(line.pts.slice(at), 'tail', { op: tailOp }),
  };
}

/** Draw a scene into the player's SVG layers. dt is the time since the last one, in seconds, if it's playing. */
export function draw(svg, sc, cache, dt) {
  const yarn = sc.co ? castOn(sc, cache, dt) : yarnParts(sc, cache, dt);
  const loops = [...sc.loops].sort((a, b) => a.z - b.z);
  const working = sc.st.tgt ? targets(sc.st).map((l) => l.id) : [];
  const split = sc.order === 'knit' ? sc.split : 0;
  // while yarn is still winding on, it stands in for the stitch it will be
  const pick = (on) => loops.filter((l) => l.on === on && l.id !== sc.wind?.id).map((l) => {
    const target = working.includes(l.id);
    return loopMarkup({ ...l, target, spread: target ? sc.spread : 0 });
  });
  const back = (list) => list.map((m) => m.back).join('');
  const front = (list) => list.map((m) => m.front).join('');
  const Ls = pick('L');
  const Rs = pick('R');
  const Hs = pick('H');
  // and it's out at the tip, on the far side of the left needle, until it's drawn through
  let tip = { front: '', back: '' };
  if (yarn.loop) {
    if (split > sc.wind.s) tip = yarn.loop;
    else Rs.unshift(yarn.loop);
  }
  const held = sc.showHeld ? back(Hs) + needleShape(sc.H, { s1: 68, cable: true }) + front(Hs) : '';
  const heldBack = sc.st.heldAt === 'back';
  const left = sc.co ? '' : needleShape(sc.L);

  let mid;
  if (sc.order === 'knit') {
    // the right needle's tip is behind everything, its shaft in front
    mid = (split ? tip.back + needleShape(sc.R, { s1: split }) + tip.front : '') + back(Ls) + left + front(Ls)
      + back(Rs) + needleShape(sc.R, { s0: split }) + front(Rs);
  } else if (sc.order === 'tbl') {
    mid = back(Ls) + back(Rs) + needleShape(sc.R) + front(Rs) + left + front(Ls);
  } else if (sc.order === 'left') {
    mid = back(Rs) + back(Ls) + needleShape(sc.R) + front(Rs) + left + front(Ls);
  } else {
    mid = back(Ls) + left + back(Rs) + needleShape(sc.R) + front(Ls) + front(Rs);
  }
  if (sc.flip !== 1) {
    const turn = (html) => `<g transform="translate(${MID} 0) scale(${sc.flip.toFixed(3)} 1) translate(${-MID} 0)">${html}</g>`;
    const all = back(Ls) + back(Rs) + left + needleShape(sc.R) + front(Ls) + front(Rs);
    setLayer(svg, cache, 'found', yarn.back + turn(fabric(sc)));
    setLayer(svg, cache, 'back', '');
    setLayer(svg, cache, 'hook', turn(all));
    setLayer(svg, cache, 'over', yarn.front);
    drawOverlay(svg, sc, cache);
    return;
  }

  // M1: the bar, twisted shut under the new stitch
  const twists = loops.filter((l) => l.made && l.on === 'R' && !sc.st.pend.some((q) => q.id === l.id)).map((l) => stitchPath(rowShape('x', l.foot.x, l.foot.y, 13), true)).join('');
  const holes = loops.filter((l) => l.yo && l.op > 0.5)
    .map((l) => `<ellipse class="khole" cx="${r(l.foot.x)}" cy="${r(l.foot.y + 7)}" rx="6" ry="7"/>`).join('');
  const shade = `<g class="needle-shadows">${sc.co ? '' : needleShadow(sc.L) + needleShadow(sc.R)}</g>`;

  setLayer(svg, cache, 'found', yarn.back + (heldBack ? held : '') + fabric(sc) + twists + holes);
  setLayer(svg, cache, 'back', shade);
  setLayer(svg, cache, 'hook', mid);
  setLayer(svg, cache, 'over', (heldBack ? '' : held) + yarn.front);
  drawOverlay(svg, sc, cache);
}

export const badge = (sc) => `${sc.count} stitch${sc.count === 1 ? '' : 'es'} on needle${sc.co ? '' : 's'}`;
