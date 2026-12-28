// Scene geometry and drawing for the step animations.
//
// A scene is a plain object describing one moment of a step: where the hook is,
// which loops sit on it (by distance along the shaft), loops that have dropped
// off, the yarn being wrapped, and the "legs" of the stitch being formed (the
// strands from the fabric up to the hook). What stands behind and in front of the
// hook (`found` and `over`) is a list of plain descriptors, such as
// { type: 'row', targets: [0] }. js/stage3d.js draws a scene in 3D; drawScene()
// here turns the same scene into flat SVG, for devices without WebGL.

import { glyph } from './symbols.js';
import { clamp, lerp, mix, r, Rope, seg, smooth, soften, strand, track, upTo } from './yarn.js';

export const W = 360;
export const H = 240;
export const S = 48; // spacing between stitches in the row
export const HOOK_ANGLE = -28;
export const LOOP_X0 = 22; // first loop's distance from the hook tip
export const LOOP_DX = 14; // spacing between loops on the hook
export const POST_H = 104; // height of a post in the post-stitch foundation
const BALL = { x: 392, y: 236 }; // where the working yarn leaves the picture

export const LAYOUTS = {
  row: { top: 168 },
  post: { top: 120 },
  chain: { top: 150 },
  ring: { top: 172 },
  rows: { top: 128, below: 180 }, // two rows: spike stitches go into the lower one
};

export const targetX = (at) => W / 2 + at * S;

// ---------- poses ----------
//
// A pose is the flat (x, y, angle) of the hook, plus `d3`: the same moment in
// depth, used only by the 3D view. d3 has the tip (x, y, z: toward you is
// positive), `a` the angle in the picture, `e` how far the handle leans toward
// you (degrees), and `off`, how far the loops are pushed up the shaft to keep
// them clear of the stitch the hook is in.

const rad = (deg) => (deg * Math.PI) / 180;
/** Unit vector along the shaft, from the tip toward the handle. */
export const shaftDir = (a) => ({ x: Math.cos(rad(a)), y: Math.sin(rad(a)) });

/** A point given in hook coordinates (tip at 0,0; shaft along +x) in world coordinates. */
export function toWorld(p, lx, ly) {
  const c = Math.cos(rad(p.a));
  const s = Math.sin(rad(p.a));
  return { x: p.x + lx * c - ly * s, y: p.y + lx * s + ly * c };
}

/** A pose's depth; poses that don't set one rest just above the work. */
export const depth = (p) => p.d3 || { x: p.x, y: p.y, z: -8, a: p.a, e: 20, off: 0 };

/** Unit vector along the shaft in 3D, from the tip toward the handle (y down, z toward you). */
export function shaftDir3(d) {
  const c = Math.cos(rad(d.e));
  return { x: c * Math.cos(rad(d.a)), y: c * Math.sin(rad(d.a)), z: Math.sin(rad(d.e)) };
}

/** Slide a depth pose along its own shaft; positive n backs the hook out. */
export function slide3(d, n) {
  const v = shaftDir3(d);
  return { ...d, x: d.x + v.x * n, y: d.y + v.y * n, z: d.z + v.z * n };
}

export function lerpDepth(p, q, k) {
  const out = {};
  for (const key of ['x', 'y', 'z', 'a', 'e', 'off']) out[key] = lerp(p[key], q[key], k);
  return out;
}

/** The depth pose whose shaft passes through point P, `len` up from the tip. */
const through = (P, len, a, e, off) => {
  const d = slide3({ x: P.x, y: P.y, z: P.z, a, e, off }, -len);
  return { ...d, inside: true };
};

/**
 * How the hook goes into the work in 3D. `th` names what it passes through:
 * both loops of a stitch, its front or back loop, the third loop, a chain link,
 * the ring, or around a post. P is the middle of that place.
 */
