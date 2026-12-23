// Run with the private directory containing deck.json. Only the files in public/ become web assets.
import { copyFile, mkdir, readFile, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const server = fileURLToPath(new URL('.', import.meta.url));
const site = resolve(server, '../..');
if (!process.argv[2]) throw new Error('Provide the private game directory.');
const privateDir = await realpath(process.argv[2]);
const pathFromSite = relative(site, privateDir);
if (!isAbsolute(pathFromSite) && !pathFromSite.startsWith('..')) {
  throw new Error('Keep the private deck outside the public site.');
}
const deck = JSON.parse(await readFile(join(privateDir, 'deck.json'), 'utf8'));
if (!Array.isArray(deck) || deck.length < 60 ||
    new Set(deck.map(card => card.id)).size !== deck.length ||
    new Set(deck.map(card => card.text)).size !== deck.length ||
    deck.some(card => {
      if (!card.id || !card.text || !card.topic || !card.source) return true;
      if (card.format === 'draw' || card.format === 'sound') return card.choices !== undefined;
      // Earlier written cards retain options for already completed prediction rounds.
      if (card.format === undefined && card.choices === undefined) return false;
      return (card.format !== undefined && card.format !== 'choice') ||
        !Array.isArray(card.choices) || card.choices.length !== 4 || new Set(card.choices).size !== 4 ||
        card.choices.some(option => typeof option !== 'string' || !option.trim());
    })) {
  throw new Error('Expected distinct cards with valid answer formats.');
}
const build = join(privateDir, 'stage');
await mkdir(join(build, 'server'), { recursive: true });
await mkdir(join(build, 'game'), { recursive: true });
await mkdir(join(build, 'public'), { recursive: true });
for (const file of ['game.css', 'game.js', 'draw.css', 'draw.js', 'sound.css', 'sound.js', 'wav.js',
  'index.html', 'dm-sans.woff2', 'OFL.txt']) {
  await copyFile(join(site, 'm/game', file), join(build, 'public', file));
}
await copyFile(join(site, 'm/game/wav.js'), join(build, 'game/wav.js'));
await copyFile(join(site, 'm/unicorn.webp'), join(build, 'public/unicorn.webp'));
for (const file of ['worker.js', 'engine.js']) {
  await copyFile(join(server, file), join(build, 'server', file));
}
await copyFile(join(privateDir, 'deck.json'), join(build, 'server/deck.json'));
await copyFile(join(server, 'wrangler.jsonc'), join(build, 'wrangler.jsonc'));
