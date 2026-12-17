// src/ -> dist/: one file for <script>, one for import. The demo in docs/ gets its own copy.
import { build } from 'esbuild';
import fs from 'node:fs';
import zlib from 'node:zlib';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const banner = { js: `/*! liquid-glass ${pkg.version} | MIT | github.com/millkivey/liquid-glass | The loupe is after AndroidLiquidGlass, Copyright 2025 Kyant, Apache-2.0 */` };
const common = { bundle: true, target: ['chrome90', 'firefox103', 'safari15.4'], banner, legalComments: 'none' };

await build({ ...common, entryPoints: ['src/browser.js'], outfile: 'dist/liquid-glass.min.js', format: 'iife', globalName: 'LiquidGlass', minify: true });
await build({ ...common, entryPoints: ['src/index.js'], outfile: 'dist/liquid-glass.mjs', format: 'esm' });
fs.copyFileSync('src/types.d.ts', 'dist/liquid-glass.d.ts');
fs.mkdirSync('docs/lib', { recursive: true });
fs.copyFileSync('dist/liquid-glass.min.js', 'docs/lib/liquid-glass.min.js');
fs.copyFileSync('src/optics.js', 'docs/lib/optics.js');          // the drawings on the site use the same maths

for (const f of fs.readdirSync('dist')) {
  const b = fs.readFileSync('dist/' + f);
  console.log(f.padEnd(24), (b.length / 1024).toFixed(1).padStart(6), 'KB', (zlib.gzipSync(b, { level: 9 }).length / 1024).toFixed(1).padStart(6), 'KB gzip');
}
