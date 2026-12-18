// Step-by-step illustrations and the animated player.
//
// Each step is a small state (see js/stitches.js). One renderer draws the
// foundation (a row of stitches, a chain, a ring or posts), the hook with its
// loops, and an arrow for the action. The hook is a persistent element moved
// with a CSS transition, so stepping through frames animates it.

import { simulate, fill } from './stitches.js';
import { glyph, U } from './symbols.js';

const W = 360;
const H = 240;
const S = 48; // spacing between stitches in the row
const HOOK_ANGLE = -28;
const LOOP_X0 = 22; // first loop's distance from the hook tip
const LOOP_DX = 14; // spacing between loops on the hook
const POST_H = 104; // height of a post in the post-stitch foundation

const r = (n) => Math.round(n * 10) / 10;

/** Layout for each foundation type: where the row sits and where the hook goes. */
const LAYOUTS = {
  row: { top: 168 },
  post: { top: 120 },
  chain: { top: 150 },
  ring: { top: 172 },
};

const targetX = (at) => W / 2 + at * S;

function hookPose(kind, frame, stitch) {
  const L = LAYOUTS[stitch.foundation];
  const x = targetX(frame.at);
  switch (kind) {
    case 'chain': return { x: 232, y: L.top, a: -18 };
    case 'insert':
      if (stitch.foundation === 'ring') return { x: 176, y: L.top + 4, a: HOOK_ANGLE };
      return { x: x - 2, y: L.top + 8, a: HOOK_ANGLE };
    case 'around': return { x: x + 4, y: L.top + 62, a: HOOK_ANGLE };
    case 'away': return { x: 236, y: 64, a: HOOK_ANGLE };
    case 'done': {
      const h = symbolHeight(stitch.symbol) * 1.5;
      const dx = targetX(stitch.doneSpan || 0);
      return { x: dx + 22, y: L.top - 4 - h - 6, a: HOOK_ANGLE };
    }
    default: // above the work
      if (stitch.foundation === 'ring') return { x: 186, y: 96, a: HOOK_ANGLE };
      return { x: x - 2, y: L.top - 58, a: HOOK_ANGLE };
  }
}

function symbolHeight(spec) {
  switch (spec.kind) {
    case 'tall': return spec.h * U;
    case 'post': case 'shell': case 'bobble': return 3 * U;
    case 'puff': return 2 * U + 9;
    case 'ring': return 42;
    case 'slst': return 9;
    case 'chain': return 11;
    default: return U + 2;
  }
}

// ---------- foundations ----------

function rowFoundation(stitch, targets) {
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

function chainFoundation(frame) {
  const y = LAYOUTS.chain.top;
  const count = 2 + frame.made;
  let s = `<path class="yarn tail" d="M${232 - 22 - (count - 1) * 24 - 14},${y} q-20,6 -34,26"/>`;
  for (let k = count - 1; k >= 0; k--) {
    const isNew = k === 0 && frame.made > 0 && (frame.step.a === 'draw' || frame.step.a === 'repeat' || frame.step.a === 'done');
    s += `<ellipse class="chainlink${isNew ? ' new' : ''}" cx="${232 - 22 - k * 24}" cy="${y}" rx="12" ry="6.5"/>`;
  }
  return s;
}

function ringFoundation(closed, highlight) {
  const cx = W / 2;
  const cy = LAYOUTS.ring.top;
  if (closed) {
    let s = `<circle class="ring" cx="${cx}" cy="${cy}" r="10"/>`;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      s += `<ellipse class="ringst" cx="${r(cx + Math.cos(a) * 26)}" cy="${r(cy + Math.sin(a) * 26)}" rx="9" ry="6" transform="rotate(${r((a * 180) / Math.PI + 90)} ${r(cx + Math.cos(a) * 26)} ${r(cy + Math.sin(a) * 26)})"/>`;
    }
    s += `<path class="yarn tail" d="M${cx - 6},${cy + 8} q-30,30 -70,40"/>`;
    return s;
  }
  return `<path class="yarn tail" d="M${cx - 20},${cy + 30} q-30,20 -80,26"/>
    <circle class="ring${highlight ? ' target' : ''}" cx="${cx}" cy="${cy}" r="36"/>`;
}

// ---------- hook ----------

/**
 * The hook in its own coordinates: tip at (0,0), shaft along +x.
 * loops: array of 'plain' | 'new' | 'through'
 */
