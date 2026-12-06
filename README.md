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
