const byId = id => document.getElementById(id);
const answer = byId('answer');
const answerForm = byId('answer-form');
const bank = byId('bank-dialog');
const search = byId('search');
const sourceTabs = [...byId('sources').querySelectorAll('[role="tab"]')];
const topics = ['All topics', 'Little things', 'Growing up', 'Stories', 'Getting closer', 'Us'];
let state;
let busy = false;
let polling = false;
let revision = 0;
let bankCards = [];
let source = 'all';
let topic = topics[0];
let pendingSwap;
let previousDraft = '';
let disconnected = false;
let pageActive = true;

function node(tag, text, style) {
  const item = document.createElement(tag);
  if (style) item.className = style;
  if (text) item.textContent = text;
  return item;
}

function clearNotice() {
  byId('notice').hidden = true;
  document.querySelectorAll('.dialog-error').forEach(item => item.remove());
}

function notify(message) {
  clearNotice();
  const modal = document.querySelector('dialog[open]');
  if (modal) {
    const error = node('p', message, 'dialog-error');
    error.setAttribute('role', 'alert');
    modal.append(error);
  } else {
    byId('notice').textContent = message;
    byId('notice').hidden = false;
  }
}

function showDialog(id) {
  clearNotice();
  const dialog = byId(id);
  document.querySelectorAll('dialog[open]').forEach(open => open.close());
  dialog.showModal();
}

async function request(path, data) {
  const options = {
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    headers: { 'X-M-Turns': '1', 'X-M-Bank': '2' }
  };
  if (data) {
    options.method = 'POST';
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(data);
  }
  const response = await fetch('/api/' + path, options);
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || 'Couldn’t finish that. Please try again.');
    error.status = response.status;
    throw error;
  }
  return result;
}

function resetForm() {
  answerForm.reset();
  previousDraft = '';
  byId('draft').hidden = true;
  byId('choice-options').replaceChildren();
  byId('guess-options').replaceChildren();
  byId('submit').disabled = true;
}

function clearPrivateView() {
  document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
  resetForm();
  bankCards = [];
  pendingSwap = undefined;
  search.value = '';
  byId('recovery-key').value = '';
  byId('recover-form').reset();
  for (const id of ['answers', 'cards', 'past', 'score', 'round', 'menu-title', 'final-score', 'pick-status', 'next-picker']) {
    byId(id).replaceChildren();
  }
  document.querySelector('.question').textContent = '';
}

function claimView() {
  const available = state.available || [];
  for (const button of byId('seats').children) {
    button.disabled = !available.includes(button.dataset.seat);
  }
  byId('seat-status').textContent = available.length === 2
    ? 'Choose your initial on this device.'
    : available.length ? 'The other seat is already taken.' : 'Both seats are taken. Use your key to return.';
  byId('open-recover').hidden = available.length === 2;
}

function choices(field, heading, values) {
  const options = node('div', '', 'options');
  values.forEach((value, index) => {
    const label = node('label', '', 'option');
    const radio = node('input', '', 'sr');
    radio.type = 'radio';
    radio.required = true;
    radio.name = field;
    radio.value = index;
    label.append(radio, value);
    options.append(label);
  });
  byId(field + '-options').replaceChildren(node('legend', heading), options);
}

function updateSubmit() {
  const valid = state.game.bonus
    ? answerForm.elements.choice.value && answerForm.elements.guess.value
    : answer.value.trim();
  byId('submit').disabled = busy || !valid;
}

function scoresFor(game, detailed = false) {
  const scores = node('span', '', 'scores');
  function metric(label, percent, detail) {
    const item = node('span', '', label.toLowerCase());
    item.append(node('span', label), node('strong', percent + '%'));
    if (detailed) item.append(node('small', detail));
    scores.append(item);
  }
  const rounds = game.maxScore / 2;
  const picks = rounds === 1 ? (game.matches ? 'Same pick' : 'Different picks')
    : game.matches + ' of ' + rounds + ' picks matched';
  metric('Compatibility', game.compatibility, picks);
  metric('Chemistry', game.chemistry, game.score + ' of ' + game.maxScore + ' guesses right');
  return scores;
}

