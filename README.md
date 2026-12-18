# Cozy Loops 🧶

A crochet stitch guide you can install on your Android phone. For each stitch it shows:

- the **chart symbol**, drawn to scale so taller symbols are taller stitches
- an **animated step-by-step illustration** you can play, pause, swipe or tap through
- **stitch facts**: height in chains, turning chain, yarn overs, most loops on the hook, and how the stitch count changes
- **US and UK terms**, switched with the toggle at the top (your choice is remembered)

It includes 15 stitches: chain, slip stitch, single, half double, double, treble and double treble crochet, magic ring, increase, decrease, front and back post double crochet, shell, puff and bobble.

It is a Progressive Web App written in plain HTML, CSS and JavaScript, with no build step and no dependencies. After the first visit it works offline.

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

Everything lives in `js/stitches.js`. Each stitch lists its names, chart symbol, facts and steps. Write abbreviations in captions as tokens like `{sc}` or `{dc}` so they switch correctly between US and UK terms. Loop counts and "most loops on hook" are worked out from the steps automatically.

After changing any file, bump `CACHE_VERSION` in `sw.js` so installed copies pick up the update.

| File | What it does |
| --- | --- |
| `js/stitches.js` | Stitch data and the loop-count simulation |
| `js/symbols.js` | Chart symbols (SVG) |
| `js/steps.js` | Step illustrations and the animated player |
| `js/app.js` | Screens, routing, US/UK toggle, install button |
| `sw.js` | Offline caching |
