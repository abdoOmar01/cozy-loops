// Knitting stitch data.
//
// Text may contain {id} tokens, such as {k_knit}, replaced with that stitch's
// abbreviation in the reader's terms (see fill() in js/crafts.js).
//
// `setup` is the work before the first step: the stitches on the left and right
// needles, each listed from the needle's tip. Every letter is one column of fabric:
//   k  knit side (Vs)     p  purl side (bumps)     s / z  seed, top row k / p
//   g  garter ridges
//
// Step actions (drawn by js/knit-motion.js):
//   insert   right needle into the next n stitches (how = 'knit' | 'purl' | 'tbl')
//   wrap     yarn around the right needle
//   pull     draw that yarn through as a new loop
//   off      let the worked stitches go from the left needle
//   knit / purl   all four of those as one movement
//   slip     move n stitches to the right needle unworked (how = 'knit' | 'purl')
//   unslip   put n stitches back on the left needle, keeping their twist
//   yarn     bring the yarn to the 'front' or 'back' between the needles
//   yo       yarn over the right needle
//   lift     pick up the bar between stitches onto the left needle (from = 'front' | 'back')
//   pass     lift the second stitch on the right needle over the first and off
//            (merge: it stays gathered into that stitch, as in a decrease)
//   hold / unhold   n stitches onto a cable needle (at = 'front' | 'back'), and back
//   turn     turn the work round for the next row
//   co-*     the long-tail cast on
//   seq      play `sub` as one step, `times` times over; the counter on the picture
//            says `word` (default 'Stitch') and how many

export const KNIT_CATEGORIES = [
  { id: 'k-basics', label: 'Basics' },
  { id: 'k-fabric', label: 'Fabrics' },
  { id: 'k-inc', label: 'Increases' },
  { id: 'k-dec', label: 'Decreases' },
  { id: 'k-cable', label: 'Twists & cables' },
];

const same = (name, abbr) => ({ us: { name, abbr }, uk: { name, abbr } });
const K = { a: 'knit' };
const P = { a: 'purl' };
const FRONT = { a: 'yarn', to: 'front' };
const BACK = { a: 'yarn', to: 'back' };

