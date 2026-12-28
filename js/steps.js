// The animated step player.
//
// Each step plays as a short motion clip (see js/motion.js): the hook moves,
// yarn wraps over it and loops slide off. Autoplay runs through the steps;
// tapping a step, a dot or the back/next buttons plays just that step.
//
// The picture is a 3D view you can drag to turn (js/stage3d.js, loaded when it's
// first needed) or a flat SVG drawing. The 2D/3D switch picks one and the choice
// is remembered. Without WebGL the drawing is always flat and the switch is hidden.
// Knitting and embroidery have flat drawings only.

import { fill, CRAFT_BY_ID } from './crafts.js';
import { prepare } from './motion.js';
import { svgShell, drawScene, drawOverlay, EMPTY } from './scene.js';
import * as knitting from './knit-motion.js';
import * as embroidery from './embroidery-motion.js';

// What each craft's animations need: prepare(stitch) makes the frames, draw()
// puts a moment of one into the picture, and badge() is the count above the caption.
const ENGINES = {
  crochet: {
    prepare,
    draw: drawScene,
    badge: (sc) => (sc.count == null ? '' : `${sc.count} loop${sc.count === 1 ? '' : 's'} on hook`),
    has3D: true,
  },
  knitting,
  embroidery,
};

const HOLD_MS = 900; // pause on the end of each step during autoplay
const SETTLE_MS = 800; // how long yarn may go on swinging after a step
const WAIT_3D_MS = 1500; // how long to wait for the 3D code before starting flat

let stage3D; // a promise for the shared 3D stage, or null where it can't run
const load3D = () => {
  stage3D ||= import('./stage3d.js').then((m) => m.getStage()).catch((err) => {
    console.warn('3D view unavailable, using the flat one', err);
    stage3D = null; // perhaps just offline: try again next time
    return null;
  });
  return stage3D;
};

