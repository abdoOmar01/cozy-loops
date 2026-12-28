// Embroidery stitch data.
//
// Positions are [x, y] in the 360 x 240 picture. `marks` are the lettered holes
// that captions talk about: { A: [x, y, side] }, the letter sitting on that side
// (n, s, e, w). `guide` is a faint line to follow, and `have` is thread already
// there before the first step.
//
// Step actions (drawn by js/embroidery-motion.js):
//   up      the needle comes up through the fabric at `at`
//   down    the needle goes down at `at`, laying a stitch. `shape` is the thread's
//           path if it isn't straight; `id` names it so a later step can move it;
//           `open` parts its strands by that much (split stitch)
//   wrap    wind the thread n times round the needle (style = 'coil' | 'eight')
//   under   slide the needle under a stitch from `from` to `to`, without piercing
//           the fabric; `adds` is the thread it leaves, in order
//   roll    pull the needle through its wraps, laying them as a coil (bullion)
//   seq     play `sub` as one step; with `times`, a counter shows on the picture
// `snug` ({ id, to }) on any step pulls an earlier thread into its final shape.
// `c` picks a thread: 'two' is a second colour, 'laid' a thick thread.

export const EMB_CATEGORIES = [
  { id: 'e-line', label: 'Lines' },
  { id: 'e-fill', label: 'Filling' },
  { id: 'e-knot', label: 'Knots' },
  { id: 'e-loop', label: 'Loops & flowers' },
  { id: 'e-edge', label: 'Borders' },
];

const named = (name) => ({ us: { name, abbr: '' }, uk: { name, abbr: '' } });
const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const add = ([x, y], dx, dy) => [x + dx, y + dy];
const up = (at, more) => ({ a: 'up', at, ...more });
const down = (at, more) => ({ a: 'down', at, ...more });
const polar = ([x, y], deg, d) => [x + Math.cos((deg * Math.PI) / 180) * d, y + Math.sin((deg * Math.PI) / 180) * d];

const Y = 140; // the line most stitches are worked along

// ---------- shapes used by several stitches ----------

/** A chain-stitch loop from p toward the angle `deg`, len long: loose, then snug. */
function petal(p, deg, len, fat = 1) {
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  const at = (u, v) => [p[0] + u * c - v * s, p[1] + u * s + v * c];
  const loop = (l, w) => [p, at(l * 0.3, -w * 0.75), at(l * 0.72, -w), at(l, 0), at(l * 0.72, w), at(l * 0.3, w * 0.75), p];
  return { loose: loop(len * 1.3, 19 * fat), snug: loop(len + 2, 10 * fat) };
}

/** The V or L a held-down loop makes: a to b, caught at c. */
const caught = (a, c, b, sag) => ({
  loose: [a, [(a[0] * 2 + c[0]) / 3, (a[1] + c[1]) / 2 + sag * 0.6], add(c, 0, sag), [(b[0] * 2 + c[0]) / 3, (b[1] + c[1]) / 2 + sag * 0.6], b],
  snug: [a, [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], c, [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2], b],
});

// chain
const CH = range(5, (i) => [90 + i * 44, Y]);
const chainLink = (i) => petal(CH[i], 0, 44);
const chainStep = (i) => [
  down(CH[i], { id: `c${i}`, shape: chainLink(i).loose }),
  up(CH[i + 1], { snug: { id: `c${i}`, to: chainLink(i).snug } }),
];

// satin: a leaf shape filled with side-by-side stitches
const LEAF = range(19, (i) => {
  const x = 124 + i * 6.4;
  const h = 44 * Math.sin(((i + 1.2) / 20.4) * Math.PI);
  return { low: [x, 134 + h], high: [x, 134 - h] };
});

// long and short: two interlocking rows
const LS = range(17, (i) => {
  const x = 124 + i * 6.8;
  const end = i % 2 ? 122 : 144;
  return { x, top: [x, 84], end: [x, end] };
});

const SEEDS = [
  [118, 108, 30], [150, 92, 110], [182, 112, 65], [214, 94, 10], [240, 118, 130], [134, 140, 75], [166, 146, 160],
  [198, 142, 100], [228, 152, 35], [120, 174, 140], [152, 180, 20], [184, 176, 80], [214, 184, 150], [244, 180, 60],
].map(([x, y, a]) => [polar([x, y], a, 8), polar([x, y], a, -8)]);

