import { Buffer } from 'node:buffer';
import { maxPcmBytes, sampleRate } from '../game/wav.js';

const setSize = 10;
const depth = { 'Little things': 1, 'Growing up': 1, Stories: 2, 'Getting closer': 3, Us: 3 };

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function randomIndex(length) {
  const value = crypto.getRandomValues(new Uint32Array(1))[0];
  return Math.floor(value / 2 ** 32 * length);
}

function shuffled(ids) {
  for (let i = ids.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

function deal(id) {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const token = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return { id, token, answers: {} };
}

function otherSeat(seat) {
  return seat === 'S' ? 'M' : 'S';
}

export function newGame(deck, firstPicker) {
  if (firstPicker !== 'S' && firstPicker !== 'M') fail(400, 'Choose a seat first.');
  const ids = deck.map(card => card.id);
  if (ids.length < setSize || new Set(ids).size !== ids.length) {
    fail(500, 'The deck is unavailable.');
  }
  // The first ten prompts are curated. Shuffle within chapters and keep the closing question last.
  const order = [
    ...shuffled(ids.slice(0, 3)),
    ...shuffled(ids.slice(3, 6)),
    ...shuffled(ids.slice(6, 9)),
    ids[9]
  ];
  return {
    order,
    firstPicker,
    turnBased: true,
    position: { S: 0, M: 0 },
    rounds: [deal(order[0])],
    skipped: []
  };
}

// Before turns, either player could answer first, regardless of who had the bank.
// Keep the live card and anchor the rotation to the person who already answered it.
export function enableTurns(game, firstSeat) {
  if (game.turnBased) return;
  const number = game.rounds.length;
  const [answeredFirst] = Object.keys(game.rounds[number - 1].answers);
  if (answeredFirst) {
    game.firstPicker = number % 2 === 1 ? answeredFirst : otherSeat(answeredFirst);
  } else if (number === 1) {
    game.firstPicker = firstSeat;
  }
  game.turnBased = true;
}

function current(game, seat) {
  if (seat !== 'S' && seat !== 'M') fail(403, 'Choose a seat first.');
  const position = game.position[seat];
  const totalRounds = game.order.length;
  const number = Math.min(position + 1, totalRounds);
  const round = game.rounds[number - 1];
  const revealed = Boolean(round.answers.S && round.answers.M);
  const picker = number % 2 === 1 ? game.firstPicker : otherSeat(game.firstPicker);
  const choosing = !round.answers[picker];
  const turn = choosing && seat === picker;
  const waitingForPick = choosing && seat !== picker;
  return { round, number, picker, turn, waitingForPick, revealed, finished: position === totalRounds };
}

function cardFor(deck, id, completedPrediction = false) {
  const card = deck.find(item => item.id === id);
  if (!card) fail(500, 'This card is unavailable.');
  return {
    id, topic: card.topic, text: card.text, format: card.format || 'text',
    choices: card.format === 'choice' || completedPrediction ? card.choices : null
  };
}

function revealedRound(entry, index, deck) {
  const { S, M } = entry.answers;
  // Keep already revealed predictions. A half-finished old bonus becomes written-only.
  const predicted = [S, M].every(reply => validChoice(reply.choice) && validChoice(reply.guess));
  const card = cardFor(deck, entry.id, predicted);
  return {
    round: index + 1,
    card,
    answers: predicted || card.format === 'draw' || card.format === 'sound'
      ? entry.answers : { S: { text: S.text }, M: { text: M.text } },
    matched: predicted ? S.choice === M.choice : null,
    points: predicted ? Number(S.guess === M.choice) + Number(M.guess === S.choice) : 0
  };
}

export function project(game, seat, deck) {
  const { round, number, picker, turn, waitingForPick, revealed, finished } = current(game, seat);
  // A faster player can start the next card while the other still has this reveal to read.
  // Only completed rounds through this seat's cursor belong in the response.
  const history = game.rounds.slice(0, revealed ? number : number - 1)
    .map((entry, index) => revealedRound(entry, index, deck));
  const predictions = history.filter(entry => entry.matched !== null);
  const matches = predictions.filter(entry => entry.matched).length;
  const score = predictions.reduce((sum, entry) => sum + entry.points, 0);
  const maxScore = predictions.length * 2;
  const card = waitingForPick ? null : cardFor(deck, round.id);
  const totalRounds = game.order.length;
  const moreCards = finished ? Math.min(setSize, deck.length - totalRounds) : 0;
  return {
    round: number,
    totalRounds,
    moreCards,
    canContinue: moreCards > 0,
    lastCard: number === deck.length,
    card,
    token: waitingForPick ? null : round.token,
    picker,
    nextPicker: number < totalRounds ? otherSeat(picker) : null,
    waitingForPick,
    turn,
    bonus: Boolean(card?.choices),
    matches,
    score,
    maxScore,
    compatibility: predictions.length ? Math.round(100 * matches / predictions.length) : null,
    chemistry: maxScore ? Math.round(100 * score / maxScore) : null,
    submitted: Boolean(round.answers[seat]),
    partnerSubmitted: Boolean(round.answers[otherSeat(seat)]),
    revealed,
    history,
    finished
  };
}

function unseen(game, deck) {
  const used = new Set([...game.skipped, ...game.rounds.map(round => round.id)]);
  return deck.filter(card => !used.has(card.id));
}

function replacements(game, deck) {
  const available = unseen(game, deck);
  if (game.order.length === deck.length) return available;
  // Always leave enough unseen cards to finish the game, even after many shuffles.
  return available.length > game.order.length - game.rounds.length ? available : [];
}

export function bank(game, seat, deck, fullBank = false) {
  const { turn, round } = current(game, seat);
  if (!turn) return [];
  // Older open tabs expect only cards eligible for a fresh draw.
  if (!fullBank) return replacements(game, deck).map(({ id, topic, text }) => ({ id, topic, text }));
  const played = new Set(game.rounds.map(entry => entry.id));
  return deck.map(({ id, topic, text, source, format, recent }) => ({
    id, topic, text, recent: Boolean(recent),
    source: format || (source === 'pdf' || source === 'hinge' ? source : 'other'),
    status: id === round.id ? 'current' : played.has(id) ? 'played' : 'available'
  }));
}

function drawSpare(game, candidates) {
  const reserved = game.order.slice(game.rounds.length);
  const extras = candidates.filter(card => !reserved.includes(card.id));
  const pool = extras.length ? extras : candidates;
  if (!pool.length) fail(409, 'No more replacement cards are available.');
  return pool[randomIndex(pool.length)].id;
}

function extend(game, deck) {
  const count = Math.min(setSize, deck.length - game.rounds.length);
  if (count <= 0) fail(409, 'You’ve played every card.');

  // Mix all four formats, giving the newest cards priority within each one.
  const extra = game.order.length % (2 * setSize) ? 'draw' : 'sound';
  const formats = shuffled(['text', 'text', 'text', 'text', 'choice', 'choice', 'choice', 'draw', 'sound', extra]);
  const available = shuffled(unseen(game, deck)).sort((a, b) => Number(!!b.recent) - Number(!!a.recent));
  const ids = [];
  for (const format of formats) {
    if (ids.length === count || !available.length) break;
    const index = available.findIndex(card => (card.format || 'text') === format);
    ids.push(available.splice(Math.max(0, index), 1)[0].id);
  }
  // A card that was passed over is still playable once the unseen pool runs low.
  if (ids.length < count) {
    const played = new Set(game.rounds.map(round => round.id));
    const passed = deck.filter(card => !played.has(card.id) && game.skipped.includes(card.id));
    ids.push(...shuffled(passed).slice(0, count - ids.length).map(card => card.id));
    game.skipped = [];
  }
  // Finished players already point at the next slot. Leave a slower reader on their reveal.
  game.order.push(...ids);
  game.rounds.push(deal(ids[0]));
}

function advance(game, seat, number, deck) {
  // Whichever player moves on first creates the next round for both.
  if (number < game.order.length && game.rounds.length === number) {
    const available = unseen(game, deck);
    const planned = game.order[number];
    const id = available.some(card => card.id === planned) ? planned : drawSpare(game, available);
    game.rounds.push(deal(id));
  }
  game.position[seat]++;
}

function validChoice(value) {
  return Number.isInteger(value) && value >= 0 && value < 4;
}

function validDrawing(strokes) {
  if (!Array.isArray(strokes) || !strokes.length || strokes.length > 128) return false;
  let points = 0;
  for (const stroke of strokes) {
    if (!Array.isArray(stroke) || !stroke.length || stroke.length % 2) return false;
    points += stroke.length / 2;
    if (points > 5000 || !stroke.every((n, i) => Number.isInteger(n) && n >= 0 && n <= (i % 2 ? 540 : 900))) {
      return false;
    }
  }
  return true;
}

function answerFor(card, action, canSwap) {
  const { choice = null, guess = null } = action;
  if (action.drawing !== undefined || action.sound !== undefined) {
    if (action.text !== undefined || choice !== null || guess !== null || action.describe) {
      fail(400, 'Send one answer at a time.');
    }
    if (card.format === 'draw' && action.sound === undefined && validDrawing(action.drawing)) {
      return { drawing: action.drawing };
    }
    if (card.format === 'sound' && action.drawing === undefined && typeof action.sound === 'string') {
      const sound = Buffer.from(action.sound, 'base64');
      if (sound.length % 2 === 0 && sound.length >= sampleRate / 2 &&
          sound.length <= maxPcmBytes && sound.toString('base64') === action.sound) {
        return { sound };
      }
    }
    fail(400, 'Invalid media for this card. Please try again.');
  }
  // Keep the text fallback available when a media card can't be swapped.
  if ((card.format === 'draw' || card.format === 'sound') && (canSwap || action.describe !== true)) {
    fail(400, 'Refresh to use the drawing or sound controls for this card.');
  }
  if (card.choices) {
    if (!validChoice(choice) || !validChoice(guess)) fail(400, 'Choose your answer and make a guess.');
    return { text: '', choice, guess };
  }
  if (choice !== null || guess !== null) fail(400, 'This card takes a written answer only. Refresh and try again.');
  const text = typeof action.text === 'string' ? action.text.trim() : '';
  if (!text || text.length > 1200) fail(400, 'Write an answer of 1 to 1,200 characters.');
  return { text };
}

export function act(game, seat, action, deck) {
  const { round, number, turn, waitingForPick, revealed, finished } = current(game, seat);
  if (!action || typeof action.type !== 'string') fail(400, 'Choose an action.');
  if (waitingForPick) fail(403, 'Wait for the other player to lock in a card.');
  if (action.token !== round.token) fail(409, 'This card has changed. Refresh to continue.');
  if (action.type === 'continue') {
    if (!finished || !revealed) fail(409, 'Finish the current set first.');
    extend(game, deck);
    return;
  }
  if (finished) fail(409, 'This set is complete.');
  if (action.type === 'next') {
    if (!revealed) fail(409, 'Both answers are needed to continue.');
    advance(game, seat, number, deck);
    return;
  }
  if (revealed) fail(409, 'This card has already been revealed.');
  if (action.type === 'answer') {
    if (round.answers[seat]) fail(409, 'Your answer has already been submitted.');
    const answer = answerFor(cardFor(deck, round.id), action, turn && number < deck.length);
    if (answer.drawing || answer.sound) {
      // Persist the payload separately so neither polling nor game history carries the bytes.
      const media = round.token + '-' + seat;
      round.answers[seat] = { media };
      return { id: media, ...answer };
    }
    round.answers[seat] = answer;
    return;
  }
  if (action.type !== 'choose' && action.type !== 'shuffle') fail(400, 'Unknown action.');
  if (!turn) fail(409, 'This question is locked for both of you.');
  let id;
  if (action.type === 'choose') {
    // A person can deliberately return to a skipped card, but never repeat a played one.
    if (!deck.some(card => card.id === action.cardId) || game.rounds.some(entry => entry.id === action.cardId)) {
      fail(409, 'That card is unavailable.');
    }
    if (!game.skipped.includes(action.cardId) && !replacements(game, deck).length) {
      fail(409, 'That card is reserved for a later round. Choose a different one.');
    }
    id = action.cardId;
  } else if (action.ids !== undefined) {
    if (!Array.isArray(action.ids) || !action.ids.length || action.ids.length > deck.length ||
        !action.ids.every(value => typeof value === 'string')) fail(400, 'Choose a set of cards.');
    const requested = new Set(action.ids);
    const pool = replacements(game, deck).filter(card => requested.has(card.id));
    if (!pool.length) fail(409, 'No fresh cards in this selection. Pick one by hand or change the filters.');
    id = drawSpare(game, pool);
  } else {
    const available = replacements(game, deck);
    const topic = cardFor(deck, round.id).topic;
    const gentler = available.filter(card => depth[card.topic] <= depth[topic]);
    id = drawSpare(game, gentler.length ? gentler : available);
  }
  const replacement = deal(id);
  if (game.order.length === deck.length) {
    // The last set has no spares. Trade places with a later card instead of losing one.
    const index = game.order.indexOf(id, number);
    if (index !== -1) game.order[index] = round.id;
    game.order[number - 1] = id;
  } else if (!game.skipped.includes(round.id)) {
    game.skipped.push(round.id);
  }
  game.rounds[number - 1] = replacement;
}
