import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.join(root, '.qa', 'browsers');
const { chromium } = await import('playwright');
const base = new URL(process.env.QA_URL || 'http://127.0.0.1:5173/');
if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) throw new Error('Loopback QA only');
const out = path.join(root, '.visual-qa', 'micro-motion');
await fs.mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: !process.argv.includes('--headed') });
const errors = [], results = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', error => errors.push(error.message));
  async function cards() {
    await page.goto(new URL('?qaScene=cards', base).href);
    await page.waitForFunction(() => document.querySelector('#game')?.dataset.qaReady === 'cards');
  }
  await cards();
  const delays = await page.locator('.perk-card').evaluateAll(cards => cards.map(card => getComputedStyle(card).animationDelay));
  assert.deepEqual(delays, ['0s', '0.07s', '0.14s']);
  // Deterministic CSS poses exercise the actual card animations, without changing game state.
  for (const time of [0, 140, 340]) {
    await page.locator('.perk-card').evaluateAll((cards, time) => {
      for (const card of cards) for (const animation of card.getAnimations()) { animation.pause(); animation.currentTime = time; }
    }, time);
    await page.screenshot({ path: path.join(out, `cards-${time}.png`) });
  }
  const pending = await page.evaluate(() => {
    for (const code of ['Digit1', 'Digit2', 'Digit3']) window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    return { count: document.querySelectorAll('.perk-card.selected').length,
      first: document.querySelector('.perk-card.selected') === document.querySelector('.perk-card'),
      open: !document.querySelector('#draft').hidden };
  });
  assert.deepEqual(pending, { count: 1, first: true, open: true });
  await page.waitForFunction(() => document.querySelector('#draft').hidden);
  assert.equal(await page.locator('#perk-list .perk-badge:visible').count(), 1);
  assert.match(await page.locator('#wave').textContent(), /06/);
  results.push('70ms stagger; repeated 1/2/3 chooses first card exactly once after exit');

  await cards();
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
  });
  await page.waitForTimeout(350);
  assert.equal(await page.locator('#draft').evaluate(el => !el.hidden), true);
  assert.equal(await page.locator('#perk-list .perk-badge:visible').count(), 0);
  assert.equal(await page.locator('body').evaluate(el => el.classList.contains('ui-paused')), true);
  await page.locator('#resume').click();
  await page.waitForFunction(() => document.querySelector('#draft').hidden);
  assert.equal(await page.locator('#perk-list .perk-badge:visible').count(), 1);
  results.push('Pause holds pending choice; resume commits once');

  await cards();
  await page.locator('.perk-card').nth(2).click();
  await page.waitForFunction(() => document.querySelector('#draft').hidden);
  assert.equal(await page.locator('#perk-list .perk-badge:visible').count(), 1);
  results.push('Pointer choice completes through the same guarded exit');

  await page.goto(new URL('?qaScene=micro&qaMotion', base).href);
  await page.waitForFunction(() => document.querySelector('#game')?.dataset.qaReady === 'micro');
  for (let frame = 0; frame < 6; frame++) {
    await page.screenshot({ path: path.join(out, `boss-motion-${frame}.png`) });
    await page.waitForTimeout(80);
  }
  results.push('Captured six advancing boss-combat frames through the real simulation');

  await page.goto(new URL('?qaScene=warning&qaMotion', base).href);
  await page.waitForFunction(() => document.querySelector('#game')?.dataset.qaReady === 'warning');
  for(let frame=0;frame<6;frame++){
    await page.screenshot({path:path.join(out,`landing-motion-${frame}.png`)});
    await page.waitForTimeout(80);
  }
  await page.goto(base.href);
  await page.waitForTimeout(140);
  await page.screenshot({path:path.join(out,'wave-plate-slam.png')});
  await page.waitForTimeout(1300);
  await page.screenshot({path:path.join(out,'wave-plate-exit.png')});
  results.push('Captured advancing warning/drop/landing and live wave plate entrance/exit');

  const samples = [];
  for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.goto(new URL('?qa=juice', base).href);
    await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.enemies) >= 100, undefined, { timeout: 30000 });
    samples.push({ viewport, ...(await page.locator('canvas').evaluate(el => ({ ...el.dataset }))) });
    await page.screenshot({ path: path.join(out, `stress-${viewport.width}.png`) });
  }
  assert.deepEqual(errors, []);
  const report = { results, errors, samples, note: 'Browser samples on this PC; portrait is emulation, not physical phone certification.' };
  await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally { await browser.close(); }
