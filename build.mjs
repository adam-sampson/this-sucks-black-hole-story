// Bundles the game into ONE self-contained file: dist/index.html
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
mkdirSync('dist', { recursive: true });
// game page + object gallery page
for (const [entry, page, out] of [['src/main.js', 'src/index.html', 'dist/index.html'], ['src/gallery.js', 'src/gallery.html', 'dist/gallery.html']]) {
  const res = await build({ entryPoints: [entry], bundle: true, minify: true, format: 'iife', target: ['es2020', 'safari15'], write: false, legalComments: 'none' });
  const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const html = readFileSync(page, 'utf8');
  const i = html.indexOf('/*BUNDLE*/');
  writeFileSync(out, html.slice(0, i) + js + html.slice(i + '/*BUNDLE*/'.length));
  console.log(out, (js.length / 1024).toFixed(0) + ' KB js');
}
