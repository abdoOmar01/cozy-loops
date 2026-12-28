// Motion clips: turn each step into a short animation.
//
// prepare() walks the steps and tracks the state of the work between them:
// where the hook is, how many loops it holds, which stitches are being formed
// (anchors), finished stitches, chains made in the air, and so on. Each frame
// gets a `pre` and `post` state, a duration, and scene(t) for t from 0 to 1.

import { simulate } from './stitches.js';
import * as G from './scene.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const seg = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const { lerpPose, lerpPt, LOOP_X0: X0, LOOP_DX: DX } = G;

// ---------- state between steps ----------

function initialState(stitch) {
  const ringFirst = stitch.steps[0].a === 'ring-wrap';
  return {
    pose: ringFirst ? G.pose('away', stitch) : G.pose('rest', stitch, 0),
    loops: stitch.startLoops,
    anchors: [], // where the stitch being formed comes out of the work
    built: [], // finished stitches standing on the work
    completions: 0,
    air: 0, // chains made in the air
    airBase: null,
    airDx: stitch.airDx || 0, // > 0: air chains lie sideways
    baseLinks: [], // chains at the bottom of foundation stitches (fsc)
    made: 0, // chains in a foundation chain
    ringSc: 0,
    ringClosed: false,
    ringDrawn: !ringFirst,
    held: null, // a loop taken off the hook (popcorn)
    strands: 0, // butterfly strands
    gather: 0,
    high: false, // the hook is up at the top of a long loop (Solomon's knot)
    inserted: null, // where the hook went in, and what is drawn over it there
    front: null,
    into: null,
  };
}

const cloneState = (s) => ({
  ...s,
  anchors: [...s.anchors],
  built: s.built.map((b) => ({ ...b })),
  baseLinks: [...s.baseLinks],
});

/**
 * Where an insert step goes: the hook's pose, the anchor (where the new stitch
 * comes out of the work) and the strand drawn over the hook in the flat view.
 * The anchor's `th` says what the yarn passes through there (see insideDepth).
 */
function insertTarget(stitch, st, step, at) {
  const a = G.HOOK_ANGLE;
  const place = (x, y, anchor, th, front, P = anchor) => ({
    pose: { x, y, a, d3: G.insideDepth(th, P) }, anchor: { ...anchor, th }, front,
  });
  const point = (P, dy, th, w) => place(P.x - 2, P.y + dy, P, th, { type: 'point', p: P, w });
  if (step.into === 'first' && st.built.length) return point(st.built[0].top, 6, 'cap', 11);
  if (step.into === 'chain' && st.air) return point(G.airLinkPos(st, 0), 3, 'link', 7);
  if (step.into === 'knot' && st.built.length) {
    // the back strand near the top of the long loop just made
    const t = st.built.at(-1).top;
    return point({ x: t.x, y: t.y + 14 }, 3, 'link', 7);
  }
  const f = stitch.foundation;
  if (step.into === 'link') {
    // a foundation stitch: into a chain, or into the chain at the bottom of the last stitch
    return point(st.baseLinks.at(-1) || G.chainLinkPos(step.link || 0), 3, 'link', 12);
  }
  const flat = G.pose('insert', stitch, at);
  if (f === 'ring') return place(flat.x, flat.y, G.anchorPoint(stitch, at), 'ring', { type: 'ring-front' });
  const x = G.targetX(at);
  const top = G.LAYOUTS[f].top;
  const loop = step.loop || stitch.loopOnly;
  // under the front loop only: the tip comes out between the two loops
  if (loop === 'front') return place(x - 2, top + 3, { x, y: top + 5 }, 'front', { type: 'half', x, top, which: 'front' }, { x, y: top });
  if (loop === 'back') return place(x - 2, top - 1, { x, y: top - 4 }, 'back', { type: 'half', x, top, which: 'back' }, { x, y: top });
  // under the horizontal bar just below the top (camel stitch)
  if (loop === 'third') return place(x - 2, top + 16, { x, y: top + 16 }, 'third', { type: 'third', x, top });
  // on the post foundation, a plain insert goes into the top of the stitch
  const anchor = f === 'post' ? { x, y: top + 1 } : G.anchorPoint(stitch, at);
  return place(flat.x, flat.y, anchor, f === 'rows' ? 'spike' : 'both', G.rowFront(stitch, at));
}

