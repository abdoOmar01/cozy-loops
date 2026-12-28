// Chart symbols and stitch pictures, drawn as SVG.
//
// Every crochet symbol shares one coordinate system: the base of the stitch sits at
// y = 0 and one chain of height is U units tall, going up (negative y). So when
// symbols are shown at the same size, their heights compare truthfully.
//
// Knitting symbols (k-*) sit in the squares of a chart. Embroidery has no chart
// symbols, so those (e-*) are small pictures of the finished stitch.

export const U = 16;
const VIEWBOX = '-38 -96 76 104';

const line = (x1, y1, x2, y2) => `<line x1="${r(x1)}" y1="${r(y1)}" x2="${r(x2)}" y2="${r(y2)}"/>`;
const r = (n) => Math.round(n * 100) / 100;

/** A tall stitch (hdc, dc, tr, dtr): stem, top bar, and one slash per yarn over. */
function tall(h, slashes, { bar = 7 } = {}) {
  const top = -h * U;
  let s = line(0, 0, 0, top) + line(-bar, top, bar, top);
  const mid = top / 2;
  for (let i = 0; i < slashes; i++) {
    const y = mid + (i - (slashes - 1) / 2) * 6.5;
    s += line(-5, y + 3, 5, y - 3);
  }
  return s;
}

/** Rotate a glyph around the base point (0, 0). */
const rot = (deg, inner) => `<g transform="rotate(${deg})">${inner}</g>`;

/** A short stem with a crossbar, used for sc in increases and decreases. */
function scStem(x1, y1, x2, y2) {
  const mx = x1 + (x2 - x1) * 0.62;
  const my = y1 + (y2 - y1) * 0.62;
  const len = Math.hypot(x2 - x1, y2 - y1);
  const nx = (-(y2 - y1) / len) * 6;
  const ny = ((x2 - x1) / len) * 6;
  return line(x1, y1, x2, y2) + line(mx - nx, my - ny, mx + nx, my + ny);
}

