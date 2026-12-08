# This Sucks: A Black Hole Story

Build: `npm install` (installs three@0.170.0 and esbuild@0.24.0, pinned), then `node build.mjs`.
Output: `dist/index.html`, a single self-contained page (Three.js bundled inside).

Files (in `src/`):
- config.js — every tuning number
- themes.js — City, Nature, Ant's Garden, Alien Outpost as data
- gen.js — seeded generator + beatable check
- levels.js — tutorials + Expedition settings
- game.js — the running level (hole, physics, goals, rival, gates, stuck detection)
- renderkit.js — hole shader, hole visuals, labels, ground painting
- input.js, ui.js, messages.js, audio.js, main.js, index.html

Testing: `test/bot.js` is a bot that plays a level at high speed (`window.__runBot(seconds)`), loaded into the page with Playwright.

The built game is committed at `dist/index.html` (open it in any browser), so it can also be hosted with GitHub Pages.

## Play it

**https://adam-sampson.github.io/this-sucks-black-hole-story/**

Works in any modern browser on a phone or computer. On an iPhone, open it in Safari and use Share → Add to Home Screen to get an app icon.

The page is served by GitHub Pages from the `main` branch. The game itself is the single file `dist/index.html`; the `index.html` at the top only forwards to it.

## Quality report

Run `./test/run.sh` (about 2 minutes). It builds the game, then runs:
- `test/harness/static.mjs`: generator checks on 500 maps (beatable, size gaps, overlaps, reachability, scenes, empty patches, variety)
- `test/harness/play.py`: the bot plays 67 levels (wins, first swallow, dead time, plateaus, level length, rival stats)
- `test/harness/tech.py`: frame budget, memory, console errors, inputs, screen sizes, saves, label overlap, stuck/creative scripts
- `test/harness/look.py`: object gallery screenshots and a theme grid
- `test/harness/report.py`: combines everything into `test/out/report.html`

`dist/gallery.html` shows every model alone, for spotting unclear shapes.