/** The finished stitch made from `anchors`, leaning by the stitch's fan angle. */
function builtFor(stitch, st, anchors) {
  const kind = (stitch.builtKinds || [])[st.completions] ?? stitch.built ?? 'column';
  if (kind === 'knot') return { kind: 'slst', anchors: [{ ...anchors[0] }], top: { ...anchors[0] } };
  if (kind === 'longloop') return { kind, anchors: [{ ...anchors[0] }], top: { x: anchors[0].x + 18, y: 46 } };
  if (kind === 'picot') {
    const b = st.airBase;
    return { kind, anchors: [b], top: { x: b.x + 2, y: b.y - 20 } };
  }
  const th = anchors[0].th;
  // how far in front of the row (or behind it) the stitch stands, for the 3D view
  const z = (stitch.depths || [])[st.completions] ?? { 'post-front': 15, 'post-back': -15, spike: 18 }[th] ?? 0;
  const h = (stitch.heights || [])[st.completions] ?? stitch.builtH ?? stitch.facts.height ?? 1;
  const len = h * 15 + 4;
  const ang = (((stitch.fan || [])[st.completions] ?? 0) * Math.PI) / 180;
  const base = anchors.length > 1
    ? { x: anchors.reduce((s, p) => s + p.x, 0) / anchors.length, y: Math.max(...anchors.map((p) => p.y)) }
    : anchors[0];
  // stitches fanned out from one place are only as wide as the gap between them
  const gaps = (stitch.fan || []).slice(1).map((d, i) => Math.abs(d - stitch.fan[i])).filter((d) => d < 45);
  const wide = Math.min(11, ...gaps.map((d) => len * Math.sin((d * Math.PI) / 360) * 1.05));
  let top = { x: base.x + Math.sin(ang) * len, y: base.y - Math.cos(ang) * len };
  // post stitches stand level with the row; spikes reach up to the row above
  if (stitch.foundation === 'post' && !ang) top = { x: base.x, y: G.LAYOUTS.post.top - len + 10 };
  if (stitch.foundation === 'rows') top = { x: base.x, y: G.LAYOUTS.rows.top - len + 3 };
  return { kind, anchors: anchors.map((p) => ({ ...p })), top, h, z, wide };
}