export const KNITTING = [
  // ---------- basics ----------
  {
    id: 'k_caston',
    cat: 'k-basics',
    ...same('Long-tail cast on', 'CO'),
    symbol: { kind: 'k-caston' },
    setup: { left: '', right: '' },
    count: 'Adds 1 stitch each time',
    summary: 'The everyday way to put the first stitches on your needle. It makes a neat, stretchy edge and counts as your first row of knitting.',
    facts: [['Good for', 'Most projects, including hats and cuffs'], ['Needles', 'One needle, held in your right hand']],
    steps: [
      { a: 'co-knot', cap: 'Leave a long tail, about three times as wide as your knitting. Make a slip knot and put it on the needle.' },
      { a: 'co-thumb', cap: 'Hold the tail around your thumb and the ball yarn over your finger. Slide the needle up through the loop on your thumb.' },
      { a: 'co-finger', cap: 'Take the needle over the strand on your finger and catch it.' },
      { a: 'co-through', cap: 'Bring that strand back down through the thumb loop.' },
      { a: 'co-tight', cap: 'Let the loop slip off your thumb and pull the tail gently to snug it. That’s a new stitch!' },
      { a: 'seq', times: 2, sub: [{ a: 'co-thumb' }, { a: 'co-finger' }, { a: 'co-through' }, { a: 'co-tight' }], cap: 'Repeat steps 2–5 until you have as many stitches as your pattern asks. The slip knot counts as one.' },
    ],
    tips: [
      'If your edges come out tight, cast on over a needle one or two sizes bigger.',
      'Not sure how long the tail should be? Wrap the yarn round the needle once for each stitch, then add a hand’s length.',
    ],
    done: 'That’s four stitches cast on!',
  },
  {
    id: 'k_knit',
    cat: 'k-basics',
    ...same('Knit stitch', 'k'),
    symbol: { kind: 'k-knit' },
    setup: { left: 'kkkk', right: 'kkk' },
    summary: 'The first stitch to learn. Each one makes a smooth V on the side facing you and a bump on the back.',
    facts: [['Yarn held', 'At the back'], ['Right needle goes in', 'Left to right, front to back'], ['Looks like', 'A V on this side, a bump on the back']],
    steps: [
      { a: 'insert', how: 'knit', cap: 'With the yarn at the back, slide the right needle into the front of the first stitch, from left to right. It ends up behind the left needle.' },
      { a: 'wrap', cap: 'Wrap the yarn around the right needle, counter-clockwise, so it lies between the two needles.' },
      { a: 'pull', cap: 'Draw the right needle back towards you, bringing the new loop through the old stitch.' },
      { a: 'off', cap: 'Slide the old stitch off the left needle. That’s one knit stitch!' },
    ],
    tips: [
      'Knitters hold the yarn in either hand. The needle’s path and the finished stitch are the same.',
      'The front leg of each stitch should sit to the right on the needle. If it leans the other way, the stitch will come out twisted.',
    ],
  },
  {
    id: 'k_purl',
    cat: 'k-basics',
    ...same('Purl stitch', 'p'),
    symbol: { kind: 'k-purl' },
    setup: { left: 'pppp', right: 'ppp', yarn: 'front' },
    summary: 'The knit stitch seen from behind. It leaves a bump on the side facing you and a V on the back.',
    facts: [['Yarn held', 'At the front'], ['Right needle goes in', 'Right to left, back to front'], ['Looks like', 'A bump on this side, a V on the back']],
    steps: [
      { a: 'insert', how: 'purl', cap: 'With the yarn at the front, slide the right needle into the first stitch from right to left. It stays in front of the left needle.' },
      { a: 'wrap', cap: 'Wrap the yarn around the right needle, counter-clockwise.' },
      { a: 'pull', cap: 'Push the right needle away from you, taking the new loop back through the old stitch.' },
      { a: 'off', cap: 'Slide the old stitch off the left needle. That’s one purl stitch!' },
    ],
    tips: [
      'Many people purl a little looser than they knit. Giving the yarn a small tug after each stitch helps even it out.',
    ],
  },
  {
    id: 'k_slip',
    cat: 'k-basics',
    us: { name: 'Slip stitch purlwise', abbr: 'sl1 pwise' },
    uk: { name: 'Slip stitch purlwise', abbr: 'sl1p' },
    symbol: { kind: 'k-slip' },
    setup: { left: 'kkkk', right: 'kkk' },
    summary: 'Move a stitch from one needle to the other without working it. It is used for tidy edges, heels and colour patterns.',
    facts: [['Yarn held', 'At the back, unless the pattern says otherwise'], ['Right needle goes in', 'As if to purl']],
    steps: [
      { a: 'insert', how: 'purl', cap: 'Slide the right needle into the first stitch from right to left, as if to purl.' },
      { a: 'slip', cap: 'Move the stitch over to the right needle without wrapping any yarn. That’s it!' },
    ],
    tips: [
      'Slip purlwise unless the pattern says “knitwise”. Slipping knitwise turns the stitch round, which decreases such as {k_ssk} rely on.',
      'Slip the first stitch of every row for a smooth edge like a chain.',
    ],
    done: 'That’s one slipped stitch! The card shows how it looks on a chart.',
  },
  {
    id: 'k_bindoff',
    cat: 'k-basics',
    us: { name: 'Bind off', abbr: 'BO' },
    uk: { name: 'Cast off', abbr: 'cast off' },
    symbol: { kind: 'k-bindoff' },
    setup: { left: 'kkkkk', right: '' },
    count: 'Removes 1 stitch each time',
    summary: 'Closes your stitches so they can’t unravel when the needles come out. It leaves a chain of Vs along the top edge.',
    facts: [['Good for', 'Finishing, and shaping armholes and necklines'], ['At the end', 'Cut the yarn and pull it through the last loop']],
    steps: [
      { a: 'seq', times: 2, sub: [K], cap: 'Knit the first two stitches.' },
      { a: 'pass', cap: 'With the left needle, lift the first stitch you knitted over the second and off the right needle.' },
      { ...K, cap: 'Knit one more stitch, so there are two on the right needle again.' },
      { a: 'pass', cap: 'Lift the first over the second, as before.' },
      { a: 'seq', times: 2, word: 'Repeat', sub: [K, { a: 'pass' }], cap: 'Repeat steps 3–4 along the row until one stitch is left. Cut the yarn and pull the end through it.' },
    ],
    tips: [
      'Work loosely here. A tight edge pulls in and may not stretch over a head or a hand. A bigger needle helps.',
      'In a ribbed or patterned fabric, knit the knits and purl the purls as you go.',
    ],
    done: 'That’s a neat edge! The card shows how one closed stitch looks on a chart.',
  },

  // ---------- fabrics ----------
  {
    id: 'k_garter',
    cat: 'k-fabric',
    ...same('Garter stitch', 'g st'),
    symbol: { kind: 'k-garter' },
    setup: { left: 'gggg', right: '' },
    count: 'Any number of stitches',
    summary: 'Knit every row. It makes a thick, squashy fabric with ridges, looks the same on both sides, and lies flat.',
    facts: [['Repeat', '2 rows make one ridge'], ['Edges', 'Lie flat'], ['Reversible', 'Yes']],
    steps: [
      { ...K, cap: 'Knit the first stitch.' },
      { a: 'seq', times: 3, sub: [K], cap: 'Knit every stitch to the end of the row.' },
      { a: 'turn', cap: 'Turn your work round, so the full needle is in your left hand again.' },
      { a: 'seq', times: 4, sub: [BACK, K], cap: 'Take the yarn to the back and knit every stitch again. Two knit rows make one ridge.' },
    ],
    tips: [
      'To count rows, count the ridges on one side and double them.',
      'When you knit in the round, knit one round and purl the next to get the same fabric.',
    ],
    done: 'That’s garter stitch! The card shows it on a chart: knit rows, seen from the front.',
  },
  {
    id: 'k_stockinette',
    cat: 'k-fabric',
    us: { name: 'Stockinette stitch', abbr: 'St st' },
    uk: { name: 'Stocking stitch', abbr: 'st st' },
    symbol: { kind: 'k-stockinette' },
    setup: { left: 'kkkk', right: '' },
    count: 'Any number of stitches',
    summary: 'Knit one row, purl the next. The front is smooth with columns of Vs and the back is all bumps. Most jumpers and socks are made this way.',
    facts: [['Repeat', '2 rows'], ['Edges', 'Curl, so add a border'], ['Reversible', 'No: smooth front, bumpy back']],
    steps: [
      { a: 'seq', times: 4, sub: [K], cap: 'Knit every stitch across the row, with the smooth side facing you.' },
      { a: 'turn', cap: 'Turn your work round. Now the bumpy side faces you.' },
      { a: 'seq', times: 4, sub: [FRONT, P], cap: 'The yarn is now at the front. Purl every stitch across the row.' },
      { a: 'turn', cap: 'Turn again: the smooth Vs face you, two rows taller. Keep repeating these two rows.' },
    ],
    tips: [
      'The edges always curl. A few stitches of {k_garter} or {k_seed} on every side keep it flat.',
      'In the round, just knit every round.',
    ],
    done: 'That’s two rows done! The card shows it on a chart, seen from the front.',
  },
  {
    id: 'k_rib',
    cat: 'k-fabric',
    ...same('1×1 rib', 'k1, p1 rib'),
    symbol: { kind: 'k-rib' },
    setup: { left: 'kpkpk', right: 'pk' },
    count: 'An even number of stitches',
    summary: 'Knit one, purl one, all along the row. The columns pull together into a stretchy fabric for cuffs, hems and hats.',
    facts: [['Repeat', '2 stitches'], ['Edges', 'Lie flat'], ['Reversible', 'Yes'], ['Stretch', 'Very stretchy']],
    steps: [
      { ...K, cap: 'Knit one stitch.' },
      { ...FRONT, cap: 'Bring the yarn to the front, between the needles.' },
      { ...P, cap: 'Purl one stitch.' },
      { ...BACK, cap: 'Take the yarn to the back again, between the needles.' },
      { a: 'seq', times: 1, sub: [K, FRONT, P, BACK], cap: 'Repeat steps 1–4 along the row. On every row after, knit the Vs and purl the bumps.' },
    ],
    tips: [
      'Move the yarn between the needles, not over the top, or you’ll make an extra stitch by accident.',
      'Rib is often worked on needles one or two sizes smaller, so it grips.',
    ],
    done: 'That’s 1×1 rib! The card shows it on a chart: dots are purl stitches.',
  },
  {
    id: 'k_seed',
    cat: 'k-fabric',
    us: { name: 'Seed stitch', abbr: 'seed st' },
    uk: { name: 'Moss stitch', abbr: 'moss st' },
    symbol: { kind: 'k-seed' },
    setup: { left: 'zszsz', right: 'zs' },
    count: 'Any number of stitches',
    summary: 'Like rib, but shifted by one stitch on every row, so knits sit on top of purls. It makes a pebbly fabric that lies flat.',
    facts: [['Repeat', '2 stitches, 2 rows'], ['Edges', 'Lie flat'], ['Reversible', 'Yes']],
    steps: [
      { ...K, cap: 'Knit the next stitch where you see a bump below the needle.' },
      { ...FRONT, cap: 'Bring the yarn to the front, between the needles.' },
      { ...P, cap: 'Purl the next stitch where you see a V.' },
      { ...BACK, cap: 'Take the yarn to the back again.' },
      { a: 'seq', times: 1, sub: [K, FRONT, P, BACK], cap: 'Repeat steps 1–4 along the row: always knit the bumps and purl the Vs.' },
    ],
    tips: [
      'If you lose your place, look at the stitch below the needle and do the opposite.',
      'In the US, “moss stitch” usually means a taller version that shifts every two rows.',
    ],
    done: 'That’s a row of pebbles! The card shows it on a chart: dots are purl stitches.',
  },

  // ---------- increases ----------
  {
    id: 'k_yo',
    cat: 'k-inc',
    us: { name: 'Yarn over', abbr: 'yo' },
    uk: { name: 'Yarn over', abbr: 'yo / yfwd' },
    symbol: { kind: 'k-yo' },
    setup: { left: 'kkkk', right: 'kkk' },
    summary: 'A strand laid over the needle makes a new stitch with a hole under it. Those holes are what make knitted lace.',
    facts: [['Leaves a hole', 'Yes, on purpose'], ['Leans', 'Neither way']],
    steps: [
      { ...FRONT, cap: 'Bring the yarn to the front, between the needles.' },
      { a: 'yo', cap: 'Lay the yarn over the top of the right needle to the back. That strand is your new stitch.' },
      { ...K, cap: 'Knit the next stitch as usual. It holds the yarn over in place.' },
    ],
    tips: [
      'On the next row, work the strand like any other stitch and the hole appears below it.',
      'Lace pairs each yarn over with a decrease such as {k_k2tog} or {k_ssk}, so the stitch count stays the same.',
    ],
  },
  {
    id: 'k_kfb',
    cat: 'k-inc',
    us: { name: 'Knit front and back', abbr: 'kfb' },
    uk: { name: 'Knit front and back', abbr: 'kfb / inc 1' },
    symbol: { kind: 'k-kfb' },
    setup: { left: 'kkkk', right: 'kkk' },
    summary: 'Knit twice into the same stitch, once in the front and once in the back. It is the simplest increase and leaves a small bar like a purl bump.',
    facts: [['Leaves a hole', 'No'], ['Shows', 'A small bar beside the stitch']],
    steps: [
      { a: 'insert', how: 'knit', cap: 'Slide the right needle into the front of the stitch, as if to knit.' },
      { a: 'seq', times: 1, sub: [{ a: 'wrap' }, { a: 'pull' }], cap: 'Wrap the yarn and pull a loop through, but leave the old stitch on the left needle.' },
      { a: 'insert', how: 'tbl', cap: 'Now take the right needle behind and slide it into the back of the same stitch.' },
      { a: 'seq', times: 1, sub: [{ a: 'wrap' }, { a: 'pull' }], cap: 'Wrap the yarn and pull a second loop through.' },
      { a: 'off', cap: 'Slide the old stitch off the left needle. One stitch has become two.' },
    ],
    tips: ['It suits garter stitch best, where the little bar hides among the ridges.'],
  },
  {
    id: 'k_m1l',
    cat: 'k-inc',
    ...same('Make one left', 'M1L'),
    symbol: { kind: 'k-m1l' },
    setup: { left: 'kkkk', right: 'kkk' },
    summary: 'Makes a new stitch from the bar between two stitches, twisted so there is no hole. It leans to the left.',
    facts: [['Leaves a hole', 'No'], ['Leans', 'Left']],
    steps: [
      { a: 'lift', from: 'front', cap: 'Find the bar between the two needles. Pick it up with the left needle, from front to back.' },
      { a: 'insert', how: 'tbl', cap: 'Slide the right needle into the back of that loop.' },
      { a: 'seq', times: 1, sub: [{ a: 'wrap' }, { a: 'pull' }], cap: 'Wrap the yarn and pull a new loop through.' },
      { a: 'off', cap: 'Slide the bar off the left needle. Knitting into its back twists it closed.' },
    ],
    tips: [
      'Pair it with {k_m1r} on the other side of a sleeve or thumb for matching slopes.',
      'If you see a hole, the bar wasn’t twisted: check that you knitted into the back.',
    ],
  },
  {
    id: 'k_m1r',
    cat: 'k-inc',
    ...same('Make one right', 'M1R'),
    symbol: { kind: 'k-m1r' },
    setup: { left: 'kkkk', right: 'kkk' },
    summary: 'The mirror image of {k_m1l}: a new stitch from the bar between two stitches, leaning to the right.',
    facts: [['Leaves a hole', 'No'], ['Leans', 'Right']],
    steps: [
      { a: 'lift', from: 'back', cap: 'Find the bar between the two needles. Pick it up with the left needle, from back to front.' },
      { a: 'insert', how: 'knit', cap: 'Slide the right needle into the front of that loop. It feels tight, and that’s right.' },
      { a: 'seq', times: 1, sub: [{ a: 'wrap' }, { a: 'pull' }], cap: 'Wrap the yarn and pull a new loop through.' },
      { a: 'off', cap: 'Slide the bar off the left needle. Knitting into its front twists it closed.' },
    ],
    tips: ['To remember which is which: “I left through the front door, I’ll be right back.” Left lifts from the front, right from the back.'],
  },

  // ---------- decreases ----------
  {
    id: 'k_k2tog',
    cat: 'k-dec',
    ...same('Knit two together', 'k2tog'),
    symbol: { kind: 'k-k2tog' },
    setup: { left: 'kkkk', right: 'kkk' },
    summary: 'Knit two stitches as if they were one. The simplest decrease, and it leans to the right.',
    facts: [['Leans', 'Right'], ['Mirror image', '{k_ssk}']],
    steps: [
      { a: 'insert', how: 'knit', n: 2, cap: 'Slide the right needle into the first two stitches at once, as if to knit.' },
      { a: 'wrap', cap: 'Wrap the yarn around the right needle.' },
      { a: 'pull', cap: 'Pull the new loop through both stitches.' },
      { a: 'off', cap: 'Slide both old stitches off the left needle. Two have become one.' },
    ],
    tips: ['If it feels tight, slide the needle into the second stitch first, then on through the first.'],
  },
  {
    id: 'k_ssk',
    cat: 'k-dec',
    ...same('Slip, slip, knit', 'ssk'),
    symbol: { kind: 'k-ssk' },
    setup: { left: 'kkkk', right: 'kkk' },
    summary: 'A decrease that leans to the left, the mirror image of {k_k2tog}. Slipping the stitches first turns them so they lie flat.',
    facts: [['Leans', 'Left'], ['Mirror image', '{k_k2tog}']],
    steps: [
      { a: 'seq', times: 2, sub: [{ a: 'insert', how: 'knit' }, { a: 'slip', how: 'knit' }], cap: 'Slip two stitches to the right needle, one at a time, each as if to knit.' },
      { a: 'unslip', n: 2, cap: 'Slide the left needle into the fronts of both slipped stitches. The right needle is now behind.' },
      { a: 'wrap', cap: 'Wrap the yarn around the right needle.' },
      { a: 'pull', cap: 'Pull the new loop through both stitches.' },
      { a: 'off', cap: 'Slide both old stitches off the left needle. Two have become one.' },
    ],
    tips: ['Use {k_ssk} at the start of a row and {k_k2tog} at the end, so both edges slope in neatly.'],
  },
  {
    id: 'k_p2tog',
    cat: 'k-dec',
    ...same('Purl two together', 'p2tog'),
    symbol: { kind: 'k-p2tog' },
    setup: { left: 'pppp', right: 'ppp', yarn: 'front' },
    summary: 'The purl version of {k_k2tog}, used on purl rows. Seen from the knit side it leans to the right.',
    facts: [['Leans', 'Right, seen from the knit side'], ['Yarn held', 'At the front']],
    steps: [
      { a: 'insert', how: 'purl', n: 2, cap: 'With the yarn in front, slide the right needle into the first two stitches at once, as if to purl.' },
      { a: 'wrap', cap: 'Wrap the yarn around the right needle.' },
      { a: 'pull', cap: 'Push the new loop back through both stitches.' },
      { a: 'off', cap: 'Slide both old stitches off the left needle. Two have become one.' },
    ],
    tips: ['Keep the two stitches close to the tip of the left needle so there’s room for both.'],
  },
  {
    id: 'k_sk2p',
    cat: 'k-dec',
    us: { name: 'Slip 1, k2tog, pass over', abbr: 'sk2p' },
    uk: { name: 'Slip 1, k2tog, pass over', abbr: 'sl1, k2tog, psso' },
    symbol: { kind: 'k-sk2p' },
    setup: { left: 'kkkk', right: 'kkk' },
    summary: 'Turns three stitches into one, leaning to the left. It is common in lace, at the tip of a leaf or between two yarn overs.',
    facts: [['Leans', 'Left'], ['Pairs with', 'Two {k_yo}s, to keep the count']],
    steps: [
      { a: 'seq', times: 1, sub: [{ a: 'insert', how: 'knit' }, { a: 'slip', how: 'knit' }], cap: 'Slip one stitch to the right needle, as if to knit.' },
      { a: 'insert', how: 'knit', n: 2, cap: 'Slide the right needle into the next two stitches together.' },
      { a: 'seq', times: 1, sub: [{ a: 'wrap' }, { a: 'pull' }, { a: 'off' }], cap: 'Knit them together: wrap, pull through, and slide both off.' },
      { a: 'pass', merge: true, cap: 'With the left needle, lift the slipped stitch over the one you just made and off. Three have become one.' },
    ],
    tips: ['Leave the slipped stitch a little loose, so it lifts over easily.'],
  },

  // ---------- twists and cables ----------
  {
    id: 'k_ktbl',
    cat: 'k-cable',
    us: { name: 'Knit through back loop', abbr: 'k tbl' },
    uk: { name: 'Knit through back loop', abbr: 'k1b / k tbl' },
    symbol: { kind: 'k-ktbl' },
    setup: { left: 'kkkk', right: 'kkk' },
    summary: 'A knit stitch worked into the back leg instead of the front. The stitch crosses at its base, so it looks crisp and twisted.',
    facts: [['Yarn held', 'At the back'], ['Looks like', 'A V with crossed legs']],
    steps: [
      { a: 'insert', how: 'tbl', cap: 'With the yarn at the back, slide the right needle behind the left one and into the back leg of the stitch, from right to left.' },
      { a: 'wrap', cap: 'Wrap the yarn around the right needle, as for a knit stitch.' },
      { a: 'pull', cap: 'Pull the new loop through.' },
      { a: 'off', twist: true, cap: 'Slide the old stitch off the left needle. Its legs cross as it goes.' },
    ],
    tips: ['Twisted stitches are a little tighter than ordinary ones. In rib they make deep, sharp columns.'],
  },
  {
    id: 'k_c4f',
    cat: 'k-cable',
    us: { name: '2/2 left cross cable', abbr: '2/2 LC' },
    uk: { name: 'Cable 4 front', abbr: 'C4F' },
    symbol: { kind: 'k-c4f' },
    setup: { left: 'kkkkpp', right: 'pp', drop: 40 },
    summary: 'Two stitches cross in front of the next two and travel to the left. Repeated every few rows, it makes a rope.',
    facts: [['Extra tool', 'A cable needle'], ['Leans', 'Left'], ['Often worked', 'Every 4th or 6th row']],
    steps: [
      { a: 'hold', n: 2, at: 'front', cap: 'Slip the first two stitches onto a cable needle and leave it hanging at the front of your work.' },
      { a: 'seq', times: 2, sub: [K], cap: 'Knit the next two stitches from the left needle.' },
      { a: 'unhold', cap: 'Slip the two waiting stitches back onto the left needle, without twisting them.' },
      { a: 'seq', times: 2, sub: [K], cap: 'Knit them. The first pair now crosses in front, leaning left.' },
    ],
    tips: [
      '“Front” leans left and “back” leans right.',
      'You can also knit the waiting stitches straight from the cable needle.',
    ],
    done: 'That’s one left cross! The card shows how it looks on a chart.',
  },
  {
    id: 'k_c4b',
    cat: 'k-cable',
    us: { name: '2/2 right cross cable', abbr: '2/2 RC' },
    uk: { name: 'Cable 4 back', abbr: 'C4B' },
    symbol: { kind: 'k-c4b' },
    setup: { left: 'kkkkpp', right: 'pp', drop: 40 },
    summary: 'The mirror image of {k_c4f}. The first two stitches wait at the back, so the next two cross in front and travel to the right.',
    facts: [['Extra tool', 'A cable needle'], ['Leans', 'Right'], ['Often worked', 'Every 4th or 6th row']],
    steps: [
      { a: 'hold', n: 2, at: 'back', cap: 'Slip the first two stitches onto a cable needle and leave it at the back of your work.' },
      { a: 'seq', times: 2, sub: [K], cap: 'Knit the next two stitches from the left needle.' },
      { a: 'unhold', cap: 'Slip the two waiting stitches back onto the left needle, without twisting them.' },
      { a: 'seq', times: 2, sub: [K], cap: 'Knit them. The second pair now crosses in front, leaning right.' },
    ],
    tips: ['Cables pull the fabric in, so a cabled piece needs more stitches than a plain one of the same width.'],
    done: 'That’s one right cross! The card shows how it looks on a chart.',
  },
];