const GLYPHS = {
  chain: () => `<ellipse cx="0" cy="-6" rx="10" ry="5"/>`,
  slst: () => `<circle cx="0" cy="-5" r="4" fill="currentColor"/>`,
  sc: () => line(0, -15, 0, -1) + line(-7, -8, 7, -8),
  tall: (p) => tall(p.h, p.slashes),
  inc: () => scStem(0, 0, -9, -17) + scStem(0, 0, 9, -17),
  dec: () => scStem(-9, 0, 0, -17) + scStem(9, 0, 0, -17),
  post: (p) => {
    // A dc whose foot hooks around the post: right for front, left for back.
    const d = p.side === 'front' ? 1 : -1;
    return tall(3, 1) + `<path d="M0,-2 Q0,6 ${7 * d},5 Q${11 * d},3 ${9 * d},-3" fill="none"/>`;
  },
  shell: () => [-36, -18, 0, 18, 36].map((a) => rot(a, tall(3, 1, { bar: 5 }))).join(''),
  bobble: () => {
    const top = -3 * U;
    let s = line(-7, top, 7, top);
    [-14, -7, 0, 7, 14].forEach((k) => {
      s += `<path d="M0,0 Q${k * 2},${top / 2} 0,${top}" fill="none"/>`;
      // slash across each stem at its widest point
      const x = k;
      s += line(x - 4, top / 2 + 3, x + 4, top / 2 - 3);
    });
    return s;
  },
  puff: () => {
    const top = -2 * U - 4;
    const lens = (w) => `<path d="M0,0 C${-w},${top * 0.3} ${-w},${top * 0.7} 0,${top} C${w},${top * 0.7} ${w},${top * 0.3} 0,0 Z" fill="none"/>`;
    return lens(16) + lens(8) + line(0, 0, 0, top) + `<ellipse cx="0" cy="${top - 5}" rx="7" ry="3.5"/>`;
  },
  dc2tog: () => {
    const top = -3 * U;
    let s = line(-7, top, 7, top);
    [-1, 1].forEach((d) => {
      s += line(d * 11, 0, 0, top);
      s += line(d * 5.5 - 5, top / 2 + 3, d * 5.5 + 5, top / 2 - 3);
    });
    return s;
  },
  crossed: () => {
    // two dc leaning across each other; the second is drawn in front
    const top = -3 * U;
    let s = '';
    [[12, -12], [-12, 12]].forEach(([b, t]) => {
      s += line(b, 0, t, top) + line(t - 6, top, t + 6, top);
      const mx = (b + t) / 2;
      s += line(mx - 5, top / 2 + 3, mx + 5, top / 2 - 3);
    });
    return s;
  },
  popcorn: () => {
    const tops = [-24, -12, 0, 12, 24].map((a) => rot(a, tall(3, 1, { bar: 4 })));
    // the closed cap that pulls the tops together
    return tops.join('') + `<path d="M-21,-41 Q0,-62 21,-41" fill="none"/>`;
  },
  cluster: () => {
    const top = -3 * U;
    let s = line(-7, top, 7, top);
    [-10, 0, 10].forEach((k) => {
      s += `<path d="M0,0 Q${k * 2},${top / 2} 0,${top}" fill="none"/>`;
      s += line(k - 4, top / 2 + 3, k + 4, top / 2 - 3);
    });
    return s;
  },
  butterfly: () => {
    let s = '';
    for (let k = 0; k < 3; k++) {
      const y = -6 - k * 6;
      s += `<path d="M-32,${-3 - k * 3} Q-14,${y - 6} 0,-12 Q14,${y - 6} 32,${-3 - k * 3}" fill="none"/>`;
    }
    return s + line(0, -22, 0, -2) + line(-6, -12, 6, -12);
  },
  vst: () => rot(-18, tall(3, 1, { bar: 5 })) + rot(18, tall(3, 1, { bar: 5 })) + `<ellipse cx="0" cy="-48" rx="7" ry="3.5"/>`,
  picot: () => {
    let s = `<circle cx="0" cy="-3" r="3.5" fill="currentColor"/>`;
    [-150, -90, -30].forEach((deg) => {
      const a = (deg * Math.PI) / 180;
      const cx = Math.cos(a) * 9;
      const cy = -16 + Math.sin(a) * 9;
      s += `<ellipse cx="${r(cx)}" cy="${r(cy)}" rx="6" ry="3.5" transform="rotate(${deg + 90} ${r(cx)} ${r(cy)})"/>`;
    });
    return s;
  },
  crab: () => line(0, -15, 0, -1) + line(-7, -8, 7, -8) + `<path d="M-9,-21 q4.5,-5 9,0 t9,0" fill="none"/>`,
  // sc with a small arc below: a U for the front loop, an upside-down U for the back loop
  flo: () => line(0, -20, 0, -7) + line(-7, -13.5, 7, -13.5) + `<path d="M-7,-3 Q0,9 7,-3" fill="none"/>`,
  blo: () => line(0, -20, 0, -7) + line(-7, -13.5, 7, -13.5) + `<path d="M-7,5 Q0,-7 7,5" fill="none"/>`,
  // sc whose stem reaches down into the row below
  spike: () => line(0, -36, 0, 6) + line(-7, -29, 7, -29) + `<circle cx="0" cy="6" r="2.4" fill="currentColor"/>`,
  // a chain with a sc standing on it
  fsc: () => `<ellipse cx="0" cy="-6" rx="10" ry="5"/>` + line(0, -27, 0, -13) + line(-7, -20, 7, -20),
  hdc2tog: () => line(-11, 0, 0, -32) + line(11, 0, 0, -32) + line(-7, -32, 7, -32),
  moss: () => line(-20, -15, -20, -1) + line(-27, -8, -13, -8)
    + `<ellipse cx="0" cy="-8" rx="8" ry="4"/>`
    + line(20, -15, 20, -1) + line(13, -8, 27, -8),
  waffle: () => `<g transform="translate(-19 0) scale(.85)">${GLYPHS.post({ side: 'front' })}</g>`
    + `<g transform="translate(4 0) scale(.85)">${tall(3, 1)}</g>`
    + `<g transform="translate(22 0) scale(.85)">${tall(3, 1)}</g>`,
  alpine: () => `<g transform="translate(-11 0)">${GLYPHS.post({ side: 'front' })}</g>` + line(14, -15, 14, -1) + line(7, -8, 21, -8),
  star: () => [-22, -11, 0, 11, 22].map((x) => line(x, x === -22 || x === 22 ? -3 : 0, 0, -28)).join('')
    + `<ellipse cx="0" cy="-34" rx="6.5" ry="3.5"/>`,
  crocodile: () => {
    // a V-stitch with 5 dc fanned around each post, making a scale
    let s = line(0, 0, -8, -30) + line(0, 0, 8, -30);
    const mini = `${line(0, 4, 0, -19)}${line(-4, -19, 4, -19)}`;
    [-25, -55, -85, -115, -145].forEach((a) => {
      s += `<g transform="translate(-8 -30) rotate(${a})">${mini}</g>`;
      s += `<g transform="translate(8 -30) rotate(${-a})">${mini}</g>`;
    });
    return s;
  },
  camel: () => line(0, -36, 0, -6) + line(-7, -36, 7, -36) + `<path d="M-8,-2 Q0,2 8,-2" fill="none"/>`,
  esc: () => line(0, -26, 0, -1) + line(-7, -19, 7, -19) + `<ellipse cx="0" cy="-8" rx="3.5" ry="5"/>`,
  hhdc: () => tall(2, 0) + line(-5, -11, 0, -16) + line(0, -16, 5, -11),
  invdec: () => scStem(-9, -6, 0, -23) + scStem(9, -6, 0, -23)
    + `<path d="M-14,-4 Q-9,4 -4,-4" fill="none"/><path d="M4,-4 Q9,4 14,-4" fill="none"/>`,
  tr2tog: () => {
    const top = -4 * U;
    let s = line(-7, top, 7, top);
    [-1, 1].forEach((d) => {
      s += line(d * 12, 0, 0, top);
      [0, 1].forEach((k) => {
        const y = top / 2 + 6 - k * 7;
        const x = d * (6 + (k ? -1.5 : 1.5));
        s += line(x - 5, y + 3, x + 5, y - 3);
      });
    });
    return s;
  },
  bean: () => {
    const top = -24;
    return `<path d="M0,0 C-11,${top * 0.3} -11,${top * 0.7} 0,${top} C11,${top * 0.7} 11,${top * 0.3} 0,0 Z" fill="none"/>`
      + line(0, 0, 0, top) + `<ellipse cx="0" cy="${top - 5}" rx="6" ry="3"/>`;
  },
  griddle: () => line(-12, -15, -12, -1) + line(-19, -8, -5, -8)
    + `<g transform="translate(12 0)">${tall(3, 1)}</g>`,
  lemon: () => line(-12, -19, -12, -6) + line(-19, -12.5, -5, -12.5) + `<path d="M-18,-2 Q-12,7 -6,-2" fill="none"/>`
    + `<g transform="translate(12 -4)">${tall(2.75, 1)}</g>` + `<path d="M6,5 Q12,-5 18,5" fill="none"/>`,
  bullion: () => {
    let s = `<rect x="-6" y="-46" width="12" height="44" rx="6"/>`;
    for (let k = 1; k < 6; k++) s += line(-6, -2 - k * 7.3 + 4, 6, -2 - k * 7.3 - 4);
    return s;
  },
  solomon: () => `<path d="M-3,-1 Q-14,-24 0,-46 Q14,-24 3,-1" fill="none"/>` + line(0, -56, 0, -46) + line(-6, -51, 6, -51),
  ring: () => {
    let s = `<circle cx="0" cy="-20" r="11"/>` + `<path d="M8,-12 Q16,-4 22,0" fill="none"/>`;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      const cx = Math.cos(a) * 21;
      const cy = -20 + Math.sin(a) * 21;
      const ux = Math.cos(a) * 4;
      const uy = Math.sin(a) * 4;
      s += line(cx - ux, cy - uy, cx + ux, cy + uy) + line(cx - uy, cy + ux, cx + uy, cy - ux);
    }
    return s;
  },
};

