# Cozy Loops 🧶

**Cozy Loops** is a crochet, knitting and embroidery stitch guide that installs on your Android phone like an app and works offline.

**Live:** https://abdoomar01.github.io/cozy-loops/

It has a section for each craft: **43 crochet**, **20 knitting** and **20 embroidery** stitches. For each stitch it shows:

- **The chart symbol**: crochet symbols are drawn to scale so you can compare stitch heights at a glance, knitting symbols sit in chart squares, and embroidery stitches, which have no symbols, get a small picture
- **An animated step-by-step guide** that you can pause, slow down, step through or replay. Crochet is shown in 3D: drag to turn it and look from any side, even from behind, or switch to flat 2D drawings. Knitting shows both needles, the stitches on them and the fabric growing; embroidery shows the needle and thread, with lettered holes to follow
- **Stitch facts**: for crochet, height, turning chain, yarn overs and loops on the hook; for knitting, where the yarn goes, which way a stitch leans and how the stitch count changes; for embroidery, how hard it is and what it's good for
- **Tips** for using the stitch in real projects

Switch between **US and UK terms** with one tap, so a "double crochet" always means what your pattern means. In each section you can browse by category, search by name, or look up any symbol in the key. The app reopens in the section you used last. Tap ♥ to keep the stitches you use most under **Favourites**; the ones you looked at lately show up under **Recently viewed**. The palette button picks a colour theme (Clay, Sage, Lavender, Ocean or Berry) and Auto, Light or Dark appearance.

### Crochet

- **Basics:** chain, slip stitch, single, half double and double crochet
- **Tall stitches:** treble and double treble crochet
- **Loops & variations:** front loop only and back loop only sc, camel stitch (hdc in 3rd loop), spike stitch, extended single crochet, herringbone half double crochet
- **Foundations & rounds:** foundation single crochet, magic ring
- **Increases & decreases:** sc increase; sc, hdc, dc and tr decreases; invisible decrease
- **Texture & clusters:** front and back post double crochet, moss (linen), waffle, alpine, star, crocodile, bean, griddle, lemon peel, bullion, puff, bobble, crossed double crochet, popcorn, cluster, butterfly
- **Lace & edgings:** shell, V-stitch, picot, Solomon's knot, crab stitch

### Knitting

- **Basics:** long-tail cast on, knit, purl, slip stitch, bind off
- **Fabrics:** garter, stockinette, 1×1 rib, seed stitch
- **Increases:** yarn over, kfb, M1L, M1R
- **Decreases:** k2tog, ssk, p2tog, sk2p
- **Twists & cables:** knit through back loop, 2/2 left and right cross cables

### Embroidery

- **Lines:** running, backstitch, whipped backstitch, split, stem, chain, couching
- **Filling:** satin, long and short, seed
- **Knots:** French, colonial, bullion
- **Loops & flowers:** lazy daisy, fly, feather, woven wheel
- **Borders:** blanket, cross, herringbone

## How it's made

It is a Progressive Web App written in plain HTML, CSS and JavaScript, with no build step. Its one dependency, [Three.js](https://threejs.org) for the 3D view, is included in the repository. After the first visit it works offline. On a device without WebGL the crochet animations are drawn flat instead.

## Run it locally

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Put it online (GitHub Pages)

The site needs no build step, so GitHub Pages serves the `main` branch directly:

1. In the repository, open **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**, then pick **`main`** and **`/ (root)`** and save.
3. After a minute or two the site is live at `https://<your-username>.github.io/cozy-loops/`, and every push to `main` updates it.

## Install on Android

Open the site in Chrome. Tap the **Install** button in the app's header, or Chrome's **⋮ menu → Install app** (or **Add to Home screen**). Cozy Loops then opens full-screen from your home screen like any other app.

## Adding or changing stitches

Each craft has its own file: `js/stitches.js` (crochet), `js/knitting.js` and `js/embroidery.js`. Each stitch lists its names, chart symbol, facts and steps, and the comment at the top of the file explains the step actions. Write abbreviations in captions as tokens like `{sc}` or `{dc}` so they switch correctly between US and UK terms. Loop counts, "most loops on hook", knitting stitch counts and the animations are all worked out from the steps automatically. Knitting ids start with `k_` and embroidery ids with `e_`, so they never clash with crochet ones.

After changing any file, bump `CACHE_VERSION` in `sw.js` so installed copies pick up the update.

| File | What it does |
| --- | --- |
| `js/crafts.js` | The three sections: their stitches, categories and wording |
| `js/stitches.js` | Crochet stitch data and the loop-count simulation |
| `js/knitting.js` | Knitting stitch data |
| `js/embroidery.js` | Embroidery stitch data |
| `js/symbols.js` | Chart symbols and stitch pictures (SVG) |
| `js/scene.js` | Describes one moment of a crochet animation (hook, loops, yarn, the work) and draws it flat |
| `js/stage3d.js` | Draws the same moment in 3D: yarn, hook, lights and the view you turn |
| `js/motion.js` | Turns each crochet step into a motion clip |
| `js/knit-motion.js` | Knitting animations: two needles, stitches and fabric |
| `js/embroidery-motion.js` | Embroidery animations: needle, thread and fabric |
| `js/yarn.js` | Yarn and hand movement shared by the flat animations: plied strands, loose yarn that swings and settles, smooth paths |
| `js/steps.js` | The animated player (play, pause, slow, replay) |
| `js/app.js` | Screens, routing, US/UK toggle, install button |
| `js/vendor/` | The parts of Three.js the 3D view uses |
| `sw.js` | Offline caching |

## Updating Three.js

`js/vendor/three.js` holds only the parts listed in `js/vendor/three-entry.js`. You only need to rebuild it to update Three.js or use more of it. In an empty folder outside the project:

```sh
npm install three@0.188.0 esbuild@0.28.2
cp <project>/js/vendor/three-entry.js .
npx esbuild three-entry.js --bundle --minify --format=esm --legal-comments=eof --outfile=<project>/js/vendor/three.js
```
