import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
// Use an isolated local Worker since this test claims both seats and erases its fixture.
const stage = process.env.M_GAME_STAGE;
const code = randomUUID();
let base;

async function state(page) {
  return page.evaluate(async () => (await fetch('/api/state')).json());
}

async function unlock(page) {
  await page.goto(base);
  await page.locator('#code').fill(code);
  await page.locator('#unlock-form button').click();
  await page.locator('#claim:visible, #play:visible').waitFor();
}

async function claimSeat(page, initial) {
  await page.locator('[data-seat="' + initial + '"]').click();
  await page.locator('#recovery-dialog').waitFor();
  const key = await page.locator('#recovery-key').inputValue();
  assert.ok(key.length > 24);
  await page.locator('#continue').click();
  return key;
}

async function respond(page, number) {
  const current = await state(page);
  if (current.game.bonus) {
    await page.locator('#choice-options .option').nth(0).click();
    await page.locator('#guess-options .option').nth(0).click();
  }
  await page.locator('#answer').fill('Private test answer ' + current.seat + ' ' + number);
  await page.locator('#submit').click();
}

async function sync(page) {
  const response = page.waitForResponse(base + '/api/state');
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await response;
}

test('the shared code opens two private seats, ten reveals, recovery and deletion', {skip: !stage}, async t => {
  const { unstable_dev } = createRequire(join(stage, 'package.json'))('wrangler');
  const worker = await unstable_dev(join(stage, 'server/worker.js'), {
    config: join(stage, 'wrangler.jsonc'), local: true, persist: false, ip: '127.0.0.1', port: 0,
    vars: { ACCESS_DIGEST: createHash('sha256').update(code.replaceAll('-', '').toUpperCase()).digest('hex') },
    experimental: { disableExperimentalWarning: true, watch: false, disableDevRegistry: true }
  });
  t.after(() => worker.stop());
  base = 'http://127.0.0.1:' + worker.port;
  const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || undefined});
  const mobile = async width => {
    const page = await browser.newPage({viewport: {width, height: 740}, hasTouch: true, isMobile: true});
    page.setDefaultTimeout(8500);
    return page;
  };
  try {
    const [s, m, replacement] = await Promise.all([mobile(390), mobile(320), mobile(375)]);
    await s.goto(base);
    assert.deepEqual(await state(s), {phase: 'locked'});
    assert.equal((await s.request.get(base + '/api/bank')).status(), 401);
    assert.equal((await s.request.get(base + '/deck.json')).status(), 404);
    await s.locator('#code').fill('incorrect');
    await s.locator('#unlock-form button').click();
    await s.locator('#notice').waitFor();
    assert.equal((await state(s)).phase, 'locked');
    await Promise.all([unlock(s), unlock(m)]);
    assert.deepEqual((await state(s)).available, ['S', 'M'], 'Use a fresh local room.');
    const [sKey] = await Promise.all([claimSeat(s, 'S'), claimSeat(m, 'M')]);
    const start = await state(s);
    assert.equal(start.game.token, (await state(m)).game.token);
    const picker = start.game.turn ? s : m;
    const partner = picker === s ? m : s;
    assert.equal(await partner.evaluate(async () => (await fetch('/api/bank')).status), 403);
    await picker.locator('#browse').click();
    await picker.locator('.bank-card').first().waitFor();
    await picker.locator('#topics').getByText('Stories', {exact: true}).click();
    const card = picker.locator('.bank-card').first();
    const keyword = await card.evaluate(node => node.lastChild.textContent.split(' ').slice(0, 2).join(' '));
    await picker.locator('#search').fill(keyword);
    await card.click();
    await picker.waitForFunction(async token => (await (await fetch('/api/state')).json()).game.token !== token, start.game.token);
    await sync(partner);
    await respond(picker, 0);
    await picker.locator('#waiting').waitFor();
    const sealed = await state(partner);
    assert.equal(sealed.game.partnerSubmitted, true);
    assert.doesNotMatch(JSON.stringify(sealed), /Private test answer/);
    await sync(partner);
    await partner.locator('#shuffle').click();
    await partner.locator('#replace').click();
    await partner.waitForFunction(async token => (await (await fetch('/api/state')).json()).game.token !== token, sealed.game.token);
    await sync(picker);
    await picker.locator('#answer').waitFor();

    for (let round = 1; round <= 10; round++) {
      assert.equal((await state(s)).game.round, round);
      assert.equal(await s.locator('.question').innerText(), await m.locator('.question').innerText());
      assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await respond(s, round);
      await s.locator('#waiting').waitFor();
      await respond(m, round);
      await m.locator('#reveal').waitFor();
      await sync(s);
      await s.locator('#reveal').waitFor();
      assert.match(await s.locator('#answers').innerText(), /Private test answer M/);
      await Promise.all([s.locator('#next').click(), m.locator('#next').click()]);
      const selector = round === 10 ? '#complete' : '#answer';
      await Promise.all([s.locator(selector).waitFor(), m.locator(selector).waitFor()]);
    }
    assert.equal((await state(s)).game.score, 6);
    await m.reload();
    await m.locator('#review').click();
    assert.equal(await m.locator('#past details').count(), 10);
    await m.keyboard.press('Escape');

    await unlock(replacement);
    assert.deepEqual((await state(replacement)).available, []);
    await replacement.locator('#open-recover').click();
    await replacement.locator('#restore-seat').selectOption('S');
    await replacement.locator('#restore-key').fill(sKey);
    await replacement.locator('#recover-form button').click();
    await replacement.locator('#continue').click();
    assert.equal((await state(s)).phase, 'locked');
    assert.equal((await state(replacement)).game.history.length, 10);
    await replacement.locator('#menu').click();
    await replacement.locator('#logout').click();
    await replacement.locator('#code').waitFor();
    await unlock(replacement);
    assert.equal((await state(replacement)).seat, 'S');
    await replacement.locator('#menu').click();
    await replacement.locator('#delete-game').click();
    await replacement.locator('#confirm-delete').click();
    await replacement.locator('#locked').waitFor();
    assert.equal((await state(m)).phase, 'locked');
    await unlock(m);
    assert.deepEqual((await state(m)).available, ['S', 'M']);
  } finally {
    await browser.close();
  }
});
