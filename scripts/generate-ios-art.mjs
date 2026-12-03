import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.join(root, '.qa', 'browsers');
const { chromium } = await import('playwright');
const server = await createServer({ root, server: { host: '127.0.0.1', port: 0 } });
await server.listen();
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto(server.resolvedUrls.local[0]);
  for (const kind of ['icon', 'splash']) {
    const png = await page.evaluate(async kind => {
      const { workshopArt } = await import('/src/rendering/workshopArt.ts');
      const size = kind === 'icon' ? 1024 : 2732;
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
      const c = canvas.getContext('2d', { alpha: false });
      c.fillStyle = '#14252c'; c.fillRect(0, 0, size, size); c.imageSmoothingEnabled = false;
      if (kind === 'icon') {
        c.strokeStyle = '#415b5c'; c.lineWidth = 16; c.strokeRect(42, 42, 940, 940);
        c.fillStyle = '#d6a45c';
        for (let i = 0; i < 10; i++) { c.save(); c.translate(61 + i * 101, 930); c.transform(1, 0, -.7, 1, 0, 0); c.fillRect(0, 0, 62, 38); c.restore(); }
      }
      const unit = kind === 'icon' ? 710 : 560;
      workshopArt().draw(c, 1, size / 2, size / 2 - 30, unit);
      c.fillStyle = '#eee2bd'; c.textAlign = 'center';
      c.font = `900 ${kind === 'icon' ? 108 : 106}px Impact,Arial,sans-serif`;
      c.fillText('VOLT OUTPOST', size / 2, size / 2 + unit / 2 + 86, size * .84);
      return canvas.toDataURL('image/png').split(',')[1];
    }, kind);
    const directory = path.join(root, 'ios/App/App/Assets.xcassets', kind === 'icon' ? 'AppIcon.appiconset' : 'Splash.imageset');
    const names = kind === 'icon' ? ['AppIcon-512@2x.png'] : ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png'];
    for (const name of names) await fs.writeFile(path.join(directory, name), Buffer.from(png, 'base64'));
    console.log(`Generated ${kind} from the game's existing workshop atlas`);
  }
} finally {
  await browser?.close(); await server.close();
}
