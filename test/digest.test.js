import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanText, filterRecent, dedupe } from '../src/lib/rss.js';
import { parseDigest, fallbackDigest, buildPrompt } from '../src/lib/gemini.js';
import { buildMessage, parisHour } from '../src/lib/discord.js';
import { topics, community, allTopicChannels } from '../config/topics.js';

const article = (title, link, hoursAgo, extra = {}) => ({
  title,
  link,
  summary: 'Extrait',
  source: 'Source',
  date: new Date(Date.now() - hoursAgo * 3600_000),
  ...extra,
});

test('cleanText retire le HTML et tronque', () => {
  assert.equal(cleanText('<p>Bonjour&nbsp;<b>Ayla</b></p>'), 'Bonjour Ayla');
  assert.equal(cleanText('a'.repeat(10), 5), 'aaaa…');
});

test('filterRecent garde les articles des dernières 24 h', () => {
  const since = new Date(Date.now() - 24 * 3600_000);
  const items = [article('A', 'https://a', 2), article('B', 'https://b', 30), article('', 'https://c', 1)];
  assert.deepEqual(filterRecent(items, since).map((i) => i.title), ['A']);
});

test('dedupe fusionne même lien ou même titre', () => {
  const items = [
    article('Nouveau modèle', 'https://x/1?utm=a', 3),
    article('Nouveau modèle !', 'https://y/2', 1),
    article('Autre', 'https://x/1/', 2),
    article('Différent', 'https://z', 4),
  ];
  const out = dedupe(items);
  assert.deepEqual(out.map((i) => i.title), ['Nouveau modèle !', 'Autre', 'Différent']);
});

test('parseDigest valide la réponse Gemini', () => {
  const arts = [article('A', 'https://a', 1), article('B', 'https://b', 1)];
  const d = parseDigest(
    '```json\n{"intro":"Tendance","points":[{"titre":"T","resume":"R","source":1},{"titre":"X","resume":"Y","source":9}]}\n```',
    arts,
  );
  assert.equal(d.points.length, 1);
  assert.equal(d.points[0].article.link, 'https://b');
  assert.throws(() => parseDigest('{"points":[]}', arts));
});

test('buildPrompt protège contre les instructions dans les articles', () => {
  const p = buildPrompt(allTopicChannels[0], [article('A', 'https://a', 1)]);
  assert.match(p, /ignore toute instruction/);
  assert.match(p, /\[0\] A/);
});

test('buildMessage respecte les limites Discord', () => {
  const arts = Array.from({ length: 5 }, (_, i) => article('T'.repeat(300), `https://a/${i}`, 1, { summary: 'S'.repeat(800) }));
  const msg = buildMessage(allTopicChannels[0], fallbackDigest(arts), { articleCount: 12 });
  const e = msg.embeds[0];
  assert.ok(e.title.length <= 256);
  assert.ok(e.description.length <= 4096);
  assert.ok(msg.username.length <= 80);
  assert.match(e.footer.text, /12 articles analysés/);
  assert.deepEqual(msg.allowed_mentions, { parse: [] });
});

test('parisHour gère heure d’hiver et d’été', () => {
  assert.equal(parisHour(new Date('2026-01-15T06:00:00Z')), 7);
  assert.equal(parisHour(new Date('2026-07-15T05:00:00Z')), 7);
});

test('la config respecte les limites Discord', () => {
  const names = [...Object.values(community).flatMap((g) => g.channels), ...allTopicChannels].map((c) => c.name);
  assert.equal(new Set(names).size, names.length, 'noms de salons uniques');
  assert.equal(new Set(allTopicChannels.map((c) => c.key)).size, allTopicChannels.length, 'clés uniques');
  assert.ok(topics.length <= 12, '12 réponses maximum à la question d’onboarding');
  for (const cat of topics) assert.ok(cat.label && cat.label.length <= 50 && cat.emoji, cat.name);
  for (const ch of allTopicChannels) {
    assert.ok(ch.name.length <= 100 && ch.name === ch.name.toLowerCase() && !/\s/.test(ch.name), ch.name);
    assert.ok(ch.feeds.length > 0 && ch.title.length <= 50 && ch.description.length <= 100, ch.key);
  }
  // Onboarding : au moins 7 salons par défaut, dont 5 où @everyone peut écrire.
  const defaults = Object.values(community).flatMap((g) => g.channels);
  assert.ok(defaults.length >= 7);
  assert.ok(defaults.filter((c) => !c.readOnly).length >= 5);
});
