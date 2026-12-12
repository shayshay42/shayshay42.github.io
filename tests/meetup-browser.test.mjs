import test from 'node:test';
import assert from 'node:assert/strict';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = (process.env.BASE_URL || 'http://127.0.0.1:4173').replace(/\/$/, '');

function block(page, day, time) {
  return page.locator(`#timetable .time-block[data-day="${day}"][data-time="${time}"]`);
}

async function copyPicksLink(page) {
  // Capture what the Copy link button writes without touching the system clipboard.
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

test('an open calendar replaces outdated listings and keeps both people’s remaining picks', async () => {
  const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || undefined});
  try {
    const page = await browser.newPage();
    const current = await (await page.request.get(base + '/m/events.json')).json();
    const retired = [
      {id: 'fofa', title: 'FOFA Gallery', category: 'art', day: 11, time: null},
      {id: 'vav', title: 'VAV Gallery', category: 'art', day: 11, time: null},
      {id: 'puces-pop', title: 'Puces POP', category: 'market', day: 11, time: '15:00'},
      {id: 'disco-patin', title: 'Disco skating', category: 'active', day: 19, time: '20:00'}
    ];
    let catalog = [...current, ...retired.map(({day, time, ...event}) => ({
      ...event, venue: 'Former venue', detail: 'Former listing', url: 'https://example.org', slots: [{time, days: [day]}]
    }))];
    const requests = [];
    await page.route(/\/m\/events\.json(?:\?|$)/, route => {
      requests.push(route.request().url());
      return route.fulfill({json: catalog});
    });

    const coffee = {id: 'c-1234567890abcdef', day: 22, time: '10:15', title: 'Coffee together'};
    const oldPicks = [...retired.map(e => e.day + '-' + e.id), '12-dogma', coffee.id];
    const invitation = {version: 1, id: 'fee1cafe11223344', side: 0, custom: [coffee],
      votes: [{rev: 1, picks: oldPicks}, {rev: -1, picks: []}]};
    const url = base + '/m/#m=' + Buffer.from(JSON.stringify(invitation)).toString('base64url');
    await page.goto(url);
    const agenda = page.locator('#agenda');
    for (const event of retired) await agenda.getByText(event.title, {exact: true}).waitFor();
    await agenda.getByRole('checkbox', {name: /DOGMA/}).check();
    await agenda.getByRole('checkbox', {name: /Coffee together/}).check();
    await page.getByRole('button', {name: 'Back to timetable'}).click();
    await block(page, 11, 'flex').click();
    const dialog = page.locator('#activity-dialog');
    await dialog.getByText('FOFA Gallery', {exact: true}).waitFor();

    catalog = current;
    const lastUrl = requests.at(-1);
    const timeOrigin = await page.evaluate(() => performance.timeOrigin);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true})));
    await block(page, 11, 'flex').waitFor({state: 'detached'});
    assert.notEqual(requests.at(-1), lastUrl, 'Refreshing bypasses the older CDN cache entry');
    assert.equal(await page.evaluate(() => performance.timeOrigin), timeOrigin, 'The current tab updates in place');
    assert.equal(page.url(), url);
    const labels = await page.locator('.time-block').evaluateAll(nodes => nodes.map(n => n.ariaLabel).join('\n'));
    for (const event of retired) assert.ok(!labels.includes(event.title), event.title);
    await dialog.getByRole('checkbox', {name: /FOFA|VAV/}).waitFor({state: 'hidden'});
    await page.getByRole('button', {name: /^View picks/}).click();
    assert.equal(await agenda.getByRole('checkbox').count(), 2);
    assert.equal(await agenda.getByText('Both picked', {exact: true}).count(), 2);
    assert.ok(await agenda.getByRole('checkbox', {name: /DOGMA/}).isChecked());
    assert.ok(await agenda.getByRole('checkbox', {name: /Coffee together/}).isChecked());
  } finally {
    await browser.close();
  }
});