function hookInner(loops, { yarn = true } = {}) {
  let back = '';
  let front = '';
  loops.forEach((kind, i) => {
    const x = LOOP_X0 + i * LOOP_DX;
    const cls = `loop ${kind}`;
    back += `<ellipse class="${cls}" cx="${x}" cy="0" rx="6" ry="14"/>`;
    front += `<path class="${cls}" d="M${x},-14 A6,14 0 0 1 ${x},14"/>`;
  });
  const lastX = LOOP_X0 + Math.max(0, loops.length - 1) * LOOP_DX;
  const yarnPath = yarn && loops.length
    ? `<path class="yarn working" d="M${LOOP_X0},14 C${LOOP_X0 + 30},60 ${lastX + 120},70 ${lastX + 260},40"/>`
    : '';
  return `${yarnPath}<g class="loops-back">${back}</g>
    <line class="shaft" x1="10" y1="0" x2="340" y2="0"/>
    <path class="tip" d="M12,-5.5 L2,-5.5 Q-5,-5.5 -5,0 Q-5,5.5 2,5.5 L4,5.5 L8,1 L13,1 Z"/>
    <path class="throat" d="M4,5.5 L9,1"/>
    <g class="loops-front">${front}</g>`;
}

function loopKinds(total, { fresh = 0, through = 0 } = {}) {
  const arr = [];
  for (let i = 0; i < total; i++) {
    if (i < fresh) arr.push('new');
    else if (i < fresh + through) arr.push('through');
    else arr.push('plain');
  }
  return arr;
}

// ---------- arrows (in hook coordinates where noted) ----------

const arrow = (d) => `<path class="arrow" pathLength="1" d="${d}" marker-end="url(#arrowhead)"/>`;

function yoArrow() {
  // over the top of the hook, back to front (hook coordinates)
  return arrow('M34,-30 C14,-46 -18,-30 -14,6');
}

function throughArrow(n) {
  const from = LOOP_X0 + n * LOOP_DX + 2;
  return arrow(`M${from},-24 Q${from / 2},-34 -6,-18`);
}

// ---------- frame rendering ----------