function advance(stitch, pre, fr) {
  const st = cloneState(pre);
  const s = fr.step;
  const at = fr.at;
  const f = stitch.foundation;
  const rest = (opts) => {
    // foundation stitches: once the hook is working stitches, it rests above them
    const p = f === 'chain' && (st.anchors[0] || st.built.at(-1)?.anchors[0]);
    if (p) return { x: p.x + 4, y: 96, a: G.HOOK_ANGLE };
    return G.pose('rest', stitch, at, { high: st.high, ...opts });
  };
  st.loops = fr.after;

  switch (s.a) {
    case 'slipknot':
    case 'yo':
      st.pose = rest();
      break;
    case 'insert': {
      const tg = insertTarget(stitch, pre, s, at);
      Object.assign(st, { pose: tg.pose, inserted: tg.anchor, front: tg.front, into: s.into || null });
      // picking up a loop onto the hook (invisible decrease): it's part of the stitch now
      if (s.pick) st.anchors.push(tg.anchor);
      break;
    }
    case 'lengthen':
      Object.assign(st, { high: true, anchors: [G.anchorPoint(stitch, at)] });
      st.pose = rest();
      break;
    case 'around': {
      const anchor = { ...G.anchorPoint(stitch, at), th: `post-${s.side}` };
      Object.assign(st, {
        pose: { ...G.pose('around', stitch, at), d3: G.insideDepth(anchor.th, anchor) },
        inserted: anchor,
        front: s.side === 'front' ? { type: 'post', at } : null,
      });
      break;
    }
    case 'pull-up': {
      const p = pre.inserted || G.anchorPoint(stitch, at);
      if (!st.anchors.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 2)) st.anchors.push(p);
      Object.assign(st, { pose: rest({ long: s.long }), inserted: null, front: null });
      break;
    }
    case 'pull-up-through': {
      const p = pre.inserted || G.anchorPoint(stitch, at);
      if (pre.into === 'chain' && pre.air) {
        st.built.push(builtFor(stitch, pre, [p]));
        st.air = 0;
      } else if (stitch.built === 'slst') {
        st.built.push({ kind: 'slst', anchors: [p], top: p });
      }
      st.completions += 1;
      Object.assign(st, { pose: rest(), anchors: [], inserted: null, front: null, into: null });
      break;
    }
    case 'draw':
    case 'yo-through':
      if (f === 'chain' && !pre.anchors.length) {
        st.made += 1;
      } else if (f === 'chain' && fr.after > 1) {
        // fsc: chain 1 makes the chain at the bottom of the stitch
        const last = st.baseLinks.at(-1) || pre.anchors[0];
        st.baseLinks.push({ x: last.x - 24, y: G.LAYOUTS.chain.top });
      } else if (fr.after === 1 && pre.anchors.length) {
        if (f === 'ring') {
          if (s.n === 2) st.ringSc = Math.min(6, st.ringSc + 1);
        } else {
          st.built.push(builtFor(stitch, pre, pre.anchors));
          st.completions += 1;
          if (stitch.strands) st.gather = 1;
        }
        st.anchors = [];
      } else if (!pre.anchors.length && s.n === 1 && f !== 'ring') {
        if (!st.air) {
          const last = st.built.at(-1);
          st.airBase = last ? { ...last.top } : { ...G.anchorPoint(stitch, at) };
        }
        st.air += 1;
      }
      st.pose = rest();
      break;
    case 'drop': {
      const p = G.toWorld(pre.pose, X0, 0);
      Object.assign(st, { held: { x: p.x, y: p.y, a: pre.pose.a, d3: { at: G.depth(pre.pose), s: X0 } }, pose: G.pose('away', stitch) });
      break;
    }
    case 'grab': {
      // the stitches' tops fold together into the popcorn
      const cx = st.built.reduce((s2, b) => s2 + b.top.x, 0) / st.built.length;
      const mid = (st.built.length - 1) / 2;
      st.built = st.built.map((b, i) => {
        const out = 1 - ((i - mid) / mid) ** 2; // the middle ones puff out toward you
        return { ...b, z: 30 * out, top: { x: cx + (b.top.x - cx) * 0.22, y: b.top.y - 3, z: 9 * out } };
      });
      Object.assign(st, { held: null, pose: rest(), inserted: null, front: null, into: null });
      break;
    }
    case 'strand':
      st.strands += 1;
      break;
    case 'ring-wrap':
      st.ringDrawn = true;
      break;
    case 'ring-close':
      Object.assign(st, { ringClosed: true, pose: rest() });
      break;
    default:
      break;
  }
  return st;
}

// ---------- building a scene ----------

const loopsList = (n, firstKind = 'plain') =>
  Array.from({ length: n }, (_, i) => ({ s: X0 + i * DX, kind: i === 0 ? firstKind : 'plain' }));

const tilt = (p, k) => {
  const d = G.depth(p);
  return { x: p.x, y: p.y + 3 * k, a: p.a + 8 * k, d3: { ...d, y: d.y + 2 * k, a: d.a + 5 * k } };
};

const NEW_OFF = -9; // 3D only: yarn caught while the hook is in a stitch sits right in its throat
const isInside = (p) => !!p.d3?.inside;

/**
 * The hook's path in 3D from one pose to another. It backs out of a stitch the
 * way it went in, rather than cutting straight through the yarn.
 */
function travel(from, to, t) {
  const pts = [...G.wayIn(G.depth(from)).reverse(), ...G.wayIn(G.depth(to))];
  const u = clamp(t) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(u));
  return G.lerpDepth(pts[i], pts[i + 1], ease(u - i));
}