test('the four ticketed outings are selectable at their advertised meetup times', async () => {
  const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || undefined});
  try {
    const page = await browser.newPage();
    await page.goto(base + '/m/');
    const outings = [
      {title: /DOGMA/i, day: 12, time: '15:00', category: 'circus', source: /(^|\.)usine-c\.(com|tuxedobillet\.com)$/},
      {title: /Sovereign Stitches/i, day: 16, time: '18:00', category: 'fashion', source: /(^|\.)musee-mccord-stewart\.ca$/},
      {title: /Le Vent du Nord/i, day: 17, time: '20:00', category: 'music', source: /(^|\.)(osm\.ca|placedesarts\.com)$/},
      {title: /Nutcracker|Casse-Noisette/i, day: 22, time: '19:30', category: 'dance', source: /(^|\.)(placedesarts|grandsballets)\.com$/}
    ];
    const timetable = page.locator('#timetable');
    const dialog = page.locator('#activity-dialog');
    for (const outing of outings) {
      const matching = timetable.getByRole('button', {name: outing.title});
      await matching.first().waitFor();
      assert.equal(await matching.count(), 1, 'Only the selected occurrence is listed for ' + outing.title);
      await block(page, outing.day, outing.time).click();
      const row = dialog.getByRole('listitem').filter({hasText: outing.title});
      assert.equal(await row.locator('.category-badge').getAttribute('data-category'), outing.category);
      const url = new URL(await row.getByRole('link').getAttribute('href'));
      assert.equal(url.protocol, 'https:');
      assert.match(url.hostname, outing.source);
      if (outing.category === 'fashion') assert.match(await row.innerText(), /suggested/i);
      await row.getByRole('checkbox').check();
      await page.keyboard.press('Escape');
    }
    await page.getByRole('button', {name: /^View picks/}).click();
    assert.equal(await page.locator('#agenda :checked').count(), outings.length);
  } finally {
    await browser.close();
  }
});

async function startY(page, day, time) {
  return block(page, day, time).evaluate(node => node.getBoundingClientRect().top);
}

