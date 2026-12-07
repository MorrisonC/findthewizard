import { chromium } from '@playwright/test';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto('http://localhost:5199/', { waitUntil: 'load' });
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await page.goto('http://localhost:5199/?autoplay=1', { waitUntil: 'load' });
await page.waitForFunction(() => window.__veilkeep?.qa !== undefined, null, { timeout: 40000 });
await page.evaluate(() => window.__veilkeep.autoplay.stop());
await page.waitForTimeout(600);

const count = () => page.evaluate(() => {
  const v = window.__veilkeep;
  const roots = [];
  const orbs = [];
  v.threeScene.traverse((o) => {
    if (o.name === 'Jester_PlinthRoot') roots.push(o.uuid);
    if (/^Jester_Orb_/.test(o.name)) orbs.push(o.name);
  });
  return { roots: roots.length, orbs: orbs.length, scene: v.scene };
});

await page.evaluate(() => window.__veilkeep.loadScene('JC1'));
await page.waitForTimeout(1600);
const first = await count();
await page.evaluate(() => window.__veilkeep.loadScene('JC1'));
await page.waitForTimeout(1600);
const second = await count();
await page.evaluate(() => { window.__veilkeep.loadScene('OW1'); });
await page.waitForTimeout(500);
await page.evaluate(() => { window.__veilkeep.loadScene('JC1'); });
await page.waitForTimeout(1600);
const third = await count();
console.log(JSON.stringify({ first, second, third }, null, 1));
await browser.close();
