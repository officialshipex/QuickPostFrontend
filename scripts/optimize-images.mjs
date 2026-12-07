#!/usr/bin/env node
// Converts heavy PNG / JPG images of the site to WebP and updates every reference in the code.
//
//   npm run optimize:images              convert every image over 300 KB, update the code, delete the originals
//   npm run optimize:images -- --dry     only list what would change
//   npm run optimize:images -- --min-kb=150
//
// What it looks at: public/ (served as /<path>) and src/assets/ (imported by components).
// Never touched:
//   public/email/   images used inside emails; many email apps (Outlook…) cannot show WebP
//   unused images   nothing in src/ or index.html refers to them, so there is nothing to update; they are listed
// Output: same folder, same name with spaces turned into "-", .webp. At most 2200 px on the long side (logos 800 px),
// quality 80, transparency kept. An image is only replaced when the WebP is actually smaller.
// References are matched exactly: "/brands/image 4.png" (or %20) for public/, and imports that resolve to the file
// for src/assets/ — two images with the same name in different folders never get mixed up.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const MIN_KB = Number((args.find(a => a.startsWith('--min-kb=')) || '').split('=')[1]) || 300;
const MAX_SIDE = 2200;
const MAX_SIDE_LOGO = 800;

const IMAGE_RE = /\.(png|jpe?g)$/i;
const CODE_RE = /\.(tsx?|jsx?|css|html)$/i;
const SKIP_DIRS = [path.join('public', 'email')];

const walk = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? walk(p) : [p];
});
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const skipped = (p) => SKIP_DIRS.some((d) => rel(p).startsWith(d.split(path.sep).join('/') + '/'));

const codeFiles = [...walk(path.join(ROOT, 'src')).filter((f) => CODE_RE.test(f)), path.join(ROOT, 'index.html')].filter((f) => fs.existsSync(f));
const code = new Map(codeFiles.map((f) => [f, fs.readFileSync(f, 'utf8')]));

// every place in the code that points at `file`: [codeFile, exact text to replace]
function referencesOf(file) {
  const out = [];
  const r = rel(file);
  if (r.startsWith('public/')) {
    const url = r.slice('public'.length); // "/brands/image 4.png"
    const variants = [url, url.replace(/ /g, '%20')];
    for (const [f, text] of code) for (const v of new Set(variants)) if (text.includes(v)) out.push([f, v]);
  } else {
    const base = path.basename(file);
    const spec = /(['"`])([^'"`\n]*?)\1/g;
    for (const [f, text] of code) {
      for (const m of text.matchAll(spec)) {
        const s = m[2];
        if (!s.endsWith(base) || !s.startsWith('.')) continue;
        if (path.resolve(path.dirname(f), s) === path.resolve(file)) out.push([f, s]);
      }
    }
  }
  return out;
}

const targets = [...walk(path.join(ROOT, 'public')), ...walk(path.join(ROOT, 'src', 'assets'))]
  .filter((f) => IMAGE_RE.test(f) && !skipped(f) && fs.statSync(f).size > MIN_KB * 1024)
  .sort((a, b) => fs.statSync(b).size - fs.statSync(a).size);

let before = 0, after = 0, done = 0;
const unused = [];
for (const file of targets) {
  const refs = referencesOf(file);
  if (!refs.length) { unused.push(file); continue; }
  const isLogo = /logo/i.test(path.basename(file));
  const outName = path.basename(file).replace(/\s+/g, '-').replace(IMAGE_RE, '.webp');
  const outFile = path.join(path.dirname(file), outName);
  const meta = await sharp(file).metadata();
  const side = isLogo ? MAX_SIDE_LOGO : MAX_SIDE;
  const webp = await sharp(file)
    .resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80, alphaQuality: 90, effort: 6 })
    .toBuffer();
  const oldSize = fs.statSync(file).size;
  if (webp.length >= oldSize) { console.log(`skip (WebP not smaller)  ${rel(file)}`); continue; }
  const out = await sharp(webp).metadata();
  console.log(`${(oldSize / 1024).toFixed(0).padStart(5)} KB -> ${(webp.length / 1024).toFixed(0).padStart(4)} KB  ${meta.width}x${meta.height}${out.width !== meta.width ? ` -> ${out.width}x${out.height}` : ''}  ${rel(file)} -> ${outName}  (${refs.length} reference${refs.length > 1 ? 's' : ''})`);
  before += oldSize; after += webp.length; done++;
  if (DRY) continue;

  fs.writeFileSync(outFile, webp);
  // the new path in the same spelling as the old one ("/brands/image%204.png" -> "/brands/image-4.webp")
  for (const [f, old] of refs) {
    const repl = old.slice(0, old.length - path.basename(old).length) + outName;
    const next = code.get(f).split(old).join(repl);
    code.set(f, next);
    fs.writeFileSync(f, next);
  }
  // remove the original (git rm when it is tracked, so the deletion shows up in the commit)
  try { execFileSync('git', ['rm', '-q', '--', rel(file)], { cwd: ROOT, stdio: 'ignore' }); } catch { fs.rmSync(file, { force: true }); }
}

console.log(`\n${DRY ? '[dry run] ' : ''}${done} image(s): ${(before / 1048576).toFixed(1)} MB -> ${(after / 1048576).toFixed(1)} MB`);
if (unused.length) {
  console.log(`\nNot referenced anywhere in src/ or index.html (left as they are — delete them if they are really unused):`);
  unused.forEach((f) => console.log(`  ${rel(f)}  ${(fs.statSync(f).size / 1024).toFixed(0)} KB`));
}