export function insideDepth(th, P) {
  const at = (dy, z) => ({ x: P.x, y: P.y + dy, z });
  switch (th) {
    case 'front': return through(at(2, 12), 21, 5, 46, 30);
    case 'back': return through(at(2, -11), 22, -24, 46, 34);
    case 'third': return through(at(4, 13), 19, 4, 46, 28);
    case 'link': return through(at(0, 0), 30, -20, 50, 30);
    case 'ring': return through(at(-14, 0), 34, -20, 48, 34);
    case 'post-front': return through(at(-10, -3), 27, -26, 19, 30);
    case 'post-back': return through(at(-10, 3), 27, -26, -19, 30);
    case 'cap': return through(at(9, 0), 34, -20, 48, 34);
    default: return through(at(13, 0), 38, -20, 48, 38);
  }
}

/**
 * The way into a stitch: the depth poses the hook passes on its way to `d`,
 * outermost first. It lines up in front, then slides in along its own shaft.
 * For a post it first moves to the front (or the back) of the work.
 */
export function wayIn(d) {
  if (!d.inside) return [d];
  if (Math.abs(d.e) > 30) return [slide3(d, (20 - d.z) / Math.sin(rad(d.e))), d];
  const beside = slide3(d, 50);
  return [{ ...beside, z: beside.z + Math.sign(d.e) * 45 }, beside, d];
}

/** Named hook poses. (x, y) is the hook tip. */
export function pose(kind, stitch, at = 0, opts = {}) {
  const f = stitch.foundation;
  const top = LAYOUTS[f].top;
  const x = targetX(at);
  const a = HOOK_ANGLE;
  switch (kind) {
    case 'insert':
      if (f === 'ring') return { x: 176, y: top + 4, a };
      if (f === 'rows') return { x: x - 2, y: LAYOUTS.rows.below + 8, a };
      return { x: x - 2, y: top + 8, a };
    case 'insert-approach': {
      const p = pose('insert', stitch, at);
      const d = shaftDir(a);
      return { x: p.x + d.x * 46, y: p.y + d.y * 46, a };
    }
    case 'around': return { x: x - 22, y: top + 66, a };
    case 'around-approach': return { x: x + 34, y: top + 48, a };
    case 'away': return { x: 238, y: 66, a };
    default: { // resting above the work; taller stitches sit higher
      if (f === 'chain') return { x: 232, y: top, a: -18 };
      if (f === 'ring') return { x: 186, y: 96, a };
      if (opts.high) return { x: x - 2, y: 40, a };
      const extra = Math.max(0, (stitch.facts?.height || 0) - 3) * 14 + (opts.long ? 14 : 0);
      return { x: x - 2, y: top - 58 - extra, a };
    }
  }
}

export function lerpPose(p, q, k) {
  return {
    x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k), a: lerp(p.a, q.a, k), d3: lerpDepth(depth(p), depth(q), k),
  };
}

/** Where a stitch's legs start: the top of the stitch, the ring centre, or the post. */
export function anchorPoint(stitch, at) {
  const f = stitch.foundation;
  const top = LAYOUTS[f].top;
  if (f === 'ring') return { x: W / 2, y: top + 2 };
  if (f === 'post') return { x: targetX(at), y: top + 64 };
  if (f === 'rows') return { x: targetX(at), y: LAYOUTS.rows.below + 1 };
  return { x: targetX(at), y: top + 1 };
}

// ---------- foundations ----------

// Everything here is drawn as strands of yarn: `cls` is their colour, 'wool' for the
// work that's already there and 'new' for what this stitch makes or goes into.

/** Yarn through points. */
const yarn = (pts, cls = 'wool', opts) => strand(smooth(pts, 0, 4).pts, cls, opts);

/** Points along an ellipse, from one angle to another (degrees, clockwise from the right). */
const bow = (cx, cy, rx, ry, from, to, tilt = 0) => {
  const n = Math.max(3, Math.ceil(Math.abs(to - from) / 24));
  const [c, q] = [Math.cos(rad(tilt)), Math.sin(rad(tilt))];
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = rad(from + ((to - from) * i) / n);
    const [x, y] = [Math.cos(a) * rx, Math.sin(a) * ry];
    return [cx + x * c - y * q, cy + x * q + y * c];
  });
};
/** A closed loop of yarn: the far side first, so the near side lies over it. */
const oval = (cx, cy, rx, ry, cls, opts, tilt = 0) =>
  yarn(bow(cx, cy, rx, ry, 180, 360, tilt), cls, opts) + yarn(bow(cx, cy, rx, ry, 0, 180, tilt), cls, opts);

