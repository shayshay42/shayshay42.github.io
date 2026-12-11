import { loadEvents } from './catalog.js';
import { createPlan } from './plan.js?v=2';
import { renderTimetable } from './timetable.js?v=2';
import { categoryOf, categoryBadge, renderCategoryLegend } from './categories.js?v=2';

const byId = id => document.getElementById(id);
const firstDay = 11;
const lastDay = 22;
let listedSlots = [];
let slotIds = [];
let plan;
let catalogSnapshot;
let planHash;
let loading = false;
const dateFormat = new Intl.DateTimeFormat('en-CA', {
  weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC'
});
const today = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Toronto'
}).format(new Date());
let day = today.startsWith('2026-12-')
  ? Math.max(firstDay, Math.min(lastDay, Number(today.slice(-2)))) : firstDay;
let comparing = false;
let openGroup;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function dateLabel(dayNumber) {
  return dateFormat.format(new Date(Date.UTC(2026, 11, dayNumber)));
}

function timeLabel(time) {
  if (!time) return 'Flexible';
  const [hours, minutes] = time.split(':').map(Number);
  return (hours % 12 || 12) + ':' + String(minutes).padStart(2, '0') + (hours < 12 ? ' AM' : ' PM');
}

function daySlots() {
  return [...listedSlots, ...plan.custom].sort((a, b) =>
    a.day - b.day || (a.time || '24:00').localeCompare(b.time || '24:00') || a.title.localeCompare(b.title)
  );
}

function slotRow(slot) {
  const selected = plan.mine.has(slot.id);
  const partnerSelected = plan.theirs.has(slot.id);
  const row = element('li', 'slot');
  const info = element('div');
  const input = element('input');
  input.type = 'checkbox';
  input.id = 'pick-' + slot.id;
  input.checked = selected;
  input.setAttribute('aria-label', [slot.title, dateLabel(slot.day), timeLabel(slot.time)].join(', '));
  const title = element('label', 'slot-title', slot.title);
  title.htmlFor = input.id;
  info.append(title, categoryBadge(categoryOf(slot)));
  const meta = element('span', 'slot-meta');
  if (slot.url) {
    const link = element('a', '', slot.venue);
    link.href = slot.url;
    meta.append(link, ' · ', slot.detail);
  } else {
    meta.textContent = 'Suggested time';
  }
  info.append(meta);
  if (partnerSelected || (comparing && selected)) {
    const state = partnerSelected ? (selected ? 'Both picked' : 'Their pick') : 'Your pick';
    const indicator = element('span', 'pick-state', state);
    indicator.id = 'state-' + slot.id;
    input.setAttribute('aria-describedby', indicator.id);
    info.append(indicator);
  }
  const pick = element('label', 'pick');
  pick.append(input);
  input.addEventListener('change', () => {
    plan.toggle(slot.id, input.checked);
    render();
    (byId(input.id) || byId('switch-view')).focus({ preventScroll: true });
    byId('status').textContent = (plan.mine.has(slot.id) ? 'Picked ' : 'Removed ') + slot.title;
  });
  row.append(element('span', 'slot-time', timeLabel(slot.time)), info, pick);
  return row;
}

function listFor(slots) {
  const list = element('ul', 'slot-list');
  list.append(...slots.map(slotRow));
  return list;
}

function timeBlock(slot) {
  return byId('timetable').querySelector('.time-block[data-day="' + slot.day + '"][data-time="' + (slot.time || 'flex') + '"]');
}

function openActivities(group) {
  openGroup = group;
  const slot = group[0];
  day = slot.day;
  byId('activity-heading').textContent = dateLabel(day) + ' · ' + timeLabel(slot.time);
  byId('activity-options').replaceChildren(listFor(group));
  byId('activity-dialog').showModal();
}

byId('activity-dialog').addEventListener('close', () => {
  if (openGroup) timeBlock(openGroup[0])?.focus({ preventScroll: true });
  openGroup = undefined;
  byId('activity-options').replaceChildren();
});

function updateArrows() {
  const grid = byId('timetable');
  const maxScroll = grid.scrollWidth - grid.clientWidth;
  byId('scroll-days').hidden = comparing || maxScroll < 2;
  byId('earlier').disabled = grid.scrollLeft < 1;
  byId('later').disabled = grid.scrollLeft >= maxScroll - 1;
}

function scrollDays(direction) {
  const grid = byId('timetable');
  const axis = grid.querySelector('.time-axis').getBoundingClientRect().width;
  grid.scrollBy({ left: direction * (grid.clientWidth - axis) });
}
byId('earlier').addEventListener('click', () => scrollDays(-1));
byId('later').addEventListener('click', () => scrollDays(1));
byId('timetable').addEventListener('scroll', updateArrows, { passive: true });
new ResizeObserver(updateArrows).observe(byId('timetable'));

function render() {
  const slots = daySlots();
  const picked = slots.filter(slot => plan.mine.has(slot.id) || plan.theirs.has(slot.id));
  byId('switch-view').textContent = comparing ? 'Back to timetable' : 'View picks (' + picked.length + ')';
  byId('switch-view').setAttribute('aria-pressed', comparing);
  byId('agenda-title').hidden = !comparing;
  byId('agenda-title').textContent = comparing ? (plan.shared ? 'Our picks' : 'Your picks') : '';

  const agenda = byId('agenda');
  agenda.hidden = !comparing;
  agenda.replaceChildren();
  const grid = byId('timetable');
  grid.hidden = comparing;
  byId('category-legend').hidden = comparing;
  if (comparing) {
    for (const d of new Set(picked.map(slot => slot.day))) {
      agenda.append(element('h3', 'pick-date', dateLabel(d)), listFor(picked.filter(slot => slot.day === d)));
    }
    if (!picked.length) agenda.append(element('p', 'empty', 'Select an activity in the timetable to make your first pick.'));
  } else {
    renderCategoryLegend(byId('category-legend'), slots.map(categoryOf));
    renderTimetable({ container: grid, slots, firstDay, lastDay, plan, dateLabel, timeLabel, onOpen: openActivities });
    if (openGroup && byId('activity-dialog').open) byId('activity-options').replaceChildren(listFor(openGroup));
  }
  updateArrows();
}

