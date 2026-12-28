import { simulate } from './stitches.js';
import { CRAFTS, CRAFT_BY_ID, BY_ID, fill } from './crafts.js';
import { symbolSVG } from './symbols.js';
import { createPlayer } from './steps.js';

const main = document.getElementById('main');
const state = {
  terms: localStorage.getItem('terms') === 'uk' ? 'uk' : 'us',
  craft: CRAFT_BY_ID[localStorage.getItem('craft')] ? localStorage.getItem('craft') : 'crochet',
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
const RECENT_MAX = 8; // for each craft

function toggleFav(id) {
  if (favs.has(id)) favs.delete(id); else favs.add(id);
  store.set('favs', [...favs]);
  return favs.has(id);
}
function noteRecent(id) {
  const seen = {};
  recent = [id, ...recent.filter((x) => x !== id)].filter((x) => {
    const { craft } = BY_ID[x];
    seen[craft] = (seen[craft] || 0) + 1;
    return seen[craft] <= RECENT_MAX;
  });
  store.set('recent', recent);
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const other = (t) => (t === 'us' ? 'uk' : 'us');
const T = (t) => t.toUpperCase();

/** The small label on a card: a crochet stitch's height, or what else sets a stitch apart. */
function pillLabel(s) {
  if (s.craft !== 'crochet') return s.pill || '';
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
      ${n.abbr ? `<p class="abbr">${esc(n.abbr)}</p>` : ''}
      ${pillLabel(s) ? `<span class="pill">${pillLabel(s)}</span>` : ''}
    </div>
  </a>`;
}

function matches(s, q) {
  if (!q) return true;
  const hay = [s.us.name, s.us.abbr, s.uk.name, s.uk.abbr].join(' ').toLowerCase();
  return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
}

function viewList() {
  const craft = CRAFT_BY_ID[state.craft];
  const chips = [{ id: 'all', label: 'All' }, { id: 'fav', label: `${ICON_HEART} Favourites` }, ...craft.categories]
    .map((c) => `<button class="chip" data-cat="${c.id}" aria-pressed="${state.cat === c.id}">${c.label}</button>`)
    .join('');
  main.innerHTML = `
    <section class="intro">
      <h1>${craft.title}</h1>
      <p>${craft.intro}</p>
    </section>
    <div class="search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
      <input type="search" id="q" placeholder="${craft.search}" value="${esc(state.query)}" aria-label="Search stitches" autocomplete="off">
    </div>
    <div class="chips" role="group" aria-label="Filter by category">${chips}</div>
    <div id="results"></div>`;

  const inCat = (s) => state.cat === 'all' || (state.cat === 'fav' ? favs.has(s.id) : s.cat === state.cat);
  const renderResults = () => {
    const list = craft.stitches.filter((s) => inCat(s) && matches(s, state.query));
    let empty = `<p class="empty">No stitches match “${esc(state.query)}”.</p>`;
    if (state.cat === 'fav' && !craft.stitches.some((s) => favs.has(s.id))) {
      empty = `<p class="empty">No favourites yet. Tap ${ICON_HEART} on a stitch’s page to keep it here.</p>`;
    }
    const showRecent = recent.some((id) => BY_ID[id].craft === state.craft) && state.cat === 'all' && !state.query;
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
  const items = recent.filter((id) => BY_ID[id].craft === state.craft).map((id) => {
    const s = BY_ID[id];
    return `<a class="recent-item" href="#/stitch/${id}">${symbolSVG(s.symbol)}<span>${esc(s[state.terms].name)}</span></a>`;
  }).join('');
  return `<section class="recent" aria-label="Recently viewed">
    <h2>Recently viewed</h2>
    <div class="recent-row">${items}</div>
  </section>`;
}

function factRows(s) {
  const t = state.terms;
  const o = s[other(t)];
  const rows = s.craft === 'crochet' ? crochetFacts(s) : s.facts.map(([k, v]) => [k, fill(v, t)]);
  if (s.craft === 'crochet' || o.name !== s[t].name || o.abbr !== s[t].abbr) {
    rows.push([`In ${T(other(t))} terms`, `${o.name} (${o.abbr})`]);
  }
  return rows.map(([k, v]) => `<div class="fact"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
}

function crochetFacts(s) {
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
  rows.push(['Most loops on hook', String(simulate(s).maxLoops)]);
  if (f.countChange) rows.push(['Stitch count', fill(f.countChange, t)]);
  return rows;
}

function viewDetail(id) {
  const s = BY_ID[id];
  if (!s) { location.hash = '#/'; return; }
  const t = state.terms;
  const n = s[t];
  document.title = `${n.name} · Cozy Loops`;
  noteRecent(id);
  const favLabel = (on) => (on ? 'Remove from favourites' : 'Save to favourites');

  main.innerHTML = `
    <div class="detail-bar">
      <a class="back" href="#/${s.craft}">${ICON_BACK} All ${CRAFT_BY_ID[s.craft].title.toLowerCase()}</a>
      <button class="fav-btn" aria-pressed="${favs.has(id)}" aria-label="${favLabel(favs.has(id))}">${ICON_HEART}<span>Favourite</span></button>
    </div>
    <header class="detail-head">
      <div class="detail-sym">${symbolSVG(s.symbol, { label: n.name })}</div>
      <div>
        <h1>${esc(n.name)}</h1>
        ${n.abbr ? `<p class="abbr big">${esc(n.abbr)}${s.us.abbr !== s.uk.abbr ? ` <span class="muted">· ${T(t)} terms</span>` : ''}</p>` : ''}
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
      <dl class="facts">${factRows(s)}</dl>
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
  const craft = CRAFT_BY_ID[state.craft];
  document.title = `${craft.label}: ${craft.key.tab.toLowerCase()} · Cozy Loops`;
  main.innerHTML = `
    <section class="intro">
      <h1>${craft.key.title}</h1>
      <p>${craft.key.intro}</p>
    </section>
    <div class="key">
      ${craft.stitches.map((s) => `<a class="key-item" href="#/stitch/${s.id}">
        ${symbolSVG(s.symbol)}
        <span class="key-name">${esc(s[t].name)}</span>
        ${s[t].abbr ? `<span class="abbr">${esc(s[t].abbr)}</span>` : ''}
      </a>`).join('')}
    </div>`;
}

// ---------- routing ----------
//
// #/<craft> and #/<craft>/key are a section's two tabs, #/stitch/<id> is a stitch.
// #/ opens the section used last, and #/key is an old link to the crochet key.

/** Open a craft's section, starting its list afresh if it's a different one. */
function setCraft(id) {
  if (id !== state.craft) Object.assign(state, { craft: id, query: '', cat: 'all' });
  localStorage.setItem('craft', id);
  const craft = CRAFT_BY_ID[id];
  document.querySelectorAll('.crafts a').forEach((a) => a.setAttribute('aria-current', String(a.dataset.craft === id)));
  document.getElementById('terms').hidden = !craft.terms;
  const [list, key] = document.querySelectorAll('.tab');
  list.href = `#/${id}`;
  key.href = `#/${id}/key`;
  key.textContent = craft.key.tab;
}

function route() {
  player?.stop();
  player = null;
  const hash = location.hash || '#/';
  const m = hash.match(/^#\/stitch\/(\w+)/);
  const stitch = m && BY_ID[m[1]];
  const [, first, second] = hash.split('/');
  const isKey = first === 'key' || second === 'key';
  setCraft(stitch?.craft || CRAFT_BY_ID[first]?.id || (first === 'key' ? 'crochet' : state.craft));
  document.title = `Cozy Loops · ${CRAFT_BY_ID[state.craft].title}`;
  if (m) viewDetail(m[1]);
  else if (isKey) viewKey();
  else viewList();
  document.querySelectorAll('.tab').forEach((a) => {
    const on = (a.dataset.route === 'key') === isKey;
    a.setAttribute('aria-current', on ? 'page' : 'false');
  });
  main.focus({ preventScroll: true });
}

window.addEventListener('hashchange', () => { route(); window.scrollTo(0, 0); });

document.querySelector('.crafts').innerHTML = CRAFTS
  .map((c) => `<a href="#/${c.id}" data-craft="${c.id}">${c.label}</a>`).join('');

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
