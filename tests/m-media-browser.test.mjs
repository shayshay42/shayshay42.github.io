import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { maxPcmBytes, wav } from '../m/game/wav.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const stage = process.env.M_GAME_STAGE;
const code = randomUUID();

async function claim(page, base, seat) {
  await page.goto(base);
  await page.locator('#code').fill(code);
  await page.locator('#unlock-form button').click();
  await page.locator('[data-seat="' + seat + '"]').click();
  await page.locator('#continue').click();
}

async function game(page) {
  return page.evaluate(async () => {
    const response = await fetch('/api/state', { headers: { 'X-M-Turns': '1' } });
    return (await response.json()).game;
  });
}

async function checkAccess(page, id, expected) {
  const status = await page.evaluate(async id => (await fetch('/api/media/' + id)).status, id);
  assert.equal(status, expected);
}

async function draw(page) {
  const pad = page.locator('#draw-editor svg.sketch');
  const submit = page.locator('#submit');
  await pad.tap();
  assert.ok(await submit.isEnabled());
  await page.locator('#draw-undo').click();
  assert.ok(await submit.isDisabled());
  await page.locator('#draw-redo').click();
  assert.ok(await submit.isEnabled());
  await page.locator('#draw-clear').click();
  assert.ok(await submit.isDisabled());
  await pad.scrollIntoViewIfNeeded();
  const {x, y, width, height} = await pad.boundingBox();
  await page.mouse.move(x + width / 4, y + height / 4);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.75, y + height * 0.75, {steps: 6});
  await page.mouse.up();
  assert.match(await pad.locator('path').getAttribute('d'), /L/);
  if (await page.locator('#shuffle').isVisible()) {
    await page.locator('#shuffle').click();
    await page.locator('#swap-dialog .close').click();
    assert.equal(await pad.locator('path').count(), 1);
  }
}

async function play(audio) {
  const duration = await audio.evaluate(async player => {
    player.muted = true;
    await player.play();
    player.pause();
    return player.duration;
  });
  assert.ok(duration >= 0.25 && duration <= 12);
}

async function record(page) {
  if (await page.locator('#use-text').isVisible()) {
    await page.locator('#use-text').click();
    assert.ok(await page.locator('#answer').isVisible());
    await page.locator('#use-media').click();
  }
  const record = page.locator('#sound-record');
  await record.click();
  await record.filter({hasText: /stop/i}).waitFor();
  assert.ok(await page.locator('#submit').isDisabled());
  await page.waitForTimeout(900); // Capture a short sample from Chromium's synthetic microphone.
  await record.click();
  await page.locator('#sound-preview').waitFor();
  await play(page.locator('#sound-preview'));
  if (await page.locator('#shuffle').isVisible()) {
    await record.click();
    assert.ok(await page.locator('#submit').isDisabled());
    const fullClip = Buffer.from(wav(new Uint8Array(maxPcmBytes)));
    await page.locator('#sound-file').setInputFiles({ name: 'test.wav', mimeType: 'audio/wav', buffer: fullClip });
    await page.locator('#sound-preview').waitFor();
    await play(page.locator('#sound-preview'));
  }
}

async function checkPair(container, format) {
  const replies = container.locator(format === 'draw' ? 'svg.sketch[role="img"]' : 'audio');
  await replies.nth(1).waitFor();
  assert.equal(await replies.count(), 2);
  if (format === 'draw') assert.equal(await replies.locator('path').count(), 2);
  else await play(replies.first());
}

