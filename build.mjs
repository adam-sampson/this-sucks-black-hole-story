// Bundles the game into ONE self-contained file: dist/index.html
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
const res = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: ['es2020', 'safari15'], write: false, legalComments: 'none' });
let js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = readFileSync('src/index.html', 'utf8');
const i = html.indexOf('/*BUNDLE*/');
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html.slice(0, i) + js + html.slice(i + '/*BUNDLE*/'.length));
console.log('dist/index.html', (js.length / 1024).toFixed(0) + ' KB js');