/** Where the yarn of the live loop comes out of the work: the last thing made, if any. */
function workEnd(st) {
  if (st.air) {
    const p = G.airLinkPos(st, st.air - 1);
    return st.airDx ? { x: p.x + 12, y: p.y - 2, z: 0 } : { x: p.x, y: p.y - 9, z: 0 };
  }
  if (st.built.length) return st.built.at(-1).top;
  if (st.made && !st.anchors.length) return { x: G.chainLinkPos(0).x + 11, y: G.chainLinkPos(0).y, z: 0 };
  return null;
}

/**
 * Assemble a scene from the frame's states. `o` overrides parts of it:
 * pose, loops, wrap, free, legs, legsOp, count, builtK (0..1 from pre to post
 * finished stitches), over, foundation options (made, shift, radius, ...).
 */
function build(stitch, fr, o) {
  const { pre, post } = fr;
  const f = stitch.foundation;
  const sc = {
    stitch,
    pose: o.pose || pre.pose,
    loops: o.loops || loopsList(pre.loops),
    wrap: o.wrap || null,
    free: o.free ? [...o.free] : [],
    legs: o.legs || pre.anchors,
    legsOp: o.legsOp ?? 1,
    count: o.count ?? pre.loops,
    faded: !!o.faded,
    over: o.over ? [o.over] : [],
    into: o.into || pre.inserted, // the anchor the hook is in, or on its way into
    fx: o.fx || '',
  };
  // the live loop hangs from the last thing made; a finished step hands over to the next
  const [e0, e1] = [workEnd(pre), workEnd(post)];
  const moved = !!e0 !== !!e1 || (e0 && Math.hypot(e0.x - e1.x, e0.y - e1.y) > 0.5) || post.made !== pre.made;
  const turnover = moved ? o.turn ?? o.builtK ?? 0 : 0;
  sc.necks = [
    e0 && turnover < 1 && { from: e0, op: 1 - turnover, old: true },
    e1 && turnover > 0 && { from: e1, op: turnover, old: false },
  ].filter(Boolean);
  const held = o.held !== undefined ? o.held : pre.held;
  if (held) sc.free.push({ x: held.x, y: held.y, a: held.a, rx: 7, ry: 17, kind: 'new', d3: held.d3 });

  const k = o.builtK ?? 0;
  const built = { type: 'built', before: pre.built, after: k > 0 ? post.built : pre.built, k };
  if (f === 'chain') {
    sc.found = [{ type: 'chain', made: o.made ?? pre.made, shift: o.shift || 0, base: pre.baseLinks }, built];
  } else if (f === 'ring') {
    sc.found = [{
      type: 'ring',
      radius: o.radius ?? (pre.ringClosed ? 10 : 36),
      draw: o.draw ?? (pre.ringDrawn ? 1 : 0),
      sc: pre.ringSc,
      pull: o.pull ?? (pre.ringClosed ? 1 : 0),
      highlight: !!o.highlight,
    }];
  } else {
    sc.found = [
      { type: 'row', targets: o.targets ?? [fr.at], aim: fr.aim, loop: fr.loop },
      built,
      { type: 'air', airBase: pre.airBase, airDx: pre.airDx, count: pre.air, op: post.air < pre.air ? 1 - k : 1 },
    ];
  }
  if (stitch.strands) {
    const g = lerp(pre.gather, post.gather, o.gatherK ?? 0);
    sc.over.push({ type: 'strands', n: o.strands ?? pre.strands, gather: g, lastOp: o.lastStrandOp ?? 1 });
  }
  if (!sc.loops.length && !sc.wrap) {
    if (held) sc.yarnFrom = G.toWorld({ ...held }, 0, 16);
    else if (f === 'ring') sc.yarnFrom = { x: G.W / 2 + 36, y: G.LAYOUTS.ring.top };
  }
  return sc;
}

// ---------- the clips ----------