/** The top of a stitch: a back loop and a front loop, pinched at the left where the next one comes out. */
const topLoop = (x, y, which) => (which === 'back'
  ? [[x - 21, y + 1], [x - 12, y - 5], [x + 4, y - 7], [x + 17, y - 4], [x + 21, y + 1]]
  : [[x - 21, y + 1], [x - 11, y + 6], [x + 4, y + 7], [x + 17, y + 5], [x + 21, y + 1]]);

/** Half of a stitch top: its front loop (nearer you) or its back loop. */
const halfLoop = (x, top, which, cls = 'new') => yarn(topLoop(x, top, which), cls);

/** The horizontal bar just below a stitch's top: the "third loop" of a {hdc}. */
const thirdLoop = (x, top, cls = 'new') => yarn([[x - 17, top + 13], [x - 6, top + 18], [x + 6, top + 18], [x + 17, top + 13]], cls, { w: 4.4 });

/** The body of a stitch: two strands that twist round each other. */
function post(x, y, h, cls = 'wool') {
  return yarn([[x + 7, y], [x + 5, y + h * 0.3], [x - 3, y + h * 0.7], [x - 5, y + h]], cls, { w: 7.4 })
    + yarn([[x - 7, y], [x - 5, y + h * 0.3], [x + 3, y + h * 0.7], [x + 5, y + h]], cls, { w: 7.4 });
}

/**
 * A row of stitches seen from the front. `aim` says what is highlighted on a
 * post-stitch foundation: the post ('around') or the top ('insert').
 */
function rowFoundation(stitch, targets, aim = 'around', loop = null) {
  const f = stitch.foundation;
  if (f === 'rows') return rowsFoundation(targets);
  const { top } = LAYOUTS[f];
  const tall = f === 'post';
  const only = loop || stitch.loopOnly;
  let posts = '';
  let tops = '';
  for (let i = -3; i <= 3; i++) {
    const x = targetX(i);
    const isT = targets.includes(i);
    const topT = isT && (!tall || aim === 'insert') && !only;
    posts += post(x, top + 5, tall ? POST_H + 24 : 84, isT && tall && aim !== 'insert' ? 'new' : 'wool');
    if (stitch.loopOnly === 'third') tops += thirdLoop(x, top, isT ? 'new' : 'wool');
    for (const half of ['back', 'front']) tops += halfLoop(x, top, half, topT || (isT && only === half) ? 'new' : 'wool');
  }
  return posts + tops;
}

/** Two rows, for spike stitches: the hook goes into the lower row. */
function rowsFoundation(targets) {
  const { top, below } = LAYOUTS.rows;
  let s = '';
  const at = [-3, -2, -1, 0, 1, 2, 3];
  for (const i of at) s += post(targetX(i), below + 5, 70);
  for (const i of at) for (const half of ['back', 'front']) s += halfLoop(targetX(i), below, half, targets.includes(i) ? 'new' : 'wool');
  for (const i of at) s += post(targetX(i), top + 5, below - top - 12);
  for (const i of at) for (const half of ['back', 'front']) s += halfLoop(targetX(i), top, half, 'wool');
  return s;
}

/** The front strand of a stitch top, drawn over the hook so it looks inserted. */
export function rowFront(stitch, at) {
  const f = stitch.foundation;
  return { type: 'half', x: targetX(at), top: f === 'rows' ? LAYOUTS.rows.below : LAYOUTS[f].top, which: 'front' };
}

const postFront = (at) => post(targetX(at), LAYOUTS.post.top + 5, POST_H + 24, 'new') + halfLoop(targetX(at), LAYOUTS.post.top, 'front', 'wool');

