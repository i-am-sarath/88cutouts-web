/**
 * Caps sticker and letter PNGs at 900px and recompresses them.
 *
 * Runs from `prebuild`, and Cloudflare re-clones the repo for every build, so
 * this used to re-encode all ~1,000 PNGs (about a minute of build time) on
 * every deploy, although the committed files are already optimised and the
 * re-encode reproduces them byte for byte.
 *
 * scripts/optimized-images.json records the SHA-1 of each file as this script
 * last wrote it. A file whose hash still matches is skipped; a new or edited
 * file is optimised and its hash recorded. Commit the manifest after running a
 * build locally so Cloudflare can skip those files too. Deleting the manifest
 * just makes the next run optimise everything once, as before.
 */
import { globby } from 'globby';
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const MANIFEST = 'scripts/optimized-images.json';
const sha1 = (buf) => createHash('sha1').update(buf).digest('hex');

let manifest = {};
try {
  manifest = JSON.parse(await readFile(MANIFEST, 'utf8'));
} catch {
  /* first run, or manifest removed: optimise everything */
}

const files = (await globby(['public/stickers/**/*.png', 'public/ransom-letters/**/*.png'])).sort();
const next = {};
let optimized = 0;

for (const file of files) {
  const input = await readFile(file);
  const hash = sha1(input);
  if (manifest[file] === hash) {
    next[file] = hash;
    continue;
  }
  const quantized = await sharp(input)
    .resize({ width: 900, height: 900, fit: 'inside', withoutEnlargement: true })
    .png({ compressionLevel: 9, palette: true })
    .toBuffer();
  // Written back with sharp's default PNG settings, as this script always has,
  // so the committed files stay byte-identical to what it produces.
  await sharp(quantized).toFile(file);
  next[file] = sha1(await readFile(file));
  optimized++;
}

await writeFile(MANIFEST, JSON.stringify(next, null, 0).replace(/,"/g, ',\n"') + '\n');
console.log(`Optimized ${optimized} image(s), ${files.length - optimized} already up to date.`);