// ---------- knitting: squares on a chart ----------

const CY = -44; // the middle of the picture
const path = (d) => `<path d="${d}" fill="none"/>`;
const dot = (x, y, size = 4) => `<circle cx="${r(x)}" cy="${r(y)}" r="${size}" fill="currentColor"/>`;

/** A grid of squares, with mark(col, row) drawn in the middle of each. */
function squares(cols, rows, size, mark = () => '') {
  const x0 = (-cols * size) / 2;
  const y0 = CY - (rows * size) / 2;
  let s = `<g stroke-width="1.6" opacity=".45"><rect x="${x0}" y="${y0}" width="${cols * size}" height="${rows * size}" rx="2"/>`;
  for (let c = 1; c < cols; c++) s += line(x0 + c * size, y0, x0 + c * size, y0 + rows * size);
  for (let q = 1; q < rows; q++) s += line(x0, y0 + q * size, x0 + cols * size, y0 + q * size);
  s += '</g>';
  for (let c = 0; c < cols; c++) for (let q = 0; q < rows; q++) s += mark(c, q, x0 + (c + 0.5) * size, y0 + (q + 0.5) * size);
  return s;
}
const square = (inner) => squares(1, 1, 52) + `<g transform="translate(0 ${CY})">${inner}</g>`;

