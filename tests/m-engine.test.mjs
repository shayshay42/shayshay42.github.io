import assert from 'node:assert/strict';
import test from 'node:test';
import { act, bank, enableTurns, newGame, project } from '../m/server/engine.js';

const topics = ['Little things', 'Growing up', 'Stories', 'Getting closer', 'Us'];
const deck = Array.from({ length: 60 }, (_, index) => ({
  id: 'c' + String(index + 1).padStart(2, '0'),
  text: 'Test card ' + (index + 1),
  topic: topics[index % topics.length],
  choices: ['A', 'B', 'C', 'D'],
  source: 'test-only'
}));

function send(game, seat, type, fields = {}) {
  act(game, seat, { type, token: project(game, seat, deck).token, ...fields }, deck);
}

function reject(game, seat, status, type, fields) {
  const before = structuredClone(game);
  assert.throws(() => send(game, seat, type, fields), { status });
  assert.deepEqual(game, before);
}

test('both players answer the same prompt, with independent reveal and next-card cursors', () => {
  const game = newGame(deck, 'S');
  const first = project(game, 'S', deck);
  const other = project(game, 'M', deck);
  assert.equal(other.card, null);
  assert.equal(other.token, null);
  assert.equal(other.waitingForPick, true);
  assert.equal(first.card.choices, null);
  assert.notEqual(first.turn, other.turn);
  reject(game, 'S', 400, 'answer', { text: '   ' });
  reject(game, 'S', 400, 'answer', { text: 'a'.repeat(1201) });
  reject(game, 'S', 400, 'answer', { text: 'Test', choice: 0, guess: 1 });
  send(game, 'S', 'answer', { text: '  sealed reply  ' });
  assert.equal(project(game, 'S', deck).submitted, true);
  const waiting = project(game, 'M', deck);
  assert.equal(waiting.partnerSubmitted, true);
  assert.deepEqual(waiting.card, first.card);
  assert.equal(waiting.waitingForPick, false);
  assert.equal(waiting.token, first.token);
  assert.doesNotMatch(JSON.stringify(waiting), /sealed reply/);
  assert.equal(waiting.history.length, 0);
  reject(game, 'S', 409, 'answer', { text: 'Overwritten' });
  reject(game, 'S', 409, 'next');
  send(game, 'M', 'answer', { text: 'second reply', token: waiting.token });
  const reveal = project(game, 'M', deck);
  assert.equal(reveal.revealed, true);
  assert.equal(reveal.history[0].answers.S.text, 'sealed reply');
  assert.equal(reveal.history[0].answers.M.text, 'second reply');
  assert.deepEqual(bank(game, 'S', deck), []);
  reject(game, 'M', 409, 'shuffle', { confirm: true });
  send(game, 'M', 'next');
  reject(game, 'M', 409, 'next', { token: first.token });
  send(game, 'M', 'answer', { text: 'second round secret' });
  assert.equal(project(game, 'S', deck).revealed, true);
  assert.doesNotMatch(JSON.stringify(project(game, 'S', deck)), /second round secret/);
  send(game, 'S', 'next');
  assert.equal(project(game, 'S', deck).turn, !first.turn);
  assert.equal(project(game, 'M', deck).token, project(game, 'S', deck).token);
  assert.equal(project(game, 'S', deck).partnerSubmitted, true);
});

