import { STITCHES, CATEGORIES, BY_ID, fill, simulate } from './stitches.js';
import { symbolSVG } from './symbols.js';
import { createPlayer } from './steps.js';

const main = document.getElementById('main');
const state = {
  terms: localStorage.getItem('terms') === 'uk' ? 'uk' : 'us',
  query: '',
  cat: 'all',
};
let player = null;

// Saved on this device: favourite stitches and the ones looked at lately.
const store = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) { localStorage.setItem(key, JSON.stringify(value)); },
};
const favs = new Set(store.get('favs', []).filter((id) => BY_ID[id]));
let recent = store.get('recent', []).filter((id) => BY_ID[id]);
const RECENT_MAX = 8;

function toggleFav(id) {
  if (favs.has(id)) favs.delete(id); else favs.add(id);
  store.set('favs', [...favs]);
  return favs.has(id);
}
function noteRecent(id) {
  recent = [id, ...recent.filter((x) => x !== id)].slice(0, RECENT_MAX);
  store.set('recent', recent);
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const other = (t) => (t === 'us' ? 'uk' : 'us');
const T = (t) => t.toUpperCase();

function heightLabel(s) {
  const h = s.facts.height;
  if (h == null) return '';
  if (h === 0) return 'flat';
  return `${h} ch tall`;
}

// ---------- views ----------

function card(s) {
  const n = s[state.terms];
  const fav = favs.has(s.id) ? `<span class="card-fav" title="Favourite">${ICON_HEART}</span>` : '';
  return `<a class="card" href="#/stitch/${s.id}">
    <div class="card-sym">${symbolSVG(s.symbol)}${fav}</div>
    <div class="card-body">
      <h3>${esc(n.name)}</h3>
      <p class="abbr">${esc(n.abbr)}</p>
      ${heightLabel(s) ? `<span class="pill">${heightLabel(s)}</span>` : ''}
    </div>
  </a>`;
}

function matches(s, q) {
  if (!q) return true;
  const hay = [s.us.name, s.us.abbr, s.uk.name, s.uk.abbr].join(' ').toLowerCase();
  return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
}

function viewList() {
  const chips = [{ id: 'all', label: 'All' }, { id: 'fav', label: `${ICON_HEART} Favourites` }, ...CATEGORIES]
    .map((c) => `<button class="chip" data-cat="${c.id}" aria-pressed="${state.cat === c.id}">${c.label}</button>`)
    .join('');
  main.innerHTML = `
    <section class="intro">
      <h1>Crochet stitches</h1>
      <p>Tap a stitch to see its chart symbol, an animated how-to, and how tall it is.</p>
    </section>
    <div class="search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
      <input type="search" id="q" placeholder="Search stitches (e.g. dc, puff)" value="${esc(state.query)}" aria-label="Search stitches" autocomplete="off">
    </div>
    <div class="chips" role="group" aria-label="Filter by category">${chips}</div>
    <div id="results"></div>`;

  const inCat = (s) => state.cat === 'all' || (state.cat === 'fav' ? favs.has(s.id) : s.cat === state.cat);
  const renderResults = () => {
    const list = STITCHES.filter((s) => inCat(s) && matches(s, state.query));
    let empty = `<p class="empty">No stitches match “${esc(state.query)}”.</p>`;
    if (state.cat === 'fav' && !favs.size) {
      empty = `<p class="empty">No favourites yet. Tap ${ICON_HEART} on a stitch’s page to keep it here.</p>`;
    }
    const showRecent = recent.length && state.cat === 'all' && !state.query;
    document.getElementById('results').innerHTML = (showRecent ? recentRow() : '') + (list.length
      ? `<div class="grid">${list.map(card).join('')}</div>`
      : empty);
  };
  renderResults();

  const q = document.getElementById('q');
  q.addEventListener('input', () => { state.query = q.value; renderResults(); });
  main.querySelector('.chips').addEventListener('click', (e) => {
    const c = e.target.closest('.chip');
    if (!c) return;
    state.cat = c.dataset.cat;
    main.querySelectorAll('.chip').forEach((el) => el.setAttribute('aria-pressed', String(el === c)));
    renderResults();
  });
}

function recentRow() {
  const items = recent.map((id) => {
    const s = BY_ID[id];
    return `<a class="recent-item" href="#/stitch/${id}">${symbolSVG(s.symbol)}<span>${esc(s[state.terms].name)}</span></a>`;
  }).join('');
  return `<section class="recent" aria-label="Recently viewed">
    <h2>Recently viewed</h2>
    <div class="recent-row">${items}</div>
  </section>`;
}

function factRows(s, maxLoops) {
  const f = s.facts;
  const t = state.terms;
  const rows = [];
  if (f.height != null) {
    rows.push(['Height', f.height === 0 ? 'Almost none (lies flat)' : `${f.height} chain${f.height === 1 ? '' : 's'} tall`]);
  } else if (f.heightNote) {
    rows.push(['Height', f.heightNote]);
  }
  if (f.turningChain) rows.push(['Turning chain', fill(f.turningChain, t)]);
  if (f.yoBefore != null) rows.push(['Yarn overs before inserting hook', String(f.yoBefore)]);
  rows.push(['Most loops on hook', String(maxLoops)]);
  if (f.countChange) rows.push(['Stitch count', fill(f.countChange, t)]);
  const o = s[other(t)];
  rows.push([`In ${T(other(t))} terms`, `${o.name} (${o.abbr})`]);
  return rows.map(([k, v]) => `<div class="fact"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
}

function viewDetail(id) {
  const s = BY_ID[id];
  if (!s) { location.hash = '#/'; return; }
  const t = state.terms;
  const n = s[t];
  const { maxLoops } = simulate(s);
  document.title = `${n.name} · Cozy Loops`;
  noteRecent(id);
  const favLabel = (on) => (on ? 'Remove from favourites' : 'Save to favourites');

  main.innerHTML = `
    <div class="detail-bar">
      <a class="back" href="#/">${ICON_BACK} All stitches</a>
      <button class="fav-btn" aria-pressed="${favs.has(id)}" aria-label="${favLabel(favs.has(id))}">${ICON_HEART}<span>Favourite</span></button>
    </div>
    <header class="detail-head">
      <div class="detail-sym">${symbolSVG(s.symbol, { label: n.name })}</div>
      <div>
        <h1>${esc(n.name)}</h1>
        <p class="abbr big">${esc(n.abbr)}${s.us.abbr !== s.uk.abbr ? ` <span class="muted">· ${T(t)} terms</span>` : ''}</p>
        <p class="summary">${esc(fill(s.summary, t))}</p>
      </div>
    </header>

    <section class="panel">
      <div class="panel-head">
        <h2>How to make it</h2>
        <div id="view-mode" class="seg" role="group" aria-label="Picture style">
          <button data-view="2d">2D</button>
          <button data-view="3d">3D</button>
        </div>
      </div>
      <div id="player"></div>
      <ol class="steps">
        ${s.steps.map((st, i) => `<li><button class="step" data-i="${i}">${esc(fill(st.cap, t))}</button></li>`).join('')}
      </ol>
    </section>

    <section class="panel">
      <h2>Stitch facts</h2>
      <dl class="facts">${factRows(s, maxLoops)}</dl>
    </section>

    ${s.tips?.length ? `<section class="panel tips">
      <h2>Tips</h2>
      <ul>${s.tips.map((tip) => `<li>${esc(fill(tip, t))}</li>`).join('')}</ul>
    </section>` : ''}
  `;

  const favBtn = main.querySelector('.fav-btn');
  favBtn.addEventListener('click', () => {
    const on = toggleFav(id);
    favBtn.setAttribute('aria-pressed', String(on));
    favBtn.setAttribute('aria-label', favLabel(on));
  });

  const stepButtons = [...main.querySelectorAll('.step')];
  player = createPlayer(document.getElementById('player'), s, t, {
    modeSwitch: document.getElementById('view-mode'),
    onFrame: (i) => stepButtons.forEach((b, k) => b.classList.toggle('active', k === i)),
  });
  document.getElementById('player').player = player; // handy for testing
  main.querySelector('.steps').addEventListener('click', (e) => {
    const b = e.target.closest('.step');
    if (b) {
      player.go(Number(b.dataset.i));
      document.getElementById('player').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });
}

function viewKey() {
  const t = state.terms;
  document.title = 'Symbol key · Cozy Loops';
  main.innerHTML = `
    <section class="intro">
      <h1>Chart symbol key</h1>
      <p>Symbols are drawn to scale, so taller symbols are taller stitches. Each slash across a post is one yarn over.</p>
    </section>
    <div class="key">
      ${STITCHES.map((s) => `<a class="key-item" href="#/stitch/${s.id}">
        ${symbolSVG(s.symbol)}
        <span class="key-name">${esc(s[t].name)}</span>
        <span class="abbr">${esc(s[t].abbr)}</span>
      </a>`).join('')}
    </div>`;
}

// ---------- routing ----------

function route() {
  player?.stop();
  player = null;
  const hash = location.hash || '#/';
  const m = hash.match(/^#\/stitch\/(\w+)/);
  document.title = 'Cozy Loops · Crochet stitch guide';
  if (m) viewDetail(m[1]);
  else if (hash.startsWith('#/key')) viewKey();
  else viewList();
  document.querySelectorAll('.tab').forEach((a) => {
    const on = (a.dataset.route === 'key') === hash.startsWith('#/key');
    a.setAttribute('aria-current', on ? 'page' : 'false');
  });
  main.focus({ preventScroll: true });
}

window.addEventListener('hashchange', () => { route(); window.scrollTo(0, 0); });

// ---------- US / UK toggle ----------

const termsToggle = document.getElementById('terms');
function syncTerms() {
  termsToggle.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.terms === state.terms)));
}
termsToggle.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.dataset.terms === state.terms) return;
  state.terms = b.dataset.terms;
  localStorage.setItem('terms', state.terms);
  syncTerms();
  route();
});
syncTerms();

// ---------- colours ----------

const THEMES = [
  { id: 'terracotta', label: 'Clay', color: '#c8643b' },
  { id: 'sage', label: 'Sage', color: '#4f7d5a' },
  { id: 'lavender', label: 'Lavender', color: '#7b5ea8' },
  { id: 'ocean', label: 'Ocean', color: '#2c7aa3' },
  { id: 'berry', label: 'Berry', color: '#b23f6c' },
];
const root = document.documentElement;
const themeDialog = document.getElementById('theme-dialog');
const swatches = themeDialog.querySelector('.swatches');
const modeSeg = document.getElementById('mode');
swatches.innerHTML = THEMES.map((th) => `<button type="button" class="swatch" role="radio" data-theme="${th.id}">
  <i style="background:${th.color}"></i>${th.label}</button>`).join('');

/** Colour the phone's status bar to match. */
function syncThemeColor() {
  const css = getComputedStyle(root);
  const dark = root.dataset.mode === 'dark' || (root.dataset.mode !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  const color = (dark ? css.getPropertyValue('--surface') : css.getPropertyValue('--accent')).trim();
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.removeAttribute('media');
    m.content = color;
  });
}
function syncColours() {
  swatches.querySelectorAll('.swatch').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.theme === root.dataset.theme)));
  modeSeg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === root.dataset.mode)));
  syncThemeColor();
}
swatches.addEventListener('click', (e) => {
  const b = e.target.closest('.swatch');
  if (!b) return;
  root.dataset.theme = b.dataset.theme;
  localStorage.setItem('theme', b.dataset.theme);
  syncColours();
});
modeSeg.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  root.dataset.mode = b.dataset.mode;
  localStorage.setItem('mode', b.dataset.mode);
  syncColours();
});
document.getElementById('theme-btn').addEventListener('click', () => themeDialog.showModal());
// tapping outside the sheet closes it
themeDialog.addEventListener('click', (e) => { if (e.target === themeDialog) themeDialog.close(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncThemeColor);
root.dataset.theme ||= 'terracotta';
root.dataset.mode ||= 'auto';
syncColours();

// ---------- install + offline ----------

let deferredPrompt = null;
const installBtn = document.getElementById('install');
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installBtn.hidden = false;
});
installBtn.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  installBtn.hidden = true;
});
window.addEventListener('appinstalled', () => { installBtn.hidden = true; });

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

const ICON_BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
const ICON_HEART = '<svg class="heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.4 4.5 6.9 4.5c2.1 0 3.6 1.2 5.1 3 1.5-1.8 3-3 5.1-3 3.5 0 5.5 3.5 4.2 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"/></svg>';

route();
