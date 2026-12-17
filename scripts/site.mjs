// docs/ -> a folder for any web server: node scripts/site.mjs <folder>
// Scripts, styles and icons get a version in their address. The server may let browsers keep them for a month,
// and nobody is ever left with an old script, or without a new icon, on a new page. The folder must be empty or new.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2];
if (!out) { console.error('node scripts/site.mjs <folder>'); process.exit(1); }
if (fs.existsSync(out) && fs.readdirSync(out).length) { console.error(`${out} is not empty`); process.exit(1); }

const all = fs.readdirSync('docs', { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => fs.statSync('docs/' + f).isFile() && !path.basename(f).startsWith('.')).sort();
const hash = crypto.createHash('sha256');
for (const f of all) if (/\.(js|css|svg)$/.test(f)) hash.update(f).update(fs.readFileSync('docs/' + f));
const v = '?v=' + hash.digest('hex').slice(0, 8);

let n = 0;
const stamp = (text, what) => text.replace(what, (_, a, file, b) => { n++; return a + file + v + b; });
for (const f of all) {
  fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true });
  if (f.endsWith('.html')) fs.writeFileSync(path.join(out, f), stamp(stamp(fs.readFileSync('docs/' + f, 'utf8'), /(<(?:script|link)\b[^>]*?\b(?:src|href)=")([^":?]+\.(?:js|css))(")/g), /(<use\b[^>]*?\bhref=")([^"?#]+\.svg)(#)/g));
  else if (f.endsWith('.js')) fs.writeFileSync(path.join(out, f), stamp(fs.readFileSync('docs/' + f, 'utf8'), /((?:^import [^\n]* from |\bimport\()')(\.{1,2}\/[^'?]+\.js)(')/gm));
  else fs.copyFileSync('docs/' + f, path.join(out, f));
}
console.log(`${all.length} files in ${out}, ${n} addresses with ${v}`);
