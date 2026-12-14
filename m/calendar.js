import { loadEvents } from './catalog.js?v=5';
import { createPlan } from './plan.js?v=5';
import { renderActivities, timeLabel } from './timetable.js?v=5';

const byId = id => document.getElementById(id);
const filters = document.querySelectorAll('[data-filter]');
const list = byId('activities');
const expanded = new Set();
let listedSlots = [];
let plan;
let catalogSnapshot;
let planHash;
let loading = false;
let filter = 'all';

function daySlots() {
  return [...listedSlots, ...plan.custom].sort((a, b) => a.time.localeCompare(b.time));
}

function render() {
  const slots = daySlots();
  const picked = slots.filter(slot => plan.mine.has(slot.id) || plan.theirs.has(slot.id));
  byId('picks').textContent = 'Picks (' + picked.length + ')';
  for (const button of filters) {
    button.setAttribute('aria-pressed', button.dataset.filter === filter);
  }

  const focused = document.activeElement;
  const view = filter === 'picks' ? picked : slots;
  renderActivities(list, view, filter, plan, expanded);
  const empty = byId('empty');
  empty.hidden = list.childElementCount > 0;
  empty.textContent = filter === 'picks' ? 'Choose a time under All to add your first pick.' : 'No activities here yet.';
  if (!focused.isConnected && focused.id) {
    (byId(focused.id) || byId('picks')).focus({ preventScroll: true });
  }
}

for (const button of filters) {
  button.addEventListener('click', () => {
    if (!plan) return;
    filter = button.dataset.filter;
    render();
    byId('status').textContent = button.textContent + ', ' + list.childElementCount + ' results';
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
}

list.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.book) {
    const sessions = listedSlots.filter(slot => slot.activityId === button.dataset.book);
    byId('booking-title').textContent = sessions[0].venue + ' · Dec 17';
    const links = sessions.map(slot => {
      const link = document.createElement('a');
      link.href = slot.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Book ' + timeLabel(slot.time) + (slot.end ? ' – ' + timeLabel(slot.end) : '') + ' ↗';
      return link;
    });
    byId('booking-times').replaceChildren(...links);
    byId('booking-dialog').showModal();
    return;
  }
  if (button.dataset.expand) {
    const id = button.dataset.expand;
    if (expanded.has(id)) expanded.delete(id);
    else expanded.add(id);
  } else if (button.dataset.slot) {
    const id = button.dataset.slot;
    const checked = button.getAttribute('aria-pressed') !== 'true';
    plan.toggle(id, checked);
    byId('status').textContent = (checked ? 'Picked ' : 'Removed ') + button.getAttribute('aria-label');
  }
  render();
});

byId('suggest').addEventListener('click', () => {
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
  const id = plan.addCustom(17, byId('meet-time').value, title);
  if (!id) return;
  event.currentTarget.reset();
  byId('suggest-dialog').close();
  filter = 'picks';
  render();
  byId('pick-' + id).focus();
  byId('status').textContent = 'Added ' + title + ' to your picks.';
});

function fillShareDialog() {
  byId('share-url').value = plan.shareUrl();
  const picked = daySlots().filter(slot => plan.mine.has(slot.id));
  byId('copy-list').disabled = !picked.length;
  byId('share-text').hidden = true;
  byId('share-text').value = ['Thursday, December 17 · Montréal', ...picked.map(slot =>
    timeLabel(slot.time) + ' — ' + slot.title +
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
  byId('share-help').textContent = 'This preview link opens on this computer. Copy your picks as text to send them elsewhere.';
}

async function refreshCatalog() {
  if (loading) return;
  loading = true;
  try {
    const events = await loadEvents();
    const snapshot = JSON.stringify(events);
    const changed = catalogSnapshot !== snapshot;
    const opening = !plan || planHash !== location.hash;
    byId('catalog-error').hidden = true;
    if (!changed && !opening) return;
    listedSlots = events.map(event => ({ ...event, id: '17-' + event.id }));
    const ids = listedSlots.map(slot => slot.id);
    byId('booking-dialog').close();
    if (opening) {
      plan = createPlan(ids);
      planHash = location.hash;
      filter = plan.shared && (plan.mine.size || plan.theirs.size) ? 'picks' : 'all';
      byId('share-dialog').close();
      byId('suggest-dialog').close();
    } else {
      plan.updateListedSlots(ids);
    }
    render();
    if (byId('share-dialog').open) fillShareDialog();
    catalogSnapshot = snapshot;
    byId('share').disabled = false;
    byId('suggest').disabled = false;
  } catch (error) {
    if (!plan || planHash !== location.hash) byId('catalog-error').hidden = false;
    console.warn('Calendar update failed.', error);
  } finally {
    loading = false;
    list.setAttribute('aria-busy', 'false');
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