test('drawings and sounds stay sealed, replay from history and disappear after deletion', {skip: !stage}, async t => {
  // The fixture owns an isolated local pair, including its storage and microphone.
  const { unstable_dev } = createRequire(join(stage, 'package.json'))('wrangler');
  const worker = await unstable_dev(join(stage, 'server/worker.js'), {
    config: join(stage, 'wrangler.jsonc'), local: true, persist: false, ip: '127.0.0.1', port: 0,
    vars: { ACCESS_DIGEST: createHash('sha256').update(code.replaceAll('-', '').toUpperCase()).digest('hex') },
    experimental: { disableExperimentalWarning: true, watch: false, disableDevRegistry: true }
  });
  t.after(() => worker.stop());
  const base = 'http://127.0.0.1:' + worker.port;
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || undefined,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
  });
  try {
    const mobile = async width => {
      const page = await browser.newPage({viewport: {width, height: 740}, hasTouch: true, isMobile: true});
      page.setDefaultTimeout(10000);
      return page;
    };
    const [s, m, guest] = await Promise.all([mobile(390), mobile(320), mobile(375)]);
    await guest.goto(base);
    await claim(s, base, 'S');
    await claim(m, base, 'M');
    const ids = [];
    for (const [format, picker, other, first, reply] of [['draw', s, m, 'S', draw], ['sound', m, s, 'M', record]]) {
      await picker.locator('#browse').click();
      await picker.locator('.bank-card').first().waitFor();
      await picker.locator('#source-' + format).click();
      assert.equal(await picker.locator('.bank-card').count(), 10);
      await picker.locator('.bank-card:enabled').first().click();
      await picker.locator('#bank-dialog').waitFor({state: 'hidden'});
      const current = await game(picker);
      assert.equal(current.card.format, format);
      assert.equal((await game(other)).card, null);
      for (const page of [picker, other]) {
        if (page === other) await page.reload();
        await page.locator('#answer-form').waitFor();
        assert.ok(await page.locator('#submit').isDisabled());
        assert.ok(await page.locator('#answer').isHidden());
        assert.equal(await page.locator('#use-text').isVisible(), page === other);
        await reply(page);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.locator('#submit').click();
        if (page === picker) {
          await page.locator('#waiting').waitFor();
          const id = current.token + '-' + first;
          const sealed = await game(other);
          assert.equal(sealed.history.length, current.round - 1);
          assert.ok(!JSON.stringify(sealed).includes(id));
          await checkAccess(other, id, 404);
        }
      }
      await other.locator('#reveal').waitFor();
      await picker.reload();
      for (const page of [picker, other]) {
        await checkPair(page.locator('#answers'), format);
        assert.ok(await page.locator('#score').isHidden());
      }
      const revealed = await game(other);
      assert.equal(revealed.compatibility, null);
      assert.equal(revealed.chemistry, null);
      const entry = revealed.history.at(-1);
      assert.equal(entry.card.format, format);
      for (const seat of ['S', 'M']) {
        const id = current.token + '-' + seat;
        ids.push(id);
        assert.equal(entry.answers[seat].media, id);
        assert.ok(!('drawing' in entry.answers[seat] || 'sound' in entry.answers[seat]));
        await checkAccess(other, id, 200);
        await checkAccess(guest, id, 401);
        if (format === 'sound' && seat === first) {
          const ranges = await other.evaluate(async id => {
            const get = range => fetch('/api/media/' + id, {headers: {Range: range}});
            const head = await get('bytes=0-3');
            const beyond = await get('bytes=999999-');
            return [head.status, head.headers.get('content-range'), await head.text(), beyond.status];
          }, id);
          assert.deepEqual(ranges, [206, 'bytes 0-3/' + (maxPcmBytes + 44), 'RIFF', 416]);
        }
      }
      for (const page of [s, m]) {
        await page.locator('#next').click();
        await page.locator('#reveal').waitFor({state: 'hidden'});
      }
    }
    await s.reload();
    await s.locator('#menu').click();
    await s.locator('#history').click();
    for (const [index, format] of ['draw', 'sound'].entries()) {
      const item = s.locator('#past details').nth(index);
      await item.locator('summary').click();
      await checkPair(item, format);
    }
    await s.keyboard.press('Escape');
    await s.locator('#menu').click();
    await s.locator('#delete-game').click();
    await s.locator('#confirm-delete').click();
    await s.locator('#locked').waitFor();
    for (const id of ids) await checkAccess(m, id, 401);
    await claim(s, base, 'S');
    for (const id of ids) await checkAccess(s, id, 404);
  } finally {
    await browser.close();
  }
});