/** Where the k-th chain from the hook sits in a foundation chain. */
export const chainLinkPos = (k) => ({ x: 210 - k * 24, y: LAYOUTS.chain.top });

/** One chain: a V lying on its side, its closed end tucked into the one before. */
const link = (x, y, cls = 'wool') => yarn([[x + 13, y - 1], [x + 6, y - 6.5], [x - 5, y - 6], [x - 13, y]], cls)
  + yarn([[x + 13, y + 1], [x + 6, y + 6.5], [x - 5, y + 6], [x - 13, y]], cls);

/**
 * made: chains made so far; shift: 0..1 slide one link to the left.
 * base: extra links made at the bottom of foundation stitches (fsc).
 */
function chainFoundation(made, shift = 0, base = []) {
  const y = LAYOUTS.chain.top;
  const x0 = 210 - shift * 24;
  let s = '';
  const leftEnd = made ? x0 - (made - 1) * 24 - 12 : 218;
  const y0 = made ? y : y + 6;
  s += yarn([[leftEnd, y0], [leftEnd - 14, y0 + 5], [leftEnd - 25, y0 + 15], [leftEnd - 33, y0 + 34]], 'wool', { w: 4.4 });
  for (let k = made - 1; k >= 0; k--) {
    s += link(x0 - k * 24, y);
  }
  for (const p of base) s += link(p.x, p.y);
  return s;
}

/**
 * The magic ring. radius shrinks when it closes; draw (0..1) draws the ring in;
 * sc = stitches worked into it so far; pull (0..1) lengthens the tail as it is pulled.
 */
function ringFoundation({ radius = 36, draw = 1, sc = 0, pull = 0, highlight = false } = {}) {
  const cx = W / 2;
  const cy = LAYOUTS.ring.top;
  const cls = highlight ? 'new' : 'wool';
  const tail = [cx - radius * 0.55, cy + radius * 0.85];
  const end = [tail[0] - 80 - pull * 60, tail[1] + 26 + pull * 10];
  // the tail comes out from under the ring, which is drawn closing over it
  let s = draw > 0.05 ? yarn([tail, [tail[0] - 14, tail[1] + 12 + pull * 2], mix(tail, end, 0.55).map((v, i) => v + (i ? 9 - pull * 5 : 0)), end], 'wool', { op: clamp(draw * 4) }) : '';
  const circle = smooth(bow(cx, cy, radius, radius, 122, 482), 0, 4).pts;
  if (draw > 0.01) s += strand(upTo(circle, draw), cls, { w: 5.6 });
  for (let k = 0; k < sc; k++) {
    const ang = -Math.PI / 2 + (k / 6) * Math.PI * 2;
    const rr = radius + 13;
    s += oval(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, 9, 6, 'new', { w: 4 }, (ang * 180) / Math.PI + 90);
  }
  return s;
}

/** The part of the ring the hook passes under when it goes into the ring. */
const ringFront = () => yarn(bow(W / 2, LAYOUTS.ring.top, 36, 36, -70, 20), 'new', { w: 5.6 });

// ---------- finished stitches, air chains, strands ----------

export const lerpPt = (p, q, k) => ({ x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k), z: lerp(p.z || 0, q.z || 0, k) });

/** A small front strand drawn over the hook when it goes into a stitch top or a chain. */
const pointFront = (p, w) => yarn(bow(p.x, p.y, w, w * 0.45, 180, 0), 'new', { w: 4.4 });

