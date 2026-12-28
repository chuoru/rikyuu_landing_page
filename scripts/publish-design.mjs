// Turns raw artifact files in <designDir> into site files in <siteDir>.
// Usage: node scripts/publish-design.mjs <designDir> <siteDir>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const LIVE = 'https://rikyurobotics.com/';
const PAGES = {
  'Rikyu Robotics': 'index',
  'Rikyu Catalog': 'rikyu-catalog',
  'Rikyu Lab': 'rikyu-lab',
  'Blog Article': 'blog-article',
  'Blog': 'blog',
  'Product Detail': 'product-detail',
  'SmartROBOX Cafe': 'smartrobox-cafe',
  'SmartROBOX Matcha': 'smartrobox-matcha',
  'SmartROBOX Tomato': 'smartrobox-tomato',
  'SmartROBOX Wine': 'smartrobox-wine',
};
const COPYABLE = /^(support\.js|image-slot\.js|doc-page\.js|\.image-slots\.state\.json|(_ds|assets|uploads|public)\/.+)$/;
const MEDIA_REF = /(?<=["'(])(?:\.\/)?(?:uploads|assets|public)\/[^"'()<>\n]+?\.(?:png|jpe?g|webp|svg|gif|mp4|webm|pdf)(?=["')])/gi;

const [designDir, siteDir] = process.argv.slice(2);
if (!designDir || !siteDir) throw new Error('usage: publish-design.mjs <designDir> <siteDir>');

const errors = [];
const output = new Map();
const renames = Object.entries(PAGES)
  .flatMap(([design, site]) => [`${design}.dc.html`, encodeURI(`${design}.dc.html`)].map((from) => [from, `${site}.html`]))
  .sort((a, b) => b[0].length - a[0].length);

function listFiles(dir, prefix = '') {
  return fs.readdirSync(path.join(dir, prefix), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(dir, `${prefix}${entry.name}/`) : [`${prefix}${entry.name}`]);
}

for (const file of listFiles(designDir)) {
  const source = path.join(designDir, file);
  const page = file.endsWith('.dc.html') ? file.slice(0, -'.dc.html'.length) : null;
  if (page !== null) {
    if (!PAGES[page]) { console.log(`skipped (not a site page): ${file}`); continue; }
    let html = fs.readFileSync(source, 'utf8');
    for (const [from, to] of renames) html = html.replaceAll(from, to);
    output.set(`${PAGES[page]}.html`, html);
  } else if (file.endsWith('.mp4')) {
    errors.push(`${file}: videos are not tracked in git, copy it to the server with scp`);
  } else if (COPYABLE.test(file)) {
    output.set(file, fs.readFileSync(source));
  } else {
    errors.push(`${file}: not a file the site uses`);
  }
}

const siteFiles = new Set([
  ...listFiles(siteDir).filter((f) => !f.startsWith('.git/')),
  ...output.keys(),
]);
const onDisk = new Map([...siteFiles].map((f) => [f.normalize('NFC'), f]));
const encodePath = (p) => p.split('/').map(encodeURIComponent).join('/');

// Uploaded names are often NFD while the markup is NFC, so match on either and emit the real bytes.
async function resolveMedia(ref) {
  let decoded;
  try { decoded = decodeURIComponent(ref.replace(/^\.\//, '')); } catch { decoded = ref; }
  const local = onDisk.get(decoded.normalize('NFC'));
  if (local) return local === decoded ? ref : encodePath(local);
  if (!decoded.endsWith('.mp4')) return null;
  for (const form of ['NFD', 'NFC']) {
    const candidate = encodePath(decoded.normalize(form));
    const response = await fetch(LIVE + candidate, { method: 'HEAD' });
    if (response.ok) return candidate;
  }
  return null;
}

const SLOTS = '.image-slots.state.json';
let slots = {};
try {
  slots = JSON.parse(output.get(SLOTS) ?? fs.readFileSync(path.join(siteDir, SLOTS), 'utf8'));
} catch {
  errors.push(`${SLOTS}: missing or invalid JSON, probably truncated`);
}

const pages = new Set([...siteFiles].filter((f) => f.endsWith('.html') && !f.includes('/')));
for (const name of pages) {
  let html = String(output.get(name) ?? fs.readFileSync(path.join(siteDir, name), 'utf8'));
  for (const ref of new Set(html.match(MEDIA_REF) ?? [])) {
    const resolved = await resolveMedia(ref);
    if (resolved === null) errors.push(`${name}: missing file ${ref}`);
    else if (resolved !== ref && output.has(name)) html = html.replaceAll(ref, resolved);
  }
  for (const [, link] of html.matchAll(/["']([^"'#?:/]+\.html)(?=["'#?])/g)) {
    if (!pages.has(decodeURIComponent(link))) errors.push(`${name}: broken link to ${link}`);
  }
  for (const [tag] of html.matchAll(/<image-slot\b[^>]*>/g)) {
    const id = tag.match(/\sid="([^"{]+)"/)?.[1];
    if (id && !/\ssrc="/.test(tag) && !slots[id]) errors.push(`${name}: image slot "${id}" has no picture`);
  }
  if (output.has(name)) output.set(name, html);
}

for (const [file, content] of output) {
  if (file.endsWith('.json')) {
    try { JSON.parse(content); } catch { errors.push(`${file}: invalid JSON, probably truncated`); }
  }
  if (file.endsWith('.js')) {
    try { execFileSync(process.execPath, ['--check', path.join(designDir, file)], { stdio: 'pipe' }); }
    catch { errors.push(`${file}: JavaScript syntax error`); }
  }
}

if (errors.length) {
  console.error(`Nothing written. ${new Set(errors).size} problem(s):\n${[...new Set(errors)].join('\n')}`);
  process.exit(1);
}

for (const [file, content] of output) {
  const target = path.join(siteDir, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}
console.log(`wrote ${output.size} file(s)`);
