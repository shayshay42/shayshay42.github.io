import { categoryLabel, categoryOf, colorTimeBlock } from './categories.js?v=2';

const weekday = new Intl.DateTimeFormat('en-CA', { weekday: 'short', timeZone: 'UTC' });

function node(tag, className, text) {
  const item = document.createElement(tag);
  item.className = className;
  if (text !== undefined) item.textContent = text;
  return item;
}

function startMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return 60 * hours + minutes;
}

function layoutDay(day, slots) {
  const groups = new Map();
  for (const slot of slots) {
    if (slot.day !== day) continue;
    if (!groups.has(slot.time)) groups.set(slot.time, []);
    groups.get(slot.time).push(slot);
  }
  const flexible = groups.get(null) ?? [];
  groups.delete(null);
  const blocks = Array.from(groups, ([time, activities]) => ({
    time, activities, start: startMinutes(time)
  })).sort((a, b) => a.start - b.start);

  // Near starts need side-by-side lanes. Each independent run can use the full day width.
  let lanes = 1;
  for (let first = 0; first < blocks.length;) {
    const laneEnds = [];
    let end = first;
    let runEnd = blocks[first].start;
    do {
      const block = blocks[end];
      let lane = laneEnds.findIndex(minute => minute <= block.start);
      if (lane < 0) lane = laneEnds.length;
      block.lane = lane;
      // A button occupies 32 px, with 4 px clearance, on the 72 px/hour axis.
      runEnd = block.start + 30;
      laneEnds[lane] = runEnd;
      end++;
    } while (end < blocks.length && blocks[end].start < runEnd);
    for (let i = first; i < end; i++) blocks[i].laneCount = laneEnds.length;
    lanes = Math.max(lanes, laneEnds.length);
    first = end;
  }
  return { day, blocks, flexible, lanes };
}

export function renderTimetable({ container, slots, firstDay, lastDay, plan, dateLabel, timeLabel, onOpen }) {
  const days = Array.from({ length: lastDay - firstDay + 1 }, (_, i) => layoutDay(firstDay + i, slots));
  let startHour = 13;
  let endHour = 21;
  for (const { blocks } of days) {
    if (!blocks.length) continue;
    startHour = Math.min(startHour, Math.floor(blocks[0].start / 60));
    endHour = Math.max(endHour, Math.ceil(blocks[blocks.length - 1].start / 60));
  }
  const grid = node('div', 'schedule-grid');
  grid.style.setProperty('--hours', endHour - startHour);
  const laneTotal = days.reduce((total, entry) => total + entry.lanes, 0);
  grid.style.minWidth = 'calc(var(--axis-width) + var(--day-width) * ' + laneTotal + ')';
  grid.style.gridTemplateColumns = ['var(--axis-width)', ...days.map(({ lanes }) =>
    'minmax(calc(var(--day-width) * ' + lanes + '), ' + lanes + 'fr)'
  )].join(' ');

  function activityButton(activities) {
    const { day, time, title } = activities[0];
    const button = node('button', 'time-block ' + (time ? 'timed-block' : 'flex-block'));
    button.type = 'button';
    button.dataset.day = day;
    button.dataset.time = time ?? 'flex';
    button.setAttribute('aria-haspopup', 'dialog');
    colorTimeBlock(button, activities);
    button.append(node('span', 'block-name', title));
    if (activities.length > 1) button.append(node('span', 'block-count', '+' + (activities.length - 1)));

    const matched = activities.some(slot => plan.mine.has(slot.id) && plan.theirs.has(slot.id));
    const mine = activities.some(slot => plan.mine.has(slot.id));
    const theirs = activities.some(slot => plan.theirs.has(slot.id));
    const pick = matched ? 'both' : mine && theirs ? 'separate' : mine ? 'mine' : theirs ? 'theirs' : '';
    const shortStatus = { both: 'Both', separate: 'Split', mine: 'You', theirs: 'Them' };
    if (pick) {
      button.dataset.pick = pick;
      button.append(node('span', 'block-pick', shortStatus[pick]));
    }
    const names = activities.map(slot => slot.title + ' (' + categoryLabel(categoryOf(slot)) + ')').join(' / ');
    const label = dateLabel(day) + ', ' + timeLabel(time) + ' — ' + names;
    const status = matched ? ' · Shared pick' : mine && theirs ? ' · Separate picks' : mine ? ' · Your pick' : theirs ? ' · Their pick' : '';
    button.title = label + status;
    button.setAttribute('aria-label', button.title);
    button.addEventListener('click', () => onOpen(activities, button));
    return button;
  }

  grid.append(node('div', 'axis-heading', 'Time'));
  for (const { day } of days) {
    const heading = node('h3', 'day-heading');
    heading.id = 'schedule-day-' + day;
    heading.dataset.day = day;
    heading.setAttribute('aria-label', dateLabel(day));
    heading.append(node('span', 'weekday-name', weekday.format(new Date(Date.UTC(2026, 11, day)))),
      node('span', 'day-number', day));
    grid.append(heading);
  }
  if (days.some(({ flexible }) => flexible.length > 0)) {
    grid.append(node('div', 'flex-heading', 'Flexible'));
    for (const { flexible } of days) {
      const cell = node('div', 'flex-cell');
      if (flexible.length) cell.append(activityButton(flexible));
      grid.append(cell);
    }
  }

  const axis = node('div', 'time-axis');
  for (let hour = startHour; hour <= endHour; hour++) {
    const time = String(hour % 24).padStart(2, '0') + ':00';
    const tick = node('span', 'hour-label', timeLabel(time).replace(':00', ''));
    tick.dataset.time = time;
    tick.style.top = 'calc(var(--hour-height) * ' + (hour - startHour) + ')';
    axis.append(tick);
  }
  grid.append(axis);
  for (const { day, blocks } of days) {
    const track = node('div', 'day-track');
    track.dataset.day = day;
    track.setAttribute('role', 'group');
    track.setAttribute('aria-labelledby', 'schedule-day-' + day);
    for (const block of blocks) {
      const button = activityButton(block.activities);
      button.style.top = 'calc(var(--hour-height) * ' + ((block.start - startHour * 60) / 60) + ')';
      button.style.left = 'calc(' + (100 * block.lane / block.laneCount) + '% + 4px)';
      button.style.width = 'calc(' + (100 / block.laneCount) + '% - 8px)';
      track.append(button);
    }
    grid.append(track);
  }
  container.replaceChildren(grid);
}