// lazy daisy: five petals round a centre
const DAISY = [168, 132];
const petalAt = (i) => {
  const deg = -90 + i * 72;
  const base = polar(DAISY, deg, 9);
  return { ...petal(base, deg, 44, 1.15), base, tip: polar(base, deg, 44), pin: polar(base, deg, 55) };
};
const petalSteps = (i) => {
  const p = petalAt(i);
  return [up(p.base), down(p.base, { id: `p${i}`, shape: p.loose }), up(p.tip, { snug: { id: `p${i}`, to: p.snug } }), down(p.pin)];
};

// woven wheel: five spokes, then over and under round them
const HUB = [168, 136];
const spoke = (i) => -90 + i * 72;
const weave = (n) => {
  // from between two spokes: under one, then over the next
  const start = -90 - 36 + n * 144;
  const rad = (d) => 7 + (((n * 144 + d) / 360) * 7.6);
  const arc = (a, b) => range(5, (k) => polar(HUB, start + a + ((b - a) * k) / 4, rad(a + ((b - a) * k) / 4)));
  return {
    a: 'under', from: arc(0, 72)[0], to: arc(0, 72)[4], c: 'two',
    adds: [{ pts: arc(0, 72), z: -1 }, { pts: arc(72, 144), z: 1 }],
  };
};

// blanket
const BL = range(5, (i) => ({ low: [84 + i * 40, 168], high: [84 + i * 40, 112] }));
const blanketStep = (i) => {
  const l = caught(BL[i].low, BL[i + 1].low, BL[i + 1].high, 24);
  return [
    down(BL[i + 1].high, { id: `b${i}`, shape: l.loose }),
    up(BL[i + 1].low, { snug: { id: `b${i}`, to: l.snug, sharp: 1 } }),
  ];
};

// feather: loops swinging right, then left, down a centre line
const FE = [[168, 62], [184, 92], [156, 122], [184, 152], [156, 182]];
const featherStep = (i) => {
  const right = i % 2 === 0;
  const a = FE[i];
  const c = FE[i + 1];
  const b = [right ? a[0] + 48 : a[0] - 48, a[1] + 2];
  const l = caught(a, c, b, 16);
  return [down(b, { id: `f${i}`, shape: l.loose }), up(c, { snug: { id: `f${i}`, to: l.snug } })];
};

// cross stitch
const XS = range(3, (i) => 116 + i * 44); // neighbours share their corner holes
const X0 = 116;
const X1 = 160;

// herringbone
const HB = { t: 106, b: 168 };

const back = (i) => [270 - i * 40, Y]; // backstitch holes, right to left
const WH = range(5, (i) => [80 + i * 42, 122 + i * 42]); // whipped backstitch
const whip = (i) => {
  const x = (WH[i][0] + WH[i][1]) / 2;
  const adds = [{ pts: [[x + 3, Y - 9], [x, Y], [x - 3, Y + 9]], z: -1 }];
  if (i === 0) adds.unshift({ pts: [[80, Y], [90, Y - 6], [x + 3, Y - 9]], z: 1 }); // from where it came up
  if (i < 4) adds.push({ pts: [[x - 3, Y + 9], [x + 21, Y], [x + 45, Y - 9]], z: 1 });
  return { a: 'under', from: [x + 3, Y - 9], to: [x - 3, Y + 9], c: 'two', adds };
};

