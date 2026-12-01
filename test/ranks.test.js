import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankForCount, snowflakeMax, countMessages, rankUpdates, emptyState, isCountable } from '../src/lib/ranks.js';
import { ranks, topicRoleName } from '../config/roles.js';
import { topics } from '../config/topics.js';

const msg = (id, author, extra = {}) => ({ id, type: 0, author: { id: author }, ...extra });

test('rankForCount suit les seuils 1 / 10 / 100', () => {
  assert.equal(rankForCount(0, ranks), null);
  assert.equal(rankForCount(1, ranks).key, 'nouveau');
  assert.equal(rankForCount(9, ranks).key, 'nouveau');
  assert.equal(rankForCount(10, ranks).key, 'membre');
  assert.equal(rankForCount(99, ranks).key, 'membre');
  assert.equal(rankForCount(100, ranks).key, 'aine');
});

test('snowflakeMax compare des ids plus grands que Number.MAX_SAFE_INTEGER', () => {
  assert.equal(snowflakeMax('1180000000000000001', '1180000000000000002'), '1180000000000000002');
  assert.equal(snowflakeMax(undefined, '5'), '5');
});

test('isCountable ignore bots, webhooks et messages système', () => {
  assert.ok(isCountable(msg('1', 'a')));
  assert.ok(!isCountable(msg('1', 'a', { author: { id: 'b', bot: true } })));
  assert.ok(!isCountable(msg('1', 'a', { webhook_id: 'w' })));
  assert.ok(!isCountable(msg('1', 'a', { type: 7 })));
});

test('countMessages compte par auteur et avance le curseur', () => {
  const state = emptyState();
  countMessages(state, 'c1', [msg('12', 'alice'), msg('10', 'alice'), msg('11', 'bob'), msg('13', 'bot', { author: { id: 'x', bot: true } })]);
  assert.deepEqual(state.counts, { alice: 2, bob: 1 });
  assert.equal(state.cursors.c1, '13');
});

test('rankUpdates ne signale que les changements de rang', () => {
  const state = emptyState();
  state.counts = { alice: 10, bob: 3, carol: 100 };
  state.ranks = { alice: 'nouveau', bob: 'nouveau' };
  const ups = rankUpdates(state, ranks);
  assert.deepEqual(ups.map((u) => [u.userId, u.from, u.to]), [['alice', 'nouveau', 'membre'], ['carol', null, 'aine']]);
});

test('noms des rôles de sujets uniques', () => {
  const names = topics.map(topicRoleName);
  assert.equal(new Set(names).size, names.length);
  for (const n of names) assert.ok(n.length <= 100);
});