test('only one player sees candidates, and no swap can erase a locked answer', () => {
  const game = newGame(deck, 'M');
  const first = project(game, 'M', deck);
  const hidden = project(game, 'S', deck);
  const choices = bank(game, 'M', deck);
  assert.equal(choices.length, deck.length - 1);
  assert.deepEqual(Object.keys(choices[0]).sort(), ['id', 'text', 'topic']);
  assert.deepEqual(bank(game, 'S', deck), []);
  const futureId = game.order[1];
  reject(game, 'S', 403, 'choose', { cardId: futureId });
  reject(game, 'S', 403, 'shuffle', { token: first.token });
  reject(game, 'S', 403, 'answer', { token: first.token, text: 'Too early' });
  reject(game, 'M', 409, 'choose', { cardId: first.card.id });
  send(game, 'M', 'choose', { cardId: futureId });
  assert.equal(project(game, 'M', deck).card.id, futureId);
  assert.deepEqual(project(game, 'S', deck), hidden);
  reject(game, 'M', 409, 'shuffle', { token: first.token });
  send(game, 'M', 'shuffle');
  const replacement = project(game, 'M', deck);
  assert.deepEqual(project(game, 'S', deck), hidden);
  assert.equal(replacement.round, 1);
  assert.equal(replacement.turn, true);
  assert.equal(replacement.score, 0);
  for (const id of [first.card.id, futureId, replacement.card.id]) {
    assert.ok(!bank(game, 'M', deck).some(card => card.id === id));
  }
  send(game, 'M', 'answer', { text: 'replacement' });
  for (const seat of ['S', 'M']) {
    assert.deepEqual(bank(game, seat, deck), []);
    reject(game, seat, 409, 'shuffle', { confirm: true });
    reject(game, seat, 409, 'choose', { confirm: true, cardId: 'c40' });
  }
  assert.deepEqual(project(game, 'S', deck).card, replacement.card);
  reject(game, 'S', 409, 'answer', { token: first.token, text: 'Old card' });
  send(game, 'S', 'answer', { text: 'answer' });
  send(game, 'M', 'next');
  assert.equal(project(game, 'M', deck).waitingForPick, true);
  send(game, 'S', 'next');
  assert.notEqual(project(game, 'S', deck).card.id, futureId);
});

test('a larger bank preserves the current game and limits shuffles to fresh matches', () => {
  const game = newGame(deck, 'S');
  const before = project(game, 'S', deck);
  const expanded = [
    ...deck.map((card, i) => ({ ...card, source: i < 10 ? 'pdf' : card.source })),
    ...deck.slice(0, 10).map(card => ({ ...card, id: 'new-' + card.id, source: 'hinge' }))
  ];
  assert.deepEqual(project(game, 'S', expanded), before);
  assert.deepEqual(bank(game, 'M', expanded, true), []);
  const full = bank(game, 'S', expanded, true);
  assert.equal(full.length, 70);
  assert.equal(full.filter(card => card.source === 'pdf').length, 10);
  assert.equal(full.filter(card => card.source === 'hinge').length, 10);
  assert.equal(full.find(card => card.status === 'current').id, before.card.id);
  const play = (type, fields = {}) => act(game, 'S', {
    type, token: project(game, 'S', expanded).token, ...fields
  }, expanded);
  const ids = ['new-c01', 'new-c02'];
  play('shuffle', { ids });
  const first = project(game, 'S', expanded).card.id;
  assert.ok(ids.includes(first));
  play('shuffle', { ids });
  const second = project(game, 'S', expanded).card.id;
  assert.ok(ids.includes(second) && first !== second);
  assert.throws(() => play('shuffle', { ids }), { status: 409 });
  assert.throws(() => play('shuffle', { ids: [] }), { status: 400 });
  assert.equal(project(game, 'S', expanded).card.id, second);
  // Explicit selection can recover a skipped card. Random draws still exclude it.
  play('choose', { cardId: first });
  assert.equal(project(game, 'S', expanded).card.id, first);
  play('answer', { text: 'A' });
  assert.deepEqual(bank(game, 'S', expanded, true), []);
  act(game, 'M', { type: 'answer', token: project(game, 'M', expanded).token, text: 'B' }, expanded);
  act(game, 'M', { type: 'next', token: project(game, 'M', expanded).token }, expanded);
  const next = bank(game, 'M', expanded, true);
  assert.equal(next.find(card => card.id === first).status, 'played');
  assert.equal(next.find(card => card.id === second).status, 'available');
  assert.throws(() => act(game, 'M', {
    type: 'choose', token: project(game, 'M', expanded).token, cardId: first
  }, expanded), { status: 409 });
});