test('the timetable aligns dates, remembers picks and shares them between two visitors', async () => {
  const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || undefined});
  try {
    const host = await browser.newPage();
    await host.goto(base + '/', {waitUntil: 'domcontentloaded'});
    const entry = host.getByRole('link', {name: /^M .*meetup calendar/i});
    assert.equal(await entry.innerText(), 'M');
    await entry.click();
    await host.getByRole('heading', {name: 'Meetup calendar'}).waitFor();
    const unicorn = host.getByRole('img', {name: /unicorn/i});
    assert.ok(await unicorn.isVisible());
    const drawing = await unicorn.boundingBox();
    const planner = await host.locator('.planner').boundingBox();
    assert.ok(Math.abs(drawing.x + drawing.width / 2 - planner.x - planner.width / 2) < 2,
      'The unicorn is centered above the timetable');
    assert.equal(await host.getByRole('link', {name: /notebook/i}).count(), 0);
    const headers = host.locator('#timetable .day-heading');
    await headers.first().waitFor();
    const columns = await headers.evaluateAll(nodes => nodes.map(node => ({
      day: Number(node.dataset.day), x: node.getBoundingClientRect().left
    })));
    assert.deepEqual(columns.map(column => column.day), Array.from({length: 12}, (_, n) => 11 + n));
    assert.ok(columns.every((column, i) => i === 0 || column.x > columns[i - 1].x),
      'All twelve day columns follow one another horizontally');

    const sevenThirty = await startY(host, 11, '19:30');
    assert.ok(Math.abs(sevenThirty - await startY(host, 15, '19:30')) < 1,
      '7:30 PM on Friday and Tuesday use the same height');
    const halfHour = await startY(host, 11, '20:00') - sevenThirty;
    assert.ok(halfHour > 0);
    assert.ok(Math.abs((await startY(host, 11, '20:30') - sevenThirty) - 2 * halfHour) < 1,
      'The vertical scale is proportional to elapsed time');
    assert.equal(await host.locator('.flex-heading:visible, .flex-cell:visible').count(), 0,
      'The timetable omits the flexible row when all remaining activities have start times');

    await block(host, 15, '19:30').click();
    const details = host.locator('#activity-dialog');
    await details.getByRole('checkbox', {name: /Tout ça/}).check();
    assert.ok(await details.getByRole('checkbox', {name: /KiT!/}).isVisible(),
      'Simultaneous shows are available independently');
    await details.getByRole('button', {name: 'Close activities'}).click();
    await host.getByRole('button', {name: 'Suggest another time', exact: true}).click();
    await host.locator('#meet-day').selectOption('22');
    await host.getByLabel('Activity', {exact: true}).fill('Coffee at the market');
    await host.getByLabel('Montréal time', {exact: true}).fill('10:15');
    await host.getByRole('button', {name: 'Add to picks'}).click();
    await block(host, 22, '10:15').waitFor({state: 'attached'});
    const evening = await startY(host, 11, '19:30');
    const morning = await startY(host, 22, '10:15');
    const currentHalfHour = await startY(host, 11, '20:00') - evening;
    assert.ok(Math.abs(evening - morning - 18.5 * currentHalfHour) < 1,
      'A custom start at 10:15 AM uses the exact minute on the shared axis');
    await block(host, 22, '10:15').click();
    assert.ok(await details.getByRole('checkbox', {name: /Coffee at the market/}).isChecked());
    await host.keyboard.press('Escape');

    await host.setViewportSize({width: 320, height: 640});
    await host.reload();
    await host.getByRole('button', {name: /^View picks/}).click();
    const hostCoffee = host.getByRole('listitem').filter({hasText: 'Coffee at the market'});
    const hostPlay = host.getByRole('listitem').filter({hasText: 'Tout ça'});
    await hostCoffee.getByText('Your pick', {exact: true}).waitFor();
    await hostPlay.getByText('Your pick', {exact: true}).waitFor();
    assert.ok(await hostCoffee.getByRole('checkbox').isChecked());
    assert.ok(await hostPlay.getByRole('checkbox').isChecked());
    assert.ok(await host.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'The picks agenda fits a 320px viewport');

    const invitation = await copyPicksLink(host);
    const guest = await browser.newPage({viewport: {width: 320, height: 640}});
    await guest.goto(invitation);
    const guestCoffee = guest.locator('#agenda li').filter({hasText: 'Coffee at the market'});
    await guestCoffee.getByText('Their pick', {exact: true}).waitFor();
    assert.equal(await guestCoffee.getByRole('checkbox').isChecked(), false);
    await guestCoffee.getByRole('checkbox').check();
    await guestCoffee.getByText('Both picked', {exact: true}).waitFor();
    const reply = await copyPicksLink(guest);
    assert.notEqual(reply, invitation);
    await host.goto(reply);
    await hostCoffee.getByText('Both picked', {exact: true}).waitFor();
    await hostPlay.getByText('Your pick', {exact: true}).waitFor();

    await host.getByRole('button', {name: 'Back to timetable'}).click();
    const timetable = host.locator('#timetable');
    const lastDay = timetable.locator('.day-heading[data-day="22"]');
    const hourLabel = timetable.locator('.time-axis .hour-label').last();
    await timetable.evaluate(node => node.scrollTo({left: 0, top: 0, behavior: 'instant'}));
    const firstLabelX = (await hourLabel.boundingBox()).x;
    const scroll = await timetable.evaluate(node => {
      node.scrollTo({left: node.scrollWidth, top: node.scrollHeight, behavior: 'instant'});
      return {left: node.scrollLeft, top: node.scrollTop};
    });
    assert.ok(scroll.left > 0, 'The mobile timetable can scroll horizontally to the last date');
    const frame = await timetable.boundingBox();
    const heading = await lastDay.boundingBox();
    assert.ok(heading.x >= frame.x && heading.x + heading.width <= frame.x + frame.width + 1,
      'December 22 is visible at the end of the timetable');
    assert.ok(scroll.top > 0 && heading.y >= frame.y && heading.y < frame.y + 12,
      'The date header stays visible when scrolling through the timetable');
    const label = await hourLabel.boundingBox();
    assert.ok(Math.abs(label.x - firstLabelX) < 1 && label.x >= frame.x,
      'The hour labels stay pinned to the left as the date columns scroll');
    assert.ok(await host.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Only the timetable scrolls horizontally on mobile');
  } finally {
    await browser.close();
  }
});

