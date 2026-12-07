import { chromium } from '@playwright/test';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto('http://localhost:5199/?autoplay=1', { waitUntil: 'load' });
await page.waitForFunction(() => window.__veilkeep?.qa !== undefined, null, { timeout: 40000 });
await page.evaluate(() => window.__veilkeep.autoplay.stop());
await page.waitForTimeout(400);
await page.evaluate(() => window.__veilkeep.loadScene('OW9'));
await page.waitForTimeout(2200);
const info = await page.evaluate(() => {
  const v = window.__veilkeep;
  const roots = [];
  v.threeScene.traverse((o) => {
    if (o.name === 'Orrery_Root') {
      roots.push({ uuid: o.uuid, parent: o.parent?.name || '(unnamed)', parentType: o.parent?.type, sceneChildren: o.parent?.children.length });
    }
  });
  return { roots, sceneChildren: v.threeScene.children.length };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