test('the person who locked a legacy card keeps that turn even if the other had the bank', () => {
  const game = newGame(deck, 'M');
  delete game.turnBased;
  game.skipped = ['c11', 'c12', 'c13'];
  game.rounds[0].id = 'c14';
  game.rounds[0].answers.S = { text: 'Already locked', choice: null, guess: null };
  const oldRound = structuredClone(game.rounds[0]);
  enableTurns(game, 'M');
  assert.deepEqual(game.rounds[0], oldRound);
  assert.deepEqual(game.skipped, ['c11', 'c12', 'c13']);
  const responder = project(game, 'M', deck);
  assert.equal(responder.card.id, oldRound.id);
  assert.equal(responder.turn, false);
  assert.equal(responder.nextPicker, 'M');
  assert.doesNotMatch(JSON.stringify(responder), /Already locked/);
  reject(game, 'M', 409, 'shuffle', { confirm: true });
  send(game, 'M', 'answer', { text: 'Just answered' });
  assert.equal(project(game, 'M', deck).history[0].answers.S.text, 'Already locked');
  send(game, 'S', 'next');
  enableTurns(game, 'M');
  assert.equal(project(game, 'S', deck).waitingForPick, true);
  send(game, 'M', 'next');
  assert.equal(project(game, 'M', deck).turn, true);
});

test('existing completed guesses retain their scores and a pending written reply stays private', () => {
  const game = newGame(deck, 'S');
  for (let round = 1; round <= 5; round++) {
    const current = game.rounds.at(-1);
    current.answers = {
      S: { text: 'first reply', choice: null, guess: null },
      M: { text: 'second reply', choice: null, guess: null }
    };
    if (round === 3) {
      current.answers.S = { text: 'earlier S', choice: 1, guess: 2 };
      current.answers.M = { text: 'earlier M', choice: 2, guess: 0 };
    }
    send(game, 'S', 'next');
    send(game, 'M', 'next');
  }
  game.rounds.at(-1).answers.M = { text: 'sealed before update', choice: 1, guess: 0 };
  const next = project(game, 'S', deck);
  assert.equal(next.bonus, false);
  assert.equal(next.card.choices, null);
  assert.doesNotMatch(JSON.stringify(next), /sealed before update/);
  assert.equal(next.maxScore, 2);
  assert.equal(next.score, 1);
  assert.equal(next.compatibility, 0);
  assert.equal(next.chemistry, 50);
  assert.deepEqual(next.history[2].card.choices, deck[0].choices);
  assert.equal(next.history[2].answers.M.text, 'earlier M');
  send(game, 'S', 'answer', { text: 'written after update' });
  const reveal = project(game, 'M', deck);
  assert.equal(reveal.history[5].card.choices, null);
  assert.deepEqual(reveal.history[5].answers.M, { text: 'sealed before update' });
  assert.equal(reveal.score, 1);
  assert.equal(reveal.maxScore, 2);
  assert.equal(reveal.compatibility, 0);
  assert.equal(reveal.chemistry, 50);
});

