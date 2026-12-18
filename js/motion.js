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
    front: '',
    into: null,
  };
}

const cloneState = (s) => ({
  ...s,
  anchors: [...s.anchors],
  built: s.built.map((b) => ({ ...b })),
  baseLinks: [...s.baseLinks],
});

function insertTarget(stitch, st, step, at) {
  const a = G.HOOK_ANGLE;
  const tip = (P, dy) => ({ x: P.x - 2, y: P.y + dy, a });
  if (step.into === 'first' && st.built.length) {
    const P = st.built[0].top;
    return { pose: tip(P, 6), anchor: P, front: G.pointFront(P) };
  }
  if (step.into === 'chain' && st.air) {
    const P = G.airLinkPos(st, 0);
    return { pose: tip(P, 3), anchor: P, front: G.pointFront(P, 7) };
  }
  if (step.into === 'knot' && st.built.length) {
    // the back strand near the top of the long loop just made
    const t = st.built.at(-1).top;
    const P = { x: t.x, y: t.y + 14 };
    return { pose: tip(P, 3), anchor: P, front: G.pointFront(P, 7) };
  }
  const f = stitch.foundation;
  if (step.into === 'link') {
    // a foundation stitch: into a chain, or into the chain at the bottom of the last stitch
    const P = st.baseLinks.at(-1) || G.chainLinkPos(step.link || 0);
    return { pose: tip(P, 3), anchor: P, front: G.pointFront(P, 12) };
  }
  if (f === 'ring') return { pose: G.pose('insert', stitch), anchor: G.anchorPoint(stitch, at), front: G.ringFront() };
  const x = G.targetX(at);
  const top = G.LAYOUTS[f].top;
  const loop = step.loop || stitch.loopOnly;
  if (loop === 'front') {
    // under the front loop only: the tip comes out between the two loops
    return { pose: { x: x - 2, y: top + 3, a }, anchor: { x, y: top + 5 }, front: G.halfLoop(x, top, 'front') };
  }
  if (loop === 'back') {
    return { pose: { x: x - 2, y: top - 1, a }, anchor: { x, y: top - 4 }, front: G.halfLoop(x, top, 'back') };
  }
  if (loop === 'third') {
    // under the horizontal bar just below the top (camel stitch)
    return { pose: { x: x - 2, y: top + 16, a }, anchor: { x, y: top + 16 }, front: G.thirdLoop(x, top) };
  }
  // on the post foundation, a plain insert goes into the top of the stitch
  const anchor = f === 'post' ? { x, y: top + 1 } : G.anchorPoint(stitch, at);
  return { pose: G.pose('insert', stitch, at), anchor, front: G.rowFront(stitch, at) };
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
  const h = (stitch.heights || [])[st.completions] ?? stitch.builtH ?? stitch.facts.height ?? 1;
  const len = h * 15 + 4;
  const ang = (((stitch.fan || [])[st.completions] ?? 0) * Math.PI) / 180;
  const base = anchors.length > 1
    ? { x: anchors.reduce((s, p) => s + p.x, 0) / anchors.length, y: Math.max(...anchors.map((p) => p.y)) }
    : anchors[0];
  let top = { x: base.x + Math.sin(ang) * len, y: base.y - Math.cos(ang) * len };
  // post stitches stand level with the row; spikes reach up to the row above
  if (stitch.foundation === 'post' && !ang) top = { x: base.x, y: G.LAYOUTS.post.top - len + 10 };
  if (stitch.foundation === 'rows') top = { x: base.x, y: G.LAYOUTS.rows.top - len + 3 };
  return { kind, anchors: anchors.map((p) => ({ ...p })), top };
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
    case 'around':
      Object.assign(st, {
        pose: G.pose('around', stitch, at),
        inserted: G.anchorPoint(stitch, at),
        front: s.side === 'front' ? G.postFront(at) : '',
      });
      break;
    case 'pull-up': {
      const p = pre.inserted || G.anchorPoint(stitch, at);
      if (!st.anchors.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 2)) st.anchors.push(p);
      Object.assign(st, { pose: rest({ long: s.long }), inserted: null, front: '' });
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
      Object.assign(st, { pose: rest(), anchors: [], inserted: null, front: '', into: null });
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
      Object.assign(st, { held: { x: p.x, y: p.y, a: pre.pose.a }, pose: G.pose('away', stitch) });
      break;
    }
    case 'grab': {
      // the stitches' tops fold together into the popcorn
      const cx = st.built.reduce((s2, b) => s2 + b.top.x, 0) / st.built.length;
      st.built = st.built.map((b) => ({ ...b, top: { x: cx + (b.top.x - cx) * 0.22, y: b.top.y - 3 } }));
      Object.assign(st, { held: null, pose: rest(), inserted: null, front: '', into: null });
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

const tilt = (p, k) => ({ x: p.x, y: p.y + 3 * k, a: p.a + 8 * k });

/**
 * Assemble a scene from the frame's states. `o` overrides parts of it:
 * pose, loops, wrap, free, legs, legsOp, count, builtK (0..1 from pre to post
 * finished stitches), over, foundation options (made, shift, radius, ...).
 */
function build(stitch, fr, o) {
  const { pre, post } = fr;
  const f = stitch.foundation;
  const sc = {
    pose: o.pose || pre.pose,
    loops: o.loops || loopsList(pre.loops),
    wrap: o.wrap || null,
    free: o.free ? [...o.free] : [],
    legs: o.legs || pre.anchors,
    legsOp: o.legsOp ?? 1,
    count: o.count ?? pre.loops,
    faded: !!o.faded,
    over: o.over || '',
    fx: o.fx || '',
  };
  const held = o.held !== undefined ? o.held : pre.held;
  if (held) sc.free.push({ x: held.x, y: held.y, a: held.a, rx: 7, ry: 17, kind: 'new' });

  const k = o.builtK ?? 0;
  if (f === 'chain') {
    sc.found = G.chainFoundation(o.made ?? pre.made, o.shift || 0, pre.baseLinks)
      + G.builtMarkup(pre.built, k > 0 ? post.built : pre.built, k);
  } else if (f === 'ring') {
    sc.found = G.ringFoundation({
      radius: o.radius ?? (pre.ringClosed ? 10 : 36),
      draw: o.draw ?? (pre.ringDrawn ? 1 : 0),
      sc: pre.ringSc,
      pull: o.pull ?? (pre.ringClosed ? 1 : 0),
      highlight: !!o.highlight,
    });
  } else {
    const targets = o.targets ?? [fr.at];
    const airOp = post.air < pre.air ? 1 - k : 1;
    sc.found = G.rowFoundation(stitch, targets, fr.aim, fr.loop)
      + G.builtMarkup(pre.built, k > 0 ? post.built : pre.built, k)
      + G.airMarkup(pre, pre.air, airOp);
  }
  if (stitch.strands) {
    const n = o.strands ?? pre.strands;
    const g = lerp(pre.gather, post.gather, o.gatherK ?? 0);
    sc.over += G.strandsMarkup(n, g, o.lastStrandOp ?? 1);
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
  const n = t > 0.85 ? post.loops : pre.loops; // a picked-up loop joins the hook at the end
  return build(stitch, fr, { pose, loops: loopsList(n), count: n, over: t > 0.3 ? post.front : '', highlight: true });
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
  return build(stitch, fr, { pose, over: post.front });
}

function clipPullUp(stitch, fr, t) {
  const { pre, post } = fr;
  const A = 0.3;
  if (t < A) {
    const slide = ease(seg(t, 0, A * 0.6));
    const p = ease(seg(t, 0.04, A));
    const loops = Array.from({ length: pre.loops }, (_, i) => ({ s: X0 + DX * (i + slide) }));
    return build(stitch, fr, {
      pose: tilt(pre.pose, Math.sin(Math.PI * seg(t, 0, A))),
      loops,
      wrap: { s: X0, p },
      over: pre.front,
      count: pre.loops + (p > 0.6 ? 1 : 0),
      highlight: true,
    });
  }
  return build(stitch, fr, {
    pose: lerpPose(pre.pose, post.pose, ease(seg(t, A, 1))),
    loops: loopsList(post.loops, 'new'),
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

  const loops = [];
  const free = [];
  let wrap = null;
  if (hasYo && t < A) wrap = { s: X0, p: ease(seg(t, 0.04, A)) };
  else loops.push({ s: X0, kind: 'new' });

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
        if (morph) {
          free.push({ ...pt, a: lerp(pose.a, morph.a, dq), rx: lerp(6, morph.rx, dq), ry: lerp(14, morph.ry, dq), kind: 'new' });
          if (morph.shift) shift = dq;
        } else if (dq < 1) {
          free.push({ ...pt, a: pose.a, rx: 6 * (1 - dq * 0.5), ry: 14 * (1 - dq * 0.5), op: 1 - dq, kind: 'through' });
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
  const sub = { ...fr, pre: { ...pre, ...mid, front: '' }, post };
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
      free: [{ ...p, a: lerp(pre.held.a, pre.pose.a, k), rx: lerp(7, 6, k), ry: lerp(17, 14, k), kind: 'new' }],
      over: pre.front,
      count: 0,
    });
  }
  return build(stitch, fr, {
    pose: lerpPose(pre.pose, post.pose, ease(seg(t, A, 1))),
    loops: loopsList(1, 'new'),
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
      const total = fr.sub.reduce((s, x) => s + x.dur, 0);
      const speed = Math.max(1.7, total / 6500);
      const iterations = fr.step.times;
      fr.dur = total / speed;
      fr.scene = (t) => {
        let ms = clamp(t) * total;
        let i = 0;
        while (i < fr.sub.length - 1 && ms > fr.sub[i].dur) { ms -= fr.sub[i].dur; i += 1; }
        const sc = fr.sub[i].scene(clamp(ms / fr.sub[i].dur));
        sc.fx = (sc.fx || '') + G.counterMarkup(Math.floor(i / fr.groupLen) + 1, iterations);
        return sc;
      };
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