const KNIT_GLYPHS = {
  'k-caston': () => path('M-30,-30 H30') + [-20, 0, 20].map((x) => path(`M${x - 5},-30 C${x - 12},-62 ${x + 12},-62 ${x + 5},-30`)).join(''),
  'k-knit': () => square(line(0, -15, 0, 15)),
  'k-purl': () => square(dot(0, 0, 6)),
  'k-slip': () => square(path('M-13,-13 L0,13 L13,-13')),
  'k-bindoff': () => square(path('M-17,7 C-14,-13 14,-13 17,7')),
  'k-garter': () => squares(4, 4, 16, (c, q, x, y) => (q % 2 ? '' : dot(x, y, 3))),
  'k-stockinette': () => squares(4, 4, 16, (c, q, x, y) => line(x, y - 4, x, y + 4)),
  'k-rib': () => squares(4, 4, 16, (c, q, x, y) => (c % 2 ? dot(x, y, 3) : line(x, y - 4, x, y + 4))),
  'k-seed': () => squares(4, 4, 16, (c, q, x, y) => ((c + q) % 2 ? dot(x, y, 3) : line(x, y - 4, x, y + 4))),
  'k-yo': () => square('<circle cx="0" cy="0" r="13"/>'),
  'k-kfb': () => square(path('M-13,-14 L0,1 L13,-14 M0,1 V15 M-7,8 H7')),
  'k-m1l': () => square(path('M-14,14 V-6 M-14,-6 L0,8 L14,-6 V14 M-14,-6 L-6,-14')),
  'k-m1r': () => square(path('M-14,14 V-6 L0,8 L14,-6 V14 M14,-6 L6,-14')),
  'k-k2tog': () => square(line(-14, 14, 14, -14)),
  'k-ssk': () => square(line(-14, -14, 14, 14)),
  'k-p2tog': () => square(line(-14, 14, 14, -14) + dot(9, 9, 4)),
  'k-sk2p': () => square(path('M-14,-15 L14,15 M-2,-2 L-14,15')),
  'k-ktbl': () => square(path('M-10,15 C-4,2 12,-2 9,-10 C6,-18 -6,-18 -9,-10 C-12,-2 4,2 10,15')),
  // four squares: the pair that stays in front is drawn solid
  'k-c4f': () => cable(1),
  'k-c4b': () => cable(-1),
};