test('a choice card alone requires guessing, even outside a former bonus round', () => {
  const cards = [...deck, { ...deck[0], id: 'mc-test', format: 'choice', source: 'original' }];
  const game = newGame(cards, 'S');
  const question = bank(game, 'S', cards, true).find(card => card.source === 'choice');
  assert.equal(question.id, 'mc-test');
  act(game, 'S', { type: 'choose', token: game.rounds[0].token, cardId: question.id }, cards);
  const state = project(game, 'S', cards);
  assert.equal(state.bonus, true);
  assert.equal(state.maxScore, 0);
  assert.equal(project(game, 'M', cards).bonus, false);
  assert.equal(state.card.choices.length, 4);
  const answer = (seat, fields) => act(game, seat, { type: 'answer', token: state.token, ...fields }, cards);
  for (const invalid of [undefined, null, -1, 4, '1', 2.5]) {
    assert.throws(() => answer('S', { choice: 0, guess: invalid }), { status: 400 });
    assert.throws(() => answer('S', { choice: invalid, guess: 1 }), { status: 400 });
  }
  answer('S', { choice: 0, guess: 3 });
  const waiting = project(game, 'M', cards);
  assert.equal(waiting.bonus, true);
  assert.deepEqual(waiting.history, []);
  assert.equal(waiting.score, 0);
  assert.equal(waiting.maxScore, 0);
  assert.equal(waiting.compatibility, null);
  assert.equal(waiting.chemistry, null);
  answer('M', { choice: 3, guess: 0 });
  const revealed = project(game, 'S', cards);
  assert.equal(revealed.score, 2);
  assert.equal(revealed.maxScore, 2);
  assert.equal(revealed.compatibility, 0);
  assert.equal(revealed.chemistry, 100);
  assert.equal(revealed.history[0].answers.S.choice, 0);
  assert.throws(() => answer('M', { choice: 1, guess: 3 }), { status: 409 });
});

test('both players see shared pick and prediction rates only after each reveal', () => {
  const cards = deck.map(card => ({ ...card, format: 'choice' }));
  const game = newGame(cards, 'S');
  const play = (seat, type, fields) => act(game, seat, {
    type, token: project(game, seat, cards).token, ...fields
  }, cards);
  const check = (compatibility, chemistry) => {
    for (const seat of ['S', 'M']) {
      const state = project(game, seat, cards);
      assert.equal(state.compatibility, compatibility);
      assert.equal(state.chemistry, chemistry);
    }
  };
  check(null, null);
  play('S', 'answer', { choice: 0, guess: 3 });
  play('M', 'answer', { choice: 0, guess: 2 });
  check(100, 0);
  play('M', 'next');
  play('M', 'answer', { choice: 1, guess: 0 });
  check(100, 0);
  play('S', 'next');
  play('S', 'answer', { choice: 0, guess: 2 });
  check(50, 25);
  play('S', 'next');
  play('M', 'next');
  play('S', 'answer', { choice: 2, guess: 2 });
  play('M', 'answer', { choice: 2, guess: 3 });
  check(67, 33); // Two matching picks in three rounds, two correct guesses out of six.
});

