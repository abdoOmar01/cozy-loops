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
//                     (or `len` steps from `from`); `atStep` moves each repeat along
//   drop / grab       take the hook out of the loop, and pick it up again (popcorn)
//   strand            a loose chain strand over a gap (butterfly)
//   ring-wrap / ring-close   magic ring only

export const CATEGORIES = [
  { id: 'basics', label: 'Basics' },
  { id: 'tall', label: 'Tall stitches' },
  { id: 'loops', label: 'Loops & variations' },
  { id: 'start', label: 'Foundations & rounds' },
  { id: 'shaping', label: 'Increases & decreases' },
  { id: 'texture', label: 'Texture & clusters' },
  { id: 'lace', label: 'Lace & edgings' },
];

const ALL = [
  {
    id: 'ch',
    cat: 'basics',
    us: { name: 'Chain', abbr: 'ch' },
    uk: { name: 'Chain', abbr: 'ch' },
    symbol: { kind: 'chain' },
    foundation: 'chain',
    zoom: { s: 1.5, x: 196, y: 132 }, // the chain is small: draw it larger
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
    built: 'slst',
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
    id: 'flo',
    cat: 'loops',
    us: { name: 'Front loop only sc', abbr: 'sc FLO' },
    uk: { name: 'Front loop only dc', abbr: 'dc FLO' },
    symbol: { kind: 'flo' },
    foundation: 'row',
    loopOnly: 'front',
    startLoops: 1,
    summary: 'A {sc} worked under just the front loop of the stitch, the half of the V nearest you. The unused back loop is left as a line, and the fabric gets stretchier.',
    facts: {
      height: 1,
      turningChain: 'ch 1 (does not count as a stitch)',
      yoBefore: 0,
      countChange: null,
    },
    steps: [
      { a: 'insert', cap: 'Insert your hook under the front loop only of the next stitch (the loop nearest you).' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through both loops on your hook.' },
    ],
    tips: [
      'The back loops left behind make a neat ledge. Later you can work into them to add a ruffle or a new layer.',
      'Any stitch can be worked in the front loop only. Patterns write it as FLO.',
    ],
  },
  {
    id: 'blo',
    cat: 'loops',
    us: { name: 'Back loop only sc', abbr: 'sc BLO' },
    uk: { name: 'Back loop only dc', abbr: 'dc BLO' },
    symbol: { kind: 'blo' },
    foundation: 'row',
    loopOnly: 'back',
    startLoops: 1,
    summary: 'A {sc} worked under just the back loop of the stitch. The front loop stays on the surface as a ridge, so rows of it look ribbed, like knitting.',
    facts: {
      height: 1,
      turningChain: 'ch 1 (does not count as a stitch)',
      yoBefore: 0,
      countChange: null,
    },
    steps: [
      { a: 'insert', cap: 'Insert your hook under the back loop only of the next stitch (the loop farther from you).' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through both loops on your hook.' },
    ],
    tips: [
      'Work every row in the back loop only for stretchy ribbing, great for hat brims and cuffs (turn the piece sideways).',
      'In amigurumi, one round of BLO makes a sharp corner, like the base of a cup.',
    ],
  },
  {
    id: 'camel',
    cat: 'loops',
    us: { name: 'Camel stitch (hdc in 3rd loop)', abbr: 'hdc 3rd lp' },
    uk: { name: 'Camel stitch (htr in 3rd loop)', abbr: 'htr 3rd lp' },
    symbol: { kind: 'camel' },
    foundation: 'row',
    loopOnly: 'third',
    startLoops: 1,
    summary: 'A {hdc} worked into the “third loop”, the bar just below the top of a {hdc}. Both top loops roll forward into a ridge, so the fabric looks knitted.',
    facts: {
      height: 2,
      turningChain: 'ch 2 (usually does not count as a stitch)',
      yoBefore: 1,
      countChange: null,
    },
    steps: [
      { a: 'yo', cap: 'Yarn over.' },
      { a: 'insert', cap: 'Insert your hook under the third loop: the horizontal bar just below the top of the next stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop (3 loops on your hook).' },
      { a: 'yo-through', n: 3, cap: 'Yarn over and pull through all 3 loops.' },
    ],
    tips: [
      'The third loop only exists on {hdc} (and taller) stitches. On {sc} rows there is nothing to grab.',
      'Worked on every row, camel stitch makes a stretchy, knit-look fabric that is great for hats and ear warmers.',
    ],
  },
  {
    id: 'spike',
    cat: 'loops',
    us: { name: 'Spike stitch', abbr: 'spike sc' },
    uk: { name: 'Spike stitch', abbr: 'spike dc' },
    symbol: { kind: 'spike' },
    foundation: 'rows',
    startLoops: 1,
    summary: 'A {sc} worked into a stitch one or more rows below, so a long “spike” of yarn wraps over the row in front. In a second colour it makes bold stripes and zigzags.',
    facts: {
      height: 1,
      heightNote: null,
      turningChain: 'ch 1 (does not count as a stitch)',
      yoBefore: 0,
      countChange: 'Counts as 1 stitch (skip the stitch behind it)',
    },
    steps: [
      { a: 'insert', cap: 'Insert your hook into the stitch one row below the next stitch.' },
      { a: 'pull-up', long: true, cap: 'Yarn over and pull up a loop all the way up to the height of the current row. Don’t pull it tight.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through both loops. The long spike covers the stitch above it.' },
    ],
    tips: [
      'Keep the pulled-up loop long and loose, or the fabric will pucker.',
      'Go down 1, 2, 3, 2, 1 rows across a row to make a classic spike zigzag.',
    ],
  },
  {
    id: 'esc',
    cat: 'loops',
    us: { name: 'Extended single crochet', abbr: 'esc' },
    uk: { name: 'Extended double crochet', abbr: 'edc' },
    symbol: { kind: 'esc' },
    foundation: 'row',
    startLoops: 1,
    summary: 'A {sc} with an extra chain worked in the middle. It stands a little taller and makes a softer, more flexible fabric than a plain {sc}.',
    facts: {
      height: 2,
      turningChain: 'ch 1 or ch 2 (does not count as a stitch)',
      yoBefore: 0,
      countChange: null,
    },
    steps: [
      { a: 'insert', cap: 'Insert your hook into the next stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop (2 loops on your hook).' },
      { a: 'yo-through', n: 1, cap: 'Yarn over and pull through 1 loop only. This is the “extra” chain.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through both loops.' },
    ],
    tips: [
      'The same trick extends any stitch: “extended {dc}” adds the chain after pulling up the loop, too.',
    ],
  },
  {
    id: 'hhdc',
    cat: 'loops',
    us: { name: 'Herringbone half double crochet', abbr: 'hhdc' },
    uk: { name: 'Herringbone half treble crochet', abbr: 'hhtr' },
    symbol: { kind: 'hhdc' },
    foundation: 'row',
    startLoops: 1,
    summary: 'A {hdc} where the new loop is pulled straight through the yarn over too. The stitches slant in a zigzag, like herringbone fabric.',
    facts: {
      height: 2,
      turningChain: 'ch 2 (usually does not count as a stitch)',
      yoBefore: 1,
      countChange: null,
    },
    steps: [
      { a: 'yo', cap: 'Yarn over.' },
      { a: 'insert', cap: 'Insert your hook into the next stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop…' },
      { a: 'draw', n: 1, cap: '…and keep pulling it straight through the first loop on your hook (the yarn over). 2 loops left.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through both loops.' },
    ],
    tips: [
      'Steps 3 and 4 are one smooth motion once you get the hang of it.',
      'Rows of herringbone lean one way, then the other when you turn, which makes the zigzag.',
    ],
  },
  {
    id: 'fsc',
    cat: 'start',
    us: { name: 'Foundation single crochet', abbr: 'fsc' },
    uk: { name: 'Foundation double crochet', abbr: 'fdc' },
    symbol: { kind: 'fsc' },
    foundation: 'chain',
    zoom: { s: 1.5, x: 196, y: 132 }, // the chain is small: draw it larger
    startLoops: 0,
    summary: 'Makes the starting chain and the first row of {sc} at the same time. The edge is stretchier than a chain, and there is no chain to count.',
    facts: {
      height: 1,
      turningChain: 'Starts with ch 2',
      yoBefore: 0,
      countChange: 'Each one makes its own chain and stitch: 1 fsc = 1 stitch',
    },
    steps: [
      { a: 'slipknot', cap: 'Make a slip knot and put it on your hook.' },
      { a: 'yo', cap: 'Yarn over.' },
      { a: 'draw', n: 1, cap: 'Draw it through the loop: chain 1.' },
      { a: 'repeat', back: 2, times: 1, cap: 'Chain 1 more, for 2 chains.' },
      { a: 'insert', into: 'link', link: 1, cap: 'Insert your hook into the 2nd chain from the hook.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop (2 loops on your hook).' },
      { a: 'yo-through', n: 1, cap: 'Yarn over and pull through 1 loop only. This makes the chain at the bottom of the stitch.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through both loops. One fsc done!' },
      { a: 'repeat', from: 4, len: 4, times: 1, cap: 'For the next one, insert your hook into the chain at the bottom of the stitch you just made, then repeat steps 6–8.' },
    ],
    tips: [
      'Pinch the base chain between your fingers as you go so you can always find it for the next stitch.',
      'The same idea makes foundation {hdc} and {dc}: just add a yarn over before inserting the hook.',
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
    fan: [-14, 14],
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
    id: 'hdc2tog',
    cat: 'shaping',
    us: { name: 'Half double crochet decrease', abbr: 'hdc2tog' },
    uk: { name: 'Half treble crochet decrease', abbr: 'htr2tog' },
    symbol: { kind: 'hdc2tog' },
    foundation: 'row',
    startLoops: 1,
    summary: 'Two {hdc} started in two stitches and finished together. It turns 2 stitches into 1 in {hdc} fabric.',
    facts: {
      height: 2,
      turningChain: 'ch 2 (usually does not count as a stitch)',
      yoBefore: 1,
      countChange: '−1 stitch (2 stitches become 1)',
    },
    steps: [
      { a: 'yo', cap: 'Yarn over.' },
      { a: 'insert', cap: 'Insert your hook into the next stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop (3 loops on your hook).' },
      { a: 'yo', at: 1, cap: 'Yarn over again.' },
      { a: 'insert', at: 1, cap: 'Insert your hook into the stitch after it.' },
      { a: 'pull-up', at: 1, cap: 'Yarn over and pull up a loop (5 loops on your hook).' },
      { a: 'yo-through', n: 5, at: 1, cap: 'Yarn over and pull through all 5 loops.' },
    ],
    tips: [
      'If 5 loops feel tight, pull each loop up a little taller, about to the height of the stitch.',
    ],
  },
  {
    id: 'invdec',
    cat: 'shaping',
    us: { name: 'Invisible decrease', abbr: 'invdec' },
    uk: { name: 'Invisible decrease', abbr: 'invdec' },
    symbol: { kind: 'invdec' },
    foundation: 'row',
    startLoops: 1,
    summary: 'A {sc} decrease worked through the front loops only, so it hides almost completely. It is the favourite decrease for neat amigurumi.',
    facts: {
      height: 1,
      turningChain: null,
      yoBefore: 0,
      countChange: '−1 stitch (2 stitches become 1)',
    },
    steps: [
      { a: 'insert', loop: 'front', pick: true, cap: 'Insert your hook under the front loop only of the next stitch (2 loops on your hook).' },
      { a: 'insert', loop: 'front', pick: true, at: 1, cap: 'Insert it under the front loop of the stitch after it too (3 loops on your hook).' },
      { a: 'yo-through', n: 2, at: 1, cap: 'Yarn over and pull through the 2 front loops.' },
      { a: 'yo-through', n: 2, at: 1, cap: 'Yarn over and pull through both loops on your hook.' },
    ],
    tips: [
      'Work amigurumi with the right side facing out. Invisible decreases are hardly visible from the right side.',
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
    id: 'moss',
    cat: 'texture',
    us: { name: 'Moss stitch (linen stitch)', abbr: 'moss' },
    uk: { name: 'Moss stitch (linen stitch)', abbr: 'moss' },
    symbol: { kind: 'moss' },
    foundation: 'row',
    startLoops: 1,
    airDx: 48,
    summary: '{sc} and chain 1 in turn, skipping a stitch under each chain. Each row’s {sc} goes into the chain space below, making a flat, woven fabric.',
    facts: {
      height: 1,
      turningChain: 'ch 1 (does not count as a stitch)',
      yoBefore: 0,
      countChange: 'Each ch 1 replaces the stitch it skips',
    },
    steps: [
      { a: 'insert', at: -1, cap: 'Insert your hook into the next stitch (on later rows, into the chain-1 space).' },
      { a: 'pull-up', at: -1, cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, at: -1, cap: 'Yarn over and pull through both loops: one {sc}.' },
      { a: 'yo-through', n: 1, cap: 'Chain 1. It lies over the next stitch, which you skip.' },
      { a: 'insert', at: 1, cap: 'Skip a stitch and insert your hook into the one after it.' },
      { a: 'pull-up', at: 1, cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, at: 1, cap: 'Yarn over and pull through both loops. Keep going: *{sc}, ch 1, skip 1*.' },
    ],
    tips: [
      'Start with an even number of chains. Row 1: {sc} in the 4th ch from hook, then *ch 1, skip 1, {sc} in the next*.',
      'Change colours every 2 rows for a woven tweed look.',
    ],
  },
  {
    id: 'waffle',
    cat: 'texture',
    us: { name: 'Waffle stitch', abbr: 'waffle' },
    uk: { name: 'Waffle stitch', abbr: 'waffle' },
    symbol: { kind: 'waffle' },
    foundation: 'post',
    startLoops: 1,
    summary: 'One {fpdc} then 2 {dc}, repeated. The front post stitches stand out in a grid of squares, making a thick, squishy fabric like a waffle.',
    facts: {
      height: 3,
      turningChain: 'ch 2 (usually does not count as a stitch)',
      yoBefore: 1,
      countChange: 'Worked over a multiple of 3 stitches',
    },
    steps: [
      { a: 'yo', at: -1, cap: 'Yarn over.' },
      { a: 'around', side: 'front', at: -1, cap: 'Insert your hook from the front, around the post of the next stitch.' },
      { a: 'pull-up', at: -1, cap: 'Yarn over and pull up a loop around the post.' },
      { a: 'yo-through', n: 2, at: -1, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'yo-through', n: 2, at: -1, cap: 'Yarn over and pull through the last 2 loops: one {fpdc}.' },
      { a: 'yo', cap: 'Yarn over.' },
      { a: 'insert', cap: 'Insert your hook into the top of the next stitch, as for a normal {dc}.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through the last 2 loops: one {dc}.' },
      { a: 'repeat', back: 5, times: 1, atStep: 1, cap: 'Work a {dc} in the next stitch too. Repeat *1 {fpdc}, 2 {dc}* across the row.' },
    ],
    tips: [
      'On the next row, work {dc} into the tops of the {fpdc} and {fpdc} around the 2 {dc}. The posts swap places and the squares appear.',
      'Waffle stitch uses a lot of yarn, so it is perfect for warm blankets and dishcloths.',
    ],
  },
  {
    id: 'alpine',
    cat: 'texture',
    us: { name: 'Alpine stitch', abbr: 'alpine' },
    uk: { name: 'Alpine stitch', abbr: 'alpine' },
    symbol: { kind: 'alpine' },
    foundation: 'post',
    startLoops: 1,
    heights: [3, 1],
    summary: 'Short {sc} rows mixed with {fpdc} worked around the stitches two rows down. The long posts cross the fabric in staggered rows, like little mountains.',
    facts: {
      height: 1,
      heightNote: null,
      turningChain: 'ch 1 (does not count as a stitch)',
      yoBefore: null,
      countChange: 'Worked over an even number of stitches',
    },
    steps: [
      { a: 'yo', cap: 'On a right-side row, yarn over.' },
      { a: 'around', side: 'front', cap: 'Insert your hook from the front around the post of the {dc} two rows below.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop around the post.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through the last 2 loops: one {fpdc}.' },
      { a: 'insert', at: 1, cap: 'Skip the stitch behind it and insert your hook into the top of the next stitch.' },
      { a: 'pull-up', at: 1, cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, at: 1, cap: 'Yarn over and pull through both loops: one {sc}. Repeat *{fpdc}, {sc}* across.' },
    ],
    tips: [
      'A typical repeat is 4 rows: a {dc} row, a {sc} row, a row of *{fpdc}, {sc}*, and another {sc} row. On the next repeat, shift the {fpdc} over by one stitch.',
      'Each wrong-side row is plain {sc}. That’s where the fabric gets its depth.',
    ],
  },
  {
    id: 'star',
    cat: 'texture',
    us: { name: 'Star stitch', abbr: 'star' },
    uk: { name: 'Star stitch', abbr: 'star' },
    symbol: { kind: 'star' },
    foundation: 'row',
    startLoops: 1,
    summary: 'Loops pulled up from 5 points and closed together, then a chain to make the star’s “eye”. The fabric is thick and textured, with rows of little stars.',
    facts: {
      height: 2,
      turningChain: 'ch 3 (the first star is worked into it)',
      yoBefore: 0,
      countChange: 'Each star covers 2 stitches',
    },
    steps: [
      { a: 'insert', at: -1, cap: 'Insert your hook into the first point (on later stars, the eye of the star before).' },
      { a: 'pull-up', at: -1, cap: 'Yarn over and pull up a loop. Keep it on your hook.' },
      { a: 'repeat', back: 2, times: 4, atStep: 0.5, cap: 'Pull up a loop in each of the next 4 points: the side of the last star, the same stitch, and the next 2 stitches. 6 loops on your hook.' },
      { a: 'yo-through', n: 6, at: 1, cap: 'Yarn over and pull through all 6 loops. The points draw together.' },
      { a: 'yo-through', n: 1, cap: 'Chain 1 to close the star. This chain is its eye, where the next star begins.' },
    ],
    tips: [
      'Pull every loop up to the same height so the stars come out even.',
      'Work the wrong-side rows in {hdc}, 2 into each star’s eye, to keep the stars lined up.',
    ],
  },
  {
    id: 'crocodile',
    cat: 'texture',
    us: { name: 'Crocodile stitch', abbr: 'croc' },
    uk: { name: 'Crocodile stitch', abbr: 'croc' },
    symbol: { kind: 'crocodile' },
    foundation: 'post',
    startLoops: 1,
    builtH: 2.5,
    airDx: 28,
    fan: [-100, -118, -136, -154, -172, 172, 154, 136, 118, 100],
    summary: '5 {dc} down one post of a V-stitch, ch 1, then 5 {dc} up the other post. The stitches fan out into an overlapping scale, like crocodile skin or dragon scales.',
    facts: {
      height: null,
      heightNote: 'Worked over 2 rows: a row of V-stitches, then a row of scales',
      turningChain: 'ch 3 (counts as the first {dc})',
      yoBefore: 1,
      countChange: '10 {dc} around the posts of 1 V-stitch',
    },
    steps: [
      { a: 'yo', cap: 'On a row of V-stitches, yarn over.' },
      { a: 'around', side: 'front', cap: 'Insert your hook from the front around the left post of the V.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop around the post.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through the last 2 loops: one {dc} around the post.' },
      { a: 'repeat', back: 5, times: 4, cap: 'Work 4 more {dc} around the same post, moving down it, for 5 in all.' },
      { a: 'yo-through', n: 1, at: 0.5, cap: 'Chain 1. This is the point at the bottom of the scale.' },
      { a: 'yo', at: 1, cap: 'Yarn over.' },
      { a: 'around', side: 'front', at: 1, cap: 'Insert your hook around the right post of the V, from the front.' },
      { a: 'pull-up', at: 1, cap: 'Yarn over and pull up a loop around the post.' },
      { a: 'yo-through', n: 2, at: 1, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'yo-through', n: 2, at: 1, cap: 'Yarn over and pull through the last 2 loops.' },
      { a: 'repeat', back: 5, times: 4, cap: 'Work 4 more {dc} up this post, for 5 in all. The scale is done!' },
    ],
    tips: [
      'Turn the work so the post you’re on points sideways. Working around it is much easier that way.',
      'Between scales, {slst} into the middle of the next V-stitch. Scales on the next row sit in the gaps, so they overlap like real scales.',
    ],
  },
  {
    id: 'bean',
    cat: 'texture',
    us: { name: 'Bean stitch', abbr: 'bean' },
    uk: { name: 'Bean stitch', abbr: 'bean' },
    symbol: { kind: 'bean' },
    foundation: 'row',
    built: 'cluster',
    builtH: 2,
    startLoops: 1,
    summary: 'Loops pulled up from one stitch with yarn overs between them, all closed together. Each bean is a small, plump bump: like a mini puff, but quicker.',
    facts: {
      height: 1,
      turningChain: 'ch 1 (does not count as a stitch)',
      yoBefore: 0,
      countChange: 'Counts as 1 stitch',
    },
    steps: [
      { a: 'insert', cap: 'Insert your hook into the stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo', cap: 'Yarn over.' },
      { a: 'insert', cap: 'Insert your hook into the same stitch again.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'repeat', back: 3, times: 1, cap: 'Repeat steps 3–5 once more, for 6 loops on your hook.' },
      { a: 'yo-through', n: 6, cap: 'Yarn over and pull through all 6 loops.' },
      { a: 'yo-through', n: 1, cap: 'Chain 1 to close the bean.' },
    ],
    tips: [
      'Work beans in every other stitch, with a {sc} or a ch 1 between them, for a dense, squishy texture.',
    ],
  },
  {
    id: 'griddle',
    cat: 'texture',
    us: { name: 'Griddle stitch', abbr: 'griddle' },
    uk: { name: 'Griddle stitch', abbr: 'griddle' },
    symbol: { kind: 'griddle' },
    foundation: 'row',
    startLoops: 1,
    heights: [1, 3],
    summary: '{sc} and {dc} worked in turn. On the next row each {sc} goes on a {dc} and each {dc} on a {sc}, so the stitches nest into a firm, bumpy fabric.',
    facts: {
      height: null,
      heightNote: 'Mixes {sc} (1 ch) and {dc} (3 ch); rows end up about 2 chains tall',
      turningChain: 'ch 1 (does not count as a stitch)',
      yoBefore: null,
      countChange: 'Worked over an even number of stitches',
    },
    steps: [
      { a: 'insert', cap: 'Insert your hook into the next stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through both loops: one {sc}.' },
      { a: 'yo', at: 1, cap: 'Yarn over.' },
      { a: 'insert', at: 1, cap: 'Insert your hook into the next stitch.' },
      { a: 'pull-up', at: 1, cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, at: 1, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'yo-through', n: 2, at: 1, cap: 'Yarn over and pull through the last 2 loops: one {dc}. Repeat *{sc}, {dc}* across.' },
    ],
    tips: [
      'Griddle stitch makes a sturdy fabric that is perfect for dishcloths, potholders and bags.',
    ],
  },
  {
    id: 'lemon',
    cat: 'texture',
    us: { name: 'Lemon peel stitch', abbr: 'lemon peel' },
    uk: { name: 'Lemon peel stitch', abbr: 'lemon peel' },
    symbol: { kind: 'lemon' },
    foundation: 'row',
    startLoops: 1,
    heights: [1, 3],
    summary: '{sc} in the front loop and {dc} in the back loop, in turn. The unused loops pucker the fabric into a dimpled texture, like the skin of a lemon.',
    facts: {
      height: null,
      heightNote: 'Mixes {sc} (1 ch) and {dc} (3 ch); rows end up about 2 chains tall',
      turningChain: 'ch 1 (does not count as a stitch)',
      yoBefore: null,
      countChange: 'Worked over an even number of stitches',
    },
    steps: [
      { a: 'insert', loop: 'front', cap: 'Insert your hook under the front loop only of the next stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through both loops: one {sc} in the front loop.' },
      { a: 'yo', at: 1, cap: 'Yarn over.' },
      { a: 'insert', loop: 'back', at: 1, cap: 'Insert your hook under the back loop only of the next stitch.' },
      { a: 'pull-up', at: 1, cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, at: 1, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'yo-through', n: 2, at: 1, cap: 'Yarn over and pull through the last 2 loops: one {dc} in the back loop. Repeat across.' },
    ],
    tips: [
      'Some patterns call plain *{sc}, {dc}* “lemon peel” too. That version is the same as griddle stitch.',
      'Work every row the same way. Stitches line up as {sc} over {sc} and {dc} over {dc}.',
    ],
  },
  {
    id: 'bullion',
    cat: 'texture',
    us: { name: 'Bullion stitch', abbr: 'bullion' },
    uk: { name: 'Bullion stitch', abbr: 'bullion' },
    symbol: { kind: 'bullion' },
    foundation: 'row',
    built: 'coil',
    builtH: 3.5,
    startLoops: 1,
    summary: 'Many wraps around the hook, all pulled through at once. The wraps lie side by side in a neat coil, used for roses, borders and embroidered-looking details.',
    facts: {
      height: null,
      heightNote: 'About as tall as a {tr}, depending on the number of wraps',
      turningChain: 'ch 3 or ch 4',
      yoBefore: 7,
      countChange: 'Counts as 1 stitch',
    },
    steps: [
      { a: 'yo', n: 7, cap: 'Wrap the yarn around your hook 7 times, loosely and evenly.' },
      { a: 'insert', cap: 'Insert your hook into the next stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop (9 loops on your hook).' },
      { a: 'yo-through', n: 9, cap: 'Yarn over and gently pull through all 9 loops. Hold the wraps with your finger and ease the hook through them one by one.' },
      { a: 'yo-through', n: 1, cap: 'Chain 1 to secure the coil.' },
    ],
    tips: [
      'A hook with a straight shaft and a little point helps the wraps slide off.',
      'Try 10 or more wraps once you are comfortable. Longer bullions curl into spirals.',
    ],
  },
  {
    id: 'shell',
    cat: 'lace',
    us: { name: 'Shell stitch', abbr: 'shell' },
    uk: { name: 'Shell stitch', abbr: 'shell' },
    symbol: { kind: 'shell' },
    fan: [-36, -18, 0, 18, 36],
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
    built: 'cluster',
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
    built: 'cluster',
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
  {
    id: 'dc2tog',
    cat: 'shaping',
    us: { name: 'Double crochet decrease', abbr: 'dc2tog' },
    uk: { name: 'Treble crochet decrease', abbr: 'tr2tog' },
    symbol: { kind: 'dc2tog' },
    foundation: 'row',
    startLoops: 1,
    doneSpan: 0.5,
    summary: 'Two half-finished {dc} closed together on top. It turns 2 stitches into 1 for shaping in taller fabric.',
    facts: {
      height: 3,
      turningChain: 'ch 3 (usually counts as the first stitch)',
      yoBefore: 1,
      countChange: '−1 stitch (2 stitches become 1)',
    },
    steps: [
      { a: 'yo', cap: 'Yarn over.' },
      { a: 'insert', cap: 'Insert your hook into the next stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops. 2 loops stay on your hook.' },
      { a: 'yo', at: 1, cap: 'Yarn over again.' },
      { a: 'insert', at: 1, cap: 'Insert your hook into the stitch after it.' },
      { a: 'pull-up', at: 1, cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, at: 1, cap: 'Yarn over and pull through 2 loops. 3 loops stay on your hook.' },
      { a: 'yo-through', n: 3, at: 1, cap: 'Yarn over and pull through all 3 loops.' },
    ],
    tips: [
      'The same idea works for any height: half-finish each stitch, then close them all together.',
    ],
  },
  {
    id: 'tr2tog',
    cat: 'shaping',
    us: { name: 'Treble crochet decrease', abbr: 'tr2tog' },
    uk: { name: 'Double treble crochet decrease', abbr: 'dtr2tog' },
    symbol: { kind: 'tr2tog' },
    foundation: 'row',
    startLoops: 1,
    summary: 'Two half-finished {tr} closed together on top. It turns 2 stitches into 1 in tall, lacy fabric.',
    facts: {
      height: 4,
      turningChain: 'ch 4 (counts as the first stitch)',
      yoBefore: 2,
      countChange: '−1 stitch (2 stitches become 1)',
    },
    steps: [
      { a: 'yo', n: 2, cap: 'Yarn over twice.' },
      { a: 'insert', cap: 'Insert your hook into the next stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop (4 loops on your hook).' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops again. 2 loops stay on your hook.' },
      { a: 'repeat', back: 5, times: 1, atStep: 1, cap: 'Repeat steps 1–5 in the next stitch. 3 loops stay on your hook.' },
      { a: 'yo-through', n: 3, at: 1, cap: 'Yarn over and pull through all 3 loops.' },
    ],
    tips: [
      'Each stitch stops one step before it would finish. You close them all at the end together.',
    ],
  },
  {
    id: 'crossed',
    cat: 'texture',
    us: { name: 'Crossed double crochet', abbr: 'cross dc' },
    uk: { name: 'Crossed treble crochet', abbr: 'cross tr' },
    symbol: { kind: 'crossed' },
    foundation: 'row',
    startLoops: 1,
    fan: [-32, 44],
    depths: [-4, 13], // the second stitch passes in front of the first
    doneSpan: 0.5,
    summary: 'Two {dc} worked out of order so the second crosses in front of the first, making a little X. Rows of them look like woven cables.',
    facts: {
      height: 3,
      turningChain: 'ch 3 (usually counts as the first stitch)',
      yoBefore: 1,
      countChange: '2 stitches over 2 stitches',
    },
    steps: [
      { a: 'yo', at: 1, cap: 'Skip the next stitch, then yarn over.' },
      { a: 'insert', at: 1, cap: 'Insert your hook into the stitch after the skipped one.' },
      { a: 'pull-up', at: 1, cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, at: 1, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'yo-through', n: 2, at: 1, cap: 'Yarn over and pull through the last 2 loops. First {dc} done.' },
      { a: 'yo', cap: 'Working in front of that {dc}, yarn over.' },
      { a: 'insert', cap: 'Insert your hook into the skipped stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a long loop.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through the last 2 loops. The two stitches cross!' },
    ],
    tips: [
      'Pull the loop in step 8 up a little longer so the crossing stitch lies flat over the first one.',
    ],
  },
  {
    id: 'popcorn',
    cat: 'texture',
    us: { name: 'Popcorn stitch', abbr: 'pc' },
    uk: { name: 'Popcorn stitch', abbr: 'pc' },
    symbol: { kind: 'popcorn' },
    foundation: 'row',
    startLoops: 1,
    fan: [-30, -15, 0, 15, 30],
    summary: 'Five complete {dc} in one stitch, then folded shut. It is the boldest bump of all, popping out like a kernel of popcorn.',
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
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through the last 2 loops. One {dc} done.' },
      { a: 'repeat', back: 5, times: 4, cap: 'Work 4 more {dc} into the same stitch, for 5 in total.' },
      { a: 'drop', cap: 'Take your hook out of the loop. Hold the loop so it doesn’t unravel.' },
      { a: 'insert', into: 'first', cap: 'Insert your hook from front to back into the top of the first {dc}.' },
      { a: 'grab', cap: 'Catch the dropped loop and pull it through. The 5 {dc} fold into a popcorn.' },
      { a: 'yo-through', n: 1, cap: 'Chain 1 to lock it closed.' },
    ],
    tips: [
      'Unlike puffs and bobbles, each {dc} in a popcorn is finished first, which makes it the firmest bump.',
      'Insert your hook from back to front in step 8 to make the popcorn pop out on the other side.',
    ],
  },
  {
    id: 'cluster',
    cat: 'texture',
    us: { name: 'Cluster stitch', abbr: 'CL' },
    uk: { name: 'Cluster stitch', abbr: 'CL' },
    symbol: { kind: 'cluster' },
    foundation: 'row',
    startLoops: 1,
    built: 'cluster',
    summary: 'Three half-finished {dc} in one stitch, closed together. It makes a soft triangle, the stitch behind cluster granny squares and the classic “3-{dc} cluster”.',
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
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'repeat', back: 4, times: 2, cap: 'Repeat steps 1–4 two more times in the same stitch, for 4 loops on your hook.' },
      { a: 'yo-through', n: 4, cap: 'Yarn over and pull through all 4 loops.' },
    ],
    tips: [
      'A cluster is a small bobble. Patterns say how many stitches it has, like “3-{dc} cluster” or “{dc}3tog in next stitch”.',
    ],
  },
  {
    id: 'butterfly',
    cat: 'texture',
    us: { name: 'Butterfly stitch', abbr: 'butterfly' },
    uk: { name: 'Butterfly stitch', abbr: 'butterfly' },
    symbol: { kind: 'butterfly' },
    foundation: 'row',
    strands: true,
    startLoops: 1,
    summary: 'Loose chain strands stacked over a few rows, then cinched together in the middle by one {sc}. They bunch up into a little bow or butterfly.',
    facts: {
      height: 1,
      heightNote: null,
      turningChain: 'ch 1 (does not count as a stitch)',
      yoBefore: 0,
      countChange: 'Each strand replaces the stitches it skips',
    },
    steps: [
      { a: 'strand', cap: 'On a {sc} row, work to the gap, chain 7 and skip 5 stitches, then carry on. The chain lies loose over the skipped stitches.' },
      { a: 'repeat', back: 1, times: 2, cap: 'Do the same on the next 2 rows, so 3 strands stack over the same gap.' },
      { a: 'insert', cap: 'On the next row, insert your hook under all 3 strands and into the middle skipped stitch below.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop, bringing it over the strands.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through both loops. The {sc} cinches the strands into a butterfly.' },
    ],
    tips: [
      'Keep the chains loose. Tight strands pucker the fabric instead of making a bow.',
      'Try ch 9 over 7 stitches for bigger butterflies.',
    ],
  },
  {
    id: 'vst',
    cat: 'lace',
    us: { name: 'V-stitch', abbr: 'V-st' },
    uk: { name: 'V-stitch', abbr: 'V-st' },
    symbol: { kind: 'vst' },
    foundation: 'row',
    startLoops: 1,
    fan: [-16, 16],
    summary: '({dc}, ch 1, {dc}) all in one stitch. The two stitches open into a V, making a light, lacy fabric that works up fast.',
    facts: {
      height: 3,
      turningChain: null,
      yoBefore: 1,
      countChange: '2 {dc} and a chain space in 1 stitch',
    },
    steps: [
      { a: 'yo', cap: 'Yarn over.' },
      { a: 'insert', cap: 'Insert your hook into the stitch.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through 2 loops.' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through the last 2 loops. First {dc} done.' },
      { a: 'yo-through', n: 1, cap: 'Chain 1.' },
      { a: 'repeat', from: 0, len: 5, times: 1, cap: 'Work a second {dc} into the same stitch (repeat steps 1–5).' },
    ],
    tips: [
      'On the next row, work each new V-stitch into the chain-1 space in the middle of the V below.',
      'Swap the {dc} for {hdc} or {tr} to make shorter or taller V-stitches.',
    ],
  },
  {
    id: 'picot',
    cat: 'lace',
    us: { name: 'Picot', abbr: 'picot' },
    uk: { name: 'Picot', abbr: 'picot' },
    symbol: { kind: 'picot' },
    foundation: 'row',
    startLoops: 1,
    built: 'picot',
    summary: 'A tiny loop of chains closed with a {slst}. Rows of picots make a dainty, bumpy edging on blankets, collars and doilies.',
    facts: {
      height: null,
      heightNote: 'A small bump that sits on top of the row',
      turningChain: null,
      yoBefore: 0,
      countChange: 'Adds no stitches',
    },
    steps: [
      { a: 'yo-through', n: 1, cap: 'Chain 1: yarn over and pull through the loop on your hook.' },
      { a: 'repeat', back: 1, times: 2, cap: 'Chain 2 more, for 3 chains.' },
      { a: 'insert', into: 'chain', cap: 'Insert your hook into the 3rd chain from the hook (the first one you made).' },
      { a: 'pull-up-through', cap: 'Yarn over and pull through the chain and the loop on your hook. The chains curl into a picot.' },
    ],
    tips: [
      'A common edging: *{sc} 3, picot*. Repeat from * all the way around.',
      'Use ch 4 or ch 5 for bigger, rounder picots.',
    ],
  },
  {
    id: 'solomon',
    cat: 'lace',
    us: { name: 'Solomon’s knot (love knot)', abbr: 'SK' },
    uk: { name: 'Solomon’s knot (love knot)', abbr: 'SK' },
    symbol: { kind: 'solomon' },
    foundation: 'row',
    startLoops: 1,
    builtKinds: ['longloop', 'knot'],
    summary: 'A long, loose chain locked with a {sc} worked into its back strand. Rows of these knots make an airy, net-like lace for shawls and market bags.',
    facts: {
      height: null,
      heightNote: 'As long as you pull the loop: about 1 cm (⅜ in) is typical',
      turningChain: null,
      yoBefore: 0,
      countChange: 'Two knots make one mesh space',
    },
    steps: [
      { a: 'lengthen', cap: 'Pull the loop on your hook up long, about 1 cm (⅜ in).' },
      { a: 'yo-through', n: 1, cap: 'Yarn over and draw through the long loop. Keep it long!' },
      { a: 'insert', into: 'knot', cap: 'Insert your hook under the single back strand of the long chain.' },
      { a: 'pull-up', cap: 'Yarn over and pull up a loop (2 loops on your hook).' },
      { a: 'yo-through', n: 2, cap: 'Yarn over and pull through both loops. The {sc} locks the knot.' },
    ],
    tips: [
      'Keep every loop the same length so the mesh is even. A ruler or your finger can help.',
      'To join the mesh, work a {sc} into the knot between two loops on the row below.',
    ],
  },
  {
    id: 'crab',
    cat: 'lace',
    us: { name: 'Crab stitch (reverse sc)', abbr: 'rev sc' },
    uk: { name: 'Crab stitch (reverse dc)', abbr: 'rev dc' },
    symbol: { kind: 'crab' },
    foundation: 'row',
    startLoops: 1,
    fan: [10],
    doneSpan: 1,
    summary: 'A {sc} worked backwards, from left to right. Each stitch twists as it goes, making a sturdy, rope-like edging.',
    facts: {
      height: 1,
      turningChain: 'ch 1, and don’t turn your work',
      yoBefore: 0,
      countChange: null,
    },
    steps: [
      { a: 'insert', at: 1, cap: 'Without turning, insert your hook into the next stitch to the right.' },
      { a: 'pull-up', at: 1, cap: 'Yarn over and pull up a loop.' },
      { a: 'yo-through', n: 2, at: 1, cap: 'Yarn over and pull through both loops.' },
    ],
    tips: [
      'It feels awkward at first. Tilt your hook down a little as you insert it, and keep the loops loose.',
      'Left-handed? Work from right to left instead.',
    ],
  },
];

/** All stitches, grouped by category in CATEGORIES order (stable within a category). */
export const STITCHES = CATEGORIES.flatMap((c) => ALL.filter((st) => st.cat === c.id));

export const BY_ID = Object.fromEntries(STITCHES.map((s) => [s.id, s]));

/** Replace {id} tokens with abbreviations in the given terms ('us' | 'uk'). */
export function fill(text, terms) {
  if (!text) return text;
  return text.replace(/\{(\w+)\}/g, (m, id) => (BY_ID[id] ? BY_ID[id][terms].abbr : m));
}

/** The steps a repeat step replays: the `back` steps before it, or `len` steps from `from`. */
export function repeatGroup(stitch, i) {
  const st = stitch.steps[i];
  return st.from != null ? stitch.steps.slice(st.from, st.from + st.len) : stitch.steps.slice(i - st.back, i);
}

/**
 * Walk a stitch's steps and work out how many loops are on the hook after
 * each one. Repeats are expanded so the counts are exact, and each repeat
 * frame carries its expanded sub-frames in `sub`.
 * Returns { frames, maxLoops, endLoops } where each frame is
 * { step, index, before, after, at }.
 */
export function simulate(stitch) {
  let loops = stitch.startLoops;
  let maxLoops = loops;
  const frames = [];

  const apply = (st, list, index) => {
    const before = loops;
    switch (st.a) {
      case 'slipknot': loops = 1; break;
      case 'yo': loops += st.n || 1; break;
      case 'pull-up': loops += 1; break;
      case 'insert': if (st.pick) loops += 1; break; // picking a loop up onto the hook
      case 'draw': loops -= st.n; break;
      case 'yo-through': loops = loops + 1 - st.n; break;
      case 'drop': loops = 0; break;
      case 'grab': loops = 1; break;
      default: break; // insert, around, pull-up-through, strand, ring-*
    }
    // A bare yarn over is momentary, so it doesn't count toward "most loops on hook".
    if (st.a !== 'yo') maxLoops = Math.max(maxLoops, loops);
    list.push({ step: st, index, before, after: loops, at: st.at || 0 });
  };

  stitch.steps.forEach((st, i) => {
    if (st.a === 'repeat') {
      const before = loops;
      const group = repeatGroup(stitch, i);
      const sub = [];
      for (let t = 0; t < st.times; t++) {
        // atStep moves each repetition along the row (star points, waffle stitches)
        group.forEach((g) => apply(st.atStep ? { ...g, at: (g.at || 0) + (t + 1) * st.atStep } : g, sub, i));
      }
      frames.push({ step: st, index: i, before, after: loops, at: sub.at(-1).at, sub, groupLen: group.length });
    } else {
      apply(st, frames, i);
    }
  });

  return { frames, maxLoops, endLoops: loops };
}
