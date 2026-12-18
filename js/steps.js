// The animated step player.
//
// Each step plays as a short motion clip (see js/motion.js): the hook moves,
// yarn wraps over it and loops slide off. Autoplay runs through the steps;
// tapping a step, a dot or the back/next buttons plays just that step.

import { fill } from './stitches.js';
import { prepare } from './motion.js';
import { svgShell, drawScene } from './scene.js';

const HOLD_MS = 900; // pause on the end of each step during autoplay

export function createPlayer(root, stitch, terms, { onFrame } = {}) {
  const frames = prepare(stitch);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let slow = localStorage.getItem('slow') === '1';

  root.innerHTML = `
    <div class="player">
      <div class="stage" role="button" tabindex="0" aria-label="Replay this step">${svgShell(stitch)}</div>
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
  let lastCount = null;

  function paint() {
    const sc = frames[current].scene(t);
    drawScene(svg, sc, cache);
    if (sc.count !== lastCount) {
      lastCount = sc.count;
      badge.textContent = sc.count == null ? '' : `${sc.count} loop${sc.count === 1 ? '' : 's'} on hook`;
    }
    badge.hidden = frames[current].step.a === 'ring-wrap';
  }

  function label() {
    const frame = frames[current];
    const isDone = frame.step.a === 'done';
    const name = stitch[terms].name.toLowerCase();
    const text = isDone ? `That’s one ${name}! The card shows how it looks on a chart.` : fill(frame.step.cap, terms);
    root.querySelector('.step-num').textContent = isDone ? 'Finished' : `Step ${current + 1} of ${frames.length - 1}`;
    root.querySelector('.step-text').textContent = text;
    svg.setAttribute('aria-label', text);
    dots.forEach((el, k) => el.setAttribute('aria-selected', String(k === current)));
    onFrame?.(current, frame);
  }

  function tick(now) {
    const dt = Math.min(64, now - last);
    last = now;
    t = Math.min(1, t + (dt * (slow ? 0.5 : 1)) / frames[current].dur);
    paint();
    if (t < 1) {
      raf = requestAnimationFrame(tick);
      return;
    }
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
    paint();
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
  stage.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); replay(); }
  });

  // tap replays; swipe left/right changes step
  let x0 = null;
  stage.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
  stage.addEventListener('pointerup', (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 40) { setPlaying(false); show(current + (dx < 0 ? 1 : -1)); }
    else replay();
  });

  setPlaying(!reduceMotion);
  show(0);

  return {
    frames,
    go: (i) => { setPlaying(false); show(i); },
    stop: () => { cancelAnimationFrame(raf); clearTimeout(hold); playing = false; running = false; },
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