function clipYo(stitch, fr, t) {
  const { pre, post } = fr;
  const n = fr.step.n || 1;
  const k = Math.min(n - 1, Math.floor(t * n));
  const tk = clamp(t * n - k);
  const slide = ease(seg(tk, 0, 0.35));
  const loops = [];
  const existing = pre.loops + k;
  for (let i = 0; i < existing; i++) loops.push({ s: X0 + DX * (i + slide), kind: i < k ? 'new' : 'plain' });
  const p = ease(seg(tk, 0.2, 1));
  const base = lerpPose(pre.pose, post.pose, ease(t));
  return build(stitch, fr, {
    pose: tilt(base, Math.sin(Math.PI * tk)),
    loops,
    wrap: { s: X0, p },
    count: existing + (p > 0.6 ? 1 : 0),
  });
}

function clipInsert(stitch, fr, t) {
  const { pre, post } = fr;
  const d = G.shaftDir(post.pose.a);
  const approach = { x: post.pose.x + d.x * 46, y: post.pose.y + d.y * 46, a: post.pose.a };
  const pose = t < 0.55
    ? lerpPose(pre.pose, approach, ease(seg(t, 0, 0.55)))
    : lerpPose(approach, post.pose, ease(seg(t, 0.55, 1)));
  pose.d3 = travel(pre.pose, post.pose, t);
  const n = t > 0.85 ? post.loops : pre.loops; // a picked-up loop joins the hook at the end
  return build(stitch, fr, { pose, loops: loopsList(n), count: n, over: t > 0.3 ? post.front : null, into: post.inserted, highlight: true });
}

function clipLengthen(stitch, fr, t) {
  // the loop on the hook is drawn up long as the hook rises
  const { pre, post } = fr;
  const k = ease(t);
  return build(stitch, fr, { pose: lerpPose(pre.pose, post.pose, k), legs: post.anchors, legsOp: clamp(t * 3) });
}

function clipAround(stitch, fr, t) {
  const { pre, post } = fr;
  const approach = G.pose('around-approach', stitch, fr.at);
  const pose = t < 0.45
    ? lerpPose(pre.pose, approach, ease(seg(t, 0, 0.45)))
    : lerpPose(approach, post.pose, ease(seg(t, 0.45, 1)));
  pose.d3 = travel(pre.pose, post.pose, t);
  return build(stitch, fr, { pose, over: post.front, into: post.inserted });
}

function clipPullUp(stitch, fr, t) {
  const { pre, post } = fr;
  const A = 0.3;
  const inside = isInside(pre.pose);
  if (t < A) {
    const slide = ease(seg(t, 0, A * 0.6));
    const p = ease(seg(t, 0.04, A));
    const loops = Array.from({ length: pre.loops }, (_, i) => ({ s: X0 + DX * (i + slide) }));
    return build(stitch, fr, {
      pose: tilt(pre.pose, Math.sin(Math.PI * seg(t, 0, A))),
      loops,
      wrap: { s: X0, p, off: inside ? NEW_OFF : 0 },
      over: pre.front,
      count: pre.loops + (p > 0.6 ? 1 : 0),
      highlight: true,
    });
  }
  const k = seg(t, A, 1);
  const pose = lerpPose(pre.pose, post.pose, ease(k));
  pose.d3 = travel(pre.pose, post.pose, k);
  const loops = loopsList(post.loops, 'new');
  loops[0].off = inside ? lerp(NEW_OFF, 0, ease(k)) : 0;
  return build(stitch, fr, {
    pose,
    loops,
    legs: post.anchors,
    over: pre.front,
    count: post.loops,
    highlight: true,
  });
}

/**
 * Yarn over (optionally) and pull through n loops. The hook pulls back along
 * its shaft while the loops slide off the tip and drop onto the work.
 */
