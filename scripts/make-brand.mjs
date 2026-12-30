// Favicon set and Open Graph images.
//
//   node scripts/make-brand.mjs
//
// Favicon: an "AA" monogram drawn as two condensed A's sharing one leg, crossbars in orange.
// OG images (1200x630, EN + AR): rendered from an HTML layout with headless Chrome or Edge,
// using the site's own fonts and the hero photo, then saved as JPEG in public/.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const SITE = join(here, '..');
const PUBLIC = join(SITE, 'public');
const NM = join(SITE, 'node_modules');

const GROUND = '#121212';
const TEXT = '#ffffff';
const ORANGE = '#f08a3c';
const INK = '#151515';

// ---------- Favicon ----------

const monogram = (pad = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${64 + pad * 2} ${64 + pad * 2}">
  <rect x="${-pad}" y="${-pad}" width="${64 + pad * 2}" height="${64 + pad * 2}" fill="${GROUND}"/>
  <defs><clipPath id="b"><rect x="0" y="6" width="64" height="47"/></clipPath></defs>
  <g clip-path="url(#b)">
    <path d="M10 40.5 H29 M35 40.5 H54" stroke="${ORANGE}" stroke-width="4.5"/>
    <path d="M6.5 60 L19.5 11 L32 58 L44.5 11 L57.5 60" fill="none" stroke="${TEXT}" stroke-width="6.5" stroke-linejoin="miter" stroke-miterlimit="10"/>
  </g>
</svg>
`;

writeFileSync(join(PUBLIC, 'favicon.svg'), monogram());

const png = (size, pad) => sharp(Buffer.from(monogram(pad)), { density: 384 }).resize(size, size).png().toBuffer();

// ICO with embedded PNGs (valid in every current browser).
async function ico(sizes) {
  const images = await Promise.all(sizes.map((s) => png(s, 0)));
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach((img, i) => {
    const e = 6 + i * 16;
    header.writeUInt8(sizes[i] >= 256 ? 0 : sizes[i], e);
    header.writeUInt8(sizes[i] >= 256 ? 0 : sizes[i], e + 1);
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(img.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += img.length;
  });
  return Buffer.concat([header, ...images]);
}

writeFileSync(join(PUBLIC, 'favicon.ico'), await ico([16, 32, 48]));
writeFileSync(join(PUBLIC, 'apple-touch-icon.png'), await png(180, 8));
writeFileSync(join(PUBLIC, 'icon-512.png'), await png(512, 8));
console.log('favicon.svg, favicon.ico, apple-touch-icon.png, icon-512.png');

// ---------- OG images ----------

const browser = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find((p) => existsSync(p));
if (!browser) {
  console.log('No Chrome/Edge found; OG images not regenerated.');
  process.exit(0);
}

const font = (pkg, file) => pathToFileURL(join(NM, pkg, 'files', file)).href;
const photo = pathToFileURL(join(SITE, 'src', 'assets', 'media', 'speaker', 'speaker-01.jpg')).href;
const en = JSON.parse(readFileSync(join(SITE, 'content', 'en.json'), 'utf8'));
const ar = JSON.parse(readFileSync(join(SITE, 'content', 'ar.json'), 'utf8'));

// The home page's hero in one frame: light field, name, sticker, and the speaker photo.
const og = (t) => `<!doctype html><html lang="${t.lang}" dir="${t.dir}"><head><meta charset="utf-8"><style>
@font-face { font-family: Caslon; src: url(${font('@fontsource-variable/libre-caslon-condensed', 'libre-caslon-condensed-latin-wght-normal.woff2')}); font-weight: 400 700; }
@font-face { font-family: Text; src: url(${font('@fontsource-variable/merriweather-sans', 'merriweather-sans-latin-wght-normal.woff2')}); font-weight: 300 800; }
@font-face { font-family: Messiri; src: url(${font('@fontsource-variable/el-messiri', 'el-messiri-arabic-wght-normal.woff2')}); font-weight: 400 700; }
@font-face { font-family: Plex; src: url(${font('@fontsource/ibm-plex-sans-arabic', 'ibm-plex-sans-arabic-arabic-500-normal.woff2')}); font-weight: 500; }
html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; color: ${INK}; }
body { background: linear-gradient(56deg, #ffe0c4 6%, #fff3df 24%, #ffecee 36%, #f3e1fd 43%, #d3e0ff 50%, #c2dafe 57%, #fbe4f6 65%, #c4dcff 73%, #eef8ff 86%, #fff); }
.photo { position: absolute; inset-block: 48px; inset-inline-end: 48px; width: 430px; border-radius: 36px; background: url(${photo}) 46% 20% / 150%; box-shadow: 0 24px 60px -20px rgb(60 40 90 / .45); }
.copy { position: absolute; inset-inline-start: 72px; inset-block: 0; width: 620px; display: flex; flex-direction: column; justify-content: center; align-items: flex-start; }
h1 { margin: 0; font: 500 ${t.lang === 'ar' ? '104px/1.35' : '124px/1.05'} Caslon, Messiri; }
p { margin: 26px 0 0; padding: ${t.lang === 'ar' ? '4px 20px 12px' : '4px 20px 8px'}; border: 4px solid ${INK}; border-radius: 14px; background: #f58d3d; box-shadow: 0 7px 0 ${INK}; font: 500 ${t.lang === 'ar' ? '38px/1.5' : '50px/1.25'} Caslon, Messiri; transform: rotate(-2deg); white-space: nowrap; }
.tags { margin-top: 38px; color: #38363a; font: 500 27px/1.5 Text, Plex; }
</style></head><body>
<div class="photo"></div>
<div class="copy"><h1>${t.hero.name}</h1><p>${t.hero.role}</p><div class="tags">${t.hero.tags.join(' · ')}</div></div>
</body></html>`;

const tmp = join(tmpdir(), `og-${Date.now()}`);
mkdirSync(tmp, { recursive: true });
for (const [t, name] of [[en, 'og.jpg'], [ar, 'og-ar.jpg']]) {
  const html = join(tmp, `${t.lang}.html`);
  const shot = join(tmp, `${t.lang}.png`);
  writeFileSync(html, og(t));
  execFileSync(browser, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
    '--force-device-scale-factor=1', '--window-size=1200,630', '--virtual-time-budget=4000',
    `--screenshot=${shot}`, pathToFileURL(html).href,
  ], { stdio: 'ignore' });
  await sharp(shot).resize(1200, 630).jpeg({ quality: 86, mozjpeg: true }).toFile(join(PUBLIC, name));
  console.log(name);
}
rmSync(tmp, { recursive: true, force: true });