export function createPlayer(root, stitch, terms, { onFrame, modeSwitch } = {}) {
  const engine = ENGINES[stitch.craft];
  const frames = engine.prepare(stitch);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let slow = localStorage.getItem('slow') === '1';
  let mode = !engine.has3D || localStorage.getItem('view') === '2d' ? '2d' : '3d';
  if (modeSwitch) modeSwitch.hidden = !engine.has3D;

  root.innerHTML = `
    <div class="player">
      <div class="stage" role="button" tabindex="0" aria-label="Replay this step">${svgShell(stitch)}</div>
      <button class="btn-view" hidden>Reset view</button>
      <p class="stage-hint">Tap the picture to replay a step</p>
      <div class="caption" aria-live="polite">
        <div class="caption-top"><span class="step-num"></span><span class="loops-badge"></span></div>
        <p class="step-text"></p>
      </div>
      <div class="controls">
        <button class="btn-icon" data-act="prev" aria-label="Previous step">${ICONS.prev}</button>
        <button class="btn-icon btn-play" data-act="play" aria-label="Play">${ICONS.play}</button>
        <button class="btn-icon" data-act="next" aria-label="Next step">${ICONS.next}</button>
        <button class="btn-slow" data-act="slow" aria-pressed="${slow}" aria-label="Slow motion">${ICONS.slow}<span>Slow</span></button>
      </div>
      <div class="dots" role="tablist" aria-label="Steps">
        ${frames.map((_, i) => `<button class="dot" role="tab" data-i="${i}" aria-label="Step ${i + 1}"></button>`).join('')}
      </div>
    </div>`;

  const svg = root.querySelector('svg');
  const stage = root.querySelector('.stage');
  const playBtn = root.querySelector('.btn-play');
  const badge = root.querySelector('.loops-badge');
  const dots = [...root.querySelectorAll('.dot')];
  const cache = {};
  let current = 0;
  let t = 0;
  let playing = false; // autoplay through the steps
  let running = false; // a clip is animating
  let raf = 0;
  let hold = 0;
  let last = 0;
  let ended = 0; // when the clip being shown came to its end
  let lastCount = null;
  let view = null; // the 3D stage, once it's showing this stitch
  let stopped = false;

  /** Draw the moment being shown. dt: seconds since the last frame while playing, so loose yarn can swing. */
  function paint(dt) {
    const sc = frames[current].scene(t);
    if (view) {
      view.draw(sc, dt);
      drawOverlay(svg, sc, cache);
    } else engine.draw(svg, sc, cache, dt);
    const count = engine.badge(sc);
    if (count !== lastCount) {
      lastCount = count;
      badge.textContent = count;
    }
    badge.hidden = !count || frames[current].step.a === 'ring-wrap';
  }

  function label() {
    const frame = frames[current];
    const isDone = frame.step.a === 'done';
    const name = stitch[terms].name.toLowerCase();
    const text = isDone ? stitch.done || `That’s one ${name}!${CRAFT_BY_ID[stitch.craft].onChart}` : fill(frame.step.cap, terms);
    root.querySelector('.step-num').textContent = isDone ? 'Finished' : `Step ${current + 1} of ${frames.length - 1}`;
    root.querySelector('.step-text').textContent = text;
    svg.setAttribute('aria-label', text);
    dots.forEach((el, k) => el.setAttribute('aria-selected', String(k === current)));
    onFrame?.(current, frame);
  }

  function tick(now) {
    const dt = Math.min(64, now - last);
    last = now;
    const speed = slow ? 0.5 : 1;
    if (t < 1) {
      t = Math.min(1, t + (dt * speed) / frames[current].dur);
      ended = now;
    }
    paint((dt * speed) / 1000);
    // after the movement, loose yarn takes a moment to settle
    if (t < 1 || (now - ended) * speed < SETTLE_MS) raf = requestAnimationFrame(tick);
    if (t < 1 || !running) return;
    running = false;
    if (playing) hold = setTimeout(() => show((current + 1) % frames.length), HOLD_MS * (slow ? 1.6 : 1));
  }

  /** Show step i and play its clip from the start (or jump to its end with reduced motion). */
  function show(i) {
    cancelAnimationFrame(raf);
    clearTimeout(hold);
    current = Math.max(0, Math.min(frames.length - 1, i));
    label();
    if (reduceMotion && !playing) {
      t = 1;
      paint();
      return;
    }
    t = 0;
    paint(0);
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function setPlaying(on) {
    playing = on;
    playBtn.innerHTML = on ? ICONS.pause : ICONS.play;
    playBtn.setAttribute('aria-label', on ? 'Pause' : 'Play');
    if (!on) clearTimeout(hold);
  }

  root.querySelector('.controls').addEventListener('click', (e) => {
    const act = e.target.closest('button')?.dataset.act;
    if (act) started = true;
    if (act === 'prev') { setPlaying(false); show(current - 1); }
    if (act === 'next') { setPlaying(false); show(current + 1); }
    if (act === 'play') {
      if (playing) { setPlaying(false); return; }
      setPlaying(true);
      if (!running) show(current === frames.length - 1 ? 0 : t >= 1 ? current + 1 : current);
    }
    if (act === 'slow') {
      slow = !slow;
      localStorage.setItem('slow', slow ? '1' : '0');
      e.target.closest('button').setAttribute('aria-pressed', String(slow));
    }
  });
  root.querySelector('.dots').addEventListener('click', (e) => {
    const i = e.target.closest('.dot')?.dataset.i;
    if (i != null) { setPlaying(false); show(Number(i)); }
  });

  const replay = () => { setPlaying(false); show(current); };
  const resetBtn = root.querySelector('.btn-view');
  const turn = (dYaw, dPitch) => { view.turn(dYaw, dPitch); resetBtn.hidden = false; };
  resetBtn.addEventListener('click', () => { view.home(); angle = null; resetBtn.hidden = true; stage.focus({ preventScroll: true }); });
  stage.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); replay(); }
    const dir = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (view && dir) { e.preventDefault(); turn(dir * 15, 0); }
  });

  // Tap replays. Dragging turns the 3D view; on the flat one a swipe changes step.
  // Vertical swipes are left to the page (touch-action), so it still scrolls.
  let drag = null;
  stage.addEventListener('pointerdown', (e) => {
    if (drag || e.button) return;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false };
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    // on a touch screen only a sideways start turns the view; the rest is the page scrolling
    const dy = e.pointerType === 'touch' ? 0 : e.clientY - drag.y0;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, dy) < 8) return;
    drag.moved = true;
    if (view) turn(-(e.clientX - drag.x) * 0.5, (e.clientY - drag.y) * 0.4);
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  stage.addEventListener('pointerup', (e) => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x0;
    const { moved } = drag;
    drag = null;
    if (!moved) replay();
    else if (!view && Math.abs(dx) > 40) { setPlaying(false); show(current + (dx < 0 ? 1 : -1)); }
  });
  stage.addEventListener('pointercancel', () => { drag = null; });

  const hint = root.querySelector('.stage-hint');
  let angle = null; // where the 3D view was turned to, while the flat one is showing

  /** Show the 3D view or the flat drawing, keeping the moment being shown. */
  function useView(s) {
    if (s) {
      view = s;
      drawScene(svg, { ...EMPTY, stitch }, cache);
      view.attach(stage, stitch, angle);
      resetBtn.hidden = !angle;
    } else {
      if (view && !resetBtn.hidden) angle = { ...view.view };
      view?.detach();
      view = null;
      resetBtn.hidden = true;
    }
    stage.classList.toggle('is-3d', !!view);
    hint.textContent = view ? 'Tap to replay · drag to turn' : 'Tap to replay · swipe to change step';
    if (started) paint();
  }

  /** Switch to '2d' or '3d'; settles once that view is up (or 3D turns out not to work here). */
  async function setMode(m) {
    mode = m;
    modeSwitch?.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === m)));
    const s = m === '3d' ? await load3D() : null;
    if (stopped || mode !== m) return; // left the page, or switched again meanwhile
    if (m === '3d' && !s && modeSwitch) modeSwitch.hidden = true;
    useView(s);
  }
  modeSwitch?.addEventListener('click', (e) => {
    const m = e.target.closest('button')?.dataset.view;
    if (!m || m === mode) return;
    localStorage.setItem('view', m);
    setMode(m).then(start);
  });

  // hold the first step briefly while the 3D view loads, so it doesn't open flat
  let started = false;
  const start = () => {
    if (started || stopped) return;
    started = true;
    setPlaying(!reduceMotion);
    show(0);
  };
  label();
  const loading = setMode(mode).then(start);
  setTimeout(start, WAIT_3D_MS);

  return {
    frames,
    ready: loading, // settles once the chosen view is up
    go: (i) => { started = true; setPlaying(false); show(i); },
    stop: () => {
      cancelAnimationFrame(raf);
      clearTimeout(hold);
      playing = false;
      running = false;
      stopped = true;
      view?.detach();
    },
    /** Draw step i at time t (0..1) without playing. Used for testing. */
    seek: (i, tt) => {
      cancelAnimationFrame(raf);
      clearTimeout(hold);
      setPlaying(false);
      current = i;
      label();
      t = tt;
      paint();
    },
  };
}

const ICONS = {
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="fill" d="M8 5v14l11-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="fill" d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
  slow: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 13V8M12 2v2"/></svg>',
};
