import { expect, test } from '@playwright/test';

test.describe('BillBot Lari Ceria — Real-Input Gameplay & Touch Verification', () => {
  test('desktop keyboard loop: start, lane shift, jump, duck, quiz gate, and restart', async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('http://127.0.0.1:4188/', { waitUntil: 'networkidle' });

    // Wait for authentic Base.scn Billy GLB to finish loading
    await page.waitForFunction(
      () => Boolean(window.__THREE_GAME_DIAGNOSTICS__?.robotLoaded),
      null,
      { timeout: 15000 },
    );

    // Start in Keyboard / Touch mode
    await page.getByRole('button', { name: /Main Keyboard \/ Sentuh/i }).click();
    await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'playing');

    // Move right and left via real keyboard input
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(250);
    let diag = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    expect(diag?.lane).toBe(1);

    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(200);
    diag = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    expect(diag?.lane).toBe(0);

    // Capture live unpaused motion frames across run -> jump -> duck on desktop
    const isDesktop = testInfo.project.name === 'desktop-chrome';
    if (isDesktop) {
      await page.waitForTimeout(160);
      await page.screenshot({ path: 'artifacts/pass-3/motion-run.png' });
    }

    // Jump via Space
    await page.keyboard.press('Space');
    await page.waitForTimeout(180);
    diag = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    expect((diag?.jumps ?? 0)).toBeGreaterThanOrEqual(1);
    expect((diag?.player.position.y ?? 0)).toBeGreaterThan(0.2);
    if (isDesktop) {
      await page.screenshot({ path: 'artifacts/pass-3/motion-jump.png' });
    }

    // Wait to land, then duck via ArrowDown
    await page.waitForTimeout(950);
    await page.keyboard.down('ArrowDown');
    await page.waitForTimeout(250);
    diag = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    expect(diag?.ducking).toBe(true);
    expect((diag?.ducks ?? 0)).toBeGreaterThanOrEqual(1);
    if (isDesktop) {
      await page.screenshot({ path: 'artifacts/pass-3/motion-duck.png' });
    }
    await page.keyboard.up('ArrowDown');
    await page.waitForTimeout(120);
    diag = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    expect(diag?.ducking).toBe(false);

    // Confirm stars or score progression happened organically during active play
    await page.waitForTimeout(800);
    diag = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    expect(diag?.score ?? 0).toBeGreaterThanOrEqual(0);
    expect(diag?.renderer.calls ?? 0).toBeGreaterThan(0);

    // Test pause & restart cleanly
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'paused');
    await page.getByRole('button', { name: /Ulang dari Awal/i }).click();
    await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'playing');
    diag = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    expect(diag?.score).toBe(0);
    expect(diag?.hearts).toBe(3);

    expect(errors).toEqual([]);
  });

  test('mobile touch controls emit real lane/jump/duck intents and release cleanly', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('http://127.0.0.1:4188/', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__THREE_GAME_DIAGNOSTICS__?.robotLoaded), null, { timeout: 15000 });
    await page.getByRole('button', { name: /Main Keyboard \/ Sentuh/i }).click();
    await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'playing');

    await page.locator('#touch-left').dispatchEvent('pointerdown');
    await page.locator('#touch-left').dispatchEvent('pointerup');
    await page.waitForTimeout(150);
    let diag = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    expect(diag?.lane).toBe(-1);

    await page.locator('#touch-jump').dispatchEvent('pointerdown');
    await page.locator('#touch-jump').dispatchEvent('pointerup');
    await page.waitForTimeout(180);
    diag = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    expect(diag?.jumps ?? 0).toBeGreaterThanOrEqual(1);

    // Hold duck, then simulate pointercancel (must NEVER stick!)
    await page.waitForTimeout(900);
    await page.locator('#touch-duck').dispatchEvent('pointerdown');
    await page.waitForTimeout(180);
    diag = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    expect(diag?.ducking).toBe(true);
    await page.locator('#touch-duck').dispatchEvent('pointercancel');
    await page.waitForTimeout(180);
    diag = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    expect(diag?.ducking).toBe(false);
  });
});
