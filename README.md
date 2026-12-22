# Cozy Loops 🧶

**Cozy Loops** is a crochet stitch guide that installs on your Android phone like an app and works offline.

**Live:** https://abdoomar01.github.io/cozy-loops/

For each of 43 stitches, from the basic chain to popcorn, star, crocodile and bullion stitch, it shows:

- **The chart symbol**, drawn to scale so you can compare stitch heights at a glance
- **An animated 3D step-by-step guide**: the hook goes into the stitch, the yarn wraps over it and the loops slide off. Drag to turn it and look from any side, even from behind, or switch to flat 2D drawings. You can pause, slow it down, step back and forward or tap to replay a step
- **Stitch facts**: height in chains, turning chain, yarn overs before inserting the hook, most loops on the hook, and how the stitch count changes
- **Tips** for using the stitch in real projects

Switch between **US and UK terms** with one tap, so a "double crochet" always means what your pattern means. Browse by category (basics, tall stitches, loops & variations, foundations, shaping, texture, lace), search by name, or look up any symbol in the chart key. Tap ♥ to keep the stitches you use most under **Favourites**; the ones you looked at lately show up under **Recently viewed**. The palette button picks a colour theme (Clay, Sage, Lavender, Ocean or Berry) and Auto, Light or Dark appearance.

The 43 stitches:

- **Basics:** chain, slip stitch, single, half double and double crochet
- **Tall stitches:** treble and double treble crochet
- **Loops & variations:** front loop only and back loop only sc, camel stitch (hdc in 3rd loop), spike stitch, extended single crochet, herringbone half double crochet
- **Foundations & rounds:** foundation single crochet, magic ring
- **Increases & decreases:** sc increase; sc, hdc, dc and tr decreases; invisible decrease
- **Texture & clusters:** front and back post double crochet, moss (linen), waffle, alpine, star, crocodile, bean, griddle, lemon peel, bullion, puff, bobble, crossed double crochet, popcorn, cluster, butterfly
- **Lace & edgings:** shell, V-stitch, picot, Solomon's knot, crab stitch

It is a Progressive Web App written in plain HTML, CSS and JavaScript, with no build step. Its one dependency, [Three.js](https://threejs.org) for the 3D view, is included in the repository. After the first visit it works offline. On a device without WebGL the animations are drawn flat instead.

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

Everything lives in `js/stitches.js`. Each stitch lists its names, chart symbol, facts and steps. Write abbreviations in captions as tokens like `{sc}` or `{dc}` so they switch correctly between US and UK terms. Loop counts, "most loops on hook" and the animations are all worked out from the steps automatically.

After changing any file, bump `CACHE_VERSION` in `sw.js` so installed copies pick up the update.

| File | What it does |
| --- | --- |
| `js/stitches.js` | Stitch data and the loop-count simulation |
| `js/symbols.js` | Chart symbols (SVG) |
| `js/scene.js` | Describes one moment of an animation (hook, loops, yarn, the work) and draws it flat |
| `js/stage3d.js` | Draws the same moment in 3D: yarn, hook, lights and the view you turn |
| `js/motion.js` | Turns each step into a motion clip |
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
