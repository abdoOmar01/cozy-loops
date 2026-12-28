// The app's sections. Each craft has its own stitches, categories and wording;
// js/app.js draws whichever one is open, and js/steps.js picks its animations.

import { STITCHES as CROCHET, CATEGORIES } from './stitches.js';
import { KNITTING, KNIT_CATEGORIES, stitchChange } from './knitting.js';
import { EMBROIDERY, EMB_CATEGORIES } from './embroidery.js';

export const CRAFTS = [
  {
    id: 'crochet',
    label: 'Crochet',
    title: 'Crochet stitches',
    intro: 'Tap a stitch to see its chart symbol, an animated how-to, and how tall it is.',
    search: 'Search stitches (e.g. dc, puff)',
    terms: true, // names differ between the US and the UK
    categories: CATEGORIES,
    stitches: CROCHET,
    key: {
      tab: 'Symbol key',
      title: 'Chart symbol key',
      intro: 'Symbols are drawn to scale, so taller symbols are taller stitches. Each slash across a post is one yarn over.',
    },
    onChart: ' The card shows how it looks on a chart.',
  },
  {
    id: 'knitting',
    label: 'Knitting',
    title: 'Knitting stitches',
    intro: 'Tap a stitch to see its chart symbol, an animated how-to, and how it changes your stitch count.',
    search: 'Search stitches (e.g. k2tog, rib)',
    terms: true,
    categories: KNIT_CATEGORIES,
    stitches: KNITTING,
    key: {
      tab: 'Symbol key',
      title: 'Chart symbol key',
      intro: 'Each square is one stitch, seen from the front of the work. Symbols vary a little between designers, so check your pattern’s own key too.',
    },
    onChart: ' The card shows how it looks on a chart.',
  },
  {
    id: 'embroidery',
    label: 'Embroidery',
    title: 'Embroidery stitches',
    intro: 'Tap a stitch to see what it looks like, an animated how-to, and what it’s good for.',
    search: 'Search stitches (e.g. satin, knot)',
    terms: false,
    categories: EMB_CATEGORIES,
    stitches: EMBROIDERY,
    key: {
      tab: 'Picture key',
      title: 'Picture key',
      intro: 'Embroidery patterns name their stitches instead of using symbols. Here is how each one looks when it’s finished.',
    },
    onChart: '',
  },
];

export const CRAFT_BY_ID = Object.fromEntries(CRAFTS.map((c) => [c.id, c]));

const plural = (n) => `${n > 0 ? '+' : '−'}${Math.abs(n)} stitch${Math.abs(n) === 1 ? '' : 'es'}`;

for (const craft of CRAFTS) {
  // list stitches in category order, as the chips do
  craft.stitches = craft.categories.flatMap((c) => craft.stitches.filter((s) => s.cat === c.id));
  for (const s of craft.stitches) s.craft = craft.id;
}
for (const s of KNITTING) {
  const change = stitchChange(s);
  if (!s.count && change) s.pill = plural(change);
  s.facts.push(['Stitch count', s.count || (change ? plural(change) : 'Stays the same')]);
}
for (const s of EMBROIDERY) {
  s.pill = s.level;
  s.facts.unshift(['Level', s.level]);
}

/** Every stitch in every craft, by id. */
export const BY_ID = Object.fromEntries(CRAFTS.flatMap((c) => c.stitches).map((s) => [s.id, s]));

/**
 * Replace {id} tokens in the given terms ('us' | 'uk'): with the stitch's
 * abbreviation, or its name in crafts that don't abbreviate.
 */
export function fill(text, terms) {
  if (!text) return text;
  return text.replace(/\{(\w+)\}/g, (m, id) => {
    const n = BY_ID[id]?.[terms];
    return n ? n.abbr || n.name.toLowerCase().replace('french', 'French') : m;
  });
}