function answersFor(entry) {
  const fragment = document.createDocumentFragment();
  const values = entry.card.choices;
  if (values) {
    const message = entry.points === 2 ? 'You know each other too well.'
      : entry.matched ? 'Same wavelength.' : 'Opposites attract.';
    const result = node('p', '', 'round-result');
    result.append(node('strong', message),
      (entry.matched ? 'Same pick' : 'Different picks') + ' · ' + entry.points + ' of 2 guesses right');
    fragment.append(result);
  }
  for (const seat of [state.seat, state.seat === 'S' ? 'M' : 'S']) {
    const reply = entry.answers[seat];
    const section = node('section', '', 'response');
    const name = seat === state.seat ? 'You' : seat;
    section.append(node('h3', name));
    if (values && Number.isInteger(reply.choice)) {
      section.append(node('p', values[reply.choice], 'answer-text picked-answer'));
    }
    if (reply.text) section.append(node('p', reply.text, 'answer-text'));
    if (values && Number.isInteger(reply.guess)) {
      const other = seat === 'S' ? 'M' : 'S';
      const hit = reply.guess === entry.answers[other].choice;
      const note = name + ' guessed “' + values[reply.guess] + '”';
      section.append(node('p', note + (hit ? ' · Correct' : ' · Missed'), 'choice-line'));
    }
    fragment.append(section);
  }
  return fragment;
}

function animate(item, name) {
  item.classList.remove(name);
  requestAnimationFrame(() => item.classList.add(name));
}

function playView(lastGame) {
  const { seat, game } = state;
  const other = seat === 'S' ? 'M' : 'S';
  const fresh = !lastGame || game.token !== lastGame.token || game.round !== lastGame.round ||
    game.bonus !== lastGame.bonus;
  const revealed = game.revealed && !game.finished;
  const current = !game.revealed && !game.finished && !game.waitingForPick;
  byId('menu-title').textContent = 'Playing as ' + seat;
  byId('history').disabled = !game.history.length;
  byId('round').textContent = 'Card ' + game.round + ' / 10';
  const score = byId('score');
  score.hidden = !game.maxScore || game.finished;
  if (!score.hidden) score.replaceChildren(scoresFor(game));
  byId('waiting-for-pick').hidden = !game.waitingForPick;
  byId('current').hidden = !current;
  byId('complete').hidden = !game.finished;
  byId('reveal').hidden = !revealed;
  byId('card-actions').hidden = !game.turn;
  answerForm.hidden = !current || game.submitted;
  if (fresh || !game.turn) {
    bank.close();
    byId('swap-dialog').close();
    pendingSwap = undefined;
    bankCards = [];
    byId('cards').replaceChildren();
  }
  if (fresh || !current) {
    const draft = lastGame?.round === game.round && current && !game.submitted && !game.bonus ? answer.value : '';
    resetForm();
    if (draft.trim()) {
      previousDraft = draft;
      byId('draft').hidden = false;
    }
  }
  if (game.waitingForPick) {
    document.querySelector('.question').textContent = '';
    byId('answers').replaceChildren();
    byId('pick-status').textContent = 'Waiting for ' + game.picker + ' to choose a card';
    return;
  }
  if (game.finished) {
    byId('final-score').replaceChildren(game.maxScore ? scoresFor(game, true) : 'Ten stories from each of you.');
    return;
  }
  if (revealed) {
    const entry = game.history.find(item => item.round === game.round);
    const prompt = node('h2', entry.card.text, 'prompt');
    prompt.tabIndex = -1;
    byId('answers').replaceChildren(prompt, answersFor(entry));
    byId('next-picker').hidden = !game.nextPicker;
    byId('next-picker').textContent = game.nextPicker === seat
      ? 'You choose the next card.' : game.nextPicker ? game.nextPicker + ' chooses the next card.' : '';
    byId('next').textContent = game.round === 10 ? 'Finish' : 'Next card';
    if (!lastGame?.revealed) animate(byId('reveal'), 'flip');
    return;
  }
  byId('answers').replaceChildren();
  byId('waiting').hidden = !game.submitted;
  byId('waiting-label').textContent = 'Waiting for ' + other;
  if (game.submitted) resetForm();
  if (fresh) {
    const prompt = document.querySelector('.question');
    prompt.textContent = game.card.text;
    animate(byId('face'), 'deal');
    byId('predictions').hidden = !game.bonus;
    answer.hidden = game.bonus;
    answer.disabled = game.bonus;
    answer.required = !game.bonus;
    if (game.bonus && !game.submitted) {
      choices('choice', 'Your pick', game.card.choices);
      choices('guess', 'Guess ' + other + '’s pick', game.card.choices);
    }
  }
  byId('privacy-note').textContent = game.turn
    ? 'Your turn to choose. Lock in to send the card.' : other + ' has answered. Lock in to reveal both.';
  if (!game.submitted) updateSubmit();
}