// draw the needles larger, with room for the longer rows
for (const s of KNITTING) {
  if (s.id === 'k_caston') continue;
  const wide = ['k-fabric', 'k-cable'].includes(s.cat) && s.id !== 'k_ktbl' || s.id === 'k_bindoff';
  s.zoom = wide ? { s: 1.2, x: 186, y: 122 } : { s: 1.4, x: 178, y: 116 };
}

const MACROS = {
  knit: [{ a: 'insert', how: 'knit' }, { a: 'wrap' }, { a: 'pull' }, { a: 'off' }],
  purl: [{ a: 'insert', how: 'purl' }, { a: 'wrap' }, { a: 'pull' }, { a: 'off' }],
};

/** One step as the list of basic movements it is made of. */
export function movements(step) {
  if (step.a === 'seq') return Array.from({ length: step.times }, () => step.sub.flatMap(movements)).flat();
  return MACROS[step.a] || [step];
}

/** How many stitches working a stitch adds (or removes, if negative), from its steps. */
export function stitchChange(stitch) {
  let change = 0;
  let inserted = 0;
  for (const m of stitch.steps.flatMap(movements)) {
    if (m.a === 'insert' || m.a === 'unslip') inserted = m.n || 1;
    if (['pull', 'yo', 'lift', 'co-knot', 'co-tight'].includes(m.a)) change += 1;
    if (m.a === 'off') change -= inserted;
    if (m.a === 'pass') change -= 1;
  }
  return change;
}