test('media stays out of shared state, respects the card format and never earns points', () => {
  const cards = [...deck, ...['draw', 'sound'].map(format => ({
    id: format, format, text: 'Test ' + format, topic: topics[0], source: 'original'
  }))];
  const game = newGame(cards, 'S');
  const play = (seat, type, fields) => act(game, seat, {
    type, token: project(game, seat, cards).token, ...fields
  }, cards);
  const invalid = fields => {
    const before = structuredClone(game);
    assert.throws(() => play('S', 'answer', fields), { status: 400 });
    assert.deepEqual(game, before);
  };
  const drawing = [[0, 0, 900, 540], [1, 32]];
  const sound = Buffer.alloc(384000, 1).toString('base64');
  invalid({ drawing });
  invalid({ sound });
  for (const format of ['draw', 'sound']) {
    assert.ok(bank(game, 'S', cards, true).some(card => card.source === format));
  }
  play('S', 'choose', { cardId: 'draw' });
  for (const bad of [[], [[]], [[1]], [[-1, 0]], [[3, 541]], [[0.1, 2]], [['1', 2]],
    Array(129).fill([1, 1]), [Array(10002).fill(0)]]) invalid({ drawing: bad });
  invalid({ drawing, text: 'also text' });
  invalid({ sound });
  invalid({ text: 'old tab' });
  invalid({ text: 'description', describe: true });
  const upload = play('S', 'answer', { drawing });
  assert.deepEqual(upload.drawing, drawing);
  assert.deepEqual(game.rounds[0].answers.S, { media: upload.id });
  assert.ok(!JSON.stringify(project(game, 'M', cards)).includes(upload.id));
  play('M', 'answer', { describe: true, text: '  My sketch  ' });
  const first = project(game, 'S', cards).history[0];
  assert.deepEqual(first.answers, { S: { media: upload.id }, M: { text: 'My sketch' } });
  assert.equal(first.matched, null);
  play('S', 'next');
  play('M', 'next');
  play('M', 'choose', { cardId: 'sound' });
  play('M', 'answer', { sound: Buffer.alloc(8000).toString('base64') });
  invalid({ drawing });
  invalid({ sound, drawing });
  invalid({ sound, choice: 0, guess: 1 });
  for (const bad of ['!', 'YWJj', sound + '?', Buffer.alloc(8001).toString('base64'),
    Buffer.alloc(384002).toString('base64')]) invalid({ sound: bad });
  assert.equal(play('S', 'answer', { sound }).sound.length, 384000);
  const final = project(game, 'M', cards);
  assert.equal(final.compatibility, null);
  assert.equal(final.chemistry, null);
  assert.equal(final.maxScore, 0);
  assert.ok(!JSON.stringify(game).includes(sound));
  assert.equal(final.history[1].answers.S.media, final.token + '-S');
});

test('written rounds survive serialization and either player can reopen the finished game for both', () => {
  let game = newGame(deck, 'S');
  const seen = new Set();
  for (let round = 1; round <= 10; round++) {
    const picker = round % 2 ? 'S' : 'M';
    const other = picker === 'S' ? 'M' : 'S';
    const state = project(game, picker, deck);
    assert.equal(state.turn, true);
    assert.equal(state.nextPicker, round === 10 ? null : other);
    assert.equal(project(game, other, deck).card, null);
    assert.equal(state.round, round);
    assert.equal(state.bonus, false);
    assert.equal(state.card.choices, null);
    assert.equal(state.history.length, round - 1);
    assert.ok(!seen.has(state.card.id));
    seen.add(state.card.id);
    if (round === 10) assert.equal(state.card.id, 'c10');
    reject(game, picker, 400, 'answer', { text: 'Test', choice: 1, guess: 2 });
    send(game, picker, 'answer', { text: picker });
    game = JSON.parse(JSON.stringify(game));
    assert.equal(project(game, 'M', deck).score, state.score);
    send(game, other, 'answer', { text: other });
    const revealed = project(game, 'S', deck);
    assert.equal(revealed.history.at(-1).points, 0);
    reject(game, 'M', 409, 'answer', { text: 'duplicate' });
    send(game, 'S', 'next');
    assert.equal(project(game, 'M', deck).finished, false);
    send(game, 'M', 'next');
  }
  for (const seat of ['S', 'M']) {
    const result = project(game, seat, deck);
    assert.equal(result.finished, true);
    assert.equal(result.totalRounds, 10);
    assert.equal(result.canContinue, true);
    assert.equal(result.score, 0);
    assert.equal(result.maxScore, 0);
    assert.equal(result.compatibility, null);
    assert.equal(result.chemistry, null);
    assert.equal(result.history.length, 10);
    reject(game, seat, 409, 'next');
  }

  // One tap from the non-picker resumes both seats. A simultaneous tap can't deal twice.
  const last = project(game, 'S', deck);
  send(game, 'M', 'continue');
  reject(game, 'S', 409, 'continue', { token: last.token });
  assert.equal(game.rounds.length, 11);
  const picker = project(game, 'S', deck);
  assert.equal(picker.turn, true);
  assert.equal(picker.canContinue, false);
  assert.equal(picker.totalRounds, 20);
  assert.deepEqual(picker.history, last.history);
  const waiting = project(game, 'M', deck);
  assert.equal(waiting.round, 11);
  assert.equal(waiting.waitingForPick, true);
  assert.equal(waiting.card, null);
  assert.equal(waiting.token, null);
});