export const EMBROIDERY = [
  // ---------- lines ----------
  {
    id: 'e_running',
    cat: 'e-line',
    ...named('Running stitch'),
    symbol: { kind: 'e-running' },
    level: 'Easy',
    guide: [[80, Y], [290, Y]],
    marks: { A: [270, Y, 's'], B: [234, Y, 's'], C: [208, Y, 's'], D: [172, Y, 's'] },
    summary: 'The simplest stitch: in and out along a line, leaving small gaps. It makes a light, dashed line.',
    facts: [['Good for', 'Outlines, borders, quilting and sashiko'], ['Work from', 'Right to left'], ['Looks like', 'A dashed line']],
    steps: [
      up([270, Y], { cap: 'Bring the needle up at A.' }),
      down([234, Y], { cap: 'Go down at B, a stitch length along the line.' }),
      up([208, Y], { cap: 'Come up at C, leaving a small gap.' }),
      down([172, Y], { cap: 'Go down at D.' }),
      { a: 'seq', sub: [up([146, Y]), down([110, Y])], cap: 'Carry on along the line, keeping stitches and gaps even.' },
    ],
    tips: [
      'Once it feels easy, load several stitches on the needle before pulling the thread through.',
      'Pull just until the thread lies flat. Too tight and the fabric puckers.',
    ],
  },
  {
    id: 'e_back',
    cat: 'e-line',
    ...named('Backstitch'),
    symbol: { kind: 'e-back' },
    level: 'Easy',
    guide: [[80, Y], [290, Y]],
    marks: { A: [230, Y, 's'], B: [270, Y, 's'], C: [190, Y, 's'], D: [150, Y, 's'] },
    summary: 'A solid, unbroken line. Each stitch goes back to meet the one before, so there are no gaps.',
    facts: [['Good for', 'Outlines, lettering and fine detail'], ['Work from', 'Right to left'], ['Looks like', 'A solid line']],
    steps: [
      up(back(1), { cap: 'Come up at A, one stitch length in from the start of the line.' }),
      down(back(0), { cap: 'Go back and down at B, the start of the line.' }),
      up(back(2), { cap: 'Come up at C, a stitch length past A.' }),
      down(back(1), { cap: 'Go back and down at A, in the same hole as before.' }),
      { a: 'seq', sub: [up(back(3)), down(back(2)), up(back(4)), down(back(3))], cap: 'Keep going: up one stitch ahead (D), then back into the last hole.' },
    ],
    tips: ['Use shorter stitches round curves so the line stays smooth.', 'Small, even stitches matter more than speed, above all in lettering.'],
  },
  {
    id: 'e_whipped',
    cat: 'e-line',
    ...named('Whipped backstitch'),
    symbol: { kind: 'e-whipped' },
    level: 'Easy',
    guide: [[70, Y], [300, Y]],
    marks: { A: [80, Y, 's'] },
    have: WH.map(([a, b]) => ({ pts: [[a, Y], [(a + b) / 2, Y], [b, Y]] })),
    summary: 'A second thread wound round a line of backstitch. It smooths the line into a raised cord, plain or in two colours.',
    facts: [['Good for', 'Stems, smooth lettering and candy-cane stripes'], ['Work from', 'Either end'], ['Start with', 'A line of {e_back}']],
    steps: [
      up([80, Y], { c: 'two', cap: 'Work a line of backstitch first. Bring a second thread up at A, the start of the line.' }),
      { ...whip(0), cap: 'Slide the needle under the first stitch from top to bottom. Go under the stitch only, not into the fabric.' },
      { ...whip(1), cap: 'Go over the line and under the next stitch, from top to bottom again.' },
      { a: 'seq', sub: [whip(2), whip(3), whip(4)], cap: 'Carry on to the end, always going under in the same direction.' },
      down([290, Y], { c: 'two', cap: 'Go down at the end of the line.' }),
    ],
    tips: ['Slide the needle through eye first, or use a blunt one, so you don’t split the threads.'],
  },
  {
    id: 'e_split',
    cat: 'e-line',
    ...named('Split stitch'),
    symbol: { kind: 'e-split' },
    level: 'Easy',
    guide: [[80, Y], [290, Y]],
    marks: { A: [90, Y, 's'], B: [140, Y, 's'], C: [116, Y, 'n'], D: [172, Y, 's'] },
    summary: 'Each stitch comes up through the middle of the one before, splitting its thread. It looks like a tiny, flat chain.',
    facts: [['Good for', 'Smooth outlines, and edging under satin stitch'], ['Work from', 'Left to right'], ['Strands', 'An even number splits most neatly']],
    steps: [
      up([90, Y], { cap: 'Bring the needle up at A.' }),
      down([140, Y], { open: 3, cap: 'Go down at B to make one straight stitch.' }),
      up([116, Y], { cap: 'Come up at C, through the middle of that stitch, splitting the thread.' }),
      down([172, Y], { open: 3, cap: 'Go down at D, a stitch length ahead.' }),
      { a: 'seq', sub: [up([148, Y]), down([204, Y], { open: 3 }), up([180, Y]), down([236, Y], { open: 3 }), up([212, Y]), down([268, Y], { open: 3 })], cap: 'Repeat: always come up through the last stitch.' },
    ],
    tips: ['A sharp needle splits the thread cleanly.'],
  },
  {
    id: 'e_stem',
    cat: 'e-line',
    ...named('Stem stitch'),
    symbol: { kind: 'e-stem' },
    level: 'Easy',
    guide: [[80, Y], [290, Y]],
    marks: { A: [90, Y + 3, 's'], B: [146, Y - 3, 'n'], C: [118, Y + 3, 's'], D: [174, Y - 3, 'n'] },
    summary: 'Overlapping, slanted stitches that twist into a rope. The classic choice for plant stems and curves.',
    facts: [['Good for', 'Stems, vines and curved lines'], ['Work from', 'Left to right'], ['Looks like', 'A fine rope']],
    steps: [
      up([90, Y + 3], { cap: 'Bring the needle up at A.' }),
      down([146, Y - 3], { cap: 'Go down at B, keeping the thread below the needle.' }),
      up([118, Y + 3], { cap: 'Come up at C, halfway back and just below the first stitch.' }),
      down([174, Y - 3], { cap: 'Go down at D, a stitch length ahead.' }),
      { a: 'seq', sub: [up([146, Y + 3]), down([202, Y - 3]), up([174, Y + 3]), down([230, Y - 3]), up([202, Y + 3]), down([258, Y - 3])], cap: 'Repeat, always coming up on the same side of the line.' },
    ],
    tips: ['Keep the thread on the same side all the way, or the rope changes direction.', 'With the thread above instead, it’s called outline stitch.'],
  },
  {
    id: 'e_chain',
    cat: 'e-line',
    ...named('Chain stitch'),
    symbol: { kind: 'e-chain' },
    level: 'Easy',
    guide: [[80, Y], [290, Y]],
    marks: { A: [90, Y, 'w'], B: [134, Y, 's'] },
    summary: 'A row of linked loops, each one holding down the last. It makes a bold line and can fill shapes too.',
    facts: [['Good for', 'Bold outlines, lettering and filling'], ['Work from', 'Any direction'], ['Looks like', 'Links in a chain']],
    steps: [
      up(CH[0], { cap: 'Bring the needle up at A.' }),
      { ...chainStep(0)[0], cap: 'Go down again at A, but don’t pull tight: leave a loop on top.' },
      { ...chainStep(0)[1], cap: 'Come up at B, inside the loop, and pull gently until it lies flat.' },
      { a: 'seq', sub: chainStep(1), cap: 'Go down at B again, inside the first loop, and make the next loop the same way.' },
      { a: 'seq', sub: [...chainStep(2), ...chainStep(3).slice(0, 1), up([262, Y], { snug: { id: 'c3', to: petal(CH[3], 0, 40).snug } }), down([274, Y])], cap: 'Carry on. After the last loop, make a tiny stitch over its end to hold it.' },
    ],
    tips: ['Don’t pull hard: a relaxed loop looks round, a tight one turns into a line.'],
  },
  {
    id: 'e_couching',
    cat: 'e-line',
    ...named('Couching'),
    symbol: { kind: 'e-couching' },
    level: 'Easy',
    marks: { A: [76, 150, 's'], B: [286, 130, 's'], C: [112, 137, 's'], D: [112, 121, 'n'] },
    summary: 'A thick or special thread is laid on the surface and held down with tiny stitches in a second thread.',
    facts: [['Good for', 'Wool, metallic thread and flowing lines'], ['Threads', 'Two: one to lay, one to stitch'], ['Work from', 'Either end']],
    steps: [
      up([76, 150], { c: 'laid', cap: 'Bring the thick thread up at A.' }),
      down([286, 130], { c: 'laid', shape: [[76, 150], [112, 129], [147, 124], [182, 138], [217, 150], [252, 144], [286, 130]], cap: 'Lay it along your line and take it down at B.' }),
      up([112, 137], { cap: 'With a thinner thread, come up at C, right beside the thick one.' }),
      down([112, 121], { cap: 'Go over it and down at D. That tiny stitch holds it in place.' }),
      { a: 'seq', sub: [[147, 124], [182, 138], [217, 150], [252, 144]].flatMap(([x, y]) => [up([x, y + 8]), down([x, y - 8])]), cap: 'Repeat every few millimetres to the end of the line.' },
    ],
    tips: ['Put the holding stitches closer together round curves.', 'Match the thin thread to hide it, or use a contrast to show it off.'],
  },

  // ---------- filling ----------
  {
    id: 'e_satin',
    cat: 'e-fill',
    ...named('Satin stitch'),
    symbol: { kind: 'e-satin' },
    level: 'Medium',
    outline: [...LEAF.map((l) => add(l.high, 0, -2)), ...[...LEAF].reverse().map((l) => add(l.low, 0, 2))],
    marks: { A: [...LEAF[0].low, 's'], B: [...LEAF[0].high, 'n'] },
    summary: 'Straight stitches laid side by side to cover a shape completely. The surface is smooth and shiny.',
    facts: [['Good for', 'Leaves, petals, letters and small shapes'], ['Best width', 'Up to about 1 cm, so threads don’t snag'], ['Strands', '1 to 3 give the smoothest finish']],
    steps: [
      up(LEAF[0].low, { cap: 'Come up at A, on the edge of the shape.' }),
      down(LEAF[0].high, { cap: 'Go straight across and down at B, on the opposite edge.' }),
      { a: 'seq', sub: [up(LEAF[1].low), down(LEAF[1].high)], cap: 'Come up right beside A and go down right beside B, with no gap between the stitches.' },
      { a: 'seq', sub: LEAF.slice(2).flatMap((l) => [up(l.low), down(l.high)]), cap: 'Keep going until the shape is full, always coming up on the same side.' },
    ],
    tips: ['Outline the shape in {e_split} first and stitch over it for a crisp, raised edge.', 'Start in the middle and fill one half at a time to keep the angle even.'],
  },
  {
    id: 'e_longshort',
    cat: 'e-fill',
    ...named('Long and short stitch'),
    symbol: { kind: 'e-longshort' },
    level: 'Practice',
    guide: [[108, 84], [246, 84]],
    marks: { A: [...LS[0].end, 'w'], B: [...LS[0].top, 'n'] },
    summary: 'Rows of stitches that dovetail into each other, so colours blend like paint. Also called thread painting.',
    facts: [['Good for', 'Shaded petals, animals and larger shapes'], ['Strands', '1 or 2'], ['Also called', 'Thread painting, needle painting']],
    steps: [
      up(LS[0].end, { cap: 'Come up at A, inside the shape.' }),
      down(LS[0].top, { cap: 'Go down at B on the edge. This is a long stitch.' }),
      { a: 'seq', sub: [up(LS[1].end), down(LS[1].top)], cap: 'Make a shorter stitch right beside it, down on the same edge.' },
      { a: 'seq', sub: LS.slice(2).flatMap((l) => [up(l.end), down(l.top)]), cap: 'Alternate long and short along the whole edge.' },
      { a: 'seq', sub: LS.flatMap((l) => [up([l.x, l.end[1] + 46], { c: 'two' }), down(add(l.end, 0, -5), { c: 'two' })]), cap: 'For the next row, use long stitches in the next shade. Go down into the ends of the first row, so the colours mix.' },
    ],
    tips: ['Vary the lengths a little. If the stitches line up too well, you’ll see stripes.', 'Choose shades that are close together for a soft blend.'],
  },
  {
    id: 'e_seed',
    cat: 'e-fill',
    ...named('Seed stitch'),
    symbol: { kind: 'e-seed' },
    level: 'Easy',
    outline: range(24, (i) => [182 + Math.cos((i / 24) * Math.PI * 2) * 90, 138 + Math.sin((i / 24) * Math.PI * 2) * 72]),
    marks: { A: [...SEEDS[0][0], 'e'], B: [...SEEDS[0][1], 'w'] },
    summary: 'Tiny straight stitches scattered in every direction. A quick, light filling that adds texture.',
    facts: [['Good for', 'Light filling, shading and backgrounds'], ['Looks like', 'Scattered seeds'], ['Also called', 'Rice stitch, seeding']],
    steps: [
      up(SEEDS[0][0], { cap: 'Come up at A, anywhere in the shape.' }),
      down(SEEDS[0][1], { cap: 'Go down at B to make one tiny stitch.' }),
      { a: 'seq', sub: [up(SEEDS[1][0]), down(SEEDS[1][1])], cap: 'Make another a little way off, pointing in a different direction.' },
      { a: 'seq', sub: SEEDS.slice(2).flatMap(([a, b]) => [up(a), down(b)]), cap: 'Scatter more until the shape is filled, all about the same length.' },
    ],
    tips: ['Place them closer together to shade one side of a shape.', 'Take short jumps, so the thread behind doesn’t show through pale fabric.'],
  },

  // ---------- knots ----------
  {
    id: 'e_french',
    cat: 'e-knot',
    ...named('French knot'),
    symbol: { kind: 'e-french' },
    level: 'Medium',
    marks: { A: [160, 150, 'w'], B: [167, 148, 'e'] },
    zoom: { s: 1.8, x: 180, y: 126 },
    summary: 'A small, round knot that sits on the surface like a bead. Lovely for flower centres, eyes and dots.',
    facts: [['Good for', 'Flower centres, eyes, berries and texture'], ['Wraps', '1 or 2'], ['Bigger knot', 'Use more strands, not more wraps']],
    steps: [
      up([160, 150], { cap: 'Bring the needle up at A.' }),
      { a: 'wrap', n: 2, cap: 'Hold the needle near the fabric and wrap the thread around it twice.' },
      down([167, 148], { knot: 'french', cap: 'Keep the thread snug and go down at B, right beside A but not in the same hole. The wraps slide down into a knot.' }),
    ],
    tips: ['Keep hold of the thread until the knot is nearly closed. That stops it tangling.', 'If the knot pops through to the back, you went down in the same hole. Leave a thread or two of fabric between.'],
  },
  {
    id: 'e_colonial',
    cat: 'e-knot',
    ...named('Colonial knot'),
    symbol: { kind: 'e-colonial' },
    level: 'Medium',
    marks: { A: [160, 150, 'w'], B: [167, 148, 'e'] },
    zoom: { s: 1.8, x: 180, y: 126 },
    summary: 'A sturdy knot made with a figure of eight. A little bigger and taller than a French knot, and less likely to come loose.',
    facts: [['Good for', 'Candlewicking, dots and flower centres'], ['Wraps', 'One figure of eight'], ['Compared with a French knot', 'Taller and firmer']],
    steps: [
      up([160, 150], { cap: 'Bring the needle up at A.' }),
      { a: 'wrap', n: 2, style: 'eight', cap: 'Wind the thread over the needle one way, then under it the other way, making a figure of eight.' },
      down([167, 148], { knot: 'colonial', cap: 'Pull the thread snug and go down at B, right beside A. The eight closes into a knot.' }),
    ],
    tips: ['It uses less thread than a French knot of the same size, so it suits rows of dots.'],
  },
  {
    id: 'e_bullion',
    cat: 'e-knot',
    ...named('Bullion knot'),
    symbol: { kind: 'e-bullion' },
    level: 'Practice',
    zoom: { s: 1.35, x: 180, y: 140 },
    marks: { A: [138, 160, 's'], B: [206, 160, 's'] },
    summary: 'A long, coiled knot like a tiny spring. Curve a few together and they make a rose.',
    facts: [['Good for', 'Roses, petals and ears of wheat'], ['Wraps', 'Enough to cover the space from A to B'], ['Needle', 'A straw (milliner’s) needle, as its eye is no wider than its shaft']],
    steps: [
      up([138, 160], { cap: 'Bring the needle up at A.' }),
      down([206, 160], { id: 'slack', shape: [[138, 160], [140, 196], [172, 212], [204, 196], [206, 160]], cap: 'Go down at B, leaving a loose loop on top.' }),
      up([138, 160], { hold: true, cap: 'Bring the needle back up at A, but only part of the way.' }),
      { a: 'wrap', n: 8, cap: 'Wrap the loose thread around the needle until the wraps are as long as the space from A to B.' },
      { a: 'roll', to: [206, 160], cap: 'Hold the wraps gently and pull the needle through. Then lay the coil down towards B.' },
      down([206, 160], { short: true, cap: 'Go down at B to hold the coil in place.' }),
    ],
    tips: ['Wrap evenly but not tightly, or the needle won’t slide through.', 'Add a few extra wraps to make the knot curve.'],
  },

  // ---------- loops and flowers ----------
  {
    id: 'e_daisy',
    cat: 'e-loop',
    ...named('Lazy daisy'),
    symbol: { kind: 'e-daisy' },
    level: 'Easy',
    marks: { A: [...petalAt(0).base, 's'], B: [...petalAt(0).tip, 'w'], C: [...petalAt(0).pin, 'e'] },
    summary: 'Single chain loops, each held by a tiny stitch. Arrange them in a ring to make a flower.',
    facts: [['Good for', 'Petals, leaves and little flowers'], ['Also called', 'Detached chain stitch'], ['Strands', '2 to 6']],
    steps: [
      { ...petalSteps(0)[0], cap: 'Bring the needle up at A, near the middle of the flower.' },
      { ...petalSteps(0)[1], cap: 'Go back down at A, leaving a loop.' },
      { ...petalSteps(0)[2], cap: 'Come up at B, inside the loop, and pull until it’s the shape of a petal.' },
      { ...petalSteps(0)[3], cap: 'Go over the loop and down at C. That tiny stitch holds the petal.' },
      { a: 'seq', times: 4, word: 'Petal', sub: [1, 2, 3, 4].flatMap(petalSteps), cap: 'Turn a little and repeat for each petal.' },
    ],
    tips: ['Fill the middle with {e_french}s.', 'Mark the petal tips with a washable pen first, to keep them even.'],
    done: 'That’s a daisy!',
  },
  {
    id: 'e_fly',
    cat: 'e-loop',
    ...named('Fly stitch'),
    symbol: { kind: 'e-fly' },
    level: 'Easy',
    marks: { A: [136, 92, 'w'], B: [208, 92, 'e'], C: [172, 134, 'n'], D: [172, 176, 's'] },
    summary: 'An open loop held down in the middle, making a V or a Y. Stack them to make a fern or a leaf.',
    facts: [['Good for', 'Leaves, ferns and scattered filling'], ['Looks like', 'A V or a Y'], ['Work from', 'Top to bottom']],
    steps: [
      up([136, 92], { cap: 'Bring the needle up at A.' }),
      down([208, 92], { id: 'fly', shape: caught([136, 92], [172, 134], [208, 92], 26).loose, cap: 'Go down at B, level with A, leaving the thread loose below.' }),
      up([172, 134], { snug: { id: 'fly', to: caught([136, 92], [172, 134], [208, 92], 26).snug }, cap: 'Come up at C, inside the loop, and pull until it makes a V.' }),
      down([172, 176], { cap: 'Go over the thread and down at D. A short stitch makes a V, a long one a Y.' }),
    ],
    tips: ['Work them close together down a line to fill a leaf.'],
  },
  {
    id: 'e_feather',
    cat: 'e-loop',
    ...named('Feather stitch'),
    symbol: { kind: 'e-feather' },
    level: 'Medium',
    guide: [[170, 50], [170, 214]],
    marks: { A: [...FE[0], 'w'], B: [216, 64, 'e'], C: [...FE[1], 's'], D: [136, 94, 'w'] },
    summary: 'Open loops that swing from side to side down a line, like a feathery vine.',
    facts: [['Good for', 'Vines, seaweed and crazy quilting'], ['Work from', 'Top to bottom'], ['Looks like', 'A branching stem']],
    steps: [
      up(FE[0], { cap: 'Bring the needle up at A, at the top of the line.' }),
      { ...featherStep(0)[0], cap: 'Go down at B, to the right and level with A, leaving a loop.' },
      { ...featherStep(0)[1], cap: 'Come up at C, lower down and inside the loop, and pull gently.' },
      { a: 'seq', sub: featherStep(1), cap: 'Do the same to the left: down at D, then up inside the new loop.' },
      { a: 'seq', sub: [...featherStep(2), ...featherStep(3), down([156, 200])], cap: 'Swing right and left down the line. Finish with a small stitch over the last loop.' },
    ],
    tips: ['Two or three loops to one side before swapping makes a wider, wavier line.'],
  },
  {
    id: 'e_wheel',
    cat: 'e-loop',
    ...named('Woven wheel'),
    symbol: { kind: 'e-wheel' },
    level: 'Medium',
    marks: { A: [...polar(HUB, -90, 52), 'n'], B: [...HUB, 's'] },
    summary: 'Five spokes with thread woven over and under them, round and round. It puffs up into a rose.',
    facts: [['Good for', 'Roses and round, raised flowers'], ['Spokes', 'Always an odd number'], ['Also called', 'Spider web rose, woven rose']],
    steps: [
      up(polar(HUB, -90, 52), { cap: 'Come up at A, on the edge of the circle.' }),
      down(HUB, { cap: 'Go down at B, the centre. That’s one spoke.' }),
      { a: 'seq', times: 4, word: 'Spoke', sub: [1, 2, 3, 4].flatMap((i) => [up(polar(HUB, spoke(i), 52)), down(HUB)]), cap: 'Make four more spokes, evenly spaced.' },
      up(weave(0).from, { c: 'two', cap: 'Come up near the centre, between two spokes.' }),
      { ...weave(0), cap: 'Slide the needle under one spoke and over the next, without going into the fabric.' },
      { a: 'seq', sub: range(12, (i) => weave(i + 1)), cap: 'Weave round and round, under and over, until the spokes are covered. Then go down behind the edge.' },
    ],
    tips: ['Weave with the eye end of the needle first, so you don’t catch the fabric.', 'Keep the first rounds snug and loosen up towards the edge for fuller petals.'],
    done: 'That’s a woven rose! Keep going until the spokes are hidden.',
  },

  // ---------- borders ----------
  {
    id: 'e_blanket',
    cat: 'e-edge',
    ...named('Blanket stitch'),
    symbol: { kind: 'e-blanket' },
    level: 'Easy',
    guide: [[70, 168], [290, 168]],
    marks: { A: [...BL[0].low, 's'], B: [...BL[1].high, 'n'], C: [...BL[1].low, 's'] },
    summary: 'Upright stitches joined by a line along the bottom. It finishes edges and holds on appliqué.',
    facts: [['Good for', 'Edges of blankets and felt, and appliqué'], ['Work from', 'Left to right'], ['Close together', 'It is called buttonhole stitch']],
    steps: [
      up(BL[0].low, { cap: 'Come up at A, on the bottom line.' }),
      { ...blanketStep(0)[0], cap: 'Go down at B, above and to the right, leaving the thread loose.' },
      { ...blanketStep(0)[1], cap: 'Come up at C, straight below B, with the thread under the needle. Pull until it makes an L.' },
      { a: 'seq', times: 3, word: 'Stitch', sub: [1, 2, 3].flatMap(blanketStep), cap: 'Repeat along the edge, keeping the height and spacing even.' },
      down([252, 168], { cap: 'Finish with a tiny stitch over the last loop.' }),
    ],
    tips: ['At a corner, work three stitches into the same top hole.', 'On the edge of felt, come up from behind the edge instead of through the fabric.'],
  },
  {
    id: 'e_cross',
    cat: 'e-edge',
    ...named('Cross stitch'),
    symbol: { kind: 'e-cross' },
    level: 'Easy',
    grid: { x: 116, y: 116, n: 3, s: 44 },
    marks: { A: [XS[0], X1, 's'], B: [XS[0] + 44, X0, 'n'], C: [XS[0] + 44, X1, 's'], D: [XS[0], X0, 'n'] },
    summary: 'Two diagonal stitches that cross in the middle. Worked on evenly woven fabric, rows of them build up a picture.',
    facts: [['Good for', 'Borders, samplers and charted pictures'], ['Fabric', 'Aida or evenweave'], ['Strands', '2 on 14-count Aida']],
    steps: [
      up([XS[0], X1], { cap: 'Come up at A, the bottom left corner of a square.' }),
      down([XS[0] + 44, X0], { cap: 'Go down at B, the top right corner.' }),
      up([XS[0] + 44, X1], { cap: 'Come up at C, the bottom right corner.' }),
      down([XS[0], X0], { cap: 'Go down at D, the top left corner. That’s one cross.' }),
      { a: 'seq', times: 2, word: 'Cross', sub: [1, 2].flatMap((i) => [up([XS[i], X1]), down([XS[i] + 44, X0]), up([XS[i] + 44, X1]), down([XS[i], X0])]), cap: 'Repeat in the next square. Make every top stitch slant the same way.' },
    ],
    tips: ['For a long row, work all the first slants one way, then cross them all on the way back. It’s quicker and neater behind.'],
  },
  {
    id: 'e_herringbone',
    cat: 'e-edge',
    ...named('Herringbone stitch'),
    symbol: { kind: 'e-herringbone' },
    level: 'Medium',
    guide: [[70, HB.b], [296, HB.b]],
    guide2: [[70, HB.t], [296, HB.t]],
    marks: { A: [80, HB.b, 's'], B: [136, HB.t, 'n'], C: [114, HB.t, 'n'], D: [170, HB.b, 's'], E: [148, HB.b, 's'] },
    summary: 'Long diagonal stitches that cross near the top and the bottom, between two lines.',
    facts: [['Good for', 'Borders, hems and covering seams'], ['Work from', 'Left to right'], ['Looks like', 'A row of overlapping Xs']],
    steps: [
      up([80, HB.b], { cap: 'Come up at A, on the bottom line.' }),
      down([136, HB.t], { cap: 'Go down at B, on the top line and further right.' }),
      up([114, HB.t], { cap: 'Come up at C, a little way back along the top line.' }),
      down([170, HB.b], { cap: 'Go down at D, on the bottom line. This stitch crosses the first near the top.' }),
      { a: 'seq', sub: [up([148, HB.b]), down([204, HB.t]), up([182, HB.t]), down([238, HB.b]), up([216, HB.b]), down([272, HB.t])], cap: 'Come up a little way back at E and carry on, zigzagging between the lines.' },
    ],
    tips: ['Draw both lines with a washable pen to keep the height even.', 'Weave a second colour through the crosses for a fancier border.'],
  },
];

// draw everything a little larger, unless a stitch sets its own zoom
const TALL = ['e_daisy', 'e_fly', 'e_feather', 'e_wheel', 'e_herringbone']; // these need the room
for (const s of EMBROIDERY) if (!TALL.includes(s.id)) s.zoom ||= { s: 1.2, x: 184, y: 130 };
