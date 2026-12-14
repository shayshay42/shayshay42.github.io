import { categoryOf } from './categories.js?v=5';

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function timeLabel(time) {
  const [hour, minutes] = time.split(':');
  return (Number(hour) % 12 || 12) + ':' + minutes + (Number(hour) < 12 ? ' AM' : ' PM');
}

function durationLabel(slot) {
  if (!slot.end) return '';
  const minutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const length = minutes(slot.end) - minutes(slot.time);
  const hours = Math.floor(length / 60);
  const rest = length % 60;
  return [hours && hours + ' hr', rest && rest + ' min'].filter(Boolean).join(' ');
}

function option(slot, plan) {
  const mine = plan.mine.has(slot.id);
  const theirs = plan.theirs.has(slot.id);
  const label = timeLabel(slot.time);
  const button = element('button', 'time-option');
  button.type = 'button';
  button.id = 'pick-' + slot.id;
  button.dataset.time = slot.time;
  button.dataset.slot = slot.id;
  button.setAttribute('aria-pressed', mine);
  const symbol = element('span', 'mark', mine ? '✓' : '+');
  symbol.setAttribute('aria-hidden', 'true');
  button.append(symbol, label);
  let state = '';
  if (theirs) {
    state = mine ? 'Both picked' : 'Their pick';
    button.append(element('span', 'match', state));
  }
  if (slot.soldOut && !mine) {
    button.disabled = true;
    symbol.remove();
  }
  button.setAttribute('aria-label', [slot.title, label, state, slot.soldOut && 'Sold out'].filter(Boolean).join(', '));
  return button;
}

function sessionChoices(slots, plan, expanded) {
  const choices = element('div', 'times');
  const id = slots[0].activityId;
  const collapsible = slots.length > 4;
  const open = expanded.has(id);
  // Show the start, middle and end of a long booking window, plus any existing picks.
  const preview = new Set([0, Math.floor((slots.length - 1) / 2), slots.length - 1]);
  let extra = 0;
  slots.forEach((slot, index) => {
    if (collapsible && !preview.has(index) && !plan.mine.has(slot.id) && !plan.theirs.has(slot.id)) {
      extra++;
      if (!open) return;
    }
    choices.append(option(slot, plan));
  });
  if (extra) {
    const more = element('button', 'more-times', open ? 'Fewer times' : extra + ' more');
    more.type = 'button';
    more.dataset.expand = id;
    more.id = 'expand-' + id;
    more.setAttribute('aria-expanded', open);
    choices.append(more);
  }
  return choices;
}

function activityRow(slots, plan, expanded) {
  const first = slots[0];
  const category = categoryOf(first);
  const row = element('li', 'activity');
  row.dataset.id = first.activityId || first.id;
  row.style.setProperty('--tint', category.color);
  const heading = element('div', 'activity-heading');
  const name = element('h2', 'activity-title', first.title);
  const summary = element('span', 'activity-summary');
  summary.append(element('span', 'category', category.label));
  if (first.end) summary.append(element('span', 'duration', durationLabel(first)));
  heading.append(name, summary);
  row.append(heading);

  if (first.venue) {
    const venue = element('p', 'venue', first.venue);
    if (first.address) venue.append(' · ', first.address);
    row.append(venue, element('p', 'description', first.detail));
    row.append(element('span', 'price', first.soldOut ? 'Sold out' : first.price));

    const picked = slots.filter(slot => plan.mine.has(slot.id));
    const session = picked.length === 1 ? picked[0] : first;
    const chooseTime = picked.length !== 1 && slots.some(slot => slot.url !== first.url);
    if (chooseTime) {
      const choose = element('button', 'booking', 'Book…');
      choose.type = 'button';
      choose.dataset.book = first.activityId;
      choose.setAttribute('aria-haspopup', 'dialog');
      choose.setAttribute('aria-label', 'Book a time at ' + first.venue);
      row.append(choose);
    } else {
      const booking = element('a', 'booking', first.soldOut ? 'Check returns' : 'Book');
      booking.href = session.url;
      booking.target = '_blank';
      booking.rel = 'noopener noreferrer';
      booking.setAttribute('aria-label', booking.textContent + ' · ' + first.title +
        (slots.length === 1 || picked.length === 1 ? ', ' + timeLabel(session.time) : ''));
      const arrow = element('span', 'external', '↗');
      arrow.setAttribute('aria-hidden', 'true');
      booking.append(' ', arrow);
      row.append(booking);
    }
  }
  row.append(sessionChoices(slots, plan, expanded));
  return row;
}

export function renderActivities(container, slots, filter, plan, expanded) {
  // Group the available starts together. A shortlist shows each chosen time in order.
  const groups = new Map();
  for (const slot of slots) {
    const handsOn = categoryOf(slot).handsOn;
    if (filter === 'hands' && !handsOn) continue;
    if (filter === 'shows' && (handsOn || !slot.venue)) continue;
    const key = filter === 'picks' ? slot.id : slot.activityId || slot.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(slot);
  }
  const rows = Array.from(groups.values(), group => activityRow(group, plan, expanded));
  container.replaceChildren(...rows);
}
