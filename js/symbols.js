// Crochet chart symbols, drawn as SVG.
//
// Every symbol shares one coordinate system: the base of the stitch sits at
// y = 0 and one chain of height is U units tall, going up (negative y). So when
// symbols are shown at the same size, their heights compare truthfully.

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

/** Inner SVG markup (no <svg> wrapper) for a symbol spec. */
export function glyph(spec) {
  const fn = GLYPHS[spec.kind];
  return fn ? fn(spec) : '';
}

/** A standalone <svg> of a stitch symbol. */
export function symbolSVG(spec, { label = '', cls = 'sym' } = {}) {
  const a11y = label ? `role="img" aria-label="${label} chart symbol"` : 'aria-hidden="true"';
  return `<svg class="${cls}" viewBox="${VIEWBOX}" ${a11y}>
    <line class="sym-base" x1="-34" y1="0" x2="34" y2="0"/>
    <g class="sym-ink" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${glyph(spec)}</g>
  </svg>`;
}