/** Two pairs of stitches crossing; dir 1: the front pair leans left, -1: right. */
function cable(dir) {
  const y0 = CY + 16;
  const y1 = CY - 16;
  const at = (x) => x * dir;
  const box = `<g stroke-width="1.6" opacity=".45"><rect x="-36" y="${y1}" width="72" height="32" rx="2"/></g>`;
  // the front pair, whole; the back pair, broken where it passes behind
  return box + line(at(36), y0, at(0), y1) + line(at(0), y0, at(-36), y1)
    + line(at(-36), y0, at(-22), y0 - 12.4) + line(at(22), y1 + 12.4, at(36), y1);
}

// ---------- embroidery: the finished stitch ----------

const petalPath = (deg, len = 27, w = 8, from = 5) => `<g transform="translate(0 ${CY}) rotate(${deg})">${path(`M0,${-from} C${-w * 1.6},${-from - len * 0.5} ${-w},${-from - len} 0,${-from - len} C${w},${-from - len} ${w * 1.6},${-from - len * 0.5} 0,${-from}`)}</g>`;

const EMB_GLYPHS = {
  'e-running': () => [-32, -9, 14].map((x) => line(x, CY, x + 16, CY)).join(''),
  'e-back': () => [-33, -10, 13].map((x) => line(x, CY, x + 19, CY)).join(''),
  'e-whipped': () => line(-33, CY, 33, CY) + [-26, -10, 6, 22].map((x) => path(`M${x - 5},${CY + 8} C${x - 4},${CY - 2} ${x + 6},${CY + 2} ${x + 7},${CY - 8}`)).join(''),
  'e-split': () => [-24, -4, 16].map((x) => path(`M${x - 10},${CY} Q${x},${CY - 9} ${x + 14},${CY} Q${x},${CY + 9} ${x - 10},${CY}`)).join(''),
  'e-stem': () => [-34, -20, -6, 8].map((x) => path(`M${x},${CY + 5} C${x + 8},${CY + 5} ${x + 16},${CY - 5} ${x + 25},${CY - 5}`)).join(''),
  'e-chain': () => [-34, -12, 10].map((x) => path(`M${x},${CY} C${x + 6},${CY - 12} ${x + 24},${CY - 10} ${x + 24},${CY} C${x + 24},${CY + 10} ${x + 6},${CY + 12} ${x},${CY}`)).join(''),
  'e-couching': () => `<g stroke-width="6" opacity=".55">${path(`M-33,${CY + 5} C-18,${CY - 16} 6,${CY + 18} 33,${CY - 5}`)}</g>` + [[-20, -3], [0, 0], [20, 3]].map(([x, y]) => line(x, CY + y - 8, x, CY + y + 8)).join(''),
  'e-satin': () => Array.from({ length: 13 }, (_, i) => {
    const h = 25 * Math.sin(((i + 0.7) / 13.4) * Math.PI);
    return line(-30 + i * 5, CY - h, -30 + i * 5, CY + h);
  }).join(''),
  'e-longshort': () => Array.from({ length: 9 }, (_, i) => {
    const y = CY + (i % 2 ? -6 : 6);
    return line(-28 + i * 7, CY - 28, -28 + i * 7, y - 4) + `<g opacity=".5">${line(-28 + i * 7, y + 3, -28 + i * 7, y + 24)}</g>`;
  }).join(''),
  'e-seed': () => [[-22, -20, 30], [2, -26, 100], [24, -16, 150], [-28, 4, 80], [-6, -4, 10], [16, 6, 60], [-14, 22, 140], [10, 26, 20], [28, 22, 95]]
    .map(([x, y, a]) => `<g transform="translate(${x} ${CY + y}) rotate(${a})">${line(-5, 0, 5, 0)}</g>`).join(''),
  'e-french': () => `<circle cx="0" cy="${CY}" r="15"/>` + path(`M-9,${CY + 2} A9,8 0 0 1 9,${CY} M-4,${CY + 3} A4,4 0 1 0 3,${CY}`),
  'e-colonial': () => `<circle cx="0" cy="${CY}" r="17"/>` + path(`M-10,${CY - 4} C-4,${CY - 14} 6,${CY + 6} 11,${CY - 3} M-10,${CY + 4} C-4,${CY + 13} 4,${CY - 4} 10,${CY + 8}`),
  'e-bullion': () => `<rect x="-32" y="${CY - 9}" width="64" height="18" rx="9"/>` + [-22, -13, -4, 5, 14, 23].map((x) => line(x - 2, CY + 9, x + 2, CY - 9)).join(''),
  'e-daisy': () => [0, 72, 144, 216, 288].map((a) => petalPath(a)).join(''),
  'e-fly': () => path(`M-24,${CY - 22} L0,${CY + 2} L24,${CY - 22}`) + line(0, CY + 2, 0, CY + 26),
  'e-feather': () => path(`M-6,-86 Q-2,-70 8,-64 Q24,-68 28,-84 M8,-64 Q4,-46 -8,-40 Q-24,-46 -28,-62 M-8,-40 Q-2,-20 8,-14 Q24,-20 28,-38 M8,-14 L8,-4`),
  'e-wheel': () => {
    // the rows of weaving, each a ring broken where it passes under
    let s = '';
    [7, 14, 21, 28].forEach((d, k) => {
      for (let i = 0; i < 3; i++) {
        const a0 = ((i * 120 + k * 48) * Math.PI) / 180;
        const a1 = a0 + (98 * Math.PI) / 180;
        s += path(`M${r(Math.cos(a0) * d)},${r(CY + Math.sin(a0) * d)} A${d},${d} 0 0 1 ${r(Math.cos(a1) * d)},${r(CY + Math.sin(a1) * d)}`);
      }
    });
    return s;
  },
  'e-blanket': () => line(-34, CY + 16, 34, CY + 16) + [-34, -11, 12, 34].map((x) => line(x, CY + 16, x, CY - 16)).join(''),
  'e-cross': () => [-17, 17].map((x) => line(x - 13, CY + 13, x + 13, CY - 13) + line(x - 13, CY - 13, x + 13, CY + 13)).join(''),
  'e-herringbone': () => path(`M-35,${CY + 17} L-9,${CY - 17} M-19,${CY - 17} L9,${CY + 17} M-1,${CY + 17} L25,${CY - 17} M15,${CY - 17} L35,${CY + 9}`),
};

const ALL_GLYPHS = { ...GLYPHS, ...KNIT_GLYPHS, ...EMB_GLYPHS };

/** Inner SVG markup (no <svg> wrapper) for a symbol spec. */
export function glyph(spec) {
  const fn = ALL_GLYPHS[spec.kind];
  return fn ? fn(spec) : '';
}

/** A standalone <svg> of a stitch symbol. */
export function symbolSVG(spec, { label = '', cls = 'sym' } = {}) {
  const what = spec.kind.startsWith('e-') ? 'finished' : 'chart symbol';
  const a11y = label ? `role="img" aria-label="${label} ${what}"` : 'aria-hidden="true"';
  // heights are measured from this line, so only crochet symbols stand on one
  const ground = GLYPHS[spec.kind] ? '<line class="sym-base" x1="-34" y1="0" x2="34" y2="0"/>' : '';
  return `<svg class="${cls}" viewBox="${VIEWBOX}" ${a11y}>
    ${ground}
    <g class="sym-ink" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${glyph(spec)}</g>
  </svg>`;
}
