// Knitting animations: two needles, the stitches on them and the fabric below.
//
// prepare() turns a stitch's steps (js/knitting.js) into clips, as js/motion.js
// does for crochet. The state between two movements is plain data: which stitches
// are on the left needle, the right needle and the cable needle, and the columns
// of fabric they stand on. layout() places a state in the picture, and a clip
// blends the layout before a movement into the one after it.
//
// A needle is a pose { x, y, a }: its tip, and the angle of the shaft from the tip
// toward the handle. A stitch sits at a distance `s` along the shaft.

import { chartCard, drawOverlay, setLayer } from './scene.js';
import { sequence } from './motion.js';
import { movements } from './knitting.js';

const G = 22; // spacing between stitches
const FIRST = 18; // first stitch's distance from the needle tip
const ROW = 14; // height of one row of fabric
const MID = 180; // where the two needles meet
const NEEDLE_Y = 88;
const DROP = 26; // from the needle down to the fabric
const REACH = 50; // how far the right needle goes through a stitch

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t) => { const k = clamp(t); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
const seg = (t, a, b) => ease(clamp((t - a) / (b - a)));
const lerp = (a, b, k) => a + (b - a) * k;
const mixPt = (p, q, k) => ({ x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k) });
const mixPose = (p, q, k) => ({ ...mixPt(p, q, k), a: lerp(p.a, q.a, k) });
const r = (n) => Math.round(n * 10) / 10;
const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length;

/** The point at distance s along a needle. */
const along = (p, s) => {
  const a = (p.a * Math.PI) / 180;
  return { x: p.x + Math.cos(a) * s, y: p.y + Math.sin(a) * s };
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
    st.cols[id] = { idx, z: 0, rows: Array.from({ length: idx < 0 ? 6 : 5 }, (_, i) => ({ tex: TEXTURE[ch](i) })) };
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
  below: { x: 142, y: 206, a: 24, off: 24, loop: -6 },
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
  const a = tgt.how === 'purl' ? 24 : 30;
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
  st.left.forEach((l, i) => { at[l.id] = { on: 'L', s: FIRST + G * i }; });
  [...st.pend, ...st.right].forEach((l, i) => { at[l.id] = { on: 'R', s: FIRST + off + G * i }; });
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
 *   wrap       { s, p } yarn going around the right needle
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

  return {
    stitch, st, L, R, H, loops, tops, pan,
    order: o.order || (st.tgt ? (st.tgt.out && st.tgt.how === 'purl' ? 'tbl' : st.tgt.out ? 'knit' : st.tgt.how) : 'purl'),
    split: o.split ?? (st.tgt?.how === 'knit' && !st.tgt.out ? REACH : 0),
    grow: o.grow || { cols: [], k: 1 },
    wrap: o.wrap === undefined ? (st.wrapped ? { s: 15, p: 1 } : null) : o.wrap,
    yarnK: o.yarnK ?? (st.yarn === 'front' ? 1 : 0),
    yarnOver: o.yarnOver,
    showHeld: !!st.held.length || !!o.showHeld,
    co: o.co,
    fx: o.fx || '',
    flip: o.flip ?? 1,
    count: o.count ?? st.left.length + st.right.length + st.held.length,
  };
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
      pos[id] ||= { x: m.x, y: m.y };
    }
  }
  return build(stitch, post, { pan: lerp(pre.pan, post.pan, k), ...o, L, R, H, at: { ...at, ...o.at }, pos });
}

function clipInsert(stitch, pre, post, t) {
  const tgt = post.tgt;
  const a = seg(t, 0, 0.45);
  const b = seg(t, 0.45, 1);
  // coming from an earlier loop (kfb), the needle first leaves the front of the stitch
  const start = layout(pre).R;
  const aim = inPose(tgt, 2);
  if (tgt.how === 'tbl') { aim.y += 2; }
  const R = b > 0 ? inPose(tgt, lerp(2, REACH, b)) : mixPose(start, aim, a);
  return blend(stitch, pre, post, b, {
    L: mixPose(layout(pre).L, WORK_L, a),
    R,
    split: tgt.how === 'knit' ? lerp(2, REACH, b) : 0,
    order: tgt.how,
  });
}

function clipWrap(stitch, pre, post, t) {
  return build(stitch, post, { wrap: { s: 15, p: ease(t) } });
}

