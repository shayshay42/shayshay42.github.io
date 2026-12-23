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

// Each seat supplies [pick, guess]. Written rounds leave the cumulative scores unchanged.
const quiz = {
  1: { S: [0, 1], M: [1, 1], tagline: 'Opposites attract.', hits: 1, compatibility: 0, chemistry: 50 },
  2: { S: [1, 3], M: [1, 0], tagline: 'Same wavelength.', hits: 1, compatibility: 50, chemistry: 25 },
  4: { S: [0, 3], M: [3, 0], tagline: 'You know each other too well.', hits: 3, compatibility: 33, chemistry: 50 }
};

async function checkScores(container, expected) {
  if (!expected) return assert.ok(await container.isHidden());
  for (const name of ['compatibility', 'chemistry']) {
    const value = container.locator('.' + name + ' strong');
    await value.waitFor();
    assert.equal(await value.innerText(), expected[name] + '%');
  }
}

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

async function chooseFrom(page, source) {
  await page.locator('#browse').click();
  await page.locator('.bank-card').first().waitFor();
  await page.locator('#source-' + source).click();
  const card = page.locator('.bank-card:enabled').first();
  const text = await card.evaluate(node => node.lastChild.textContent);
  await card.click();
  await page.waitForFunction(expected => document.querySelector('.question').textContent === expected, text);
}