function describe(frame, stitch) {
  const st = frame.step;
  const f = stitch.foundation;
  const out = { pose: 'above', loops: [], hookFx: '', fx: '', over: '', targets: [frame.at], foundation: '' };

  if (f === 'chain') out.pose = 'chain';

  switch (st.a) {
    case 'slipknot':
      out.loops = loopKinds(1, { fresh: 1 });
      break;
    case 'yo':
      out.loops = loopKinds(frame.after, { fresh: st.n || 1 });
      out.hookFx = yoArrow();
      break;
    case 'insert': {
      out.pose = 'insert';
      out.loops = loopKinds(frame.after);
      const p = hookPose('insert', frame, stitch);
      out.fx = arrow(`M${p.x - 54},${p.y - 70} Q${p.x - 44},${p.y - 20} ${p.x - 10},${p.y - 6}`);
      if (f === 'row') {
        const x = targetX(frame.at);
        const top = LAYOUTS.row.top;
        out.over = `<path class="top target" d="M${x - 20},${top} A20,7 0 0 0 ${x + 20},${top}"/>`;
      }
      if (f === 'ring') {
        out.over = `<path class="ring target" d="M${W / 2 - 36},${LAYOUTS.ring.top} A36,36 0 0 0 ${W / 2 + 36},${LAYOUTS.ring.top}"/>`;
      }
      break;
    }
    case 'around': {
      out.pose = 'around';
      out.loops = loopKinds(frame.after);
      const x = targetX(frame.at);
      const y = LAYOUTS.post.top + 62;
      if (st.side === 'front') {
        // the post passes in front of the hook
        out.over = `<rect class="post target" x="${x - 8}" y="${LAYOUTS.post.top + 6}" width="16" height="${POST_H}" rx="7"/>`;
        out.fx = arrow(`M${x - 40},${y + 26} C${x - 20},${y + 6} ${x + 20},${y + 6} ${x + 40},${y + 26}`);
      } else {
        out.fx = arrow(`M${x + 40},${y + 26} C${x + 20},${y + 6} ${x - 20},${y + 6} ${x - 40},${y + 26}`);
      }
      break;
    }
    case 'pull-up':
    case 'pull-up-through': {
      out.loops = loopKinds(frame.after, { fresh: 1 });
      const p = hookPose('above', frame, stitch);
      const from = f === 'ring'
        ? { x: W / 2, y: LAYOUTS.ring.top - 36 }
        : f === 'post'
          ? { x: targetX(frame.at), y: LAYOUTS.post.top + 60 }
          : { x: targetX(frame.at), y: LAYOUTS.row.top };
      // the hook tip carries the loop, which sits about LOOP_X0 along the shaft
      const a = (HOOK_ANGLE * Math.PI) / 180;
      const lx = p.x + Math.cos(a) * LOOP_X0;
      const ly = p.y + Math.sin(a) * LOOP_X0 + 12;
      out.fx = `<path class="pulled" d="M${from.x - 5},${from.y} C${from.x - 12},${(from.y + ly) / 2} ${lx - 10},${ly + 30} ${lx - 4},${ly}
          M${from.x + 5},${from.y} C${from.x + 12},${(from.y + ly) / 2} ${lx + 10},${ly + 30} ${lx + 4},${ly}"/>`;
      out.fx += arrow(`M${from.x + 34},${from.y - 4} L${from.x + 34},${ly + 16}`);
      if (st.a === 'pull-up-through') out.hookFx = throughArrow(1);
      break;
    }
    case 'draw':
      out.loops = loopKinds(frame.before, { fresh: 1, through: st.n });
      out.hookFx = throughArrow(st.n + 1);
      break;
    case 'yo-through':
      out.loops = loopKinds(frame.before + 1, { fresh: 1, through: st.n });
      out.hookFx = throughArrow(st.n + 1);
      break;
    case 'repeat':
      out.loops = loopKinds(frame.after);
      out.fx = `<g class="badge-repeat"><circle cx="58" cy="54" r="30"/><text x="58" y="63" text-anchor="middle">×${st.times}</text></g>`;
      break;
    case 'ring-wrap':
      out.pose = 'away';
      out.loops = [];
      out.targets = [];
      out.foundation = ringFoundation(false, true);
      out.fx = arrow(`M${W / 2 + 52},${LAYOUTS.ring.top + 10} A52,52 0 1 1 ${W / 2 + 40},${LAYOUTS.ring.top + 36}`);
      break;
    case 'ring-close':
      out.loops = loopKinds(1);
      out.foundation = ringFoundation(true);
      out.fx = arrow(`M${W / 2 - 90},${LAYOUTS.ring.top + 52} L${W / 2 - 140},${LAYOUTS.ring.top + 62}`);
      break;
    case 'done':
      out.pose = f === 'chain' ? 'chain' : 'done';
      out.loops = loopKinds(1);
      out.targets = [];
      if (f === 'ring') {
        out.foundation = ringFoundation(true);
      } else if (f !== 'chain') {
        const x = targetX(stitch.doneSpan || 0);
        out.fx = `<g class="done-sym" transform="translate(${x} ${LAYOUTS[f].top - 4}) scale(1.5)">${glyph(stitch.symbol)}</g>`;
      }
      break;
    default:
      out.loops = loopKinds(frame.after);
  }

  if (!out.foundation) {
    if (f === 'chain') out.foundation = chainFoundation(frame);
    else if (f === 'ring') out.foundation = ringFoundation(false, st.a === 'insert');
    else out.foundation = rowFoundation(stitch, st.a === 'done' ? [] : out.targets);
  }
  return out;
}

const SVG_SHELL = `
<svg class="stage-svg" viewBox="0 0 ${W} ${H}" role="img">
  <defs>
    <marker id="arrowhead" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" class="arrowhead"/>
    </marker>
  </defs>
  <g class="L-found"></g>
  <g class="L-hook"><g class="L-hook-inner"></g><g class="L-hook-fx"></g></g>
  <g class="L-over"></g>
  <g class="L-fx"></g>
</svg>`;

/**
 * Build an animated step player inside `root`.
 * Returns { go(index), stop(), frames }.
 */
