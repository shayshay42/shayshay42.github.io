import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = (process.env.BASE_URL || 'http://127.0.0.1:4173').replace(/\/$/, '');
const app = base + '/projects/stereogram-runner/';
const landscape = { width: 844, height: 390 };
const portrait = { width: 390, height: 844 };
const canvas = '.playfield canvas[data-ready="true"]';

test('mobile controls on the original Stereogram Runner', async t => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || undefined,
    args: ['--enable-unsafe-swiftshader'],
  });
  t.after(() => browser.close());

  async function openRunner(t, { mobile = true, fullscreenDenied = false } = {}) {
    const page = await browser.newPage({
      viewport: mobile ? landscape : { width: 1280, height: 900 },
      hasTouch: mobile, isMobile: mobile,
    });
    t.after(() => page.close());
    await page.route('https://cloud.umami.is/**', route => route.abort());
    if (fullscreenDenied) {
      await page.addInitScript(() => {
        Element.prototype.requestFullscreen = async () => { throw new DOMException('Unavailable', 'NotAllowedError'); };
      });
    }
    const start = new Date('2026-01-02T00:00:00Z');
    await page.clock.install({ time: start });
    await page.goto(app);
    await page.waitForSelector(canvas);
    await page.clock.pauseAt(new Date(start.getTime() + 60_000));
    return page;
  }

  await t.test('the desktop game loads the original scene and encoder and keeps its viewing guide', async t => {
    const page = await openRunner(t, { mobile: false });
    const hashes = {
      'index-05bqgJP1.js': '9fafeb3911f8a352d6e3cc9b31c1ee52c59c22be3f4a3f6fae405cfdf9da532a',
      'index-CHdSz0ih.css': '06d2985f3c150e265e5feaa318002af1668e7eee499ac122f496abd63bd4dfab',
      'stereogram.worker-OIjCQl8t.js': '9c9cc6ef840d94f9771b79ff1c95c57df56cee5311ebc90f5db47596d81b6978',
    };
    const resources = await page.evaluate(() => [
      ...Array.from(document.scripts, script => script.src),
      ...Array.from(document.styleSheets, sheet => sheet.href),
    ]);
    const loaded = new Set([...resources, ...page.workers().map(worker => worker.url())]);
    for (const [name, hash] of Object.entries(hashes)) {
      const url = app + 'assets/' + name;
      assert.ok(loaded.has(url), name + ' loaded');
      const response = await page.request.get(url);
      assert.equal(response.status(), 200);
      assert.equal(createHash('sha256').update(await response.body()).digest('hex'), hash);
    }
    assert.equal(await page.locator(canvas).evaluate(c => c.width), 640);
    await page.locator('.playfield canvas').click();
    assert.equal(await page.getByTestId('runner').getAttribute('data-status'), 'ready');
    await page.getByRole('button', { name: 'How to see', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByText('Adjust the illusion', { exact: true }).click();
    assert.ok(await dialog.getByRole('slider', { name: /Pattern spacing/ }).isVisible());
  });

  await t.test('the landscape playfield fills the viewport and accepts taps while preserving the whole image', async t => {
    const page = await openRunner(t);
    const field = page.locator('.playfield');
    const game = page.getByTestId('runner');
    assert.deepEqual(await field.boundingBox(), { x: 0, y: 0, ...landscape });
    const frame = await page.locator(canvas).boundingBox();
    assert.ok(frame.width >= landscape.width - 1);
    assert.ok(Math.abs(frame.width - frame.height * 8 / 3) < 1, 'original 8:3 proportions');
    assert.ok(frame.y >= 0 && frame.y + frame.height <= landscape.height + 1, 'entire frame visible');
    assert.equal(await page.getByRole('link', { name: 'Back to the notebook' }).isVisible(), false);

    // The open margin above the image also starts the game.
    await page.touchscreen.tap(landscape.width / 2, Math.max(2, Math.floor(frame.y / 2)));
    await page.clock.runFor(150);
    assert.equal(await game.getAttribute('data-status'), 'running');
    assert.equal(await game.getAttribute('data-player-y'), '0', 'one tap only starts the run');

    await page.getByRole('button', { name: 'Pause', exact: true }).tap();
    assert.equal(await game.getAttribute('data-status'), 'paused');
    await page.getByRole('button', { name: 'Resume', exact: true }).tap();
    await page.clock.runFor(150);
    assert.equal(await game.getAttribute('data-status'), 'running');
    assert.equal(await game.getAttribute('data-player-y'), '0', 'tapping a control does not jump');

    await page.touchscreen.tap(425, 195);
    await page.clock.runFor(180);
    assert.ok(Number(await game.getAttribute('data-player-y')) > 0.1, 'tap jumps');
    await page.setViewportSize(portrait);
    await page.getByRole('link', { name: 'Back to the notebook' }).waitFor({ state: 'visible' });
    assert.ok((await field.boundingBox()).height < portrait.height);
  });

  await t.test('a swipe does not start play, and Exit works when native fullscreen is unavailable', async t => {
    const page = await openRunner(t, { fullscreenDenied: true });
    const touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y: 180 }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 380, y: 180 }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.equal(await page.getByTestId('runner').getAttribute('data-status'), 'ready');
    await page.touchscreen.tap(380, 180);
    await page.clock.runFor(150);
    assert.equal(await page.getByTestId('runner').getAttribute('data-status'), 'running');
    assert.equal(await page.evaluate(() => !!document.fullscreenElement), false);
    assert.deepEqual(await page.locator('.playfield').boundingBox(), { x: 0, y: 0, ...landscape });
    await page.getByRole('button', { name: 'Exit fullscreen' }).tap();
    await page.getByRole('link', { name: 'Back to the notebook' }).waitFor({ state: 'visible' });
  });
});