function clipPull(stitch, pre, post, t) {
  const tgt = pre.tgt;
  const purl = tgt.how === 'purl';
  const a = seg(t, 0, 0.55);
  const b = seg(t, 0.55, 1);
  const from = layout(pre);
  const to = layout(post);
  const fresh = post.pend[0];
  const d = lerp(REACH, 4, a);
  const R = b > 0 ? mixPose(inPose(tgt, 4), to.R, b) : inPose(tgt, d);
  const at = { [fresh.id]: { on: 'R', s: lerp(15, FIRST, b) } };
  [...pre.pend, ...pre.right].forEach((l) => { at[l.id] = { on: 'R', s: lerp(from.at[l.id].s, to.at[l.id].s, a) }; });
  return build(stitch, post, {
    R, at,
    split: tgt.how === 'knit' ? (b > 0 ? 0 : d) : 0,
    order: purl ? (a < 0.75 ? 'purl' : 'tbl') : tgt.how === 'tbl' && a < 0.8 ? 'tbl' : 'knit',
  });
}

function clipOff(stitch, pre, post, t) {
  const old = targets(pre);
  const a = seg(t, 0, 0.5);
  const k = seg(t, 0.3, 1);
  const from = layout(pre);
  const L = mixPose(from.L, REST_L, k);
  const at = {};
  const op = {};
  const weight = {};
  const foot = {};
  old.forEach((l, i) => {
    at[l.id] = { on: 'L', s: lerp(FIRST + G * i, -7 - 3 * (old.length - 1 - i), a) };
    op[l.id] = 1 - seg(t, 0.45, 0.8);
    weight[l.id] = 1 - k;
  });
  const g = gap(pre.tgt);
  const oldPos = old.map((l) => along(L, at[l.id].s));
  pre.pend.forEach((l) => {
    weight[l.id] = Math.max(0.001, k);
    if (k < 1) foot[l.id] = { x: lerp(g.x, mean(oldPos.map((p) => p.x)), a), y: lerp(g.y, g.y + 8, a) };
  });
  const sc = blend(stitch, pre, post, k, { extra: old, at, op, weight, grow: { cols: old.flatMap((l) => l.roots), k }, count: t > 0.5 ? undefined : pre.left.length + pre.right.length + pre.held.length, order: pre.tgt.how === 'purl' && k < 0.4 ? 'tbl' : 'knit', split: 0 });
  // the new stitch's feet move from the old loop to the top of the fabric
  sc.loops.forEach((l) => { if (foot[l.id]) l.foot = mixPt(foot[l.id], l.foot, k); });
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
  const k = ease(t);
  const from = pre.yarn === 'front' ? 1 : 0;
  const to = post.yarn === 'front' ? 1 : 0;
  return build(stitch, post, { yarnK: lerp(from, to, k) });
}

function clipYo(stitch, pre, post, t) {
  const fresh = post.right[0];
  const k = seg(t, 0, 0.35);
  const p = seg(t, 0.25, 1);
  const sc = blend(stitch, pre, post, k, { op: { [fresh.id]: p >= 0.98 ? 1 : 0 }, yarnK: 1 - p, count: p > 0.9 ? undefined : post.right.length + post.left.length - 1 });
  if (p < 0.98) sc.wrap = { s: FIRST, p, over: true };
  return sc;
}

function clipLift(stitch, pre, post, t) {
  const bar = post.left[0];
  const k = seg(t, 0.35, 1);
  const reach = Math.sin(clamp(t / 0.7) * Math.PI);
  const L = { ...REST_L, x: REST_L.x + 12 * reach, y: REST_L.y + 22 * reach };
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
  let L = mixPose(REST_L, reachPose, a);
  if (b > 0) L = { ...mixPose(reachPose, overPose, b), y: lerp(reachPose.y, overPose.y, seg(b, 0, 0.6)) };
  if (c > 0) L = mixPose(overPose, REST_L, c);
  const lifted = b > 0 && c <= 0 ? along(L, 6) : c > 0 ? mixPt(along(overPose, 6), { x: s0.x, y: s0.y + 14 }, c) : s1;
  const before = pre.right.length + pre.left.length;
  const after = before - 1;
  // left stitches stay put near the tip while it works
  const sc = blend(stitch, pre, post, c, {
    L, order: 'left', extra: [{ ...old }],
    pos: { [old.id]: lifted },
    weight: { [old.id]: 1 - c },
    op: { [old.id]: 1 - seg(c, 0.3, 1) },
    count: c > 0.4 ? after : before,
  });
  if (c < 0.9) Object.assign(sc, { hideBound: old.roots });
  return sc;
}