function display(next) {
  const old = state;
  const changedSeat = old?.phase !== next.phase || old?.seat !== next.seat;
  if (changedSeat) {
    clearPrivateView();
    clearNotice();
  }
  state = next;
  for (const id of ['loading', 'locked', 'claim', 'play']) byId(id).hidden = id !== next.phase;
  if (next.phase === 'claim') claimView();
  if (next.phase === 'play') {
    playView(changedSeat ? null : old.game);
    if (next.recovery) {
      byId('key-help').textContent = 'Use this key with the shared code to return as ' + next.seat + ' on a new device. It’s shown only once.';
      byId('recovery-key').value = next.recovery;
      byId('copy-key').textContent = 'Copy key';
      showDialog('recovery-dialog');
    }
  }
}

function conceal() {
  // Invalidate any read begun before this document was backgrounded or cached.
  revision++;
  document.body.classList.add('checking');
}

async function refresh() {
  if (document.hidden || !pageActive || busy || polling) return;
  polling = true;
  const marker = revision;
  try {
    const next = await request('state');
    // A response started before a local action cannot overwrite its result.
    if (marker !== revision || document.hidden || !pageActive) return;
    if (disconnected) clearNotice();
    disconnected = false;
    if (JSON.stringify(next) !== JSON.stringify(state)) display(next);
    document.body.classList.remove('checking');
  } catch (error) {
    if (marker !== revision) return;
    if (error.status === 401) {
      display({ phase: 'locked' });
      document.body.classList.remove('checking');
    } else if (!state) {
      document.body.classList.remove('checking');
      byId('loading-label').textContent = 'Couldn’t reach the game.';
      byId('retry').hidden = false;
    } else {
      disconnected = true;
      notify('Reconnecting…');
    }
  } finally {
    polling = false;
    if (marker !== revision && document.body.classList.contains('checking')) refresh();
  }
}

async function submit(path, data) {
  if (busy) return;
  busy = true;
  revision++;
  clearNotice();
  byId('room').setAttribute('aria-busy', 'true');
  byId('submit').disabled = true;
  let recheck = false;
  try {
    const next = await request(path, data);
    // A successful replacement we chose discards our draft. Only a remote swap offers recovery.
    if (path === 'play' && (data.type === 'shuffle' || data.type === 'choose')) answer.value = '';
    display(next);
    if (path === 'play') {
      const current = next.game;
      if (current.finished || current.revealed || data.type !== 'answer') {
        window.scrollTo(0, 0);
        document.querySelector('#play > :not([hidden]) :is(.prompt, #pick-status)')?.focus({ preventScroll: true });
      }
    }
  } catch (error) {
    if (error.status === 401 && path !== 'unlock' && path !== 'recover') display({ phase: 'locked' });
    notify(error.status ? error.message : 'Couldn’t confirm that. Check your connection and try again.');
    recheck = error.status === 409 || !error.status;
  } finally {
    busy = false;
    byId('room').removeAttribute('aria-busy');
    if (state?.phase === 'play' && !answerForm.hidden && !state.game.revealed && !state.game.finished) updateSubmit();
    if (recheck || document.body.classList.contains('checking')) refresh();
  }
}

function replaceCard(data) {
  if (busy || !state.game?.turn) return;
  const game = state.game;
  const action = { ...data, token: game.token };
  if (answer.value.trim() || answerForm.querySelector('input:checked')) {
    pendingSwap = action;
    showDialog('swap-dialog');
  } else {
    // Keep the filters available if the server can't swap the card.
    submit('play', action);
  }
}

