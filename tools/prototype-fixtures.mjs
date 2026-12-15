// Erzeugt tests/fixtures/prototype.json: Ergebnisse des unveränderten Prototyps
// (prototype/index.html) für die Testfälle der Übergabe, mit fester Seed und Zähluhr.
// Aufruf: npm run fixtures   (braucht Playwright + Chromium)
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright'); // lokal: npm i -D playwright
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// Quelle der Testfälle: tests/fixtures/cases.json (auch von tests/cases.ts genutzt).
const { CASES, SEEDS, TICK } = JSON.parse(readFileSync(join(root, "tests/fixtures/cases.json"), "utf8"));
const url = pathToFileURL(join(root, 'prototype/index.html')).href;

const browser = await chromium.launch();
const out = [];
for (const c of CASES) {
  for (const seed of SEEDS) {
    const ctx = await browser.newContext();
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.addInitScript(({ inv, seed, tick }) => {
      localStorage.setItem('gtx-inv', JSON.stringify(inv));
      Math.random = () => (seed + 0.5) / 1e6;
      let t = 0;
      performance.now = () => (t += tick);
    }, { inv: c.inv, seed, tick: TICK });
    const page = await ctx.newPage();
    await page.goto(url);
    await page.evaluate((s) => {
      for (const [k, v] of Object.entries(s)) document.getElementById(k).value = String(v);
      document.getElementById('len').dispatchEvent(new Event('change'));
    }, c.settings);
    await page.evaluate(() => document.getElementById('tcopy').click());
    const res = await page.evaluate(() => ({
      track: JSON.parse(document.getElementById('ttxt').value),
      verdict: document.getElementById('verdict').textContent,
      issues: [...document.querySelectorAll('#iss li:not(.okk)')].map((li) => li.textContent),
      balls: [...document.querySelectorAll('#balls li')].filter((li) => li.querySelector('b')).map((li) => li.className),
    }));
    out.push({ case: c.id, seed, ...res });
    console.log(c.id, seed, res.verdict);
    await ctx.close();
  }
}
await browser.close();
mkdirSync(join(root, 'tests/fixtures'), { recursive: true });
writeFileSync(join(root, 'tests/fixtures/prototype.json'), JSON.stringify(out, null, 1) + '\n');
