// Scene geometry and drawing for the step animations.
//
// A scene is a plain object describing one moment of a step: where the hook is,
// which loops sit on it (by distance along the shaft), loops that have dropped
// off, the yarn being wrapped, and the "legs" of the stitch being formed (the
// strands from the fabric up to the hook). drawScene() turns it into SVG.

import { glyph } from './symbols.js';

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
};

export const targetX = (at) => W / 2 + at * S;
const r = (n) => Math.round(n * 10) / 10;

// ---------- poses ----------

const rad = (deg) => (deg * Math.PI) / 180;
/** Unit vector along the shaft, from the tip toward the handle. */
export const shaftDir = (a) => ({ x: Math.cos(rad(a)), y: Math.sin(rad(a)) });

/** A point given in hook coordinates (tip at 0,0; shaft along +x) in world coordinates. */
export function toWorld(p, lx, ly) {
  const c = Math.cos(rad(p.a));
  const s = Math.sin(rad(p.a));
  return { x: p.x + lx * c - ly * s, y: p.y + lx * s + ly * c };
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
      const extra = Math.max(0, (stitch.facts?.height || 0) - 3) * 14 + (opts.long ? 14 : 0);
      return { x: x - 2, y: top - 58 - extra, a };
    }
  }
}

export function lerpPose(p, q, k) {
  return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, a: p.a + (q.a - p.a) * k };
}

/** Where a stitch's legs start: the top of the stitch, the ring centre, or the post. */
export function anchorPoint(stitch, at) {
  const f = stitch.foundation;
  const top = LAYOUTS[f].top;
  if (f === 'ring') return { x: W / 2, y: top + 2 };
  if (f === 'post') return { x: targetX(at), y: top + 64 };
  return { x: targetX(at), y: top + 1 };
}

// ---------- foundations ----------

export function rowFoundation(stitch, targets) {
  const top = LAYOUTS[stitch.foundation].top;
  const tall = stitch.foundation === 'post';
  let s = '';
  for (let i = -2; i <= 2; i++) {
    const x = targetX(i);
    const isT = targets.includes(i);
    const postH = tall ? POST_H : 64;
    s += `<rect class="post${isT && tall ? ' target' : ''}" x="${x - 8}" y="${top + 6}" width="16" height="${postH}" rx="7"/>`;
    s += `<ellipse class="top${isT && !tall ? ' target' : ''}" cx="${x}" cy="${top}" rx="20" ry="7"/>`;
  }
  return s;
}

/** The front strand of a stitch top, drawn over the hook so it looks inserted. */
export function rowFront(stitch, at) {
  const x = targetX(at);
  const top = LAYOUTS[stitch.foundation].top;
  return `<path class="top target" d="M${x - 20},${top} A20,7 0 0 0 ${x + 20},${top}"/>`;
}

export const postFront = (at) =>
  `<rect class="post target" x="${targetX(at) - 8}" y="${LAYOUTS.post.top + 6}" width="16" height="${POST_H}" rx="7"/>`;

/** made: chains made so far; shift: 0..1 slide one link to the left. */
export function chainFoundation(made, shift = 0) {
  const y = LAYOUTS.chain.top;
  const x0 = 210 - shift * 24;
  let s = '';
  const leftEnd = made ? x0 - (made - 1) * 24 - 12 : 218;
  s += `<path class="yarn tail" d="M${r(leftEnd)},${made ? y : y + 6} q-20,6 -34,26"/>`;
  for (let k = made - 1; k >= 0; k--) {
    s += `<ellipse class="chainlink" cx="${r(x0 - k * 24)}" cy="${y}" rx="12" ry="6.5"/>`;
  }
  return s;
}

/**
 * The magic ring. radius shrinks when it closes; draw (0..1) draws the ring in;
 * sc = stitches worked into it so far; pull (0..1) lengthens the tail as it is pulled.
 */