function clipTurn(stitch, pre, post, t) {
  const k = ease(t);
  const sc = k < 0.5 ? build(stitch, pre) : build(stitch, post);
  // never exactly 1, so the needles are drawn apart from the knitting all the way
  sc.flip = clamp(Math.abs(1 - 2 * k), 0.02, 0.999);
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
  const i = t < 0.5 ? 0 : 1;
  const R = mixCo(way[i], way[i + 1], ease(t * 2 - i));
  const at = {};
  post.right.forEach((l, j) => { at[l.id] = { on: 'R', s: FIRST + R.off + G * j }; });
  return build(stitch, post, { R, at, co: { hand: 1, caught: m.a === 'co-through' || (m.a === 'co-finger' && t > 0.7) } });
}

const DUR = {
  insert: 1500, wrap: 1200, pull: 1500, off: 1300, slip: 1100, unslip: 1500, yarn: 900, yo: 1400,
  lift: 1600, pass: 2200, hold: 1500, unhold: 1300, turn: 1400,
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

function needleShape(p, s0 = 0, s1 = 330) {
  // a tapered tip, then a straight shaft
  const w = (s) => (s < 18 ? lerp(1.4, 4.6, s / 18) : 4.6);
  const stops = [s0, ...[6, 18].filter((s) => s > s0 && s < s1), s1];
  const top = stops.map((s) => `${r(s)},${r(-w(s))}`);
  const bottom = [...stops].reverse().map((s) => `${r(s)},${r(w(s))}`);
  const cap = s0 === 0 ? `<circle class="needle" cx="1" cy="0" r="1.6"/>` : '';
  return `<g transform="translate(${r(p.x)} ${r(p.y)}) rotate(${r(p.a)})">${cap}<polygon class="needle" points="${[...top, ...bottom].join(' ')}"/><line class="needle-shine" x1="${r(Math.max(s0, 14))}" y1="-1.6" x2="${r(Math.max(s1, 14))}" y2="-1.6"/></g>`;
}

/** The two legs of a stitch: the back one goes behind the needle, the front one over it. */
function legs(l) {
  const f = l.foot;
  const m = l.twist ? -1 : 1; // a stitch turned round has its left leg in front
  const { x, y } = l;
  const k = l.scale;
  const cls = `kloop ${l.kind}${l.target ? ' target' : ''}`;
  const op = l.op < 1 ? ` opacity="${r(l.op)}"` : '';
  const midY = lerp(f.y, y, 0.55);
  if (l.feet?.left && l.feet.right) {
    const { left, right } = l.feet;
    const leg = (q, s) => `M${r(q.x)},${r(q.y)} C${r(lerp(q.x, x, 0.5))},${r(lerp(q.y, y, 0.2))} ${r(x + 7 * s)},${r(lerp(q.y, y, 0.5))} ${r(x + 5 * s)},${r(y - 2)} Q${r(x + 4 * s)},${r(y - 7)} ${r(x)},${r(y - 7)}`;
    return {
      front: `<path class="${cls}"${op} d="${leg(m > 0 ? right : left, m)}"/>`,
      back: `<path class="${cls} behind"${op} d="${leg(m > 0 ? left : right, -m)}"/>`,
    };
  }
  return {
    front: `<path class="${cls}"${op} d="M${r(f.x + 5 * m * k)},${r(f.y)} C${r(f.x + 9 * m * k)},${r(midY)} ${r(x + 9 * m * k)},${r(y + 6)} ${r(x + 6 * m * k)},${r(y - 2)} Q${r(x + 4 * m * k)},${r(y - 8 * k)} ${r(x - 1 * m)},${r(y - 7 * k)}"/>`
      + (l.purl && l.op > 0.5 ? `<path class="${cls}" d="M${r(f.x - 9)},${r(f.y + 3)} Q${r(f.x)},${r(f.y - 7)} ${r(f.x + 9)},${r(f.y + 3)}"/>` : ''),
    back: `<path class="${cls} behind"${op} d="M${r(f.x - 5 * m * k)},${r(f.y)} C${r(f.x - 9 * m * k)},${r(midY)} ${r(x - 8 * m * k)},${r(y + 7)} ${r(x - 5 * m * k)},${r(y - 1)} Q${r(x - 4 * m * k)},${r(y - 7 * k)} ${r(x)},${r(y - 7 * k)}"/>`,
  };
}

function rowShape(tex, x, y, h, cls) {
  const k = h / ROW;
  if (k < 0.15) return '';
  const p = (d) => `<path class="${cls}" d="${d}"/>`;
  switch (tex) {
    case 'p': return p(`M${r(x - 9)},${r(y + h * 0.75)} Q${r(x)},${r(y - h * 0.15)} ${r(x + 9)},${r(y + h * 0.75)}`);
    case 'co': return p(`M${r(x - 9)},${r(y + 3)} Q${r(x)},${r(y + 10)} ${r(x + 9)},${r(y + 3)}`);
    case 'x': return p(`M${r(x - 7)},${r(y)} C${r(x - 6)},${r(y + h * 0.6)} ${r(x + 4)},${r(y + h * 0.6)} ${r(x + 3)},${r(y + h * 1.1)}`)
      + p(`M${r(x + 7)},${r(y)} C${r(x + 6)},${r(y + h * 0.6)} ${r(x - 4)},${r(y + h * 0.6)} ${r(x - 3)},${r(y + h * 1.1)}`);
    default: return p(`M${r(x - 8)},${r(y)} Q${r(x - 7)},${r(y + h * 0.75)} ${r(x - 1)},${r(y + h)}`)
      + p(`M${r(x + 8)},${r(y)} Q${r(x + 7)},${r(y + h * 0.75)} ${r(x + 1)},${r(y + h)}`);
  }
}

function fabric(sc) {
  const cols = Object.entries(sc.st.cols).sort(([, a], [, b]) => a.z - b.z || b.idx - a.idx);
  return cols.map(([id, col]) => {
    const top = sc.tops[id];
    const x = colX(col, sc.pan);
    const drift = col.cross ? [1, 0.86, 0.5, 0.14, 0] : [1, 0.55, 0.2, 0];
    const heights = col.rows.map((row, i) => (i === 0 && sc.grow.cols.includes(Number(id)) ? ROW * sc.grow.k : ROW));
    let y = top.y;
    const pts = [];
    let marks = '';
    col.rows.forEach((row, i) => {
      const at = (j) => lerp(x, top.x, drift[Math.min(j, drift.length - 1)]);
      const cx = (at(i) + at(i + 1)) / 2;
      pts.push([at(i), y]);
      marks += rowShape(row.tex, cx, y, heights[i], `kst${row.fresh ? ' fresh' : ''}`);
      y += heights[i];
      if (i === col.rows.length - 1) pts.push([at(i + 1), y + 3]);
    });
    const half = G / 2 + 0.6;
    const outline = [...pts.map(([px, py]) => `${r(px - half)},${r(py - 2)}`), ...pts.reverse().map(([px, py]) => `${r(px + half)},${r(py - 2)}`)];
    const bound = col.bound && !sc.hideBound?.includes(Number(id))
      ? `<path class="kst fresh" d="M${r(top.x + 11)},${r(top.y - 7)} Q${r(top.x)},${r(top.y - 8)} ${r(top.x - 8)},${r(top.y - 3)} Q${r(top.x)},${r(top.y + 1)} ${r(top.x + 11)},${r(top.y + 1)}"/>` : '';
    const body = col.rows[0].tex === 'co' && col.rows.length === 1 ? '' : `<polygon class="kfabric${col.cross && col.z === (sc.st.heldAt === 'front' ? 1 : 0) ? ' over' : ''}" points="${outline.join(' ')}"/>`;
    return body + marks + bound;
  }).join('');
}

/** Where the working yarn leaves the last stitch made. */
function yarnStart(sc) {
  const last = sc.st.pend[0] || sc.st.right[0];
  const l = last && sc.loops.find((q) => q.id === last.id && q.op > 0.4);
  if (l) return { x: l.foot.x - (l.yo ? 4 : 6), y: l.foot.y - (l.yo ? 4 : 0) };
  const next = sc.st.right[1];
  const n = next && sc.loops.find((q) => q.id === next.id);
  if (n) return { x: n.foot.x - 6, y: n.foot.y };
  const first = Object.entries(sc.st.cols).sort(([, a], [, b]) => a.idx - b.idx)[0];
  return first ? { x: sc.tops[first[0]].x + 10, y: sc.tops[first[0]].y + 3 } : { x: MID, y: NEEDLE_Y + DROP };
}

/** The yarn to the ball: up behind the needles, or down in front of the fabric. */
function yarnParts(sc) {
  let from = yarnStart(sc);
  let back = '';
  let front = '';
  const k = sc.yarnK;
  if (sc.wrap) {
    const on = along(sc.R, sc.wrap.s);
    const a = Math.min(1, sc.wrap.p * 2);
    const b = Math.max(0, sc.wrap.p * 2 - 1);
    const tie = `M${r(from.x)},${r(from.y)} Q${r(from.x - 8)},${r((from.y + on.y) / 2)}`;
    if (sc.wrap.over) {
      // a yarn over: from the front, over the top, to the back
      front += `<path class="kyarn" d="${tie} ${r(on.x - 2)},${r(lerp(on.y + 22, on.y - 7, sc.wrap.p))}"/>`;
      from = { x: on.x - 2, y: lerp(on.y + 22, on.y - 7, sc.wrap.p) };
    } else {
      back += `<path class="kyarn" d="${tie} ${r(on.x + 2)},${r(on.y + 8)}"/>`;
      const turn = `translate(${r(on.x)} ${r(on.y)}) rotate(${r(sc.R.a)})`;
      back += `<path class="kyarn" pathLength="1" style="stroke-dasharray:1;stroke-dashoffset:${r(1 - a)}" transform="${turn}" d="M2,8 A6,9 0 0 1 0,-9"/>`;
      if (b > 0) front += `<path class="kyarn" pathLength="1" style="stroke-dasharray:1;stroke-dashoffset:${r(1 - b)}" transform="${turn}" d="M0,-9 A6,9 0 0 1 -1,9"/>`;
      from = b > 0 ? { x: on.x + 3 * b, y: lerp(on.y - 9, on.y + 9, b) } : { x: on.x, y: lerp(on.y + 8, on.y - 9, a) };
    }
  }
  const ball = { x: lerp(268, 250, k) + Math.sin(k * Math.PI) * 160, y: lerp(-8, 250, k) };
  const mid = { x: lerp(222, 206, k), y: lerp(44, 176, k) };
  const path = `<path class="kyarn" d="M${r(from.x)},${r(from.y)} C${r(from.x - 6)},${r(lerp(from.y - 26, from.y + 26, k))} ${r(mid.x)},${r(mid.y)} ${r(ball.x)},${r(ball.y)}"/>`;
  if (k > 0.5) front += path;
  else back += path;
  return { back, front };
}

/** Hands and strands of the long-tail cast on. */
function castOn(sc) {
  const c = sc.co;
  const last = sc.st.right[c.open != null ? 1 : 0];
  const l = last && sc.loops.find((q) => q.id === last.id);
  const f = l ? l.foot : { x: 190, y: 132 };
  const op = r(c.hand);
  const hand = `<g opacity="${op}">
    <line class="khand" x1="-10" y1="238" x2="${THUMB.x}" y2="${THUMB.y}"/>
    <line class="khand" x1="-10" y1="4" x2="${FINGER.x}" y2="${FINGER.y}"/>
    <text class="klabel" x="14" y="226" transform="rotate(-37 14 226)">thumb</text>
    <text class="klabel" x="10" y="27" transform="rotate(29 10 27)">finger</text></g>`;
  const tip = along(sc.R, 5);
  // the finger strand, pulled along by the needle once it is caught
  const viaTip = c.caught || (c.open != null && c.closed < 0.6);
  const fingerStrand = viaTip
    ? `M${r(f.x - 4)},${r(f.y)} Q${r((f.x + tip.x) / 2)},${r((f.y + tip.y) / 2)} ${r(tip.x)},${r(tip.y - 4)} L${FINGER.x + 12},${FINGER.y - 4}`
    : `M${r(f.x - 4)},${r(f.y)} Q${r((f.x + FINGER.x) / 2 + 6)},${r((f.y + FINGER.y) / 2 + 4)} ${FINGER.x + 12},${FINGER.y - 4}`;
  const finger = `<path class="kyarn" opacity="${op}" d="${fingerStrand} Q${FINGER.x},${FINGER.y - 22} ${FINGER.x - 30},${FINGER.y - 4}"/>`;
  // the thumb's loop: one strand from the stitch, round the thumb, and the tail
  // it passes behind the needle on the way there, and in front on the way back
  const near = `M${r(f.x - 2)},${r(f.y + 2)} Q${r((f.x + THUMB.x) / 2)},${r(Math.min(f.y, THUMB.y) - 14)} ${THUMB.x + 8},${THUMB.y - 15}`;
  const round = `M${THUMB.x + 8},${THUMB.y - 15} C${THUMB.x - 22},${THUMB.y - 16} ${THUMB.x - 22},${THUMB.y + 14} ${THUMB.x + 4},${THUMB.y + 17}`;
  const k = c.open != null ? 0 : clamp((sc.R.loop + 6) / 20);
  const cross = along(sc.R, Math.max(4, sc.R.loop || 0));
  const via = mixPt({ x: 128, y: 200 }, { x: cross.x + 3, y: cross.y + 3 }, k);
  const end = mixPt({ x: 158, y: 250 }, { x: Math.max(158, cross.x - 6), y: 250 }, k);
  const far = `${round} Q${r(lerp(100, (THUMB.x + via.x) / 2, k))},${r(lerp(194, Math.max(THUMB.y + 14, via.y + 8), k))} ${r(via.x)},${r(via.y)} T${r(end.x)},${r(end.y)}`;
  const show = c.open != null ? Math.max(1 - c.closed * 2, c.open) : c.hand;
  return {
    back: hand + finger + `<path class="kyarn tail" opacity="${r(show)}" d="${near}"/>`,
    front: `<path class="kyarn tail" opacity="${r(show)}" d="${far}"/>`,
  };
}

/** Draw a scene into the player's SVG layers. */
export function draw(svg, sc, cache) {
  const loops = [...sc.loops].sort((a, b) => a.z - b.z);
  const working = sc.st.tgt ? targets(sc.st).map((l) => l.id) : [];
  const pick = (on) => loops.filter((l) => l.on === on).map((l) => legs({ ...l, target: working.includes(l.id) }));
  const back = (list) => list.map((m) => m.back).join('');
  const front = (list) => list.map((m) => m.front).join('');
  const Ls = pick('L');
  const Rs = pick('R');
  const Hs = pick('H');
  const held = sc.showHeld ? back(Hs) + needleShape(sc.H, 0, 68) + front(Hs) : '';
  const heldBack = sc.st.heldAt === 'back';
  const yarn = sc.co ? castOn(sc) : yarnParts(sc);
  const left = sc.co ? '' : needleShape(sc.L);

  let mid;
  if (sc.order === 'knit') {
    // the right needle's tip is behind everything, its shaft in front
    mid = (sc.split ? needleShape(sc.R, 0, sc.split) : '') + yarn.back + back(Ls) + left + front(Ls)
      + back(Rs) + needleShape(sc.R, sc.split) + front(Rs);
  } else if (sc.order === 'tbl') {
    mid = yarn.back + back(Ls) + back(Rs) + needleShape(sc.R) + front(Rs) + left + front(Ls);
  } else if (sc.order === 'left') {
    mid = yarn.back + back(Rs) + back(Ls) + needleShape(sc.R) + front(Rs) + left + front(Ls);
  } else {
    mid = yarn.back + back(Ls) + left + back(Rs) + needleShape(sc.R) + front(Ls) + front(Rs);
  }
  if (sc.flip !== 1) {
    // turning the work: only the knitting turns, not the needles
    const turn = (html) => `<g transform="translate(${MID} 0) scale(${sc.flip.toFixed(3)} 1) translate(${-MID} 0)">${html}</g>`;
    setLayer(svg, cache, 'found', turn(fabric(sc)));
    setLayer(svg, cache, 'back', '');
    setLayer(svg, cache, 'hook', turn(yarn.back + back(Ls) + back(Rs)) + left + needleShape(sc.R) + turn(front(Ls) + front(Rs)));
    setLayer(svg, cache, 'over', turn(yarn.front));
    drawOverlay(svg, sc, cache);
    return;
  }

  // M1: the bar, twisted shut under the new stitch
  const twists = loops.filter((l) => l.made && l.on === 'R' && !sc.st.pend.some((q) => q.id === l.id)).map((l) => rowShape('x', l.foot.x, l.foot.y, 13, 'kst fresh')).join('');
  const holes = loops.filter((l) => l.yo && l.op > 0.5)
    .map((l) => `<ellipse class="khole" cx="${r(l.foot.x)}" cy="${r(l.foot.y + 7)}" rx="7" ry="8"/>`).join('');

  setLayer(svg, cache, 'found', (heldBack ? held : '') + fabric(sc) + twists + holes);
  setLayer(svg, cache, 'back', '');
  setLayer(svg, cache, 'hook', mid);
  setLayer(svg, cache, 'over', (heldBack ? '' : held) + yarn.front);
  drawOverlay(svg, sc, cache);
}

export const badge = (sc) => `${sc.count} stitch${sc.count === 1 ? '' : 'es'} on needle${sc.co ? '' : 's'}`;