function builtShape(b, top) {
  const a0 = b.anchors[0];
  const thin = { w: 4.4 };
  const lean = (Math.atan2(top.x - a0.x, a0.y - top.y) * 180) / Math.PI;
  const fanned = b.wide && b.wide < 10; // several from one place: each is slimmer
  const cap = () => oval(top.x, top.y, fanned ? Math.max(6, b.wide * 0.8) : 10, fanned ? 3 : 4, 'new', fanned ? { w: 3.4 } : thin, b.anchors.length > 1 ? 0 : lean);
  switch (b.kind) {
    case 'slst':
      return oval(a0.x, a0.y - 3, 9, 4, 'new', thin);
    case 'picot':
      return yarn([[a0.x, a0.y], [lerp(a0.x, top.x, 0.5) + 2, lerp(a0.y, top.y + 8, 0.5)], [top.x, top.y + 8]], 'new', thin)
        + [-150, -90, -30].map((deg) => oval(top.x + Math.cos(rad(deg)) * 9, top.y + Math.sin(rad(deg)) * 9, 6, 4, 'new', { w: 3.6 }, deg + 90)).join('');
    case 'cluster': {
      // strands gathered at both ends and puffed out in the middle, the outer ones behind
      const at = (w, side) => {
        const out = Math.sin(w * Math.PI) ** 0.8 * side;
        const len = Math.hypot(top.x - a0.x, top.y - a0.y) || 1;
        return [lerp(a0.x, top.x, w) + ((a0.y - top.y) / len) * out, lerp(a0.y, top.y, w) + ((top.x - a0.x) / len) * out];
      };
      return [-13, 13, -7.5, 7.5, 0].map((side) => yarn([0, 0.2, 0.5, 0.8, 1].map((w) => at(w, side)), 'new', { w: 6.4 })).join('') + cap();
    }
    case 'longloop': {
      // a long, open chain loop (Solomon's knot)
      const at = (w, side) => [lerp(a0.x, top.x, w) + side * Math.sin(w * Math.PI), lerp(a0.y, top.y, w)];
      return yarn([0, 0.25, 0.6, 1].map((w) => at(w, -8)), 'new', thin) + yarn([0, 0.25, 0.6, 1].map((w) => at(w, 7)), 'new', thin);
    }
    case 'coil': {
      // a bullion: a straight roll of yarn wrapped round and round
      const n = 9;
      let s = '';
      for (let k = 0; k < n; k++) {
        const [x, y] = [lerp(a0.x, top.x, (k + 0.5) / n), lerp(a0.y, top.y, (k + 0.5) / n)];
        s += yarn([[x - 8, y + 3], [x - 3, y + 2], [x + 3, y - 2], [x + 8, y - 3]], 'new', { w: Math.max(3, Math.abs(top.y - a0.y) / n * 0.92) });
      }
      return s;
    }
    default: {
      let s = '';
      for (const a of b.anchors) {
        const len = Math.hypot(top.x - a.x, top.y - a.y) || 1;
        const [nx, ny] = [(a.y - top.y) / len, (top.x - a.x) / len];
        const w = fanned ? 3.6 : 5.6;
        const [low, high] = fanned ? [1.4, 2.6] : [2.8, 4]; // how far the strands stand apart
        const at = (u, side) => [lerp(a.x, top.x, u) + nx * side, lerp(a.y, top.y, u) + ny * side];
        s += yarn([at(0, low), at(0.35, low), at(0.7, -low), at(1, -high)], 'new', { w }) + yarn([at(0, -low), at(0.35, -low), at(0.7, low), at(1, high)], 'new', { w });
        // each yarn over leaves a slanted wrap across the post
        const wraps = Math.max(0, Math.round(b.h || 1) - 2);
        for (let k = 1; k <= wraps; k++) {
          const u = 0.3 + (0.46 * k) / (wraps + 0.4);
          s += yarn([at(u - 0.05, -2 * low), at(u, 0), at(u + 0.05, 2 * low)], 'new', { w: fanned ? 2.8 : 4 });
        }
      }
      return s + cap();
    }
  }
}

/** Finished stitches. Ones only in `after` fade in with k; others move from their old shape. */
function builtMarkup(before, after, k) {
  return after.map((b, i) => {
    const p = before[i];
    const top = p ? lerpPt(p.top, b.top, k) : b.top;
    const op = p ? 1 : k;
    if (op <= 0.01) return '';
    return `<g class="built" opacity="${r(op)}">${builtShape(b, top)}</g>`;
  }).join('');
}

/**
 * Chains worked in the air, from airBase: stacked upward (V-stitch spaces,
 * picots), or lying sideways when the stitch has airDx (moss, crocodile).
 */