export function ringFoundation({ radius = 36, draw = 1, sc = 0, pull = 0, highlight = false } = {}) {
  const cx = W / 2;
  const cy = LAYOUTS.ring.top;
  const tailStart = { x: cx - radius * 0.55, y: cy + radius * 0.85 };
  let s = `<path class="yarn tail" d="M${r(tailStart.x)},${r(tailStart.y)} q-30,${r(20 + pull * 6)} ${r(-80 - pull * 60)},${r(26 + pull * 10)}"/>`;
  s += `<circle class="ring${highlight ? ' target' : ''}" cx="${cx}" cy="${cy}" r="${r(radius)}" pathLength="1"
    style="stroke-dasharray:1;stroke-dashoffset:${r(1 - draw)}"/>`;
  for (let k = 0; k < sc; k++) {
    const ang = -Math.PI / 2 + (k / 6) * Math.PI * 2;
    const rr = radius + 13;
    const px = r(cx + Math.cos(ang) * rr);
    const py = r(cy + Math.sin(ang) * rr);
    s += `<ellipse class="ringst" cx="${px}" cy="${py}" rx="9" ry="6" transform="rotate(${r((ang * 180) / Math.PI + 90)} ${px} ${py})"/>`;
  }
  return s;
}

/** The part of the ring the hook passes under when it goes into the ring. */
export function ringFront() {
  const cx = W / 2;
  const cy = LAYOUTS.ring.top;
  const p = (deg) => `${r(cx + Math.cos(rad(deg)) * 36)},${r(cy + Math.sin(rad(deg)) * 36)}`;
  return `<path class="ring target" d="M${p(-70)} A36,36 0 0 1 ${p(20)}"/>`;
}

// ---------- finished stitches, air chains, strands ----------

export const lerpPt = (p, q, k) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k });

/** A small front strand drawn over the hook when it goes into a stitch top or a chain. */
export function pointFront(p, w = 11) {
  return `<path class="top target thin" d="M${r(p.x - w)},${r(p.y)} A${w},${r(w * 0.42)} 0 0 0 ${r(p.x + w)},${r(p.y)}"/>`;
}

function builtShape(b, top) {
  const a0 = b.anchors[0];
  switch (b.kind) {
    case 'slst':
      return `<ellipse class="built-cap" cx="${r(a0.x)}" cy="${r(a0.y - 3)}" rx="9" ry="4"/>`;
    case 'picot': {
      let s = `<path class="built-link" d="M${r(a0.x)},${r(a0.y)} L${r(top.x)},${r(top.y + 8)}"/>`;
      [-150, -90, -30].forEach((deg) => {
        const a = (deg * Math.PI) / 180;
        const cx = r(top.x + Math.cos(a) * 9);
        const cy = r(top.y + Math.sin(a) * 9);
        s += `<ellipse class="built-link" cx="${cx}" cy="${cy}" rx="6" ry="4" transform="rotate(${deg + 90} ${cx} ${cy})"/>`;
      });
      return s;
    }
    case 'cluster': {
      const mx = (a0.x + top.x) / 2;
      const my = (a0.y + top.y) / 2;
      const len = Math.hypot(top.x - a0.x, top.y - a0.y);
      const ang = (Math.atan2(top.x - a0.x, a0.y - top.y) * 180) / Math.PI;
      return `<g transform="rotate(${r(ang)} ${r(mx)} ${r(my)})">
        <ellipse class="built-body" cx="${r(mx)}" cy="${r(my)}" rx="13" ry="${r(len / 2)}"/>
        <path class="built-rib" d="M${r(mx - 5)},${r(my - len / 2 + 5)} Q${r(mx - 9)},${r(my)} ${r(mx - 5)},${r(my + len / 2 - 5)}
          M${r(mx + 5)},${r(my - len / 2 + 5)} Q${r(mx + 9)},${r(my)} ${r(mx + 5)},${r(my + len / 2 - 5)}"/>
      </g><ellipse class="built-cap" cx="${r(top.x)}" cy="${r(top.y)}" rx="10" ry="4"/>`;
    }
    default: {
      const d = b.anchors.map((a) => `M${r(a.x)},${r(a.y)} L${r(top.x)},${r(top.y)}`).join(' ');
      return `<path class="built-out" d="${d}"/><path class="built-in" d="${d}"/>
        <ellipse class="built-cap" cx="${r(top.x)}" cy="${r(top.y)}" rx="10" ry="4"/>`;
    }
  }
}

