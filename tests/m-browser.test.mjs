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
  return page.evaluate(async () => (await fetch('/api/state', { headers: { 'X-M-Turns': '1' } })).json());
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

async function waitingForPick(page, initial) {
  await page.locator('#waiting-for-pick').waitFor();
  assert.match(await page.locator('#pick-status').innerText(), new RegExp('Waiting for ' + initial));
  assert.equal(await page.locator('.question').textContent(), '');
  assert.equal(await page.locator('#answer:visible, #shuffle:visible, #browse:visible').count(), 0);
  const { game } = await state(page);
  assert.equal(game.waitingForPick, true);
  assert.equal(game.turn, false);
  assert.equal(game.card, null);
  assert.equal(game.token, null);
}

async function deniedAction(page, action, expected) {
  const status = await page.evaluate(async body => {
    const response = await fetch('/api/play', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-M-Turns': '1' }, body: JSON.stringify(body)
    });
    return response.status;
  }, action);
  assert.equal(status, expected, action.type + ' should be rejected');
}

test('the two seats alternate private card selection, lock answers and retain history through recovery', {skip: !stage}, async t => {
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
    const sKey = await claimSeat(s, 'S');
    await claimSeat(m, 'M');
    const start = (await state(s)).game;
    assert.equal(start.picker, 'S');
    await waitingForPick(m, 'S');
    assert.equal(await m.evaluate(async () => (await fetch('/api/bank')).status), 403);
    // Even a client holding an old prompt's token cannot take over the other seat's turn.
    await deniedAction(m, {type: 'shuffle', token: start.token}, 403);
    await deniedAction(m, {type: 'answer', text: 'Too early', token: start.token}, 403);
    assert.ok((await s.locator('#shuffle').boundingBox()).height >= 44);
    await s.locator('#shuffle').click();
    await s.waitForFunction(text => document.querySelector('.question').textContent !== text, start.card.text);
    const shuffled = (await state(s)).game;
    assert.notEqual(shuffled.token, start.token);
    await s.locator('#browse').click();
    await s.locator('.bank-card').first().waitFor();
    assert.equal(await s.locator('.bank-card').count(), 100);
    assert.equal(await s.locator('.bank-card[data-status="current"]:disabled').count(), 1);
    for (const source of ['pdf', 'hinge']) {
      await s.locator('#source-' + source).click();
      assert.equal(await s.locator('.bank-card').count(), 10);
      assert.equal(await s.locator('.bank-card[data-source="' + source + '"]').count(), 10);
    }
    const options = await s.locator('.bank-card:enabled').evaluateAll(nodes =>
      nodes.map(node => node.lastChild.textContent));
    await s.locator('#search').fill('no matching prompts for this deliberately empty search');
    assert.ok(await s.locator('#bank-shuffle').isDisabled());
    await s.locator('#search').fill('');
    await s.locator('#bank-shuffle').click();
    await s.locator('#bank-dialog').waitFor({state: 'hidden'});
    assert.ok(options.includes(await s.locator('.question').textContent()));
    await waitingForPick(m, 'S');
    await s.locator('#browse').click();
    await s.locator('#topics').getByText('Stories', {exact: true}).click();
    const card = s.locator('.bank-card:enabled').first();
    const keyword = await card.evaluate(node => node.lastChild.textContent.split(' ').slice(0, 2).join(' '));
    await s.locator('#search').fill(keyword);
    const chosen = await card.evaluate(node => node.lastChild.textContent);
    await card.click();
    await s.waitForFunction(text => document.querySelector('.question').textContent === text, chosen);
    await m.reload();

    for (let round = 1; round <= 10; round++) {
      const [picker, partner] = round % 2 ? [s, m] : [m, s];
      const { seat, game } = await state(picker);
      assert.equal(game.round, round);
      assert.equal(game.picker, seat);
      assert.equal(game.turn, true);
      await waitingForPick(partner, seat);
      await picker.locator('#browse').waitFor();
      await picker.locator('#shuffle').waitFor();
      assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await respond(picker, round);
      await picker.locator('#waiting').waitFor();
      if (round === 1) {
        await deniedAction(picker, {type: 'shuffle', token: game.token, confirm: true}, 409);
        await deniedAction(partner, {type: 'shuffle', token: game.token, confirm: true}, 409);
        await partner.reload();
      } else {
        await sync(partner);
      }
      await partner.locator('#answer').waitFor();
      const sealed = (await state(partner)).game;
      assert.equal(sealed.partnerSubmitted, true);
      assert.equal(sealed.turn, false);
      assert.equal(sealed.token, game.token);
      assert.equal(sealed.card.text, game.card.text);
      assert.ok(!JSON.stringify(sealed).includes('Private test answer ' + seat + ' ' + round));
      for (const page of [s, m]) {
        assert.equal(await page.locator('.question').textContent(), game.card.text);
        assert.equal(await page.locator('#shuffle:visible, #browse:visible').count(), 0);
      }
      await respond(partner, round);
      await partner.locator('#reveal').waitFor();
      await sync(picker);
      await picker.locator('#reveal').waitFor();
      const reveal = await picker.locator('#answers').innerText();
      assert.ok(reveal.includes('Private test answer S ' + round));
      assert.ok(reveal.includes('Private test answer M ' + round));
      if (round < 10) {
        assert.match(await partner.locator('#next-picker').innerText(), /You choose/);
        assert.match(await picker.locator('#next-picker').innerText(), new RegExp('^' + (seat === 'S' ? 'M' : 'S') + ' chooses'));
      } else {
        assert.ok(await partner.locator('#next-picker').isHidden());
      }
      // S always advances first, so the order of clicking Next cannot determine the picker.
      await s.locator('#next').click();
      await s.locator('#reveal').waitFor({state: 'hidden'});
      assert.ok(await m.locator('#reveal').isVisible());
      assert.equal((await state(m)).game.round, round);
      await m.locator('#next').click();
      await m.locator('#reveal').waitFor({state: 'hidden'});
    }
    await Promise.all([s.locator('#complete').waitFor(), m.locator('#complete').waitFor()]);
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