export function airLinkPos(st, k) {
  if (st.airDx) return { x: st.airBase.x + st.airDx + k * 32, y: st.airBase.y + 2 };
  return { x: st.airBase.x + 2, y: st.airBase.y - 10 - k * 15 };
}
export const airLinkShape = (st) => (st.airDx ? { rx: 16, ry: 5.5 } : { rx: 5.5, ry: 8.5 });
function airMarkup(st, count, op = 1) {
  if (!count || op <= 0.01) return '';
  const { rx, ry } = airLinkShape(st);
  let s = '';
  for (let k = 0; k < count; k++) {
    const p = airLinkPos(st, k);
    s += oval(p.x, p.y, rx, ry, 'new', { w: 4 });
  }
  return `<g opacity="${r(op)}">${s}</g>`;
}

/** Butterfly strands: n chain strands over the gap; gather pinches them in the middle. */
function strandsMarkup(n, gather, lastOp = 1) {
  const cx = targetX(0);
  const top = LAYOUTS.row.top;
  let s = '';
  for (let k = 0; k < n; k++) {
    const yk = top - 9 - k * 8;
    const pinch = yk + (top - 14 - yk) * gather;
    const cy = yk - 3 - gather * (10 + k * 5);
    const op = k === n - 1 ? lastOp : 1;
    const drop = (1 - op) * -14;
    const ys = [top - 3, lerp(top - 3, cy, 0.8), pinch, lerp(top - 3, cy, 0.8), top - 3];
    s += yarn(ys.map((y, i) => [cx + (i - 2) * 37, y + drop]), 'new', { op, w: 4.6 });
  }
  return s;
}

/** The "on a chart" card shown when a stitch is finished; p draws the symbol in. */
export function chartCard(stitch, p) {
  const inner = glyph(stitch.symbol).replace(/<(line|path|ellipse|circle) /g, '<$1 pathLength="1" ');
  return `<g class="chart-card" opacity="${r(Math.min(1, p * 4))}">
    <rect x="10" y="10" width="78" height="104" rx="12"/>
    <g class="chart-sym" transform="translate(49 86) scale(0.72)" style="stroke-dasharray:1;stroke-dashoffset:${r(1 - p)}">${inner}</g>
    <text x="49" y="106" text-anchor="middle">on a chart</text>
  </g>`;
}

export function counterMarkup(i, n, word = 'Repeat') {
  return `<g class="counter"><rect x="10" y="10" width="112" height="30" rx="15"/>
    <text x="66" y="30" text-anchor="middle">${word} ${i} of ${n}</text></g>`;
}

// ---------- the hook and yarn ----------

/** How each kind of loop is coloured; one being pulled off the hook stands out. */
const KIND = { new: 'new', through: 'tail' };

/** A loop on the hook, in hook coordinates: the half behind the shaft and the half in front. */
function loopMarkup(l) {
  const size = l.scale ?? 1;
  const cls = KIND[l.kind] || 'wool';
  const [rx, ry] = [6 * size, 14 * size];
  const opts = { op: l.op ?? 1, w: 4.6 };
  // loops hang down a little
  return {
    back: yarn(bow(l.s, 1, rx, ry, 270, 90), cls, opts),
    front: yarn(bow(l.s, 1, rx, ry, -90, 90), cls, opts),
  };
}

// the hook, in its own coordinates: a throat to catch the yarn, a round shaft, a soft grip
const HOOK_SHAPE = 'M150,-5 L20,-5 Q4,-6.6 -3,-4.6 Q-7.5,-2.6 -7,1.4 Q-6,6.4 0,6.6 Q4.6,6.4 7,3 Q9,0.2 13,0.6 Q20,2 30,5 L150,5 Z';
const GRIP_SHAPE = 'M146,-4.6 Q154,-9.5 166,-9 Q184,-6.6 200,-8.4 L320,-9 Q330,-8 330,0 Q330,8 320,9 L200,8.4 Q184,6.6 166,9 Q154,9.5 146,4.6 Z';