function pullThrough(stitch, fr, t, { n, hasYo }) {
  const { pre, post } = fr;
  const f = stitch.foundation;
  const A = hasYo ? 0.3 : 0;
  const B = 0.82;
  const base = lerpPose(pre.pose, post.pose, ease(t));
  const dir = G.shaftDir(base.a);
  const q = ease(seg(t, A, B));
  const c = ease(seg(t, B, 1));
  const delta = X0 + DX * n + 34;
  const dh = Math.min(delta * 0.5, 46) * q * (1 - c);
  let pose = { x: base.x + dir.x * dh, y: base.y + dir.y * dh, a: base.a };
  if (hasYo && t < A) pose = tilt(base, Math.sin(Math.PI * seg(t, 0, A)));
  const inside = isInside(pre.pose);
  const d3 = inside ? travel(pre.pose, post.pose, seg(t, A, 1)) : G.depth(base);
  pose.d3 = hasYo && t < A ? G.depth(tilt({ ...base, d3 }, Math.sin(Math.PI * seg(t, 0, A)))) : G.slide3(d3, dh);

  const loops = [];
  const free = [];
  let wrap = null;
  const newOff = inside ? lerp(NEW_OFF, 0, ease(seg(t, A, 1))) : 0;
  if (hasYo && t < A) wrap = { s: X0, p: ease(seg(t, 0.04, A)), off: newOff };
  else loops.push({ s: X0, kind: 'new', off: newOff });

  // where dropped loops go, and what they turn into
  const tipW = G.toWorld(pose, 0, 0);
  let target = pre.anchors.at(-1) || G.anchorPoint(stitch, fr.at);
  // a long loop locks at its top, not down at the work
  if (post.built.at(-1)?.kind === 'longloop' && post.built.length > pre.built.length) target = post.built.at(-1).top;
  let morph = null;
  if (f === 'chain' && !pre.anchors.length) {
    target = G.chainLinkPos(0);
    morph = { rx: 12, ry: 6.5, a: 0, shift: true };
  } else if (post.baseLinks.length > pre.baseLinks.length) {
    target = post.baseLinks.at(-1);
    morph = { rx: 12, ry: 6.5, a: 0 };
  } else if (post.air > pre.air) {
    target = G.airLinkPos(post, post.air - 1);
    morph = { ...G.airLinkShape(post), a: 0 };
  }

  const others = hasYo ? pre.loops : pre.loops - 1;
  const slide = hasYo ? ease(seg(t, 0, A * 0.6)) : 1;
  let onHook = loops.length || (wrap && wrap.p > 0.6) ? 1 : 0;
  let shift = 0;
  for (let j = 1; j <= others; j++) {
    const s0 = X0 + DX * (j - 1 + slide);
    if (j <= n) {
      const s = s0 - delta * q;
      if (s >= 0) {
        loops.push({ s, kind: 'through' });
        onHook += 1;
      } else {
        const dq = ease(clamp(-s / 34));
        const pt = lerpPt(tipW, target, dq);
        const d = { at: pose.d3, s: 0, k: dq, to: { x: target.x, y: target.y, z: morph ? 0 : 10 }, morph };
        if (morph) {
          free.push({ ...pt, a: lerp(pose.a, morph.a, dq), rx: lerp(6, morph.rx, dq), ry: lerp(14, morph.ry, dq), kind: 'new', d3: d });
          if (morph.shift) shift = dq;
        } else if (dq < 1) {
          free.push({ ...pt, a: pose.a, rx: 6 * (1 - dq * 0.5), ry: 14 * (1 - dq * 0.5), op: 1 - dq, kind: 'through', d3: d });
        }
      }
    } else {
      loops.push({ s: s0 - DX * n * c });
      onHook += 1;
    }
  }

  const completes = pre.anchors.length > 0 && post.anchors.length === 0;
  const k = ease(seg(t, 0.62, 1));
  return build(stitch, fr, {
    pose,
    loops,
    wrap,
    free,
    legs: pre.anchors,
    legsOp: completes ? 1 - ease(seg(t, 0.6, 0.95)) : 1,
    builtK: k,
    gatherK: k,
    turn: morph ? ease(seg(t, 0.4, 0.75)) : k, // a chain takes over sooner than a tall stitch
    shift,
    count: onHook,
  });
}