/** Finished stitches. Ones only in `after` fade in with k; others move from their old shape. */
export function builtMarkup(before, after, k) {
  return after.map((b, i) => {
    const p = before[i];
    const top = p ? lerpPt(p.top, b.top, k) : b.top;
    const op = p ? 1 : k;
    if (op <= 0.01) return '';
    return `<g class="built" opacity="${r(op)}">${builtShape(b, top)}</g>`;
  }).join('');
}

/** Chains worked in the air (V-stitch spaces, picots), stacked up from airBase. */
export function airLinkPos(st, k) {
  return { x: st.airBase.x + 2, y: st.airBase.y - 10 - k * 15 };
}
export function airMarkup(st, count, op = 1) {
  if (!count || op <= 0.01) return '';
  let s = '';
  for (let k = 0; k < count; k++) {
    const p = airLinkPos(st, k);
    s += `<ellipse class="airlink" cx="${r(p.x)}" cy="${r(p.y)}" rx="5.5" ry="8.5"/>`;
  }
  return `<g opacity="${r(op)}">${s}</g>`;
}

/** Butterfly strands: n chain strands over the gap; gather pinches them in the middle. */
export function strandsMarkup(n, gather, lastOp = 1) {
  const cx = targetX(0);
  const top = LAYOUTS.row.top;
  let s = '';
  for (let k = 0; k < n; k++) {
    const yk = top - 9 - k * 8;
    const pinch = yk + (top - 14 - yk) * gather;
    const cy = yk - 3 - gather * (10 + k * 5);
    const op = k === n - 1 ? lastOp : 1;
    const drop = (1 - op) * -14;
    s += `<path class="strand" opacity="${r(op)}" transform="translate(0 ${r(drop)})"
      d="M${cx - 74},${top - 3} Q${cx - 38},${r(cy)} ${cx},${r(pinch)} Q${cx + 38},${r(cy)} ${cx + 74},${top - 3}"/>`;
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

export function counterMarkup(i, n) {
  return `<g class="counter"><rect x="10" y="10" width="112" height="30" rx="15"/>
    <text x="66" y="30" text-anchor="middle">Repeat ${i} of ${n}</text></g>`;
}

// ---------- the hook and yarn ----------

function loopMarkup(l) {
  const sc = l.scale ?? 1;
  const op = l.op ?? 1;
  const cls = `loop ${l.kind || 'plain'}`;
  const rx = r(6 * sc);
  const ry = r(14 * sc);
  const s = r(l.s);
  return {
    back: `<ellipse class="${cls}" cx="${s}" cy="0" rx="${rx}" ry="${ry}" opacity="${r(op)}"/>`,
    front: `<path class="${cls}" opacity="${r(op)}" d="M${s},${-ry} A${rx},${ry} 0 0 1 ${s},${ry}"/>`,
  };
}

/** Yarn wrapping over the hook head at distance s along the shaft; p from 0 to 1. */
function wrapMarkup(s, p) {
  const back = Math.min(1, p * 2);
  const front = Math.max(0, p * 2 - 1);
  return {
    back: `<path class="loop new" pathLength="1" style="stroke-dasharray:1;stroke-dashoffset:${r(1 - back)}"
      d="M${s},14 A6,14 0 0 1 ${s},-14"/>`,
    front: front > 0
      ? `<path class="loop new" pathLength="1" style="stroke-dasharray:1;stroke-dashoffset:${r(1 - front)}"
      d="M${s},-14 A6,14 0 0 1 ${s},14"/>`
      : '',
  };
}

function hookMarkup(sc) {
  const p = sc.pose;
  let back = '';
  let front = '';
  for (const l of sc.loops) {
    const m = loopMarkup(l);
    back += m.back;
    front += m.front;
  }
  if (sc.wrap) {
    const m = wrapMarkup(sc.wrap.s, sc.wrap.p);
    back += m.back;
    front += m.front;
  }
  return `<g transform="translate(${r(p.x)} ${r(p.y)}) rotate(${r(p.a)})">
    <g class="loops-back">${back}</g>
    <line class="shaft" x1="10" y1="0" x2="340" y2="0"/>
    <path class="tip" d="M12,-5.5 L2,-5.5 Q-5,-5.5 -5,0 Q-5,5.5 2,5.5 L4,5.5 L8,1 L13,1 Z"/>
    <path class="throat" d="M4,5.5 L9,1"/>
    <g class="loops-front">${front}</g>
  </g>`;
}

/** The working yarn, from the newest loop (or the ring) off to the ball. */
function workingYarn(sc) {
  let from;
  if (sc.wrap) from = toWorld(sc.pose, sc.wrap.s, 14);
  else if (sc.loops.length) {
    const first = sc.loops.reduce((m, l) => (l.s < m.s ? l : m), sc.loops[0]);
    from = toWorld(sc.pose, first.s, 14);
  } else if (sc.yarnFrom) from = sc.yarnFrom;
  else return '';
  return `<path class="yarn working" d="M${r(from.x)},${r(from.y)} C${r(from.x + 24)},${r(from.y + 46)} ${r(BALL.x - 90)},${r(BALL.y + 8)} ${BALL.x},${BALL.y}"/>`;
}

/** Two strands from each anchor up to the hook: the stitch being formed. */
function legsMarkup(sc) {
  if (!sc.legs?.length || (sc.legsOp ?? 1) <= 0) return '';
  const a = toWorld(sc.pose, LOOP_X0 - 3, 9);
  const b = toWorld(sc.pose, LOOP_X0 + 5, 12);
  let s = '';
  for (const g of sc.legs) {
    const midY = (g.y + a.y) / 2;
    s += `<path d="M${r(g.x - 4)},${r(g.y)} C${r(g.x - 9)},${r(midY)} ${r(a.x - 6)},${r(a.y + 16)} ${r(a.x)},${r(a.y)}"/>`;
    s += `<path d="M${r(g.x + 4)},${r(g.y)} C${r(g.x + 9)},${r(midY)} ${r(b.x + 6)},${r(b.y + 16)} ${r(b.x)},${r(b.y)}"/>`;
  }
  return `<g class="legs" opacity="${r(sc.legsOp ?? 1)}">${s}</g>`;
}

/** Loops that have come off the hook, drawn in world coordinates. */
function freeMarkup(sc) {
  return (sc.free || []).map((l) =>
    `<ellipse class="loop ${l.kind || 'through'}" transform="translate(${r(l.x)} ${r(l.y)}) rotate(${r(l.a)})"
      rx="${r(l.rx)}" ry="${r(l.ry)}" opacity="${r(l.op ?? 1)}"/>`).join('');
}

/** Render a scene into the player's SVG layers. */
export function drawScene(svg, sc, cache) {
  const set = (cls, html) => {
    if (cache[cls] === html) return;
    cache[cls] = html;
    svg.querySelector(`.L-${cls}`).innerHTML = html;
  };
  set('found', sc.found || '');
  set('back', freeMarkup(sc) + legsMarkup(sc) + workingYarn(sc));
  set('hook', hookMarkup(sc));
  set('over', sc.over || '');
  set('fx', sc.fx || '');
  svg.querySelector('.L-hook').classList.toggle('faded', !!sc.faded);
}

export const SVG_SHELL = `
<svg class="stage-svg" viewBox="0 0 ${W} ${H}" role="img">
  <g class="L-found"></g>
  <g class="L-back"></g>
  <g class="L-hook"></g>
  <g class="L-over"></g>
  <g class="L-fx"></g>
</svg>`;