function matchingCards() {
  const query = search.value.toLocaleLowerCase().trim();
  return bankCards.filter(card =>
    (source === 'all' || card.source === source) &&
    (topic === topics[0] || card.topic === topic) &&
    card.text.toLocaleLowerCase().includes(query)
  );
}

function renderBank() {
  clearNotice();
  const results = matchingCards();
  const available = results.filter(card => card.status === 'available').length;
  byId('bank-shuffle').disabled = available === 0;
  byId('result-count').textContent = available + ' available out of ' + results.length + ' cards.';
  const buttons = results.map(card => {
    const button = node('button', '', 'bank-card');
    button.type = 'button';
    button.dataset.source = card.source;
    button.dataset.status = card.status;
    button.disabled = card.status !== 'available';
    let label = card.topic;
    if (card.source === 'choice' && source !== 'choice') label += ' · Multiple choice';
    if (card.status === 'played') label += ' · Played';
    if (card.status === 'current') label += ' · Current card';
    button.append(node('span', label, 'bank-topic'), card.text);
    if (!button.disabled) {
      button.addEventListener('click', () => replaceCard({ type: 'choose', cardId: card.id }));
    }
    return button;
  });
  if (!buttons.length) buttons.push(node('p', 'No matching cards. Try another topic or search.', 'empty'));
  byId('cards').replaceChildren(...buttons);
  byId('cards').scrollTop = 0;
}

function selectSource(tab) {
  topic = topics[0];
  for (const button of byId('topics').children) {
    button.setAttribute('aria-pressed', button.textContent === topic);
  }
  byId('topics').scrollLeft = 0;
  source = tab.dataset.source;
  for (const item of sourceTabs) {
    item.setAttribute('aria-selected', item === tab);
    item.tabIndex = item === tab ? 0 : -1;
  }
  byId('bank-panel').setAttribute('aria-labelledby', tab.id);
}

for (const tab of sourceTabs) {
  tab.addEventListener('click', () => {
    selectSource(tab);
    renderBank();
  });
}
byId('sources').addEventListener('keydown', event => {
  const index = sourceTabs.indexOf(event.target);
  if (index < 0) return;
  let next;
  switch (event.key) {
    case 'ArrowRight': next = sourceTabs[(index + 1) % sourceTabs.length]; break;
    case 'ArrowLeft': next = sourceTabs[(index - 1 + sourceTabs.length) % sourceTabs.length]; break;
    case 'Home': next = sourceTabs[0]; break;
    case 'End': next = sourceTabs.at(-1); break;
    default: return;
  }
  event.preventDefault();
  next.focus();
  next.click();
});

async function openBank() {
  if (busy || !state.game.turn) return;
  const token = state.game.token;
  bankCards = [];
  search.value = '';
  byId('topics').replaceChildren();
  selectSource(sourceTabs[0]);
  byId('result-count').textContent = '';
  byId('bank-shuffle').disabled = true;
  byId('cards').replaceChildren(node('p', 'Loading questions…', 'empty'));
  showDialog('bank-dialog');
  try {
    const { cards } = await request('bank');
    if (!bank.open || !state.game?.turn || token !== state.game.token) return;
    bankCards = cards.sort((a, b) => Number(a.status !== 'available') - Number(b.status !== 'available'));
    for (const name of topics) {
      const button = node('button', name);
      button.type = 'button';
      button.setAttribute('aria-pressed', name === topic);
      button.addEventListener('click', () => {
        topic = name;
        for (const item of byId('topics').children) item.setAttribute('aria-pressed', item === button);
        renderBank();
      });
      byId('topics').append(button);
    }
    renderBank();
  } catch (error) {
    if (!bank.open) return;
    bank.close();
    notify(error.status ? error.message : 'Couldn’t load the cards. Try again.');
    refresh();
  }
}

function openHistory() {
  const cards = state.game.history.map(entry => {
    const item = node('details');
    item.append(node('summary', entry.card.text), answersFor(entry));
    return item;
  });
  byId('past').replaceChildren(...cards);
  if (state.game.maxScore) byId('past').prepend(scoresFor(state.game, true));
  showDialog('history-dialog');
  byId('past').scrollTop = 0;
}