byId('switch-view').addEventListener('click', () => {
  comparing = !comparing;
  render();
});

for (let d = firstDay; d <= lastDay; d++) {
  byId('meet-day').add(new Option(dateLabel(d), String(d)));
}
byId('suggest').addEventListener('click', () => {
  byId('meet-day').value = String(day);
  byId('suggest-dialog').showModal();
  byId('activity').focus();
});

byId('suggest-form').addEventListener('submit', event => {
  event.preventDefault();
  const activity = byId('activity');
  const title = activity.value.trim();
  if (!title) {
    activity.value = '';
    activity.reportValidity();
    return;
  }
  day = Number(byId('meet-day').value);
  const time = byId('meet-time').value;
  const id = plan.addCustom(day, time, title);
  if (!id) {
    byId('status').textContent = 'Could not add that time.';
    return;
  }
  event.currentTarget.reset();
  byId('suggest-dialog').close();
  comparing = false;
  render();
  const block = timeBlock({ day, time });
  block.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  block.focus({ preventScroll: true });
  byId('status').textContent = 'Added ' + title + ' to your picks.';
});

function fillShareDialog() {
  byId('share-url').value = plan.shareUrl();
  const picked = daySlots().filter(slot => plan.mine.has(slot.id));
  byId('copy-list').disabled = !picked.length;
  byId('share-text').hidden = true;
  byId('share-text').value = ['My picks for Montréal · December 2026', ...picked.map(slot =>
    dateLabel(slot.day) + ' · ' + timeLabel(slot.time) + ' — ' + slot.title +
      (slot.venue ? ' (' + slot.venue + ')' : '')
  )].join('\n');
  byId('copy-status').textContent = '';
}
byId('share').addEventListener('click', () => {
  fillShareDialog();
  byId('share-dialog').showModal();
  byId('copy').focus();
});
async function copyField(id, success) {
  const field = byId(id);
  try {
    await navigator.clipboard.writeText(field.value);
    byId('copy-status').textContent = success;
  } catch {
    field.hidden = false;
    field.focus();
    field.select();
    byId('copy-status').textContent = 'Copy the selected text to share it.';
  }
}
byId('copy').addEventListener('click', () => copyField('share-url', 'Link copied.'));
byId('copy-list').addEventListener('click', () => copyField('share-text', 'Picks copied.'));

if (['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)) {
  byId('share-help').textContent = 'This preview link opens on this computer. To send your dates and activities to someone else, copy your picks as text.';
}

function openPlan() {
  comparing = plan.shared && (plan.mine.size > 0 || plan.theirs.size > 0);
  byId('share-dialog').close();
  byId('activity-dialog').close();
  byId('suggest-dialog').close();
  render();
}

async function refreshCatalog() {
  if (loading) return;
  loading = true;
  try {
    const events = await loadEvents();
    const snapshot = JSON.stringify(events);
    const changed = catalogSnapshot !== snapshot;
    if (changed) {
      listedSlots = events.flatMap(event => event.days.map(day => ({
        ...event, day, id: day + '-' + event.id
      })));
      slotIds = listedSlots.map(slot => slot.id);
      catalogSnapshot = snapshot;
    }
    byId('catalog-error').hidden = true;
    if (!plan || planHash !== location.hash) {
      plan = createPlan(slotIds);
      planHash = location.hash;
      for (const id of ['share', 'suggest', 'switch-view']) byId(id).disabled = false;
      openPlan();
      return;
    }
    if (!changed) return;

    plan.updateListedSlots(slotIds);
    const focused = document.activeElement;
    if (openGroup && byId('activity-dialog').open) {
      const current = openGroup[0];
      const group = daySlots().filter(slot => slot.day === current.day && slot.time === current.time);
      openGroup = group.length ? group : undefined;
      if (!openGroup) byId('activity-dialog').close();
    }
    render();
    if (byId('share-dialog').open) fillShareDialog();
    if (!focused.isConnected) {
      const replacement = focused.id ? byId(focused.id) : focused.matches('.time-block')
        ? timeBlock({ day: focused.dataset.day, time: focused.dataset.time }) : null;
      replacement?.focus({ preventScroll: true });
    }
  } catch (error) {
    if (!plan || planHash !== location.hash) byId('catalog-error').hidden = false;
    console.warn('Calendar update failed.', error);
  } finally {
    loading = false;
  }
}

function refreshWhenVisible() {
  if (!document.hidden) refreshCatalog();
}
byId('retry').addEventListener('click', refreshCatalog);
window.addEventListener('hashchange', refreshCatalog);
window.addEventListener('pageshow', event => { if (event.persisted) refreshCatalog(); });
window.addEventListener('online', refreshWhenVisible);
window.addEventListener('focus', refreshWhenVisible);
document.addEventListener('visibilitychange', refreshWhenVisible);
window.setInterval(refreshWhenVisible, 5 * 60 * 1000);
refreshCatalog();
