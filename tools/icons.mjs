// Rendert public/icons/icon.svg zu den PNG-Icons der PWA. Aufruf: node tools/icons.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const dir = join(dirname(fileURLToPath(import.meta.url)), '../public/icons');
const svg = readFileSync(join(dir, 'icon.svg'), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
// [Datei, Größe, maskable: Motiv auf 80 % verkleinert, Hintergrund vollflächig]
for (const [file, size, mask] of [['icon-192.png', 192], ['icon-512.png', 512], ['maskable-512.png', 512, true], ['apple-touch-icon.png', 180, true]]) {
  await page.setViewportSize({ width: size, height: size });
  const inner = mask ? svg.replace('rx="96"', 'rx="0"').replace('<polygon', '<g transform="translate(51.2 51.2) scale(.8)"><polygon').replace('</svg>', '</g></svg>') : svg;
  await page.setContent(`<html><body style="margin:0;background:transparent">${inner.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: join(dir, file), omitBackground: !mask, clip: { x: 0, y: 0, width: size, height: size } });
}
await browser.close();
