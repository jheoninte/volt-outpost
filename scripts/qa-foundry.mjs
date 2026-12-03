import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.join(root, '.qa/browsers');
const { chromium } = await import('playwright');
const out = path.join(root, '.visual-qa/ios-foundry');
await fs.mkdir(out, { recursive: true });
const server = await createServer({ root, mode: 'ios', server: { host: '127.0.0.1', port: 0 } });
await server.listen();
const base = server.resolvedUrls.local[0];
let browser;
const errors = [], results = [];
try {
  // Existing gate: deterministic frames, 44px targets, clipping, runtime/network errors.
  await new Promise((resolve, reject) => {
    const task = spawn(process.execPath, ['scripts/capture-visuals.mjs', '--smoke'], {
      cwd: root, stdio: 'inherit', env: { ...process.env, QA_URL: base, QA_RUN: 'ios-foundry' },
    });
    task.on('error', reject); task.on('exit', code => code === 0 ? resolve() : reject(new Error(`Visual gate: ${code}`)));
  });
  browser = await chromium.launch();
  for (const [name, width, height, scene, reducedMotion] of [
    ['small-phone', 375, 667, 'entry', 'reduce'],
    ['narrow-phone', 320, 568, 'combat', 'reduce'],
    ['ipad', 768, 1024, 'combat', 'reduce'],
    ['boss-impact', 390, 844, 'landing', 'no-preference'],
    ['laser-desktop', 1280, 720, 'evolution', 'no-preference'],
    ['laser-phone', 390, 844, 'evolution', 'no-preference'],
  ]) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion });
    try {
      const page = await context.newPage();
      page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
      await page.goto(`${base}?qaScene=${scene}`);
      await page.waitForFunction(scene => document.querySelector('#game').dataset.qaReady === scene, scene);
      await page.screenshot({ path: path.join(out, `${name}.png`), animations: 'disabled' });
      const panels = await page.evaluate(() => {
        const selectors = ['.topbar', '.mission', '.telemetry', '.wave-hud', '#build-context', 'footer'];
        return selectors.map(selector => {
          const e = document.querySelector(selector), r = e.getBoundingClientRect();
          return { selector, visible: e.checkVisibility(), x: r.x, y: r.y, w: r.width, h: r.height };
        });
      });
      for(const p of panels.filter(p => p.visible)) {
        assert(p.x >= 0 && p.y >= 0 && p.x + p.w <= width + 1 && p.y + p.h <= height + 1, `${name}: clipped ${p.selector}`);
      }
      const build = panels.find(p => p.selector === '#build-context'), footer = panels.find(p => p.selector === 'footer');
      const mission = panels.find(p => p.selector === '.mission'), core = panels.find(p => p.selector === '.telemetry');
      assert(mission.x + mission.w <= core.x || mission.y + mission.h <= core.y, `${name}: wallet overlaps core panel`);
      if(build.visible) assert(build.x + build.w <= footer.x || footer.x + footer.w <= build.x || build.y + build.h <= footer.y || footer.y + footer.h <= build.y, `${name}: build panel overlaps footer`);
      results.push({ name, width, height, scene, reducedMotion, panels });
    } finally { await context.close(); }
  }
  // A running scene, rather than a frozen screenshot, exercises input and pause clocks.
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  page.on('pageerror', e => errors.push(`runtime: ${e.message}`));
  await page.goto(base);
  await page.waitForFunction(() => document.querySelector('#time').textContent !== '00:00');
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(400); await page.keyboard.up('ArrowLeft');
  await page.mouse.move(160, 520); await page.mouse.down(); await page.mouse.move(210, 530); await page.waitForTimeout(350); await page.mouse.up();
  await page.locator('#pause').tap();
  const frozen = await page.locator('#time').textContent();
  await page.waitForTimeout(1200);
  assert.equal(await page.locator('#time').textContent(), frozen);
  await page.locator('#resume').tap();
  await page.waitForFunction(previous => document.querySelector('#time').textContent !== previous, frozen);
  await page.close();
  const atlasPage = await browser.newPage();
  await atlasPage.goto(`${base}?qaScene=entry`);
  const strip = await atlasPage.evaluate(async () => {
    const { FoundryDeck } = await import('/src/rendering/foundry.ts');
    const canvas = document.createElement('canvas'); canvas.width=1024;canvas.height=256;
    canvas.getContext('2d').drawImage(new FoundryDeck().blasts,0,0);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await fs.writeFile(path.join(out,'blast-strip.png'),Buffer.from(strip,'base64'));
  await atlasPage.close();
  assert.deepEqual(errors, []);
  console.log('Foundry visual / layout / runtime checks passed.');
} finally {
  await browser?.close(); await server.close();
  await fs.writeFile(path.join(out, 'foundry-report.json'), JSON.stringify({ scope: 'Chromium emulation; Apple hardware validation remains required.', results, errors }, null, 2));
}
