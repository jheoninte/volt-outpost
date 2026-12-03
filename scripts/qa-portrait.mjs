import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.join(root, '.qa/browsers');
const { chromium } = await import('playwright');
const out = path.join(root, '.visual-qa/portrait');
await fs.mkdir(out, { recursive: true });
const server = await createServer({ root, mode: 'ios', server: { host: '127.0.0.1', port: 0 } });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch();
const errors = [], results = [];
try {
  for (const [name, width, height, top, bottom] of [
    ['small', 375, 667, 20, 0], ['notch', 390, 844, 59, 34],
    ['narrow', 320, 568, 20, 0], ['ipad', 768, 1024, 24, 20],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(base).origin && !['data:', 'blob:'].includes(url.protocol)) {
        errors.push(`External request: ${url.href}`); return route.abort();
      }
      return route.continue();
    });
    async function load(scene) {
      await page.goto(`${base}?qaScene=${scene}`);
      await page.waitForFunction(s => document.querySelector('#game').dataset.qaReady === s, scene);
      await page.evaluate(({ top, bottom }) => {
        // Layout emulation only; this is not a WKWebView safe-area measurement.
        document.body.style.setProperty('--device-top', `${top}px`);
        document.body.style.setProperty('--device-bottom', `${bottom}px`);
      }, { top, bottom });
      await page.locator('img').evaluateAll(images => Promise.all(images.map(i => i.decode())));
    }
    const rect = selector => page.locator(selector).boundingBox();
    const overlap = (a, b) => a.x < b.x+b.width && b.x < a.x+a.width && a.y < b.y+b.height && b.y < a.y+a.height;
    await load('entry');
    const header = await rect('.topbar'), footer = await rect('footer');
    assert(header.y >= top + 12, `${name}: header safe area`);
    assert(footer.y + footer.height <= height - bottom - 12, `${name}: footer safe area`);
    assert(!overlap(await rect('.mission'), await rect('.telemetry')), `${name}: wallet/core overlap`);
    assert(!overlap(await rect('#build-context'), footer), `${name}: build/footer overlap`);
    for (const selector of ['#pause', '#mute']) {
      const r = await rect(selector); assert(r.width >= 48 && r.height >= 48);
    }
    assert(!overlap(await rect('.brand'), await rect('#mute')), `${name}: brand/control overlap`);
    await page.screenshot({ path: path.join(out, `${name}-entry.png`) });
    await page.locator('#pause').tap();
    assert.equal(await page.locator('#pause').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#pause svg').count(), 1);
    await page.screenshot({ path: path.join(out, `${name}-pause.png`) });
    await page.locator('#resume').tap();
    assert.equal(await page.locator('#pause').getAttribute('aria-pressed'), 'false');
    await load('cards');
    const backgrounds = await page.locator('.perk-card').evaluateAll(cards => cards.map(c => getComputedStyle(c).backgroundColor));
    assert.equal(new Set(backgrounds).size, 3, 'rarity backgrounds must differ');
    await page.screenshot({ path: path.join(out, `${name}-cards.png`) });
    const draft = page.locator('#draft');
    for (const card of await page.locator('.perk-card').all()) {
      await card.scrollIntoViewIfNeeded();
      const r = await card.boundingBox();
      assert(r.x >= 0 && r.x+r.width <= width, `${name}: horizontal card clipping`);
      assert(r.y >= top + 88 && r.y+r.height <= height-bottom, `${name}: card unreachable below header / inside safe area`);
      assert.equal(await card.evaluate(c => c.scrollWidth > c.clientWidth || c.scrollHeight > c.clientHeight), false, `${name}: card content clipped`);
    }
    await draft.evaluate(d => { d.scrollTop = d.scrollHeight; });
    if (await draft.evaluate(d => d.scrollHeight > d.clientHeight)) await page.screenshot({ path: path.join(out, `${name}-cards-bottom.png`) });
    await page.locator('.perk-card').last().tap();
    await page.waitForFunction(() => document.querySelector('#draft').hidden);
    results.push({ name, width, height, emulatedInsets: { top, bottom }, distinctRarities: backgrounds, cardSelection: true });
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log('Portrait safe-area layouts, rarity cards, SVG pause/resume and selection passed.');
} finally {
  await browser.close(); await server.close();
  await fs.writeFile(path.join(out, 'report.json'), JSON.stringify({ scope: 'Chromium with synthetic inset tokens; native rotation lock and physical cutouts require iOS hardware.', results, errors }, null, 2));
}
