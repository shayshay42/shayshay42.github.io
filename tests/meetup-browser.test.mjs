import test from 'node:test';
import assert from 'node:assert/strict';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = (process.env.BASE_URL || 'http://127.0.0.1:4173').replace(/\/$/, '');

function activity(page, id) {
  return page.locator(`#activities .activity[data-id="${id}"]`);
}

function option(row, time) {
  return row.locator(`button.time-option[data-time="${time}"]`);
}

async function copyPicksLink(page) {
  // Capture the link without writing to the system clipboard.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {writeText: async text => { window.copiedPicks = text; }}
    });
  });
  await page.getByRole('button', {name: /^Share picks/i}).click();
  const dialog = page.locator('#share-dialog');
  await dialog.getByRole('button', {name: 'Copy link'}).click();
  const link = await page.evaluate(() => window.copiedPicks);
  assert.equal(link, await dialog.locator('#share-url').inputValue());
  await page.keyboard.press('Escape');
  return link;
}

test('M opens Thursday’s activities with separate studio and show filters', async () => {
  const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || undefined});
  try {
    const page = await browser.newPage({viewport: {width: 320, height: 700}});
    await page.goto(base + '/', {waitUntil: 'domcontentloaded'});
    const entry = page.locator('.meetup-entry a');
    assert.equal(await entry.innerText(), 'M');
    await entry.click();
    await page.getByRole('heading', {name: /Thursday.*17/i, level: 1}).waitFor();
    assert.ok(await page.getByRole('img', {name: /unicorn/i}).isVisible());
    assert.equal(await page.getByRole('link', {name: /notebook/i}).count(), 0);
    assert.equal(await page.locator('#timetable, #meet-day').count(), 0);

    const pottery = activity(page, 'faiseurs');
    await pottery.waitFor();
    assert.match(await pottery.innerText(), /Les Faiseurs/);
    const times = await pottery.locator('.time-option').evaluateAll(nodes => nodes.map(n => n.dataset.time));
    assert.deepEqual(times, ['10:00', '13:30', '18:00']);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    await page.getByRole('button', {name: /^Hands-on/i}).click();
    for (const id of ['faiseurs', 'lezard', 'livart', 'figura', 'esencia', 'artchaos']) {
      assert.ok(await activity(page, id).isVisible(), id);
    }
    assert.ok(await activity(page, 'kit').isHidden());
    await page.getByRole('button', {name: /^Shows/i}).click();
    for (const id of ['sat-dinner', 'upstairs', 'heredis', 'chouinard', 'comedy-nest', 'ikiru', 'kit', 'vent-du-nord']) {
      assert.ok(await activity(page, id).isVisible(), id);
    }
    assert.ok(await pottery.isHidden());
    await page.getByRole('button', {name: /^All\b/i}).click();
    await option(pottery, '18:00').click();
    assert.equal(await option(pottery, '10:00').getAttribute('aria-pressed'), 'false');
    await page.getByRole('button', {name: /^Picks/i}).click();
    await page.locator('#activities a[href*="variant=56140440371491"]').first().waitFor();
    assert.equal(await page.locator('#activities .time-option:visible').count(), 1,
      'A pick includes only the selected session and its own booking link');
  } finally {
    await browser.close();
  }
});

test('two visitors compare a specific session and a suggested Thursday time', async () => {
  const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || undefined});
  try {
    const host = await browser.newPage();
    await host.goto(base + '/m/');
    const wheel = option(activity(host, 'faiseurs'), '13:30');
    await wheel.click();
    await host.getByRole('button', {name: /Suggest/i}).click();
    await host.locator('#activity').fill('Café after pottery');
    await host.locator('#meet-time').fill('16:15');
    await host.getByRole('button', {name: 'Add to picks'}).click();
    await host.reload();
    await wheel.waitFor();
    assert.equal(await wheel.getAttribute('aria-pressed'), 'true');
    const coffee = option(host.locator('#activities'), '16:15');
    assert.equal(await coffee.getAttribute('aria-pressed'), 'true');

    const invitation = await copyPicksLink(host);
    const guest = await browser.newPage({viewport: {width: 320, height: 640}});
    await guest.goto(invitation);
    const guestCoffee = option(guest.locator('#activities'), '16:15');
    await guestCoffee.waitFor();
    assert.match(await guestCoffee.innerText(), /Their pick/i);
    assert.equal(await guestCoffee.getAttribute('aria-pressed'), 'false');
    await guestCoffee.click();
    assert.match(await guestCoffee.innerText(), /Both picked/i);
    assert.ok(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const reply = await copyPicksLink(guest);
    assert.notEqual(reply, invitation);
    await host.goto(reply);
    await coffee.filter({hasText: /Both picked/i}).waitFor();
    assert.equal(await wheel.getAttribute('aria-pressed'), 'true');
    assert.doesNotMatch(await wheel.innerText(), /Both picked/i);
  } finally {
    await browser.close();
  }
});

test('old plans and refreshed listings keep only valid Thursday picks', async () => {
  const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || undefined});
  try {
    const page = await browser.newPage();
    const response = await page.request.get(base + '/m/events.json?test=' + Date.now());
    assert.ok(response.ok());
    const current = await response.json();
    assert.ok(current.length > 0);
    assert.ok(current.every(event => event.slots.every(slot =>
      slot.days.length === 1 && slot.days[0] === 17)), 'Every listing is for Thursday');
    const retired = {
      id: 'former', title: 'Former show', venue: 'Former venue', category: 'theatre',
      url: 'https://example.org', price: '$25 each', detail: 'Retired listing',
      address: 'Montréal', slots: [{time: '17:00', days: [17]}]
    };
    let catalog = [retired, ...current];
    const requests = [];
    await page.route(/\/m\/events\.json(?:\?|$)/, route => {
      requests.push(route.request().url());
      return route.fulfill({json: catalog});
    });

    const coffee = {id: 'c-1234567890abcdef', day: 17, time: '10:15', title: 'Thursday coffee'};
    const old = {id: 'c-1234567890abcde0', day: 22, time: '11:00', title: 'Tuesday coffee'};
    const invitation = {
      version: 1, id: 'fee1cafe11223344', side: 0, custom: [coffee, old],
      votes: [{rev: 1, picks: ['17-former', '17-kit', '12-dogma', old.id, coffee.id]}, {rev: -1, picks: []}]
    };
    const url = base + '/m/#m=' + Buffer.from(JSON.stringify(invitation)).toString('base64url');
    await page.goto(url);
    await activity(page, 'former').waitFor();
    assert.doesNotMatch(await page.locator('#activities').innerText(), /DOGMA|Tuesday coffee/i);
    const show = option(activity(page, 'kit'), '19:30');
    await show.click();
    const lastUrl = requests.at(-1);
    const timeOrigin = await page.evaluate(() => performance.timeOrigin);
    catalog = current;
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true})));
    await activity(page, 'former').waitFor({state: 'detached'});
    assert.notEqual(requests.at(-1), lastUrl);
    assert.equal(await page.evaluate(() => performance.timeOrigin), timeOrigin);
    assert.equal(page.url(), url);
    assert.match(await show.innerText(), /Both picked/i);
    assert.match(await page.locator('#activities').innerText(), /Thursday coffee/);
    const share = new URL(await copyPicksLink(page));
    const saved = JSON.parse(Buffer.from(share.hash.slice(3), 'base64url').toString());
    assert.deepEqual(saved.custom, [coffee]);
    assert.deepEqual(saved.votes[0].picks.sort(), ['17-kit', coffee.id].sort());
  } finally {
    await browser.close();
  }
});