async function respond(page, number) {
  const { game, seat } = await state(page);
  const submit = page.locator('#submit');
  assert.ok(await submit.isDisabled());
  if (game.bonus) {
    assert.ok(await page.locator('#answer').isHidden());
    assert.equal(await page.locator('#choice-options .option:visible').count(), 4);
    assert.equal(await page.locator('#guess-options .option:visible').count(), 4);
    const [pick, guess] = quiz[number][seat];
    await page.locator('#choice-options .option').nth(pick).click();
    assert.ok(await submit.isDisabled(), 'A guess is required too');
    await page.locator('#guess-options .option').nth(guess).click();
  } else {
    assert.equal(game.card.choices, null);
    assert.ok(await page.locator('#predictions').isHidden());
    await page.locator('#answer').fill('Private test answer ' + seat + ' ' + number);
  }
  assert.ok(await submit.isEnabled());
  await submit.click();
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
  assert.ok(!game.bonus, 'The waiting player cannot infer the card format before it is locked');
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

test('both seats retain private turns, history and scores through recovery and another set', {skip: !stage}, async t => {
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
    assert.equal(await s.locator('.bank-card').count(), 180);
    assert.equal(await s.locator('.bank-card[data-status="current"]:disabled').count(), 1);
    await s.locator('#topics').getByText('New', {exact: true}).click();
    assert.equal(await s.locator('.bank-card').count(), 40);
    assert.equal(await s.locator('.bank-card[data-source="choice"]').count(), 12);
    assert.equal(await s.locator('.bank-card[data-source="draw"]').count(), 6);
    assert.equal(await s.locator('.bank-card[data-source="sound"]').count(), 6);
    for (const [source, count] of [['pdf', 10], ['choice', 32], ['sound', 16], ['draw', 16], ['hinge', 10]]) {
      await s.locator('#source-' + source).click();
      assert.equal(await s.locator('.bank-card').count(), count);
      assert.equal(await s.locator('.bank-card[data-source="' + source + '"]').count(), count);
    }
    const options = await s.locator('.bank-card:enabled').evaluateAll(nodes =>
      nodes.map(node => node.lastChild.textContent));
    await s.locator('#search').fill('no matching prompts for this deliberately empty search');
    assert.ok(await s.locator('#bank-shuffle').isDisabled());
    await s.locator('#search').fill('');
    await s.locator('#bank-shuffle').click();
    await s.locator('#bank-dialog').waitFor({state: 'hidden'});
    assert.ok(options.includes(await s.locator('.question').textContent()));
    assert.ok(await s.locator('#predictions').isHidden());
    assert.ok(await s.locator('#score').isHidden());
    await waitingForPick(m, 'S');
    await s.locator('#browse').click();
    await s.locator('#source-choice').click();
    await s.locator('#topics').getByText('Stories', {exact: true}).click();
    const card = s.locator('.bank-card:enabled').first();
    const keyword = await card.evaluate(node => node.lastChild.textContent.split(' ').slice(0, 2).join(' '));
    await s.locator('#search').fill(keyword);
    const chosen = await card.evaluate(node => node.lastChild.textContent);
    await card.click();
    await s.waitForFunction(text => document.querySelector('.question').textContent === text, chosen);
    assert.ok(await s.locator('#predictions').isVisible());
    assert.ok(await s.locator('#answer').isHidden());
    await chooseFrom(s, 'pdf');
    assert.ok(await s.locator('#answer').isVisible());
    assert.ok(await s.locator('#predictions').isHidden());
    await chooseFrom(s, 'choice');
    assert.equal((await state(s)).game.bonus, true, 'A chosen multiple-choice card scores even in round 1');
    await m.reload();

    let scored = 0;
    let expected;
    for (let round = 1; round <= 10; round++) {
      const [picker, partner] = round % 2 ? [s, m] : [m, s];
      const result = quiz[round];
      if (result && round > 1) await chooseFrom(picker, 'choice');
      if (!result && ([3, 6, 9].includes(round) || await picker.locator('#answer').isHidden())) {
        await chooseFrom(picker, 'hinge');
      }
      const { seat, game } = await state(picker);
      assert.equal(game.bonus, Boolean(result), 'Only multiple-choice cards require guesses');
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
      await partner.locator('#answer-form').waitFor();
      const sealed = (await state(partner)).game;
      assert.equal(sealed.partnerSubmitted, true);
      assert.equal(sealed.turn, false);
      assert.equal(sealed.token, game.token);
      assert.equal(sealed.card.text, game.card.text);
      assert.equal(sealed.bonus, game.bonus);
      assert.equal(sealed.maxScore, 2 * scored, 'A sealed pick has yet to count toward the score');
      assert.equal(sealed.history.length, round - 1);
      assert.ok(!JSON.stringify(sealed).includes('Private test answer ' + seat + ' ' + round));
      for (const page of [s, m]) {
        assert.equal(await page.locator('.question').textContent(), game.card.text);
        assert.equal(await page.locator('#shuffle:visible, #browse:visible').count(), 0);
        await checkScores(page.locator('#score'), expected);
      }
      await respond(partner, round);
      await partner.locator('#reveal').waitFor();
      await sync(picker);
      await picker.locator('#reveal').waitFor();
      const reveal = picker.locator('#answers');
      if (result) {
        scored++;
        expected = result;
        const selected = await reveal.locator('.picked-answer').allTextContents();
        assert.deepEqual(selected.sort(), [result.S, result.M].map(([pick]) => game.card.choices[pick]).sort());
        assert.equal(await reveal.locator('.choice-line').count(), 2);
      } else {
        assert.equal(await reveal.locator('.choice-line').count(), 0);
        const text = await reveal.innerText();
        assert.ok(text.includes('Private test answer S ' + round));
        assert.ok(text.includes('Private test answer M ' + round));
      }
      const revealed = (await state(picker)).game;
      assert.equal(revealed.score, expected.hits);
      assert.equal(revealed.maxScore, 2 * scored);
      for (const page of [s, m]) {
        await checkScores(page.locator('#score'), expected);
        const summary = page.locator('#answers .round-result');
        if (result) assert.equal(await summary.locator('strong').innerText(), result.tagline);
        else assert.equal(await summary.count(), 0);
      }
      if (round === 4) {
        await m.locator('#score').click();
        const history = m.locator('#past');
        await checkScores(history, expected);
        assert.equal(await history.locator('.compatibility small').innerText(), '1 of 3 picks matched');
        assert.equal(await history.locator('.chemistry small').innerText(), '3 of 6 guesses right');
        await m.keyboard.press('Escape');
      }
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
    assert.equal((await state(s)).game.score, expected.hits);
    for (const page of [s, m]) {
      assert.ok(await page.locator('#score').isHidden());
      await checkScores(page.locator('#final-score'), expected);
      assert.ok(await page.locator('#keep-going').isVisible());
      assert.equal(await page.locator('#keep-going').innerText(), 'Keep going');
      assert.equal(await page.locator('#more-note').innerText(), page === s ? '10 more cards · You pick next' : '10 more cards · S picks next');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await m.reload();
    await checkScores(m.locator('#final-score'), expected);
    await m.locator('#review').click();
    assert.equal(await m.locator('#past details').count(), 10);
    assert.equal(await m.locator('#past .picked-answer').count(), 2 * scored);
    assert.deepEqual(await m.locator('#past .round-result strong').allTextContents(),
      Object.values(quiz).map(result => result.tagline));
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
    await checkScores(replacement.locator('#final-score'), expected);
    await replacement.locator('#menu').click();
    await replacement.locator('#logout').click();
    await replacement.locator('#code').waitFor();
    await unlock(replacement);
    assert.equal((await state(replacement)).seat, 'S');

    // M starts the next set. S still picks the eleventh card, even after recovery.
    const completed = (await state(replacement)).game;
    await m.locator('#keep-going').click();
    await waitingForPick(m, 'S');
    await sync(replacement);
    await replacement.locator('#browse').waitFor();
    for (const page of [replacement, m]) {
      assert.equal(await page.locator('#round').innerText(), 'Card 11 / 20');
      assert.ok(await page.locator('#complete').isHidden());
      await checkScores(page.locator('#score'), expected);
      const resumed = (await state(page)).game;
      assert.deepEqual(resumed.history, completed.history);
      assert.equal(resumed.picker, 'S');
      assert.equal(resumed.turn, page === replacement);
      if (resumed.turn) assert.match(resumed.card.id, /^c(14[1-9]|1[5-7]\d|180)$/);
    }
    await chooseFrom(replacement, 'hinge');
    await respond(replacement, 11);
    await replacement.locator('#waiting').waitFor();
    await sync(m);
    await m.locator('#answer-form').waitFor();
    assert.deepEqual((await state(m)).game.history, completed.history);
    await respond(m, 11);
    await m.locator('#reveal').waitFor();
    assert.equal(await m.locator('#next').innerText(), 'Next card');
    await replacement.reload();
    await replacement.locator('#reveal').waitFor();
    await checkScores(replacement.locator('#score'), expected);
    const continued = (await state(replacement)).game;
    assert.deepEqual(continued.history.slice(0, 10), completed.history);
    assert.equal(continued.history.length, 11);
    assert.equal(continued.history[10].answers.M.text, 'Private test answer M 11');
    assert.equal(continued.nextPicker, 'M');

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
