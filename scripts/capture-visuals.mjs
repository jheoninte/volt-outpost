import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const root = fileURLToPath(new URL('..', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.join(root, '.qa', 'browsers');
if (process.argv.includes('--install')) {
  const result = spawnSync(process.execPath, [path.join(root, 'node_modules/playwright/cli.js'), 'install', 'chromium'], { stdio: 'inherit', env: process.env });
  process.exit(result.status ?? 1);
}
const { chromium } = await import('playwright');
const base = new URL(process.env.QA_URL || 'http://127.0.0.1:5173/');
if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) || !['http:', 'https:'].includes(base.protocol)) throw new Error('QA_URL must target a loopback development server');
const out = path.join(root, '.visual-qa', process.env.QA_RUN || 'current');
if (!out.startsWith(path.join(root, '.visual-qa') + path.sep)) throw new Error('QA_RUN must remain inside .visual-qa');
await fs.mkdir(out, { recursive: true });
const shots = [
  ['01-title-desktop', 'entry', 1280, 720],
  ['02-combat-desktop', 'combat', 1280, 720],
  ['03-evolution-desktop', 'evolution', 1280, 720],
  ['04-cards-desktop', 'cards', 1280, 720],
  ['05-combat-mobile', 'combat', 390, 844],
  ['06-cards-mobile', 'cards', 390, 844],
  ['07-cards-landscape', 'cards', 844, 390],
  ['08-combat-landscape', 'combat', 844, 390],
  ['09-entry-mobile', 'entry', 390, 844],
  ['10-micro-desktop', 'micro', 1280, 720],
  ['11-micro-mobile', 'micro', 390, 844],
  ['12-edges-mobile', 'edges', 390, 844],
  ['13-edges-landscape', 'edges', 844, 390],
  ['14-boss-warning-desktop', 'warning', 1280, 720],
  ['15-boss-drop-desktop', 'drop', 1280, 720],
  ['16-boss-landing-desktop', 'landing', 1280, 720],
  ['17-boss-warning-mobile', 'warning', 390, 844],
  ['18-boss-drop-mobile', 'drop', 390, 844],
  ['19-boss-landing-mobile', 'landing', 390, 844],
  ['20-evolution-mobile', 'evolution', 390, 844],
];
for (const scene of ['strategy','emp-start','emp-mid','emp-hit','split','push']) {
  shots.push([`${scene}-desktop`,scene,1280,720],[`${scene}-mobile`,scene,390,844]);
}
shots.push(['strategy-landscape','strategy',844,390]);
const requestedScene=process.argv.find(arg=>arg.startsWith('--scene='))?.slice(8);
const browser = await chromium.launch({ headless: true });
const errors = [], reports = [];
let stressSample;
try {
  for (const [name, scene, width, height] of process.argv.includes('--stress-only') ? [] : requestedScene?shots.filter(shot=>shot[1]===requestedScene):process.argv.includes('--smoke')?shots.slice(0,9):process.argv.includes('--strategy-only')?shots.filter(shot=>['strategy','emp-start','emp-mid','emp-hit','split','push'].includes(shot[1])):shots) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: width < 900, hasTouch: width < 900, reducedMotion: scene==='drop'?'no-preference':'reduce' });
    try {
      await context.addInitScript(() => localStorage.setItem('volt-language','ko'));
      const page = await context.newPage();
      page.on('pageerror', err => errors.push(`${name}: ${err.message}`));
      page.on('console', msg => { if (msg.type() === 'error') errors.push(`${name}: ${msg.text()}`); });
      page.on('requestfailed', req => errors.push(`${name}: ${req.url()} ${req.failure()?.errorText}`));
      page.on('response', response => { if (response.status() >= 400) errors.push(`${name}: HTTP ${response.status()} ${response.url()}`); });
      await page.route('**/*', route => {
        const requestUrl = new URL(route.request().url());
        if (requestUrl.origin !== base.origin && !['data:', 'blob:'].includes(requestUrl.protocol)) {
          errors.push(`${name}: unexpected external request ${requestUrl.origin}`); return route.abort();
        }
        return route.continue();
      });
      const url = new URL(base); url.search = new URLSearchParams({ qaScene: scene }).toString();
      await page.goto(url.href, { waitUntil: 'load' });
      await page.waitForFunction(expected => document.querySelector('#game')?.dataset.qaReady === expected, scene);
      await page.evaluate(() => document.fonts.ready);
      await page.locator('img').evaluateAll(images => Promise.all(images.map(img => img.decode())));
      const report = await page.evaluate(() => {
        const canvas = document.querySelector('canvas'), box = canvas.getBoundingClientRect();
        const items = [...document.querySelectorAll('button')].filter(el => el.checkVisibility());
        return {
          canvas: { width: canvas.width, height: canvas.height, cssWidth: box.width, cssHeight: box.height },
          buttons: items.map(el => { const r = el.getBoundingClientRect(); return { text: el.getAttribute('aria-label') || el.textContent, x: r.x, y: r.y, w: r.width, h: r.height }; }),
          overflow: document.documentElement.scrollWidth > innerWidth,
          backgroundPaints: canvas.dataset.backgroundPaints,
        };
      });
      const first = await page.screenshot({ path: path.join(out, `${name}.png`), animations: 'disabled' });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const second = await page.screenshot({ animations: 'disabled' });
      const stable = first.equals(second);
      if (!stable) errors.push(`${name}: scene changed between captures`);
      reports.push({ name, scene, viewport: { width, height }, stable, sha256: createHash('sha256').update(first).digest('hex'), ...report });
      for (const button of report.buttons) {
        if (button.w < 44 || button.h < 44) errors.push(`${name}: touch target below 44px: ${button.text}`);
        if (button.x < 0 || button.y < 0 || button.x + button.w > width + 1 || button.y + button.h > height + 1) errors.push(`${name}: clipped button: ${button.text}`);
      }
      if (report.overflow) errors.push(`${name}: horizontal page overflow`);
      console.log(`Captured ${name}`);
    } finally { await context.close(); }
  }
  if (process.argv.includes('--stress') || process.argv.includes('--stress-only')) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
    try {
      await context.addInitScript(() => localStorage.setItem('volt-language','ko'));
      const page = await context.newPage();
      page.on('pageerror', err => errors.push(`stress: ${err.message}`));
      const url = new URL(base); url.search = '?qa=juice';
      await page.goto(url.href, { waitUntil: 'load' });
      await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.enemies) >= 100, undefined, { timeout: 20000 });
      stressSample = await page.locator('canvas').evaluate(el => ({ ...el.dataset }));
      console.log('Headless stress sample (not a real device certification):', stressSample);
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
await fs.writeFile(path.join(out, 'report.json'), JSON.stringify({ reports, errors, stressSample }, null, 2));
console.log(`Screenshots: ${out}`);
if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
