/**
 * Asset spec for `npm run build`.
 * Fails when public media does not match .cursor/rules/figma-assets.mdc.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const root = process.cwd();
const publicDir = path.join(root, 'public');
const srcDir = path.join(root, 'src');

/** Official marks that stay PNG until a real SVG exists. */
const PNG_ALLOW = new Set([
  '/brand/icon-family-link.png',
  '/brand/icon-joystie.png',
  '/brand/logo-joystie.png',
  '/onboarding/signup/invite/whatsapp.png',
  '/onboarding/signup/oauth/apple.png',
  '/onboarding/signup/oauth/google.png',
]);

const RASTER_EXT = new Set(['.png', '.jpg', '.jpeg']);
const FILE_EXT = /\.(?:png|jpe?g|webp|gif|svg|mp4|webm|ico)$/i;
const REF_RE = /['"`](\/[^'"`?#]+\.(?:png|jpe?g|webp|gif|svg|mp4|webm|ico))(?:\?[^'"`]*)?['"`]/g;

const alerts = [];

function relPublic(file) {
  return '/' + path.relative(publicDir, file).split(path.sep).join('/');
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function walkText(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkText(full, out);
    else if (/\.(?:ts|tsx|js|jsx|css)$/.test(entry.name)) out.push(full);
  }
  return out;
}

if (fs.existsSync(path.join(publicDir, 'temp'))) {
  alerts.push('public/temp/ exists. Deal and other media belong in the surface folder, not a second store.');
}

const files = walk(publicDir);
const byHash = new Map();

for (const file of files) {
  const urlPath = relPublic(file);
  const ext = path.extname(file).toLowerCase();
  if (RASTER_EXT.has(ext) && !PNG_ALLOW.has(urlPath)) {
    alerts.push(`photo or illustration is not WebP: ${urlPath}`);
  }
  const stem = file.slice(0, -ext.length);
  if (RASTER_EXT.has(ext) && fs.existsSync(stem + '.webp')) {
    alerts.push(`PNG/JPEG sits next to WebP: ${urlPath}`);
  }
  if (ext === '.ico') continue;
  const hash = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const list = byHash.get(hash) ?? [];
  list.push(urlPath);
  byHash.set(hash, list);
}

for (const list of byHash.values()) {
  if (list.length > 1) {
    alerts.push(`same bytes stored more than once: ${list.join(' and ')}`);
  }
}

for (const file of walkText(srcDir)) {
  const text = fs.readFileSync(file, 'utf8');
  const where = path.relative(root, file).split(path.sep).join('/');
  if (text.includes('figma.com/api/mcp/asset')) {
    alerts.push(`Figma MCP asset URL in ${where}`);
  }
  for (const match of text.matchAll(REF_RE)) {
    const urlPath = match[1];
    if (!FILE_EXT.test(urlPath)) continue;
    const disk = path.join(publicDir, urlPath.replace(/^\//, ''));
    if (!fs.existsSync(disk)) {
      alerts.push(`missing file for ${urlPath} referenced from ${where}`);
    }
  }
}

if (alerts.length > 0) {
  console.error('Asset spec failed. Fix these before the build can continue:');
  for (const alert of alerts) console.error(`- ${alert}`);
  process.exit(1);
}

console.log('Asset spec passed.');
