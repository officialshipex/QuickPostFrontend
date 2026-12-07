#!/usr/bin/env node
// Build guard: stops a heavy image from slipping into the site again. Runs automatically before `npm run build`
// (also on Vercel), and by hand with `npm run check:images`.
//
//   over 300 KB  warning, the build goes on
//   over 1 MB    the build FAILS, if the image is used in the code (src/ or index.html)
//
// Fix: `npm run optimize:images` converts it to WebP and updates the code (see scripts/optimize-images.mjs).
// public/email/ is not checked (emails need PNG/JPG and are not part of the site). No dependencies on purpose.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const WARN_KB = 300;
const FAIL_KB = 1024;
const IMAGE_RE = /\.(png|jpe?g|gif|webp|avif|bmp|tiff?)$/i;
const CODE_RE = /\.(tsx?|jsx?|css|html)$/i;

const walk = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? walk(p) : [p];
});
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');

const code = [...walk(path.join(ROOT, 'src')).filter((f) => CODE_RE.test(f)), path.join(ROOT, 'index.html')]
  .filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
const used = (file) => {
  const base = path.basename(file);
  return code.includes(base) || code.includes(base.replace(/ /g, '%20'));
};

const images = [...walk(path.join(ROOT, 'public')), ...walk(path.join(ROOT, 'src'))]
  .filter((f) => IMAGE_RE.test(f) && !rel(f).startsWith('public/email/'))
  .map((f) => ({ f, kb: fs.statSync(f).size / 1024 }))
  .filter((x) => x.kb > WARN_KB)
  .sort((a, b) => b.kb - a.kb);

const fail = [], warn = [];
for (const x of images) (x.kb > FAIL_KB && used(x.f) ? fail : warn).push(x);
const line = (x) => `  ${x.kb.toFixed(0).padStart(5)} KB  ${rel(x.f)}${used(x.f) ? '' : '  (not used in the code)'}`;

if (warn.length) console.warn(`[images] ${warn.length} image(s) over ${WARN_KB} KB — consider \`npm run optimize:images\`:\n${warn.map(line).join('\n')}`);
if (fail.length) {
  console.error(`\n[images] BUILD STOPPED: ${fail.length} image(s) used by the site are over ${FAIL_KB / 1024} MB. Visitors would download them on every visit.\n${fail.map(line).join('\n')}\n\nRun \`npm run optimize:images\` (converts to WebP and updates the code), then build again.`);
  process.exit(1);
}
if (!warn.length) console.log(`[images] all site images are under ${WARN_KB} KB`);