export function createPlayer(root, stitch, terms, { onFrame } = {}) {
  const { frames } = simulate(stitch);
  frames.push({ step: { a: 'done' }, index: stitch.steps.length, before: 1, after: 1, at: 0, made: frames.at(-1)?.made || 0 });

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.innerHTML = `
    <div class="player">
      <div class="stage">${SVG_SHELL}</div>
      <div class="caption" aria-live="polite">
        <div class="caption-top"><span class="step-num"></span><span class="loops-badge"></span></div>
        <p class="step-text"></p>
      </div>
      <div class="controls">
        <button class="btn-icon" data-act="prev" aria-label="Previous step">${ICONS.prev}</button>
        <button class="btn-icon btn-play" data-act="play" aria-label="Play">${ICONS.play}</button>
        <button class="btn-icon" data-act="next" aria-label="Next step">${ICONS.next}</button>
      </div>
      <div class="dots" role="tablist" aria-label="Steps">
        ${frames.map((_, i) => `<button class="dot" role="tab" data-i="${i}" aria-label="Step ${i + 1}"></button>`).join('')}
      </div>
    </div>`;

  const svg = root.querySelector('svg');
  const L = (c) => svg.querySelector(`.L-${c}`);
  const hook = L('hook');
  const playBtn = root.querySelector('.btn-play');
  const dots = [...root.querySelectorAll('.dot')];
  let current = -1;
  let timer = null;
  let playing = false;

  function render(i) {
    const frame = frames[i];
    const d = describe(frame, stitch);
    const pose = hookPose(d.pose, frame, stitch);
    const isFirst = current === -1;
    current = i;

    L('found').innerHTML = d.foundation;
    L('hook-inner').innerHTML = hookInner(d.loops, { yarn: frame.step.a !== 'ring-wrap' });
    L('hook-fx').innerHTML = d.hookFx;
    L('over').innerHTML = d.over;
    L('fx').innerHTML = d.fx;
    hook.classList.toggle('faded', d.pose === 'away');
    if (isFirst) hook.style.transition = 'none';
    hook.style.transform = `translate(${pose.x}px, ${pose.y}px) rotate(${pose.a}deg)`;
    if (isFirst) { hook.getBoundingClientRect(); hook.style.transition = ''; }

    const isDone = frame.step.a === 'done';
    const name = stitch[terms].name.toLowerCase();
    root.querySelector('.step-num').textContent = isDone ? 'Finished' : `Step ${i + 1} of ${frames.length - 1}`;
    root.querySelector('.step-text').textContent = isDone
      ? `That’s one ${name}! The coloured shape is how it looks on a chart.`
      : fill(frame.step.cap, terms);
    const loops = frame.step.a === 'ring-wrap' ? null : frame.after;
    const badge = root.querySelector('.loops-badge');
    badge.textContent = loops == null ? '' : `${loops} loop${loops === 1 ? '' : 's'} on hook`;
    badge.hidden = loops == null;
    svg.setAttribute('aria-label', isDone ? `Finished ${name}` : fill(frame.step.cap, terms));
    dots.forEach((el, k) => el.setAttribute('aria-selected', String(k === i)));
    onFrame?.(i, frame);
  }

  function schedule() {
    clearTimeout(timer);
    if (!playing) return;
    const isDone = frames[current].step.a === 'done';
    timer = setTimeout(() => {
      go((current + 1) % frames.length, true);
      schedule();
    }, isDone ? 3200 : 2400);
  }

  function setPlaying(on) {
    playing = on;
    playBtn.innerHTML = on ? ICONS.pause : ICONS.play;
    playBtn.setAttribute('aria-label', on ? 'Pause' : 'Play');
    schedule();
  }

  function go(i, fromTimer = false) {
    render(Math.max(0, Math.min(frames.length - 1, i)));
    if (!fromTimer && playing) schedule();
  }

  root.querySelector('.controls').addEventListener('click', (e) => {
    const act = e.target.closest('button')?.dataset.act;
    if (act === 'prev') { setPlaying(false); go(current - 1); }
    if (act === 'next') { setPlaying(false); go(current + 1); }
    if (act === 'play') {
      if (!playing && current === frames.length - 1) go(0);
      setPlaying(!playing);
    }
  });
  root.querySelector('.dots').addEventListener('click', (e) => {
    const i = e.target.closest('.dot')?.dataset.i;
    if (i != null) { setPlaying(false); go(Number(i)); }
  });

  // swipe left/right on the illustration
  let x0 = null;
  const stage = root.querySelector('.stage');
  stage.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 40) { setPlaying(false); go(current + (dx < 0 ? 1 : -1)); }
  });

  render(0);
  setPlaying(!reduceMotion);

  return {
    frames,
    go: (i) => { setPlaying(false); go(i); },
    stop: () => { clearTimeout(timer); playing = false; },
  };
}

const ICONS = {
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="fill" d="M8 5v14l11-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="fill" d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
};