test('removed listings drop out of shared plans while the viewing and category colors persist', async () => {
  const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || undefined});
  try {
    const page = await browser.newPage();
    const removedSlots = [
      '11-danses', '13-danses-stream', '12-drypoint', '16-crafterhours', '18-puces-pop',
      '19-infinite-zine', '19-giri-kedaton', '19-disco-patin', '21-mitaine-perdue',
      '22-drink-and-draw', '22-paruline', '15-le-cid', '11-printemps', '11-paradise-lost',
      '13-noel', '11-vav', '11-fofa'
    ];
    const oldPlan = {version: 1, id: '0ddca11e11223344', side: 0, custom: [], votes: [
      {rev: 1, picks: [...removedSlots, '11-zagazow', '13-lignes-de-fuite']}, {rev: -1, picks: []}
    ]};
    const hash = Buffer.from(JSON.stringify(oldPlan)).toString('base64url');
    await page.goto(base + '/m/');
    await block(page, 11, '19:30').waitFor();
    await page.goto(base + '/m/#m=' + hash);
    const picks = page.locator('#agenda');
    await picks.getByText('Zagazow', {exact: true}).waitFor();
    await picks.getByText('Lignes de fuite — VIEWING', {exact: true}).waitFor();
    assert.equal(await picks.getByRole('checkbox').count(), 2, 'Removed activities are dropped from old picks');
    await page.getByRole('button', {name: 'Back to timetable'}).click();

    const catalog = await (await page.request.get(base + '/m/events.json')).json();
    const listedIds = catalog.map(event => event.id);
    for (const slot of removedSlots) assert.ok(!listedIds.includes(slot.slice(3)), slot);

    const legend = page.locator('#category-legend');
    const viewing = block(page, 13, '18:00');
    assert.match(await viewing.getAttribute('aria-label'), /viewing/i);
    assert.equal(await viewing.getAttribute('data-categories'), 'fashion');
    const swatch = legend.getByText('Fashion', {exact: true});
    const fashionColor = await swatch.evaluate(node => getComputedStyle(node, '::before').backgroundColor);
    assert.match(fashionColor, /^rgb\(/, 'The fashion swatch has an opaque fill');
    const channels = fashionColor.match(/\d+/g).map(Number);
    assert.ok(Math.min(...channels) >= 160 && Math.max(...channels) > Math.min(...channels),
      'Fashion has a light, chromatic pastel swatch');
    assert.equal(await viewing.evaluate(node => getComputedStyle(node).backgroundColor), fashionColor);
    await viewing.click();
    const details = page.locator('#activity-dialog');
    await details.getByText('Fashion', {exact: true}).waitFor();
    const url = await details.getByRole('link').getAttribute('href');
    assert.match(url, /^https:\/\/lignesdefuite\.studio\/(?:fr\/)?happenings\/events\/viewing\/?$/);
    await page.keyboard.press('Escape');

    const mixed = block(page, 11, '20:00');
    const categories = (await mixed.getAttribute('data-categories')).split(' ').sort();
    assert.deepEqual(categories, ['comedy', 'theatre']);
    const bands = await mixed.evaluate(node => getComputedStyle(node).backgroundImage);
    for (const name of ['Theatre', 'Comedy']) {
      const color = await legend.getByText(name, {exact: true}).evaluate(node =>
        getComputedStyle(node, '::before').backgroundColor);
      assert.ok(bands.includes(color), name + ' has its own band on the simultaneous time slot');
    }
    await mixed.click();
    await details.getByRole('listitem').filter({hasText: 'Suzanne va sortir'}).getByText('Theatre', {exact: true}).waitFor();
    await details.getByRole('listitem').filter({hasText: 'Zagazow'}).getByText('Comedy', {exact: true}).waitFor();
    await details.getByRole('checkbox', {name: /Zagazow/}).check();
    await page.keyboard.press('Escape');
    assert.equal(await mixed.getAttribute('data-pick'), 'both');
    assert.equal(await mixed.evaluate(node => getComputedStyle(node).backgroundImage), bands,
      'Showing a shared pick preserves both category colors');
  } finally {
    await browser.close();
  }
});