function hookMarkup(sc) {
  const p = sc.pose;
  let back = '';
  let front = '';
  for (const l of sc.loops) {
    const m = loopMarkup(l);
    back += m.back;
    front += m.front;
  }
  return `<g transform="translate(${r(p.x)} ${r(p.y)}) rotate(${r(p.a)})">
    ${back}
    <path class="hook-body" d="${HOOK_SHAPE}"/>
    <path class="needle-shade" d="M30,3.2H148"/><path class="needle-shine" d="M8,-2.6H146"/>
    <path class="throat" d="M4,4.8 Q7.5,1 13,0.8"/>
    <path class="grip" d="${GRIP_SHAPE}"/><path class="grip-line" d="M170,-4.6 Q184,-2.6 200,-4.2 L312,-4.6"/>
    ${front}
  </g>`;
}

/**
 * Yarn going over the hook (wrap = { s, p }), in hook coordinates. It starts from the
 * bottom of the last loop at `a`. The hand takes it round the tip of the hook, so it
 * passes behind the shaft, over the top and down the front.
 */
function wrapYarn({ s, p }, a) {
  const lead = track(p, [[0, a], [0.22, [4, 30]], [0.42, [-30, 8]], [0.6, [-9, -30]], [0.84, [s, -14.5]], [1, [s, -13]]]);
  const c = seg(p, 0.38, 0.78); // closing on the shaft
  const foot = mix(a, [s, 15], seg(p, 0.7, 1));
  const mid = mix(mix(a, lead, 0.5), [s - 6, 1], c);
  const e = seg(p, 0.7, 1); // coming down the front
  const round = e > 0 ? upTo(smooth(bow(s, 1, 6, 14, -90, 90), 0, 4).pts, e) : [];
  return { behind: [foot, mid], lead: [lead, ...round.slice(1)], bend: 1 - e, over: p > 0.35 };
}

/** The working yarn, from the newest loop (or the ring) off to the ball: the part behind the hook, and the rest. */
function workingYarn(sc, wrap, cache, dt) {
  let start;
  const at = (q) => { const v = toWorld(sc.pose, q[0], q[1]); return [v.x, v.y]; };
  if (wrap) start = [...wrap.behind, ...wrap.lead].map(at);
  else if (sc.loops.length) {
    const first = sc.loops.reduce((m, l) => (l.s < m.s ? l : m), sc.loops[0]);
    start = [at([first.s, 15 * (first.scale ?? 1)])];
  } else if (sc.yarnFrom) start = [[sc.yarnFrom.x, sc.yarnFrom.y]];
  else { cache.rope = null; return { behind: '', tail: '' }; }
  cache.rope ||= new Rope(15);
  const rope = cache.rope.update(start.at(-1), [BALL.x, BALL.y], dt, { slack: 0.09, weight: 900 });
  const line = smooth([...start, ...rope.slice(1)], 0, 4);
  const look = { w: 4.6 };
  if (!wrap) return { behind: '', tail: strand(line.pts, 'new', { ...look, shadow: true }) };
  // held out in a loop by the fingers, so it bends round, not to a point
  const cut = line.at[2];
  const pts = wrap.bend > 0 ? soften(line.pts, cut, 1 + Math.round(8 * wrap.bend)) : line.pts;
  return { behind: strand(pts.slice(0, cut + 1), 'new', look), tail: strand(pts.slice(cut), 'new', look) };
}

/** Two strands from each anchor up to the hook: the stitch being formed. */
function legsMarkup(sc) {
  if (!sc.legs?.length || (sc.legsOp ?? 1) <= 0) return '';
  const a = toWorld(sc.pose, LOOP_X0 - 3, 9);
  const b = toWorld(sc.pose, LOOP_X0 + 5, 12);
  let s = '';
  for (const g of sc.legs) {
    // drawn up from the work: slack at first, then taut against the hook
    s += yarn([[g.x - 4, g.y], [lerp(g.x, a.x, 0.25) - 5, lerp(g.y, a.y, 0.4)], [lerp(g.x, a.x, 0.75) - 5, lerp(g.y, a.y, 0.8) + 4], [a.x, a.y]], 'new', { w: 4.4 });
    s += yarn([[g.x + 4, g.y], [lerp(g.x, b.x, 0.25) + 5, lerp(g.y, b.y, 0.4)], [lerp(g.x, b.x, 0.75) + 5, lerp(g.y, b.y, 0.8) + 4], [b.x, b.y]], 'new', { w: 4.4 });
  }
  return `<g class="legs" opacity="${r(sc.legsOp ?? 1)}">${s}</g>`;
}