function clipSlipStitch(stitch, fr, t) {
  // pull up a loop, then carry it straight through the loop on the hook
  const { pre, post } = fr;
  const mid = { ...post, pose: G.pose('rest', stitch, fr.at), anchors: [pre.inserted], loops: 2 };
  if (t < 0.55) {
    const sub = { ...fr, post: { ...mid, loops: 2 } };
    return clipPullUp(stitch, sub, t / 0.55);
  }
  const sub = { ...fr, pre: { ...pre, ...mid, front: null }, post };
  return pullThrough(stitch, sub, (t - 0.55) / 0.45, { n: 1, hasYo: false });
}

function clipDrop(stitch, fr, t) {
  const { pre, post } = fr;
  const k = ease(t);
  return build(stitch, fr, {
    pose: lerpPose(pre.pose, post.pose, k),
    loops: [],
    held: { ...post.held },
    count: t > 0.3 ? 0 : 1,
  });
}

function clipGrab(stitch, fr, t) {
  const { pre, post } = fr;
  const A = 0.45;
  if (t < A) {
    const k = ease(seg(t, 0, A));
    const dest = G.toWorld(pre.pose, X0, 0);
    const p = lerpPt(pre.held, dest, k);
    return build(stitch, fr, {
      loops: [],
      held: null,
      free: [{ ...p, a: lerp(pre.held.a, pre.pose.a, k), rx: lerp(7, 6, k), ry: lerp(17, 14, k), kind: 'new',
        d3: { ...pre.held.d3, k, onto: { at: G.depth(pre.pose), s: X0 + NEW_OFF } } }],
      over: pre.front,
      count: 0,
    });
  }
  const k = seg(t, A, 1);
  const pose = lerpPose(pre.pose, post.pose, ease(k));
  pose.d3 = travel(pre.pose, post.pose, k);
  return build(stitch, fr, {
    pose,
    loops: [{ s: X0, kind: 'new', off: lerp(NEW_OFF, 0, ease(k)) }],
    held: null,
    builtK: ease(seg(t, A, 1)),
    count: 1,
  });
}

function clipStrand(stitch, fr, t) {
  return build(stitch, fr, { strands: fr.post.strands, lastStrandOp: ease(t), targets: [] });
}

function clipRingWrap(stitch, fr, t) {
  return build(stitch, fr, { loops: [], faded: true, draw: ease(t), highlight: true });
}

function clipRingClose(stitch, fr, t) {
  const { pre, post } = fr;
  const k = ease(t);
  return build(stitch, fr, { pose: lerpPose(pre.pose, post.pose, k), radius: lerp(36, 10, k), pull: k });
}

function clipDone(stitch, fr, t) {
  return build(stitch, fr, {
    loops: loopsList(1),
    targets: [],
    fx: G.chartCard(stitch, ease(seg(t, 0.1, 1))),
  });
}

// ---------- durations and assembly ----------

function duration(fr) {
  const s = fr.step;
  switch (s.a) {
    case 'slipknot': return 900;
    case 'yo': return s.n > 3 ? 2700 + 500 * (s.n - 3) : 900 * (s.n || 1);
    case 'lengthen': return 1500;
    case 'insert': return 1300;
    case 'around': return 1500;
    case 'pull-up': return s.long ? 2100 : 1900;
    case 'pull-up-through': return 2600;
    case 'draw': return 1300 + 120 * s.n;
    case 'yo-through': return 1600 + 120 * s.n;
    case 'drop': return 1200;
    case 'grab': return 1900;
    case 'strand': return 1100;
    case 'ring-wrap': return 1800;
    case 'ring-close': return 1700;
    case 'done': return 1500;
    default: return 1200;
  }
}

