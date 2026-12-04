import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.join(root, '.qa/browsers');
const { chromium } = await import('playwright');
const output = path.join(root, '.qa/ios');
await fs.mkdir(output, { recursive: true });
const server = await preview({ configFile: false, root, build: { outDir: 'dist-ios' }, preview: { host: '127.0.0.1', port: 0 } });
let browser;
const errors = [], results = [];
try {
  const address = server.httpServer.address();
  const base = `http://127.0.0.1:${address.port}`;
  browser = await chromium.launch();
  for (const [name, width, height] of [['iphone-portrait', 390, 844], ['iphone-small-portrait', 375, 667], ['iphone-se', 320, 568], ['ipad-portrait', 768, 1024]]) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    try {
      await context.addInitScript(() => localStorage.setItem('volt-language','en'));
      if (name === 'iphone-se') await context.addInitScript(() => {
        if (!localStorage.getItem('volt-campaign-v1')) localStorage.setItem('volt-campaign-v1', JSON.stringify({ version: 1, unlocked: 0, selected: 0, best: [0,0,0,0,0,0], checkpoint: null, nextScrapBoost: true }));
      });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(`${name}: ${error.message}`));
      page.on('response', response => { if (response.status() >= 400) errors.push(`${name}: ${response.status()} ${response.url()}`); });
      page.on('requestfailed', request => errors.push(`${name}: ${request.url()} ${request.failure()?.errorText}`));
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== base && !['data:', 'blob:'].includes(url.protocol)) {
          errors.push(`${name}: external request ${url.href}`); return route.abort();
        }
        return route.continue();
      });
      // Production query strings must not enable frozen scenes, cheats or mock ads.
      await page.goto(`${base}/?qa=juice&qaScene=cards`);
      await page.waitForFunction(() => document.body.dataset.screen === 'home');
      assert.equal(await page.evaluate(() => typeof window.__campaignQa), 'undefined');
      await page.screenshot({ path: path.join(output, `${name}-home.png`) });
      await page.locator('#home-start').tap();
      await page.waitForFunction(() => document.querySelector('#time').textContent !== '00:00');
      assert.equal(await page.locator('#draft').isVisible(), false);
      assert.equal(await page.locator('.boosters').isVisible(), false);
      assert.equal(await page.locator('#draft').isVisible(), false);
      assert.equal(await page.locator('.build-tag').isVisible(), false);
      assert.equal(await page.locator('#game').getAttribute('data-qa-ready'), null);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await page.screenshot({ path: path.join(output, `${name}-combat.png`) });
      if (name === 'iphone-se') {
        assert.match(await page.locator('#stage-progress').textContent(), /SCRAP ×2/);
        const boxes = await page.locator('#stage-progress,#core-health,#wallet,#bots').evaluateAll(es => es.map(e => e.getBoundingClientRect().toJSON()));
        for (let i=0;i<boxes.length;i++) for(let j=i+1;j<boxes.length;j++) { const a=boxes[i],b=boxes[j]; assert.equal(a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom,false,'Small iOS HUD text must not overlap'); }
      }

      // Real browser touch events (no shipping debug hooks) exercise pointer capture/cancel.
      const cdp = await context.newCDPSession(page);
      const touches = [{ x: Math.floor(width / 2), y: Math.floor(height * .7), id: 0 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touches });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...touches[0], x: touches[0].x + 55 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await cdp.detach();
      await page.waitForFunction(() => ['playing', 'loading'].includes(document.querySelector('#game').dataset.bgmState));
      await page.locator('#mute').tap();
      assert.equal(await page.locator('#mute').getAttribute('aria-pressed'), 'true');

      await page.locator('#pause').tap();
      await page.waitForFunction(() => !document.querySelector('#overlay').hidden);
      const frozenTime = await page.locator('#time').textContent();
      // Wait for multiple HUD ticks, verifying that simulation stays frozen.
      await page.waitForTimeout(1200);
      assert.equal(await page.locator('#time').textContent(), frozenTime);
      await page.screenshot({ path: path.join(output, `${name}-pause.png`) });
      await page.locator('#resume').tap();
      await page.waitForFunction(previous => document.querySelector('#time').textContent !== previous, frozenTime);

      await page.evaluate(() => window.dispatchEvent(new Event('blur')));
      await page.waitForFunction(() => !document.querySelector('#overlay').hidden);
      await page.locator('#resume').tap();
      assert.equal(await page.locator('#overlay').isVisible(), true, 'Background state must reject resume');
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      assert.equal(await page.locator('#overlay').isVisible(), true, 'Focus return must wait for manual resume');
      assert.equal(await page.locator('#mute').getAttribute('aria-pressed'), 'true');
      await page.locator('#resume').tap();
      assert.equal(await page.locator('#overlay').isVisible(), false);
      await page.reload();
      await page.waitForFunction(() => document.body.dataset.screen === 'home');
      await page.locator('#home-start').tap();
      await page.waitForFunction(() => document.querySelector('#mute').getAttribute('aria-pressed') === 'true');
      await page.keyboard.press('Backquote');
      assert.equal(await page.getByText('BALANCE LAB', { exact: true }).count(), 0);
      let naturalDraftSelected = null;
      if (name === 'iphone-portrait') {
        // Reach a real draft in the release bundle, without cheats or simulation hooks.
        await page.waitForFunction(() => !document.querySelector('#draft').hidden, undefined, { timeout: 60_000 });
        assert.equal(await page.locator('#card-grid button').count(), 3);
        assert.equal(await page.locator('.draft-actions').isVisible(), true);
        assert.equal(await page.locator('#take-all').isVisible(), false);
        await page.locator('.card-art').evaluateAll(images => Promise.all(images.map(image => image.decode())));
        await page.screenshot({ path: path.join(output, 'iphone-natural-draft.png'), animations: 'disabled' });
        await page.locator('#card-grid button').first().tap();
        await page.waitForFunction(() => document.querySelector('#draft').hidden);
        assert.match(await page.locator('#wave').textContent(), /Wave 02/);
        naturalDraftSelected = true;
      }
      results.push({ name, viewport: { width, height }, touchCancel: true, pauseFreezesTime: true, manualResumeAfterBlur: true,
        mutePersists: true, portraitWithoutOverflow: true, adsHidden: true, productionQaDisabled: true, naturalDraftSelected });
      console.log(`iOS web release checks passed: ${name}`);
    } finally { await context.close(); }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await new Promise(resolve => server.httpServer.close(resolve));
  await fs.writeFile(path.join(output, 'report.json'), JSON.stringify({ checkedAt: new Date().toISOString(),
    scope: 'Chromium mobile emulation of dist-ios; native WKWebView, safe-area insets, signing, device memory and haptics need Apple hardware.', results, errors }, null, 2));
}