test('continuing preserves a slower reveal, cumulative scores and unique cards through a partial final set', () => {
  const cards = deck.slice(0, 23).map(card => ({ ...card, format: 'choice' }));
  const game = newGame(cards, 'S');
  const view = seat => project(game, seat, cards);
  const play = (seat, type, fields) => act(game, seat, { type, token: view(seat).token, ...fields }, cards);
  // Leave only four unseen cards after the first ten. The rest must come from skips.
  for (let i = 0; i < 9; i++) play('S', 'shuffle');
  const skipped = new Set(game.skipped);
  const played = new Set();
  for (let round = 1; round <= cards.length; round++) {
    const [picker, other] = round % 2 ? ['S', 'M'] : ['M', 'S'];
    if (round === 21) {
      const original = view(picker).card.id;
      play(picker, 'shuffle');
      assert.notEqual(view(picker).card.id, original);
      play(picker, 'choose', { cardId: original });
      assert.equal(view(picker).card.id, original);
    }
    const current = view(picker);
    assert.equal(current.round, round);
    assert.equal(current.totalRounds, round <= 10 ? 10 : round <= 20 ? 20 : 23);
    assert.equal(current.nextPicker, round === current.totalRounds ? null : other);
    assert.equal(current.turn, true);
    assert.equal(current.canContinue, false);
    assert.ok(!played.has(current.card.id));
    played.add(current.card.id);
    play(picker, 'answer', { choice: 0, guess: 1 });
    if (round === 11) {
      assert.equal(view(other).round, 10);
      assert.equal(view(other).revealed, true);
      play(other, 'next');
      assert.equal(view(other).partnerSubmitted, true);
      assert.deepEqual(view(other).history, current.history);
      assert.equal(view(other).maxScore, 20);
    }
    play(other, 'answer', { choice: 1, guess: 2 });
    if (round === 10) assert.throws(() => play('S', 'continue'), { status: 409 });
    play('S', 'next');
    if (round !== 10) play('M', 'next');
    if (round === 10 || round === 20) {
      assert.equal(view('S').canContinue, true);
      play('S', 'continue');
      assert.equal(view('S').score, round);
      assert.equal(view('S').compatibility, 0);
      assert.equal(view('S').chemistry, 50);
      if (round === 20) assert.equal([...played].filter(id => skipped.has(id)).length, 6);
    }
  }
  assert.equal(played.size, cards.length);
  for (const seat of ['S', 'M']) {
    assert.equal(view(seat).finished, true);
    assert.equal(view(seat).canContinue, false);
    assert.equal(view(seat).history.length, cards.length);
    assert.throws(() => play(seat, 'continue'), { status: 409 });
  }
});

test('bank exhaustion leaves enough unused cards to complete the game', () => {
  const game = newGame(deck, 'M');
  const seen = new Set();
  for (let i = 0; i < deck.length - 10; i++) {
    seen.add(project(game, 'M', deck).card.id);
    send(game, 'M', 'shuffle');
  }
  assert.equal(seen.size, 50);
  assert.deepEqual(bank(game, 'M', deck), []);
  reject(game, 'M', 409, 'shuffle');
  for (let i = 0; i < 10; i++) {
    const picker = i % 2 ? 'S' : 'M';
    const other = picker === 'S' ? 'M' : 'S';
    const state = project(game, picker, deck);
    assert.ok(!seen.has(state.card.id));
    seen.add(state.card.id);
    for (const seat of [picker, other]) send(game, seat, 'answer', { text: 'ok' });
    for (const seat of ['S', 'M']) send(game, seat, 'next');
  }
  assert.equal(seen.size, 60);
  assert.equal(project(game, 'S', deck).score, 0);
});