function sceneFor(stitch, fr, t) {
  switch (fr.step.a) {
    case 'slipknot': {
      const k = ease(t);
      return build(stitch, fr, {
        pose: lerpPose(fr.pre.pose, fr.post.pose, k),
        loops: [{ s: X0, kind: 'new', scale: 0.5 + 0.5 * k, op: clamp(t * 3) }],
        count: 1,
      });
    }
    case 'yo': return clipYo(stitch, fr, t);
    case 'insert': return clipInsert(stitch, fr, t);
    case 'lengthen': return clipLengthen(stitch, fr, t);
    case 'around': return clipAround(stitch, fr, t);
    case 'pull-up': return clipPullUp(stitch, fr, t);
    case 'pull-up-through': return clipSlipStitch(stitch, fr, t);
    case 'draw': return pullThrough(stitch, fr, t, { n: fr.step.n, hasYo: false });
    case 'yo-through': return pullThrough(stitch, fr, t, { n: fr.step.n, hasYo: true });
    case 'drop': return clipDrop(stitch, fr, t);
    case 'grab': return clipGrab(stitch, fr, t);
    case 'strand': return clipStrand(stitch, fr, t);
    case 'ring-wrap': return clipRingWrap(stitch, fr, t);
    case 'ring-close': return clipRingClose(stitch, fr, t);
    case 'done': return clipDone(stitch, fr, t);
    default: return build(stitch, fr, {});
  }
}

/**
 * Several clips ({ dur, scene(t) }) played as one, sped up, with a counter for
 * every groupLen of them. Returns the combined { dur, scene }.
 */
export function sequence(clips, groupLen, times, { word, counter = true, minSpeed = 1.7 } = {}) {
  const total = clips.reduce((s, x) => s + x.dur, 0);
  const speed = Math.max(minSpeed, total / 6500);
  return {
    dur: total / speed,
    scene(t) {
      let ms = clamp(t) * total;
      let i = 0;
      while (i < clips.length - 1 && ms > clips[i].dur) { ms -= clips[i].dur; i += 1; }
      const sc = clips[i].scene(clamp(ms / clips[i].dur));
      if (counter) sc.fx = (sc.fx || '') + G.counterMarkup(Math.floor(i / groupLen) + 1, times, word);
      return sc;
    },
  };
}

/**
 * Frames for a stitch, one per step plus a final "done" frame. Each has
 * dur (ms) and scene(t). Repeat frames replay their sub-steps sped up.
 */
export function prepare(stitch) {
  const { frames } = simulate(stitch);
  let state = initialState(stitch);

  const annotate = (fr) => {
    fr.pre = state;
    fr.post = advance(stitch, state, fr);
    state = fr.post;
    fr.dur = duration(fr);
    fr.scene = (t) => sceneFor(stitch, fr, t);
  };

  for (const fr of frames) {
    if (fr.sub) {
      fr.pre = state;
      fr.sub.forEach(annotate);
      fr.post = state;
      Object.assign(fr, sequence(fr.sub, fr.groupLen, fr.step.times));
    } else {
      annotate(fr);
    }
  }

  const done = { step: { a: 'done' }, index: stitch.steps.length, before: 1, after: 1, at: frames.at(-1)?.at || 0 };
  annotate(done);
  frames.push(done);
  markAims(frames);
  return frames;
}

/**
 * On the post foundation a step may be headed around a post or into a top.
 * Each frame gets `aim`: how the stitch it belongs to goes in (the insert
 * since the last finished stitch, or else the next one).
 */
function markAims(frames) {
  const flat = frames.flatMap((fr) => fr.sub || [fr]);
  // also `loop`: which loop of the stitch that insert goes under, if just one
  const goesIn = (fr) => (fr.step.a === 'around' || fr.step.a === 'insert' ? fr.step : null);
  const mark = (fr, st) => {
    fr.aim = st.a === 'around' ? 'around' : 'insert';
    fr.loop = st.loop || null;
  };
  let next = null;
  for (let i = flat.length - 1; i >= 0; i--) {
    next = goesIn(flat[i]) || next;
    if (next) mark(flat[i], next);
  }
  let cur = null;
  for (const fr of flat) {
    cur = goesIn(fr) || cur;
    if (cur) mark(fr, cur);
    if (fr.pre.anchors.length && !fr.post.anchors.length) cur = null;
  }
}