/** Loops that have come off the hook, drawn in world coordinates. */
function freeMarkup(sc) {
  return (sc.free || []).map((l) => oval(l.x, l.y, l.rx, l.ry, KIND[l.kind] || 'tail', { op: l.op ?? 1, w: 4.4 }, l.a)).join('');
}

/** Turn a list of descriptors (a scene's `found` or `over`) into SVG. */
function markup(list, stitch) {
  return (list || []).map((d) => {
    switch (d.type) {
      case 'row': return rowFoundation(stitch, d.targets, d.aim, d.loop);
      case 'chain': return chainFoundation(d.made, d.shift, d.base);
      case 'ring': return ringFoundation(d);
      case 'built': return builtMarkup(d.before, d.after, d.k);
      case 'air': return airMarkup(d, d.count, d.op);
      case 'strands': return strandsMarkup(d.n, d.gather, d.lastOp);
      case 'half': return halfLoop(d.x, d.top, d.which);
      case 'third': return thirdLoop(d.x, d.top);
      case 'point': return pointFront(d.p, d.w);
      case 'post': return postFront(d.at);
      case 'ring-front': return ringFront();
      default: return '';
    }
  }).join('');
}

export function setLayer(svg, cache, cls, html) {
  if (cache[cls] === html) return;
  cache[cls] = html;
  svg.querySelector(`.L-${cls}`).innerHTML = html;
}

/** Render a scene into the player's SVG layers. dt is the time since the last one, in seconds, if it's playing. */
export function drawScene(svg, sc, cache, dt) {
  let wrap = null;
  if (sc.wrap) {
    const first = sc.loops.length ? Math.min(...sc.loops.map((l) => l.s)) : sc.wrap.s;
    wrap = wrapYarn(sc.wrap, [first, 15]);
  }
  const { behind, tail } = workingYarn(sc, wrap, cache, dt);
  setLayer(svg, cache, 'found', markup(sc.found, sc.stitch));
  setLayer(svg, cache, 'back', freeMarkup(sc) + legsMarkup(sc) + behind + (wrap?.over ? '' : tail));
  setLayer(svg, cache, 'hook', (sc.pose ? hookMarkup(sc) : '') + (wrap?.over ? tail : ''));
  setLayer(svg, cache, 'over', markup(sc.over, sc.stitch));
  drawOverlay(svg, sc, cache);
  svg.querySelector('.L-hook').classList.toggle('faded', !!sc.faded);
}

/** Just the flat cards on top (the chart symbol, the repeat counter), as shown over the 3D view. */
export function drawOverlay(svg, sc, cache) {
  setLayer(svg, cache, 'fx', sc.fx || '');
}

/** A scene with nothing in it. */
export const EMPTY = { found: [], over: [], loops: [], legs: [], free: [], fx: '' };

/**
 * The player's SVG. A stitch with `zoom` ({ s, x, y }) is drawn s times larger
 * around (x, y), for small scenes like a foundation chain. Cards and counters
 * (L-fx) are never zoomed.
 */
export function svgShell(stitch) {
  const z = stitch?.zoom;
  const tf = z ? ` transform="translate(${W / 2} ${H / 2}) scale(${z.s}) translate(${-z.x} ${-z.y})"` : '';
  return `
<svg class="stage-svg" viewBox="0 0 ${W} ${H}" role="img">
  <g${tf}>
    <g class="L-found"></g>
    <g class="L-back"></g>
    <g class="L-hook"></g>
    <g class="L-over"></g>
  </g>
  <g class="L-fx"></g>
</svg>`;
}
