import assert from 'node:assert/strict';
import test from 'node:test';
import { act, bank, newGame, project } from '../m/server/engine.js';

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
  const game = newGame(deck);
  const first = project(game, 'S', deck);
  const other = project(game, 'M', deck);
  assert.deepEqual(first.card, other.card);
  assert.equal(first.token, other.token);
  assert.equal(first.card.choices, null);
  assert.notEqual(first.turn, other.turn);
  reject(game, 'S', 400, 'answer', { text: '   ' });
  reject(game, 'M', 400, 'answer', { text: 'a'.repeat(1201) });
  reject(game, 'S', 400, 'answer', { text: 'Test', choice: 0, guess: 1 });
  send(game, 'S', 'answer', { text: '  sealed reply  ' });
  assert.equal(project(game, 'S', deck).submitted, true);
  const waiting = project(game, 'M', deck);
  assert.equal(waiting.partnerSubmitted, true);
  assert.equal(waiting.token, first.token);
  assert.doesNotMatch(JSON.stringify(waiting), /sealed reply/);
  assert.equal(waiting.history.length, 0);
  reject(game, 'S', 409, 'answer', { text: 'Overwritten' });
  reject(game, 'S', 409, 'next');
  send(game, 'M', 'answer', { text: 'second reply', token: other.token });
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

test('only the picker chooses, either can shuffle and a sealed reply requires explicit discard', () => {
  const game = newGame(deck);
  const first = project(game, 'S', deck);
  const picker = first.turn ? 'S' : 'M';
  const other = first.turn ? 'M' : 'S';
  const choices = bank(game, picker, deck);
  assert.equal(choices.length, deck.length - 1);
  assert.deepEqual(Object.keys(choices[0]).sort(), ['id', 'text', 'topic']);
  const futureId = game.order[1];
  reject(game, other, 403, 'choose', { cardId: futureId });
  reject(game, picker, 409, 'choose', { cardId: first.card.id });
  send(game, picker, 'choose', { cardId: futureId });
  assert.equal(project(game, other, deck).card.id, futureId);
  reject(game, other, 409, 'answer', { token: first.token, text: 'Too late' });
  send(game, other, 'answer', { text: 'destroy this answer' });
  reject(game, picker, 409, 'shuffle');
  reject(game, other, 409, 'shuffle', { confirm: 'yes' });
  send(game, other, 'shuffle', { confirm: true });
  assert.doesNotMatch(JSON.stringify(game), /destroy this answer/);
  const replacement = project(game, picker, deck);
  assert.equal(replacement.round, 1);
  assert.equal(replacement.partnerSubmitted, false);
  assert.equal(replacement.turn, true);
  assert.equal(replacement.score, 0);
  for (const id of [first.card.id, futureId, replacement.card.id]) {
    assert.ok(!bank(game, picker, deck).some(card => card.id === id));
  }
  send(game, picker, 'answer', { text: 'replacement' });
  send(game, other, 'answer', { text: 'answer' });
  send(game, picker, 'next');
  assert.notEqual(project(game, picker, deck).card.id, futureId);
});

test('all ten rounds survive serialization, score once per correct prediction and keep a private history', () => {
  let game = newGame(deck);
  const seen = new Set();
  for (let round = 1; round <= 10; round++) {
    const state = project(game, 'M', deck);
    const bonus = [3, 6, 9].includes(round);
    assert.equal(state.round, round);
    assert.equal(state.bonus, bonus);
    assert.equal(state.history.length, round - 1);
    assert.ok(!seen.has(state.card.id));
    seen.add(state.card.id);
    if (round === 10) assert.equal(state.card.id, 'c10');
    if (bonus) {
      assert.equal(state.card.choices.length, 4);
      for (const guess of [null, -1, 4, '1', 2.5]) {
        reject(game, 'S', 400, 'answer', { text: 'Test', choice: 1, guess });
      }
    }
    send(game, 'S', 'answer', { text: 'S', ...(bonus && { choice: 0, guess: 3 }) });
    game = JSON.parse(JSON.stringify(game));
    assert.equal(project(game, 'M', deck).score, state.score);
    send(game, 'M', 'answer', { text: 'M', ...(bonus && { choice: 3, guess: 0 }) });
    const revealed = project(game, 'S', deck);
    assert.equal(revealed.history.at(-1).points, bonus ? 2 : 0);
    reject(game, 'M', 409, 'answer', { text: 'duplicate' });
    send(game, 'S', 'next');
    assert.equal(project(game, 'M', deck).finished, false);
    send(game, 'M', 'next');
  }
  for (const seat of ['S', 'M']) {
    const result = project(game, seat, deck);
    assert.equal(result.finished, true);
    assert.equal(result.score, 6);
    assert.equal(result.history.length, 10);
    reject(game, seat, 409, 'next');
  }
});

test('bank exhaustion leaves enough unused cards to complete the game', () => {
  const game = newGame(deck);
  const seen = new Set();
  for (let i = 0; i < deck.length - 10; i++) {
    seen.add(project(game, 'M', deck).card.id);
    send(game, 'M', 'shuffle');
  }
  assert.equal(seen.size, 50);
  assert.deepEqual(bank(game, 'M', deck), []);
  reject(game, 'M', 409, 'shuffle');
  for (let i = 0; i < 10; i++) {
    const state = project(game, 'M', deck);
    assert.ok(!seen.has(state.card.id));
    seen.add(state.card.id);
    const guesses = state.bonus ? { choice: 2, guess: 1 } : {};
    for (const seat of ['S', 'M']) send(game, seat, 'answer', { text: 'ok', ...guesses });
    for (const seat of ['S', 'M']) send(game, seat, 'next');
  }
  assert.equal(seen.size, 60);
  assert.equal(project(game, 'S', deck).score, 0);
});
