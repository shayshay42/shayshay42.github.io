const width = 900;
const height = 540;
const maxStrokes = 128;
const maxPoints = 5000;

// The editor and the reveal share the same viewBox and midpoint curves.
function pathData(points) {
  let d = 'M' + points[0] + ' ' + points[1];
  if (points.length === 2) return d + 'l.01 0'; // A tap makes a round dot.
  for (let i = 2; i < points.length - 2; i += 2) {
    const x = points[i], y = points[i + 1];
    d += 'Q' + x + ' ' + y + ' ' + (x + points[i + 2]) / 2 + ' ' + (y + points[i + 3]) / 2;
  }
  return d + 'L' + points.at(-2) + ' ' + points.at(-1);
}

function strokePath(points) {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', pathData(points));
  return path;
}

export function renderDrawing(strokes, label) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
  svg.setAttribute('class', 'sketch');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  svg.append(...strokes.map(strokePath));
  return svg;
}

export function drawingEditor(root, onChange) {
  const events = new AbortController();
  const options = { signal: events.signal };
  const pad = renderDrawing([], 'Draw here with a finger, pen or mouse');
  const tools = document.createElement('div');
  tools.className = 'draw-tools';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  root.append(pad, tools, status);

  let strokes = [];
  let count = 0;
  let pointer = null;
  const past = [];
  const future = [];

  function button(name, action) {
    const control = document.createElement('button');
    control.id = 'draw-' + name.toLowerCase();
    control.type = 'button';
    control.className = 'plain';
    control.textContent = name;
    control.addEventListener('click', action, options);
    tools.append(control);
    return control;
  }

  const undo = button('Undo', () => restore(past, future));
  const redo = button('Redo', () => restore(future, past));
  const clear = button('Clear', () => {
    remember();
    strokes = [];
    count = 0;
    pad.replaceChildren();
    update();
  });

  function full() {
    return strokes.length >= maxStrokes || count >= maxPoints;
  }

  function update() {
    undo.disabled = pointer !== null || !past.length;
    redo.disabled = pointer !== null || !future.length;
    clear.disabled = pointer !== null || !strokes.length;
    status.textContent = pointer === null && full() ? 'Drawing full. Undo or clear to keep drawing.' : '';
    onChange();
  }

  function remember() {
    past.push(strokes);
    if (past.length > maxStrokes) past.shift();
    future.length = 0;
  }

  function restore(from, to) {
    to.push(strokes);
    strokes = from.pop();
    count = strokes.reduce((sum, line) => sum + line.length / 2, 0);
    pad.replaceChildren(...strokes.map(strokePath));
    update();
  }

  function sample(event) {
    const line = strokes.at(-1);
    const rect = pad.getBoundingClientRect();
    const samples = event.getCoalescedEvents?.();
    for (const point of samples?.length ? samples : [event]) {
      if (count >= maxPoints) break;
      const x = Math.round(Math.max(0, Math.min(width, (point.clientX - rect.left) * width / rect.width)));
      const y = Math.round(Math.max(0, Math.min(height, (point.clientY - rect.top) * height / rect.height)));
      if (line.length && Math.hypot(x - line.at(-2), y - line.at(-1)) < 2) continue;
      line.push(x, y);
      count++;
    }
  }

  pad.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || pointer !== null || full()) return;
    pad.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    remember();
    strokes = [...strokes, []];
    sample(event);
    pad.append(strokePath(strokes.at(-1)));
    update();
  }, options);

  function move(event) {
    if (event.pointerId !== pointer || count >= maxPoints) return;
    sample(event);
    pad.lastChild.setAttribute('d', pathData(strokes.at(-1)));
  }
  pad.addEventListener('pointermove', move, options);
  function end(event) {
    if (event.pointerId !== pointer) return;
    if (event.type === 'pointerup') move(event);
    pointer = null;
    update();
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    pad.addEventListener(type, end, options);
  }
  pad.addEventListener('contextmenu', event => event.preventDefault(), options);
  undo.disabled = redo.disabled = clear.disabled = true;

  return {
    value: () => pointer === null && strokes.length ? { drawing: strokes } : null,
    dirty: () => strokes.length > 0,
    destroy() {
      events.abort();
      root.replaceChildren();
      strokes = [];
      past.length = future.length = 0;
    }
  };
}