for (const close of document.querySelectorAll('.close')) {
  close.addEventListener('click', () => close.closest('dialog').close());
}
byId('unlock-form').addEventListener('submit', event => {
  event.preventDefault();
  const code = byId('code').value.trim();
  byId('code').value = '';
  if (code) submit('unlock', { code });
  else byId('code').focus();
});
for (const button of byId('seats').children) {
  button.addEventListener('click', () => submit('claim', { seat: button.dataset.seat }));
}
byId('open-recover').addEventListener('click', () => {
  for (const option of byId('restore-seat').options) option.disabled = state.available.includes(option.value);
  byId('restore-seat').value = state.available.includes('S') ? 'M' : 'S';
  showDialog('recover-dialog');
});
byId('recover-form').addEventListener('submit', event => {
  event.preventDefault();
  const key = byId('restore-key').value.trim();
  if (key) submit('recover', { seat: byId('restore-seat').value, key });
});
byId('recover-dialog').addEventListener('close', () => byId('recover-form').reset());
byId('recovery-dialog').addEventListener('cancel', event => event.preventDefault());
byId('continue').addEventListener('click', () => {
  byId('recovery-key').value = '';
  delete state.recovery;
  byId('recovery-dialog').close();
});
byId('copy-key').addEventListener('click', async () => {
  const key = byId('recovery-key');
  try {
    await navigator.clipboard.writeText(key.value);
    byId('copy-key').textContent = 'Copied';
  } catch {
    key.focus();
    key.select();
    notify('Copy the selected key to keep it.');
  }
});
answerForm.addEventListener('input', updateSubmit);
answerForm.addEventListener('submit', event => {
  event.preventDefault();
  if (answerForm.hidden) return;
  const data = { type: 'answer', token: state.game.token };
  if (state.game.bonus) {
    if (!answerForm.elements.choice.value || !answerForm.elements.guess.value) return;
    data.choice = Number(answerForm.elements.choice.value);
    data.guess = Number(answerForm.elements.guess.value);
  } else {
    data.text = answer.value.trim();
    if (!data.text) return;
  }
  submit('play', data);
});
byId('restore-draft').addEventListener('click', () => {
  answer.value = previousDraft;
  previousDraft = '';
  byId('draft').hidden = true;
  updateSubmit();
  answer.focus();
});
byId('shuffle').addEventListener('click', () => replaceCard({ type: 'shuffle' }));
byId('browse').addEventListener('click', openBank);
byId('bank-shuffle').addEventListener('click', () => {
  const ids = matchingCards().filter(card => card.status === 'available').map(card => card.id);
  if (ids.length) replaceCard({ type: 'shuffle', ids });
});
search.addEventListener('input', renderBank);
byId('replace').addEventListener('click', () => {
  byId('swap-dialog').close();
  if (pendingSwap) submit('play', { ...pendingSwap, confirm: true });
  pendingSwap = undefined;
});
byId('next').addEventListener('click', () => submit('play', { type: 'next', token: state.game.token }));
byId('menu').addEventListener('click', () => showDialog('menu-dialog'));
byId('score').addEventListener('click', openHistory);
byId('history').addEventListener('click', openHistory);
byId('review').addEventListener('click', openHistory);
byId('new-key').addEventListener('click', () => showDialog('key-dialog'));
byId('confirm-key').addEventListener('click', () => submit('key', {}));
byId('logout').addEventListener('click', () => submit('logout', {}));
byId('delete-game').addEventListener('click', () => showDialog('delete-dialog'));
byId('confirm-delete').addEventListener('click', () => submit('delete', { confirm: true }));
byId('retry').addEventListener('click', refresh);
window.addEventListener('pagehide', () => {
  pageActive = false;
  conceal();
});
window.addEventListener('pageshow', event => {
  pageActive = true;
  if (event.persisted) conceal();
  refresh();
});
window.addEventListener('online', refresh);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) conceal();
  else refresh();
});
setInterval(() => {
  if (state?.phase === 'play' || state?.phase === 'claim' || document.body.classList.contains('checking')) refresh();
}, 4000);
refresh();
