import test from 'node:test';
import assert from 'node:assert/strict';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = (process.env.BASE_URL || 'http://127.0.0.1:4173').replace(/\/$/, '');

async function sharePicks(page) {
  await page.getByRole('button', {name: /^Share picks/}).click();
  const dialog = page.getByRole('dialog');
  const url = await dialog.getByRole('textbox', {name: 'Link to your picks'}).inputValue();
  await dialog.getByRole('button', {name: 'Close share dialog'}).click();
  return url;
}

function block(page, day, time) {
  return page.locator(`#timetable .time-block[data-day="${day}"][data-time="${time}"]`);
}

async function startY(page, day, time) {
  return block(page, day, time).evaluate(node => node.getBoundingClientRect().top);
}

test('the timetable aligns starts across December dates and two people can exchange picks', async () => {
  const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || undefined});
  try {
    const host = await browser.newPage();
    const guest = await browser.newPage({viewport: {width: 320, height: 640}});
    await host.goto(base + '/', {waitUntil: 'domcontentloaded'});
    const entry = host.getByRole('link', {name: /^M .*meetup calendar/i});
    assert.equal(await entry.innerText(), 'M');
    await entry.click();
    await host.getByRole('heading', {name: 'December 2026'}).waitFor();
    const headers = host.locator('#timetable .day-heading');
    await headers.first().waitFor();
    const columns = await headers.evaluateAll(nodes => nodes.map(node => ({
      day: Number(node.dataset.day), x: node.getBoundingClientRect().left
    })));
    assert.deepEqual(columns.map(column => column.day), Array.from({length: 12}, (_, n) => 11 + n));
    assert.ok(columns.every((column, i) => i === 0 || column.x > columns[i - 1].x),
      'All twelve day columns follow one another horizontally');

    const seven = await startY(host, 11, '19:00');
    assert.ok(Math.abs(seven - await startY(host, 15, '19:00')) < 1,
      '7 PM on Friday and Tuesday use the same height');
    const halfHour = await startY(host, 11, '19:30') - seven;
    assert.ok(halfHour > 0);
    assert.ok(Math.abs((await startY(host, 11, '20:00') - seven) - 2 * halfHour) < 1,
      'The vertical scale is proportional to elapsed time');
    const flexible = block(host, 11, 'flex');
    assert.equal(await flexible.count(), 1);
    await flexible.click();
    const details = host.locator('#activity-dialog');
    assert.ok(await details.getByRole('checkbox', {name: /VAV Gallery/}).isVisible());
    assert.ok(await details.getByRole('checkbox', {name: /FOFA Gallery/}).isVisible());
    await host.keyboard.press('Escape');

    await block(host, 11, '19:30').click();
    await details.getByRole('checkbox', {name: /Tout ça/}).check();
    assert.ok(await details.getByRole('checkbox', {name: /Paradise Lost/}).isVisible(),
      'Simultaneous shows are available independently');
    await details.getByRole('button', {name: 'Close activities'}).click();
    await host.getByRole('button', {name: 'Suggest another time', exact: true}).click();
    await host.locator('#meet-day').selectOption('22');
    await host.getByLabel('Activity', {exact: true}).fill('Coffee at the market');
    await host.getByLabel('Montréal time', {exact: true}).fill('10:15');
    await host.getByRole('button', {name: 'Add to picks'}).click();
    await block(host, 22, '10:15').waitFor({state: 'attached'});
    const evening = await startY(host, 11, '19:00');
    const morning = await startY(host, 22, '10:15');
    const currentHalfHour = await startY(host, 11, '19:30') - evening;
    assert.ok(Math.abs(evening - morning - 17.5 * currentHalfHour) < 1,
      'A custom start at 10:15 AM uses the exact minute on the shared axis');
    await block(host, 22, '10:15').click();
    assert.ok(await details.getByRole('checkbox', {name: /Coffee at the market/}).isChecked());
    await host.keyboard.press('Escape');

    const invitation = await sharePicks(host);
    await guest.goto(base + '/m/');
    await guest.getByRole('button', {name: /^View picks/}).waitFor();
    // Both users open incoming links in a tab that already has the calendar loaded.
    await guest.goto(invitation);
    const guestCoffee = guest.getByRole('listitem').filter({hasText: 'Coffee at the market'});
    await guestCoffee.getByText('Their pick', {exact: true}).waitFor();
    assert.equal(await guestCoffee.getByRole('checkbox').isChecked(), false);
    await guestCoffee.getByRole('checkbox').click();
    await guestCoffee.getByText('Both picked', {exact: true}).waitFor();
    assert.ok(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'The shared agenda fits a 320px viewport');

    const reply = await sharePicks(guest);
    await host.goto(reply);
    const hostCoffee = host.getByRole('listitem').filter({hasText: 'Coffee at the market'});
    const hostPlay = host.getByRole('listitem').filter({hasText: 'Tout ça'});
    await hostCoffee.getByText('Both picked', {exact: true}).waitFor();
    await hostPlay.getByText('Your pick', {exact: true}).waitFor();
    await host.reload();
    await hostCoffee.getByText('Both picked', {exact: true}).waitFor();
    assert.ok(await hostPlay.getByRole('checkbox').isChecked());
    await guest.reload();
    await guestCoffee.getByText('Both picked', {exact: true}).waitFor();
    assert.equal(await guest.getByRole('checkbox', {name: /^Tout ça,/}).isChecked(), false);

    await guest.getByRole('button', {name: 'Back to timetable'}).click();
    const timetable = guest.locator('#timetable');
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
    assert.ok(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Only the timetable scrolls horizontally on mobile');
  } finally {
    await browser.close();
  }
});
