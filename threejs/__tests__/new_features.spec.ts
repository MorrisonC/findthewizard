import { test, expect, type Page } from '@playwright/test';

const BASE = process.env.BASE || 'http://localhost:5199';

async function settle(page: Page): Promise<void> {
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.waitForTimeout(250);
}

async function boot(page: Page): Promise<void> {
  await page.goto(BASE + '/?autoplay=1', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__veilkeep?.qa !== undefined, null, { timeout: 30_000 });
  await page.evaluate(() => window.__veilkeep.autoplay.stop());
  await settle(page);
}

async function loadScene(page: Page, id: string): Promise<void> {
  const ok = await page.evaluate((scene) => window.__veilkeep.loadScene(scene), id);
  expect(ok, `loadScene(${id})`).toBe(true);
  await settle(page);
  expect(await page.evaluate(() => window.__veilkeep.scene), `scene in ${id}`).toBe(id);
}

test.describe('new features - puzzles, relics, orrery, glyphs & economy', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('boot smoke: qa present, starts in S00, no console errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => {
      consoleErrors.push(`pageerror: ${error.message}`);
    });

    await boot(page);

    const qaReady = await page.evaluate(() => typeof window.__veilkeep?.qa === 'object' && window.__veilkeep.qa !== null);
    expect(qaReady, 'qa surface exists').toBe(true);

    // ?autoplay=1 starts the campaign immediately; reset so this assertion is
    // deterministic even when several heavy WebGL specs run in parallel.
    await page.evaluate(() => window.__veilkeep.qa.resetRun('ORIGIN_ALCHEMIST'));
    await settle(page);
    const scene = await page.evaluate(() => window.__veilkeep.scene);
    expect(scene, 'boot scene').toBe('S00');

    expect(consoleErrors, `console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
  });

  test('RC9 gravity puzzle tilts the gravity anchor', async ({ page }) => {
    await boot(page);
    await loadScene(page, 'RC9');

    const outcome = await page.evaluate(() =>
      window.__veilkeep.qa.attemptPuzzle('PUZ_RC9_GRAVITY', 'ROTATE_TO_CEILING'),
    );
    expect(outcome.outcome, 'PUZ_RC9_GRAVITY outcome').toBe('solved');

    await page.waitForTimeout(1500);

    const anchor = await page.evaluate(() => {
      const object = window.__veilkeep.threeScene.getObjectByName('RC9_GravityAnchor');
      return { exists: Boolean(object), rotationZ: object ? object.rotation.z : null };
    });
    expect(anchor.exists, 'RC9_GravityAnchor exists').toBe(true);
    expect(anchor.rotationZ, 'RC9_GravityAnchor rotation.z').not.toBeNull();
    expect(anchor.rotationZ as number, 'RC9_GravityAnchor rotation.z').toBeGreaterThan(0.5);
  });

  test('MZ1 waystone puzzle and Truth Lens trail visibility', async ({ page }) => {
    await boot(page);
    await loadScene(page, 'MZ1');

    const readTrail = () =>
      page.evaluate(() => {
        const marks: Array<{ name: string; visible: boolean }> = [];
        window.__veilkeep.threeScene.traverse((object) => {
          if (/^MZ1Trail_/.test(object.name)) marks.push({ name: object.name, visible: object.visible });
        });
        return marks;
      });

    await page.waitForFunction(() => {
      let count = 0;
      window.__veilkeep.threeScene.traverse((object) => {
        if (/^MZ1Trail_/.test(object.name)) count += 1;
      });
      return count >= 8;
    });

    const hidden = await readTrail();
    expect(hidden, 'MZ1 trail mark count').toHaveLength(8);
    expect(hidden.every((mark) => mark.visible === false), 'trail hidden by default').toBe(true);

    await page.keyboard.down('q');
    await page.waitForTimeout(700);
    const revealed = await readTrail();
    expect(revealed.every((mark) => mark.visible === true), 'all trail marks visible with Truth Lens').toBe(true);

    await page.keyboard.up('q');
    await page.waitForTimeout(400);
    const hiddenAgain = await readTrail();
    expect(hiddenAgain.every((mark) => mark.visible === false), 'trail hidden after Truth Lens release').toBe(true);

    const outcome = await page.evaluate(() =>
      window.__veilkeep.qa.attemptPuzzle('PUZ_MZ1_WAYSTONES', 'WAYSTONE_TRILATERATION'),
    );
    expect(outcome.outcome, 'PUZ_MZ1_WAYSTONES outcome').toBe('solved');
  });

  test('OW9 orrery orbits and ring-alignment puzzle solves', async ({ page }) => {
    await boot(page);
    await loadScene(page, 'OW9');
    await page.waitForFunction(
      () => Boolean(window.__veilkeep.threeScene.getObjectByName('Orrery_Planet_0')),
      null,
      { timeout: 15_000 },
    );

    const readOrrery = () =>
      page.evaluate(() => {
        const found: Array<{ name: string; x: number; y: number; z: number }> = [];
        window.__veilkeep.threeScene.traverse((object) => {
          if (/^Orrery_(Ring|Planet)_/.test(object.name)) {
            found.push({ name: object.name, x: object.position.x, y: object.position.y, z: object.position.z });
          }
        });
        return found;
      });

    await page.waitForFunction(() => {
      let count = 0;
      window.__veilkeep.threeScene.traverse((object) => {
        if (/^Orrery_(Ring|Planet)_/.test(object.name)) count += 1;
      });
      return count >= 8;
    });

    const before = await readOrrery();
    const planetBefore = before.find((entry) => entry.name === 'Orrery_Planet_0');
    expect(planetBefore, 'Orrery_Planet_0 exists').toBeTruthy();
    for (const index of [0, 1, 2]) {
      expect(before.some((entry) => entry.name === `Orrery_Ring_${index}`), `Orrery_Ring_${index} exists`).toBe(true);
    }
    for (const index of [0, 1, 2, 3, 4]) {
      expect(before.some((entry) => entry.name === `Orrery_Planet_${index}`), `Orrery_Planet_${index} exists`).toBe(true);
    }

    await page.waitForTimeout(800);
    const after = await readOrrery();
    const planetAfter = after.find((entry) => entry.name === 'Orrery_Planet_0');
    expect(planetAfter, 'Orrery_Planet_0 still exists').toBeTruthy();
    const moved = Math.abs((planetAfter as { x: number }).x - (planetBefore as { x: number }).x);
    expect(moved, 'Orrery_Planet_0 x displacement').toBeGreaterThan(0.001);

    const outcome = await page.evaluate(() =>
      window.__veilkeep.qa.attemptPuzzle('PUZ_OW9_ORRERY', 'RING_ALIGNMENT_360'),
    );
    expect(outcome.outcome, 'PUZ_OW9_ORRERY outcome').toBe('solved');
  });

  test('JC1 glyph puzzle and jester plinth orbs', async ({ page }) => {
    await boot(page);
    await loadScene(page, 'JC1');

    await page.waitForFunction(() => {
      let count = 0;
      window.__veilkeep.threeScene.traverse((object) => {
        if (/^Jester_Orb_/.test(object.name)) count += 1;
      });
      return count >= 5;
    });

    const orbs = await page.evaluate(() => {
      const names: string[] = [];
      window.__veilkeep.threeScene.traverse((object) => {
        if (/^Jester_Orb_/.test(object.name)) names.push(object.name);
      });
      return names.sort();
    });
    const uniqueOrbs = [...new Set(orbs.map((name) => name.replace(/_prim$/, '')))].sort();
    expect(uniqueOrbs, 'Jester_Orb_0..4').toEqual(['Jester_Orb_0', 'Jester_Orb_1', 'Jester_Orb_2', 'Jester_Orb_3', 'Jester_Orb_4']);

    const outcome = await page.evaluate(() =>
      window.__veilkeep.qa.attemptPuzzle('PUZ_JC1_GLYPHS', 'GLYPH_ORDER_SUN_MOON_STAR'),
    );
    expect(outcome.outcome, 'PUZ_JC1_GLYPHS outcome').toBe('solved');
  });

  test('WR1 steward economy: buy healing draught with moons and health checks', async ({ page }) => {
    await boot(page);
    await loadScene(page, 'WR1');

    await page.evaluate(() => {
      window.__veilkeep.qa.setMoons(60);
      window.__veilkeep.qa.setHealth(50);
      window.__veilkeep.qa.teleport(-3.2, -0.2);
    });
    await settle(page);

    await page.keyboard.press('e');
    await page.waitForTimeout(500);

    const dialogueVisible = await page.evaluate(() =>
      document.getElementById('hud-dialogue-modal')?.classList.contains('visible') ?? false,
    );
    expect(dialogueVisible, 'dialogue modal visible after interact').toBe(true);

    await page.keyboard.press('2');
    await page.waitForTimeout(500);

    const state = await page.evaluate(() => ({
      moons: window.__veilkeep.qa.moons(),
      health: window.__veilkeep.qa.health(),
      moonsHud: document.getElementById('hud-moons')?.textContent ?? '',
    }));

    expect(state.moons, 'moons after draught').toBe(35);
    expect(state.health, 'health after draught').toBe(85);
    expect(state.moonsHud, '#hud-moons text').toContain('35');
  });
});
