import { DurableObject } from 'cloudflare:workers';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { act, bank, enableTurns, newGame, project } from './engine.js';
import { maxPcmBytes, wav } from '../game/wav.js';
import deck from './deck.json';

const players = ['S', 'M'];
const week = 7 * 86400;
const deviceLifetime = 180 * 86400;
const gateLifetime = 600;
const postRoutes = new Set(['unlock', 'claim', 'recover', 'logout', 'key', 'play', 'delete']);
const getRoutes = new Set(['state', 'bank', 'media']);
const hash = value => createHash('sha256').update(value).digest('hex');
const secret = () => randomBytes(32).toString('base64url');

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function matches(value, digest) {
  return typeof digest === 'string' && digest.length === 64 &&
    timingSafeEqual(Buffer.from(hash(value)), Buffer.from(digest));
}

function normalize(value) {
  return typeof value === 'string' ? value.replace(/[\s-]/g, '').toUpperCase() : '';
}

function recoveryKey() {
  return randomBytes(16).toString('hex').toUpperCase().match(/.{4}/g).join('-');
}

// One room serves this pair. All state changes run synchronously in a single transaction.
export class PairRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS devices (
        device TEXT PRIMARY KEY, seat TEXT UNIQUE, recovery TEXT,
        session TEXT, expires INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS attempts (
        client TEXT PRIMARY KEY, failures INTEGER NOT NULL, until_time INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS media (
        id TEXT PRIMARY KEY, content BLOB NOT NULL
      );
    `);
  }

  handle(route, body, device, session, client) {
    try {
      return this.ctx.storage.transactionSync(() => this.process(route, body, device, session, client));
    } catch (error) {
      if (error.status >= 400 && error.status < 500) {
        return { status: error.status, data: { error: error.message } };
      }
      throw error;
    }
  }

  // Return authentication failures normally so their rate-limit counters commit.
  checkSecret(client, value, digest, now) {
    this.sql.exec('DELETE FROM attempts WHERE until_time <= ?', now);
    const previous = this.sql.exec('SELECT failures FROM attempts WHERE client = ?', client).toArray()[0];
    if (previous?.failures >= 8) {
      return { status: 429, data: { error: 'Too many attempts. Try again in ten minutes.' } };
    }
    if (!value || !matches(value, digest)) {
      this.sql.exec(`INSERT INTO attempts VALUES (?, 1, ?)
        ON CONFLICT(client) DO UPDATE SET failures = failures + 1`, client, now + gateLifetime);
      return { status: 403, data: { error: 'That code or key didn’t match.' } };
    }
    this.sql.exec('DELETE FROM attempts WHERE client = ?', client);
  }

  process(route, body, device, session, client) {
    const now = Math.floor(Date.now() / 1000);
    const record = device && this.sql.exec('SELECT * FROM devices WHERE device = ?', hash(device)).toArray()[0];
    const valid = record && record.expires > now && session && matches(session, record.session);
    let seat = record?.seat;
    let cookies;
    let recovery;
    if (route === 'unlock') {
      const denied = this.checkSecret(client, normalize(body.code), this.env.ACCESS_DIGEST, now);
      if (denied) return denied;
      this.sql.exec('DELETE FROM devices WHERE seat IS NULL AND expires <= ?', now);
      if (!record) device = secret();
      session = secret();
      const lifetime = seat ? week : gateLifetime;
      this.sql.exec(`INSERT INTO devices (device, session, expires) VALUES (?, ?, ?)
        ON CONFLICT(device) DO UPDATE SET session = excluded.session, expires = excluded.expires`,
        hash(device), hash(session), now + lifetime);
      cookies = { device, session, lifetime };
    } else if (!valid) {
      if (route === 'state') return { data: { phase: 'locked' } };
      fail(401, 'Enter the shared code to continue.');
    }

    if (route === 'logout' || route === 'delete') {
      if (route === 'delete') {
        if (!seat || body.confirm !== true) fail(403, 'Confirm deletion first.');
        this.ctx.storage.kv.delete('game');
        this.sql.exec('DELETE FROM media');
        this.sql.exec('DELETE FROM devices');
      } else {
        this.sql.exec('UPDATE devices SET session = NULL, expires = 0 WHERE device = ?', hash(device));
      }
      return { data: { phase: 'locked' }, cookies: { session: '', lifetime: 0 } };
    }

    if (route === 'claim' || route === 'recover') {
      if (seat || !players.includes(body.seat)) fail(409, 'Choose an available seat.');
      seat = body.seat;
      const owner = this.sql.exec('SELECT recovery FROM devices WHERE seat = ?', seat).toArray()[0];
      if (route === 'recover') {
        const denied = this.checkSecret('recover-' + client, normalize(body.key), owner?.recovery, now);
        if (denied) return denied;
        this.sql.exec('DELETE FROM devices WHERE seat = ?', seat);
      } else if (owner) {
        fail(409, 'That seat is already taken.');
      }
      recovery = recoveryKey();
      session = secret();
      this.sql.exec('UPDATE devices SET seat = ?, recovery = ?, session = ?, expires = ? WHERE device = ?',
        seat, hash(normalize(recovery)), hash(session), now + week, hash(device));
      cookies = { device, session, lifetime: week };
    }

    const taken = this.sql.exec('SELECT seat FROM devices WHERE seat IS NOT NULL ORDER BY rowid').toArray();
    if (!seat) {
      if (route !== 'unlock' && route !== 'state') fail(403, 'Choose a seat first.');
      const available = players.filter(player => !taken.some(row => row.seat === player));
      return { data: { phase: 'claim', available }, cookies };
    }
    if (route === 'key') {
      recovery = recoveryKey();
      this.sql.exec('UPDATE devices SET recovery = ? WHERE device = ?', hash(normalize(recovery)), hash(device));
    }
    let game = this.ctx.storage.kv.get('game');
    if (!game) {
      game = newGame(deck, seat);
      this.ctx.storage.kv.put('game', game);
    } else if (!game.turnBased) {
      enableTurns(game, taken[0].seat);
      this.ctx.storage.kv.put('game', game);
    }
    if (route === 'bank') {
      if (!project(game, seat, deck).turn) fail(403, 'Browse on your next turn.');
      return { data: { cards: bank(game, seat, deck, body.fullBank) } };
    }
    if (route === 'media') {
      // Both players know the round token. Only their revealed history grants access.
      const entry = project(game, seat, deck).history.find(item =>
        players.some(player => item.answers[player].media === body.mediaId));
      if (!entry) fail(404, 'That reply is unavailable.');
      const row = this.sql.exec('SELECT content FROM media WHERE id = ?', body.mediaId).toArray()[0];
      if (!row) fail(404, 'That reply is unavailable.');
      return { content: row.content, format: entry.card.format };
    }
    if (route === 'play') {
      const media = act(game, seat, body, deck);
      if (media) {
        const bytes = media.sound ? wav(media.sound) : new TextEncoder().encode(JSON.stringify(media.drawing));
        this.sql.exec('INSERT INTO media VALUES (?, ?)', media.id, bytes.buffer);
      }
      this.ctx.storage.kv.put('game', game);
    }
    return {
      data: { phase: 'play', seat, partnerJoined: taken.length === 2, recovery, game: project(game, seat, deck) },
      cookies
    };
  }
}

function readCookie(request, name) {
  const prefix = '__Host-m-' + name + '=';
  const pair = (request.headers.get('Cookie') || '').split(';').map(s => s.trim()).find(s => s.startsWith(prefix));
  const value = pair?.slice(prefix.length);
  return /^[A-Za-z0-9_-]{43}$/.test(value || '') ? value : '';
}

function addCookie(headers, name, value, lifetime) {
  headers.append('Set-Cookie', '__Host-m-' + name + '=' + value +
    '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=' + lifetime);
}

async function readBody(request, limit) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    fail(415, 'Send a JSON request.');
  }
  const bytes = [];
  let size = 0;
  if (request.body) {
    for await (const chunk of request.body) {
      size += chunk.byteLength;
      if (size > limit) fail(413, 'Request too long.');
      bytes.push(chunk);
    }
  }
  try {
    const data = JSON.parse(Buffer.concat(bytes).toString('utf8'));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch { /* Report malformed requests without echoing their contents. */ }
  fail(400, 'Invalid request.');
}

function mediaResponse({ content, format }, range) {
  if (format === 'draw') return new Response(content, { headers: { 'Content-Type': 'application/json' } });
  const headers = new Headers({ 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes' });
  // Mobile audio players can request just the WAV header or seek within a clip.
  const match = /^bytes=(\d*)-(\d*)$/.exec(range || '');
  if (!match || (!match[1] && !match[2])) return new Response(content, { headers });
  const size = content.byteLength;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (start > end) {
    headers.set('Content-Range', 'bytes */' + size);
    return new Response(null, { status: 416, headers });
  }
  headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
  return new Response(content.slice(start, end + 1), { status: 206, headers });
}

async function api(request, env, url) {
  const path = url.pathname.slice('/api/'.length);
  const mediaId = /^media\/([a-f0-9]{32}-[SM])$/.exec(path)?.[1];
  const route = mediaId ? 'media' : path;
  if (route === 'media' && !mediaId) fail(404, 'That reply is unavailable.');
  if (!postRoutes.has(route) && !getRoutes.has(route)) fail(404, 'Unknown action.');
  if (request.method !== (postRoutes.has(route) ? 'POST' : 'GET')) fail(405, 'Invalid method.');
  if (request.method === 'POST' && request.headers.get('Origin') !== url.origin) {
    fail(403, 'Use this game’s own page.');
  }
  const limit = 8192 + (route === 'play' ? 4 * Math.ceil(maxPcmBytes / 3) : 0);
  const body = request.method === 'POST' ? await readBody(request, limit) : {
    mediaId, fullBank: request.headers.get('X-M-Bank') === '2'
  };
  const client = hash(request.headers.get('CF-Connecting-IP') || 'local');
  const room = env.ROOM.getByName('pair');
  const result = await room.handle(route, body, readCookie(request, 'device'), readCookie(request, 'session'), client);
  if (result.content) return mediaResponse(result, request.headers.get('Range'));
  // Tabs opened before the turn-based client expect a card object even while waiting.
  const game = result.data.game;
  if (game?.waitingForPick && !request.headers.has('X-M-Turns')) {
    game.card = { text: 'Waiting for ' + game.picker + ' to choose. Refresh to see the new turn controls.' };
    game.bonus = false;
  }
  const headers = new Headers();
  if (result.cookies) {
    const { device, session, lifetime } = result.cookies;
    if (device) addCookie(headers, 'device', device, deviceLifetime);
    addCookie(headers, 'session', session, lifetime);
  }
  return Response.json(result.data, { status: result.status || 200, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let response;
    try {
      if (url.pathname.startsWith('/api/')) {
        response = await api(request, env, url);
      } else {
        const asset = await env.ASSETS.fetch(request);
        response = new Response(asset.body, asset);
      }
    } catch (error) {
      const known = error.status >= 400 && error.status < 500;
      response = Response.json({ error: known ? error.message : 'Unable to load the game. Try again.' },
        { status: known ? error.status : 500 });
    }
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set('Referrer-Policy', 'no-referrer');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    response.headers.set('Content-Security-Policy', "default-src 'self'; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'");
    return response;
  }
};
