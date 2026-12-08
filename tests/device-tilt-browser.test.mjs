import test from 'node:test';
import assert from 'node:assert/strict';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = (process.env.BASE_URL || 'http://127.0.0.1:4173').replace(/\/$/, '');
const toggle = '#device-tilt-toggle';

async function phone(browser, t, permission, reducedMotion = 'no-preference') {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion,
  });
  t.after(() => context.close());
  await context.route('https://cloud.umami.is/**', route => route.abort());
  await context.addInitScript(answer => {
    window.permissionGestures = [];
    if (answer === 'unsupported') {
      delete window.DeviceOrientationEvent;
    } else if (answer === 'implicit') {
      Object.defineProperty(DeviceOrientationEvent, 'requestPermission', { configurable: true, value: undefined });
    } else {
      Object.defineProperty(DeviceOrientationEvent, 'requestPermission', {
        configurable: true,
        value: async () => {
          window.permissionGestures.push(navigator.userActivation.isActive);
          return answer;
        },
      });
    }
    window.dispatchTilt = (beta, gamma) => {
      const sample = new Event('deviceorientation');
      Object.assign(sample, { beta, gamma, alpha: 0, absolute: false });
      window.dispatchEvent(sample);
    };
    window.portraitAngles = () => {
      const style = getComputedStyle(document.querySelector('.portrait-scene'));
      return ['--portrait-x', '--portrait-y'].map(key => parseFloat(style.getPropertyValue(key)) || 0);
    };
  }, permission);
  const page = await context.newPage();
  page.setDefaultTimeout(8_000);
  await page.goto(base);
  return page;
}

async function sample(page, beta, gamma) {
  await page.evaluate(([b, g]) => {
    window.dispatchTilt(b, g);
    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, [beta, gamma]);
}

async function neutral(page) {
  await page.waitForFunction(() => window.portraitAngles().every(a => Math.abs(a) < .05));
}

async function tilted(page) {
  await page.waitForFunction(() => window.portraitAngles().some(a => Math.abs(a) > .3));
}

test('homepage phone tilt', async t => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || undefined, args: ['--enable-unsafe-swiftshader'],
  });
  try {
    await t.test('permission follows a tap, the first pose is neutral, and turning tilt off restores the portrait', async t => {
      const page = await phone(browser, t, 'granted');
      const button = page.locator(toggle);
      await button.waitFor({ state: 'visible' });
      assert.equal(await button.count(), 1);
      assert.equal(await page.getByRole('button', { name: 'Phone tilt', exact: true }).count(), 1);
      assert.equal(await button.getAttribute('aria-pressed'), 'false');
      assert.deepEqual(await page.evaluate(() => window.permissionGestures), []);
      await sample(page, 18, 15);
      await neutral(page);

      await button.tap();
      await sample(page, 40, -10);
      await neutral(page);
      assert.deepEqual(await page.evaluate(() => window.permissionGestures), [true]);
      await sample(page, 55, 12);
      await tilted(page);
      assert.equal(await button.getAttribute('aria-pressed'), 'true');

      await button.tap();
      await sample(page, 14, 25);
      await neutral(page);
      assert.equal(await button.getAttribute('aria-pressed'), 'false');
      await page.reload();
      assert.equal(await button.getAttribute('aria-pressed'), 'false');
    });

    await t.test('visible cards and sharpener rotate with the phone and retain their tap actions', async t => {
      const page = await phone(browser, t, 'implicit');
      await page.locator(toggle).tap();
      await sample(page, 28, 0);
      const card = page.locator('[data-project="voice-laser-lab"]');
      const sharpener = page.locator('.sharpener-view');
      for (const [host, gamma] of [[card, 16], [sharpener, -16]]) {
        await host.evaluate(element => element.scrollIntoView({ behavior: 'instant', block: 'center' }));
        const canvas = host.locator('canvas');
        await canvas.waitFor({ state: 'visible' });
        await page.waitForTimeout(500);
        const before = await canvas.screenshot();
        await sample(page, 30, gamma);
        await page.waitForTimeout(450);
        assert.ok(!before.equals(await canvas.screenshot()), 'A visible 3D object changes its rendered pose');
      }
      const holder = page.locator('.sharpener-controls [data-action="clamp"]');
      await holder.tap();
      assert.equal(await holder.getAttribute('aria-pressed'), 'true');
      await page.getByRole('link', {name: 'Sound2Image', exact: true}).tap();
      await page.waitForURL(base + '/projects/voice-laser-lab/');
    });

    await t.test('rotating the screen remaps tilt, and reopening a hidden tab starts from the new posture', async t => {
      const page = await phone(browser, t, 'implicit');
      await page.locator(toggle).tap();
      await sample(page, 20, 0);
      await sample(page, 20, 16);
      await tilted(page);
      const [x, y] = await page.evaluate(() => window.portraitAngles());
      assert.ok(Math.abs(y) > Math.abs(x), 'Roll in portrait moves horizontally');

      await page.evaluate(() => {
        Object.defineProperty(screen.orientation, 'angle', { configurable: true, value: 90 });
        Object.defineProperty(window, 'orientation', { configurable: true, value: 90 });
        screen.orientation.dispatchEvent(new Event('change'));
        window.dispatchEvent(new Event('orientationchange'));
      });
      await sample(page, 20, 0);
      await neutral(page);
      await sample(page, 20, 16);
      await tilted(page);
      const [rx, ry] = await page.evaluate(() => window.portraitAngles());
      assert.ok(Math.abs(rx) > Math.abs(ry), 'The same roll moves vertically after a quarter-turn');

      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await sample(page, 70, -20);
      await page.evaluate(() => {
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await sample(page, 67, -24);
      await neutral(page);
      await sample(page, 45, 5);
      await tilted(page);
      await page.emulateMedia({reducedMotion: 'reduce'});
      await sample(page, 25, -8);
      await neutral(page);
      await page.locator(toggle).waitFor({state:'hidden'});
      assert.equal(await page.locator('.portrait-scene').evaluate(el => getComputedStyle(el).transform), 'none');
    });

    await t.test('denied or missing sensor permission leaves ordinary links and sharpener controls usable', async t => {
      for (const permission of ['denied', 'unsupported']) {
        const page = await phone(browser, t, permission);
        const button = page.locator(toggle);
        if (permission === 'denied') {
          await button.tap();
          assert.deepEqual(await page.evaluate(() => window.permissionGestures), [true]);
          assert.equal(await button.getAttribute('aria-pressed'), 'false');
          assert.ok((await page.locator('#device-tilt-status').innerText()).trim());
        } else {
          assert.equal(await button.isVisible(), false);
        }
        await sample(page, 40, 16);
        await neutral(page);
        const bin = page.locator('.sharpener-controls [data-action="drawer"]');
        await bin.tap();
        assert.equal(await bin.getAttribute('aria-pressed'), 'true');
        assert.equal(await page.locator('.portrait-link').getAttribute('href'), 'https://ca.linkedin.com/in/hshay');
      }
    });

    await t.test('a browser with an orientation API but no sensor readings can try again', async t => {
      const page = await phone(browser, t, 'implicit');
      const button = page.locator(toggle);
      await button.tap();
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
      await sample(page, null, null);
      await page.waitForFunction(() => document.getElementById('device-tilt-toggle').getAttribute('aria-pressed') === 'false');
      assert.ok((await page.locator('#device-tilt-status').innerText()).trim());
      await button.tap();
      await sample(page, 35, 10);
      await sample(page, 50, 22);
      await tilted(page);
    });
  } finally { await browser.close(); }
});
