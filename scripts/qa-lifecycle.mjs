import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.resolve('.qa/browsers');
const { chromium } = await import('playwright');
const base = process.env.QA_URL || 'http://127.0.0.1:5182/';
if (!['localhost','127.0.0.1'].includes(new URL(base).hostname)) throw Error('Loopback only');
const browser = await chromium.launch({ headless: true, channel: 'chromium' });
const checks = [], errors = [];
try {
  for (const blocker of ['blur', 'hidden']) for (const route of ['home-start','defeat-retry','sector-continue']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base); await page.waitForFunction(() => document.body.dataset.screen === 'home');
    if (route !== 'home-start') {
      await page.locator('#home-start').click();
      await page.waitForFunction(() => window.__campaignQa.game.elapsed > .1);
      if (route === 'defeat-retry') await page.evaluate(() => {
        const q=window.__campaignQa; q.game.coreHp=0; q.game.gameOver=true; q.defeat();
      });
      else {
        await page.evaluate(() => {
          const q=window.__campaignQa,g=q.game;
          g.enemies.clear();g.wave.number=3;g.wave.phase='draft';g.draft.open(()=>true);q.refresh();
        });
        await page.locator('.perk-card').first().click();
        await page.waitForFunction(() => document.body.dataset.screen === 'segment');
      }
    }
    await page.evaluate(blocker => {
      if (blocker === 'hidden') {
        Object.defineProperty(document,'hidden',{ configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
      } else window.dispatchEvent(new Event('blur'));
    }, blocker);
    await page.locator(route === 'home-start' ? '#home-start' : '#campaign-continue').click();
    const before = await page.evaluate(() => window.__campaignQa.game.elapsed);
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__campaignQa.game.elapsed), before, `${route}/${blocker} advances in background`);
    assert.equal(await page.locator('#overlay').isVisible(), true);
    await page.locator('#resume').click();
    assert.equal(await page.locator('#overlay').isVisible(), true, 'Background resume must be rejected');
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
    });
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => window.__campaignQa.game.elapsed), before, 'Focus return must not auto-resume');
    await page.locator('#resume').click();
    await page.waitForFunction(previous => window.__campaignQa.game.elapsed > previous, before);
    checks.push({ route, blocker, freezes: true, requiresManualResume: true });
    await context.close();
  }
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base); await page.waitForFunction(() => document.body.dataset.screen === 'home');
  await page.locator('#home-start').click();
  await page.evaluate(() => { const q=window.__campaignQa;q.game.draft.open(()=>true);q.refresh(); });
  await page.keyboard.press('Escape'); await page.locator('#pause-home').click();
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id),'home-guide','A hidden draft must not trap home keyboard focus');
  await page.locator('#home-settings').click(); await page.locator('#home-language').click();
  await page.locator('#language-close').click();
  assert.equal(await page.evaluate(() => document.activeElement.id),'home-settings');
  checks.push({ route:'draft-to-home-and-language', keyboardFocusRestored:true });
  const expected = await page.evaluate(() => window.__campaignQa.progress);
  await page.evaluate(() => localStorage.setItem('volt-campaign-v1','{"truncated":'));
  await page.reload(); await page.waitForFunction(() => document.body.dataset.screen === 'home');
  assert.deepEqual(await page.evaluate(() => window.__campaignQa.progress), expected, 'Corrupt primary must recover the backup through real boot');
  await page.locator('#home-start').click();
  await page.locator('#pause').click(); await page.locator('#pause-home').click();
  const expectedPrimary = await page.evaluate(() => window.__campaignQa.progress);
  await page.evaluate(() => localStorage.setItem('volt-campaign-v1.backup','invalid backup'));
  await page.reload(); await page.waitForFunction(() => document.body.dataset.screen === 'home');
  assert.deepEqual(await page.evaluate(() => window.__campaignQa.progress), expectedPrimary, 'Corrupt backup must not erase a healthy primary');
  await page.evaluate(() => { localStorage.setItem('volt-campaign-v1','invalid primary'); localStorage.setItem('volt-campaign-v1.backup','invalid backup'); });
  await page.reload(); await page.waitForFunction(() => document.body.dataset.screen === 'home');
  assert.equal(await page.evaluate(() => window.__campaignQa.progress.checkpoint), null);
  await page.locator('#home-start').click();
  await page.waitForFunction(() => document.body.dataset.screen === 'playing');
  checks.push({ route:'corrupt-save-reload', backupRecovery:true, primaryRecovery:true, bothCorruptStillPlayable:true });
  await context.close();
  assert.deepEqual(errors, []);
  await fs.mkdir('.qa/commercial', { recursive: true });
  await fs.writeFile('.qa/commercial/lifecycle.json', JSON.stringify({ checks, errors }, null, 2));
  console.log(JSON.stringify({ checks, errors }, null, 2));
} finally { await browser.close(); }
