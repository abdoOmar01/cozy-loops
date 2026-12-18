// Stitch data: the single source of truth for the app.
//
// Text may contain tokens like {sc} or {dc}. They are replaced with the
// stitch's abbreviation in the reader's chosen terms (US or UK), so captions
// never hard-code an abbreviation that means something else in the UK.
//
// Step actions (see js/steps.js for how each is drawn):
//   slipknot          put a slip knot on the hook (loops = 1)
//   yo                yarn over n times (default 1)
//   insert            insert the hook into a stitch (at = stitch offset)
//   around            insert the hook around a post (side = 'front' | 'back')
//   pull-up           yarn over and pull up a loop (+1)
//   pull-up-through   yarn over, pull through stitch and loop in one go
//   draw              draw the yarn (already over the hook) through n loops
//   yo-through        yarn over and pull through n loops
//   repeat            repeat the previous `back` steps `times` more times
//   ring-wrap / ring-close   magic ring only

export const CATEGORIES = [
  { id: 'basics', label: 'Basics' },
  { id: 'tall', label: 'Tall stitches' },
  { id: 'shaping', label: 'Increases & decreases' },
  { id: 'texture', label: 'Texture & clusters' },
  { id: 'start', label: 'Starting rounds' },
];

export const STITCHES = [
  {
    id: 'ch',
    cat: 'basics',
    us: { name: 'Chain', abbr: 'ch' },
    uk: { name: 'Chain', abbr: 'ch' },
    symbol: { kind: 'chain' },
    foundation: 'chain',
    startLoops: 0,
    summary: 'The building block of crochet. A row of chains is the foundation most projects start from, and chains make turning chains and gaps in lace.',
    facts: {
      height: null,
      heightNote: 'Not counted as height; it is the base other stitches are worked into',
      turningChain: null,
      yoBefore: 0,
      countChange: null,
    },
    steps: [
      { a: 'slipknot', cap: 'Make a slip knot and put it on your hook.' },
      { a: 'yo', cap: 'Yarn over: wrap the yarn over the hook from back to front.' },
      { a: 'draw', n: 1, cap: 'Draw the yarn through the loop on your hook. That’s one chain!' },
      { a: 'repeat', back: 2, times: 2, cap: 'Repeat steps 2–3 for as many chains as your pattern asks.' },
    ],
    tips: [
      'Count chains by the V shapes on the front. Don’t count the loop on your hook or the slip knot.',
      'Keep chains a little loose. A tight foundation chain makes the first row hard to work into.',
    ],
  },
  {
    id: 'slst',
    cat: 'basics',
    us: { name: 'Slip stitch', abbr: 'sl st' },
    uk: { name: 'Slip stitch', abbr: 'ss' },
    symbol: { kind: 'slst' },
    foundation: 'row',
    startLoops: 1,
    summary: 'The shortest stitch. It is used to join rounds, move along a row without adding height, and add neat edges.',
    facts: {
      height: 0,
      heightNote: 'Almost no height',
      turningChain: null,
      yoBefore: 0,
      countChange: null,
    },
    steps: [
      { a: 'insert', cap: 'Insert your hook into the next stitch.' },
      { a: 'pull-up-through', cap: 'Yarn over and pull the yarn through the stitch and the loop on your hook in one motion.' },
    ],
    tips: [
      'To join a round, work the slip stitch into the top of the first stitch of the round.',
    ],
  },
  {
    id: 'sc',
    cat: 'basics',
    us: { name: 'Single crochet', abbr: 'sc' },
    uk: { name: 'Double crochet', abbr: 'dc' },
    symbol: { kind: 'sc' },
    foundation: 'row',
    startLoops: 1,
    summary: 'A short, dense stitch that makes firm fabric. It is the go-to stitch for amigurumi, dishcloths and edgings.',
    facts: {
      height: 1,
      turningChain: 'ch 1 (does not count as a stitch)',
      yoBefore: 0,
      countChange: null,
    },
    steps: [
      { a: 'insert', cap: 'Insert your hook into the next stitch, under both loops.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through both loops on your hook.' },
    ],
    tips: [
      'In UK patterns this stitch is called double crochet ({sc}). Always check which terms a pattern uses!',
    ],
  },
  {
    id: 'hdc',
    cat: 'basics',
    us: { name: 'Half double crochet', abbr: 'hdc' },
    uk: { name: 'Half treble crochet', abbr: 'htr' },
    symbol: { kind: 'tall', h: 2, slashes: 0 },
    foundation: 'row',
    startLoops: 1,
    summary: 'Sits between {sc} and {dc} in height. It is quick to work and makes a soft fabric with a little drape.',
    facts: {
      height: 2,
      turningChain: 'ch 2 (usually does not count as a stitch)',
      yoBefore: 1,
      countChange: null,
    },
    steps: [
      { a: 'yo', cap: 'Yarn over.' },
      { a: 'insert', cap: 'Insert your hook into the next stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 3, cap: 'Yarn over and pull through all 3 loops on your hook.' },
    ],
    tips: [
      'Working into the third loop (the horizontal bar behind the V) makes a pretty knit-look ridge.',
    ],
  },
  {
    id: 'dc',
    cat: 'basics',
    us: { name: 'Double crochet', abbr: 'dc' },
    uk: { name: 'Treble crochet', abbr: 'tr' },
    symbol: { kind: 'tall', h: 3, slashes: 1 },
    foundation: 'row',
    startLoops: 1,
    summary: 'A tall, open stitch that grows fabric quickly. It shows up in granny squares, shells and most blankets.',
    facts: {
      height: 3,
      turningChain: 'ch 3 (usually counts as the first stitch)',
      yoBefore: 1,
      countChange: null,
    },
    steps: [
      { a: 'yo', cap: 'Yarn over.' },
      { a: 'insert', cap: 'Insert your hook into the next stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through the last 2 loops.' },
    ],
    tips: [
      'The slash across the post on a chart is one yarn over. Count slashes to know how many times to wrap.',
      'If the ch 3 counts as a stitch, skip the first stitch and work your last {dc} into the top of the turning chain.',
    ],
  },
  {
    id: 'tr',
    cat: 'tall',
    us: { name: 'Treble crochet', abbr: 'tr' },
    uk: { name: 'Double treble crochet', abbr: 'dtr' },
    symbol: { kind: 'tall', h: 4, slashes: 2 },
    foundation: 'row',
    startLoops: 1,
    summary: 'A very tall stitch with two wraps. It is used in lace, fringes and anywhere you need height fast.',
    facts: {
      height: 4,
      turningChain: 'ch 4 (counts as the first stitch)',
      yoBefore: 2,
      countChange: null,
    },
    steps: [
      { a: 'yo', n: 2, cap: 'Yarn over twice.' },
      { a: 'insert', cap: 'Insert your hook into the next stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops again.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through the last 2 loops.' },
    ],
    tips: [
      'Pattern rule: pull through 2 loops at a time, once more than the number of yarn overs you started with.',
    ],
  },
  {
    id: 'dtr',
    cat: 'tall',
    us: { name: 'Double treble crochet', abbr: 'dtr' },
    uk: { name: 'Triple treble crochet', abbr: 'trtr' },
    symbol: { kind: 'tall', h: 5, slashes: 3 },
    foundation: 'row',
    startLoops: 1,
    summary: 'Three wraps make it extra tall. It appears in lacy edgings, open mesh and dramatic stitch patterns.',
    facts: {
      height: 5,
      turningChain: 'ch 5 (counts as the first stitch)',
      yoBefore: 3,
      countChange: null,
    },
    steps: [
      { a: 'yo', n: 3, cap: 'Yarn over 3 times.' },
      { a: 'insert', cap: 'Insert your hook into the next stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'repeat', back: 1, times: 3, cap: 'Repeat step 4 three more times, until 1 loop is left.' },
    ],
    tips: [
      'Hold the wraps near the hook’s throat with your finger so they don’t slide off.',
    ],
  },
  {
    id: 'ring',
    cat: 'start',
    us: { name: 'Magic ring', abbr: 'MR' },
    uk: { name: 'Magic ring', abbr: 'MR' },
    symbol: { kind: 'ring' },
    foundation: 'ring',
    startLoops: 0,
    summary: 'An adjustable loop for starting rounds. Pulling the tail closes the centre with no hole, which is perfect for amigurumi and hats.',
    facts: {
      height: null,
      heightNote: 'A starting technique, not a stitch',
      turningChain: 'ch 1 for {sc}, ch 2 for {hdc}, ch 3 for {dc}',
      yoBefore: null,
      countChange: 'Usually 6 {sc} into the ring for round 1',
    },
    steps: [
      { a: 'ring-wrap', cap: 'Wrap the yarn around two fingers so the tail crosses over the working yarn, forming a ring.' },
      { a: 'insert', cap: 'Insert your hook into the ring.' },
      { a: 'pull-up', cap: 'Grab the working yarn and pull up a loop.' },
      { a: 'yo-through', n: 1, cap: 'Chain 1 to secure it (this doesn’t count as a stitch).' },
      { a: 'insert', cap: 'Insert your hook into the ring again, under both strands.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through both loops: one {sc} made.' },
      { a: 'repeat', back: 3, times: 5, cap: 'Repeat steps 5–7 five more times, for 6 {sc} in the ring.' },
      { a: 'ring-close', cap: 'Pull the tail to close the ring tight, then join with a {slst} to the first {sc}.' },
    ],
    tips: [
      'Weave the tail back through a few stitches before trimming so the ring never loosens.',
    ],
  },
  {
    id: 'inc',
    cat: 'shaping',
    us: { name: 'Single crochet increase', abbr: 'sc inc' },
    uk: { name: 'Double crochet increase', abbr: 'dc inc' },
    symbol: { kind: 'inc' },
    foundation: 'row',
    startLoops: 1,
    doneSpan: 0,
    summary: 'Two {sc} in the same stitch. It adds one stitch, which is how flat circles and amigurumi shapes grow.',
    facts: {
      height: 1,
      turningChain: 'ch 1 (does not count as a stitch)',
      yoBefore: 0,
      countChange: '+1 stitch (2 stitches in 1)',
    },
    steps: [
      { a: 'insert', cap: 'Insert your hook into the next stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through both loops. First {sc} done.' },
      { a: 'insert', cap: 'Insert your hook into the same stitch again.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through both loops. That’s 2 stitches in 1!' },
    ],
    tips: [
      'For a flat circle, add 6 increases per round: round 2 is “inc in each”, round 3 is “{sc} 1, inc”, and so on.',
    ],
  },
  {
    id: 'dec',
    cat: 'shaping',
    us: { name: 'Single crochet decrease', abbr: 'sc2tog' },
    uk: { name: 'Double crochet decrease', abbr: 'dc2tog' },
    symbol: { kind: 'dec' },
    foundation: 'row',
    startLoops: 1,
    doneSpan: 0.5,
    summary: 'Joins two stitches into one by finishing them together. It removes one stitch to shape and close pieces.',
    facts: {
      height: 1,
      turningChain: 'ch 1 (does not count as a stitch)',
      yoBefore: 0,
      countChange: '−1 stitch (2 stitches become 1)',
    },
    steps: [
      { a: 'insert', cap: 'Insert your hook into the next stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'insert', at: 1, cap: 'Insert your hook into the stitch after it.' },
      { a: 'pull-up', at: 1, cap: 'Yarn over and pull up another loop.' },
      { a: 'yo-through', n: 3, at: 1, cap: 'Yarn over and pull through all 3 loops.' },
    ],
    tips: [
      'For amigurumi, try the invisible decrease: insert through the front loops only of both stitches, then work a {sc}.',
    ],
  },
  {
    id: 'fpdc',
    cat: 'texture',
    us: { name: 'Front post double crochet', abbr: 'FPdc' },
    uk: { name: 'Front post treble crochet', abbr: 'FPtr' },
    symbol: { kind: 'post', side: 'front' },
    foundation: 'post',
    startLoops: 1,
    summary: 'A {dc} worked around the post of the stitch below instead of into its top. It pops forward to make ribbing and cables.',
    facts: {
      height: 3,
      turningChain: 'ch 2 (usually does not count as a stitch)',
      yoBefore: 1,
      countChange: null,
    },
    steps: [
      { a: 'yo', cap: 'Yarn over.' },
      { a: 'around', side: 'front', cap: 'From the front, insert your hook behind the post of the next stitch and bring it back out to the front.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop around the post.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through the last 2 loops.' },
    ],
    tips: [
      'Alternate 1 {fpdc} and 1 {bpdc} for stretchy ribbing on hat brims and cuffs.',
    ],
  },
  {
    id: 'bpdc',
    cat: 'texture',
    us: { name: 'Back post double crochet', abbr: 'BPdc' },
    uk: { name: 'Back post treble crochet', abbr: 'BPtr' },
    symbol: { kind: 'post', side: 'back' },
    foundation: 'post',
    startLoops: 1,
    summary: 'A {dc} worked around the post from the back, so it sinks behind the fabric. Paired with {fpdc}, it makes ribbing.',
    facts: {
      height: 3,
      turningChain: 'ch 2 (usually does not count as a stitch)',
      yoBefore: 1,
      countChange: null,
    },
    steps: [
      { a: 'yo', cap: 'Yarn over.' },
      { a: 'around', side: 'back', cap: 'From the back, insert your hook in front of the post of the next stitch and bring it out to the back again.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop around the post.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through the last 2 loops.' },
    ],
    tips: [
      'A {bpdc} worked on a wrong-side row looks like a {fpdc} from the right side.',
    ],
  },
  {
    id: 'shell',
    cat: 'texture',
    us: { name: 'Shell stitch', abbr: 'shell' },
    uk: { name: 'Shell stitch', abbr: 'shell' },
    symbol: { kind: 'shell' },
    foundation: 'row',
    startLoops: 1,
    summary: 'Five {dc} worked into one stitch, fanning out like a seashell. It is a classic for blankets and scalloped edges.',
    facts: {
      height: 3,
      turningChain: null,
      yoBefore: 1,
      countChange: '5 stitches into 1 stitch',
    },
    steps: [
      { a: 'yo', cap: 'Yarn over.' },
      { a: 'insert', cap: 'Insert your hook into the stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through the last 2 loops. One {dc} done.' },
      { a: 'repeat', back: 5, times: 4, cap: 'Work 4 more {dc} into the same stitch, for 5 {dc} in total.' },
    ],
    tips: [
      'A common row: *skip 2 stitches, shell in the next, skip 2, {sc} in the next*. Repeat from * to the end.',
    ],
  },
  {
    id: 'puff',
    cat: 'texture',
    us: { name: 'Puff stitch', abbr: 'puff' },
    uk: { name: 'Puff stitch', abbr: 'puff' },
    symbol: { kind: 'puff' },
    foundation: 'row',
    startLoops: 1,
    summary: 'Several long loops pulled up in one stitch and closed together into a soft, rounded puff. It is lovely in blankets and hats.',
    facts: {
      height: 2,
      turningChain: null,
      yoBefore: 1,
      countChange: 'Counts as 1 stitch',
    },
    steps: [
      { a: 'yo', cap: 'Yarn over.' },
      { a: 'insert', cap: 'Insert your hook into the stitch.' },
      { a: 'pull-up', long: true, cap: 'Yarn over and pull up a loop, drawing it up to about {hdc} height.' },
      { a: 'repeat', back: 3, times: 2, cap: 'Repeat steps 1–3 two more times, all in the same stitch.' },
      { a: 'yo-through', n: 7, cap: 'Yarn over and pull through all 7 loops.' },
      { a: 'yo-through', n: 1, cap: 'Chain 1 to lock the puff closed.' },
    ],
    tips: [
      'Keep every pulled-up loop the same height. That is the secret to neat, even puffs.',
      'If pulling through 7 loops is tough, try a larger hook or a smoother yarn.',
    ],
  },
  {
    id: 'bobble',
    cat: 'texture',
    us: { name: 'Bobble stitch', abbr: 'bobble' },
    uk: { name: 'Bobble stitch', abbr: 'bobble' },
    symbol: { kind: 'bobble' },
    foundation: 'row',
    startLoops: 1,
    summary: 'Five half-finished {dc} in one stitch, closed together. The bobble pops out from the fabric as a little bump.',
    facts: {
      height: 3,
      turningChain: null,
      yoBefore: 1,
      countChange: 'Counts as 1 stitch',
    },
    steps: [
      { a: 'yo', cap: 'Yarn over.' },
      { a: 'insert', cap: 'Insert your hook into the stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops. This leaves a half-finished {dc}.' },
      { a: 'repeat', back: 4, times: 4, cap: 'Repeat steps 1–4 four more times in the same stitch, for 6 loops on your hook.' },
      { a: 'yo-through', n: 6, cap: 'Yarn over and pull through all 6 loops.' },
    ],
    tips: [
      'Bobbles pop out on the side facing away from you, so they are usually worked on wrong-side rows.',
      'Surround bobbles with short stitches like {sc} so they stand out.',
    ],
  },
];

export const BY_ID = Object.fromEntries(STITCHES.map((s) => [s.id, s]));

/** Replace {id} tokens with abbreviations in the given terms ('us' | 'uk'). */
export function fill(text, terms) {
  if (!text) return text;
  return text.replace(/\{(\w+)\}/g, (m, id) => (BY_ID[id] ? BY_ID[id][terms].abbr : m));
}

/**
 * Walk a stitch's steps and work out how many loops are on the hook after
 * each one. Repeats are expanded so the counts are exact.
 * Returns { frames, maxLoops } where each frame is
 * { step, index, before, after, at, made } (made = chains made, for 'ch').
 */
export function simulate(stitch) {
  let loops = stitch.startLoops;
  let made = 0;
  let maxLoops = loops;
  const frames = [];

  const apply = (st, record, index) => {
    const before = loops;
    switch (st.a) {
      case 'slipknot': loops = 1; break;
      case 'yo': loops += st.n || 1; break;
      case 'pull-up': loops += 1; break;
      case 'draw': loops -= st.n; break;
      case 'yo-through': loops = loops + 1 - st.n; break;
      default: break; // insert, around, pull-up-through, ring-*
    }
    if ((st.a === 'draw' || st.a === 'yo-through') && stitch.foundation === 'chain') made += 1;
    // A bare yarn over is momentary, so it doesn't count toward "most loops on hook".
    if (st.a !== 'yo') maxLoops = Math.max(maxLoops, loops);
    if (record) frames.push({ step: st, index, before, after: loops, at: st.at || 0, made });
  };

  stitch.steps.forEach((st, i) => {
    if (st.a === 'repeat') {
      const before = loops;
      const group = stitch.steps.slice(i - st.back, i);
      for (let t = 0; t < st.times; t++) group.forEach((g) => apply(g, false));
      frames.push({ step: st, index: i, before, after: loops, at: 0, made });
    } else {
      apply(st, true, i);
    }
  });

  return { frames, maxLoops, endLoops: loops };
}
