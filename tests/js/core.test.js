'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const Core = require(path.join(__dirname, '..', '..', 'assets', 'core.js'));

test('comboMultiplier steps every five hits and caps at 4x', () => {
  assert.equal(Core.comboMultiplier(0, false), 1);
  assert.equal(Core.comboMultiplier(4, false), 1);
  assert.equal(Core.comboMultiplier(5, false), 1.5);
  assert.equal(Core.comboMultiplier(10, false), 2);
  assert.equal(Core.comboMultiplier(15, false), 2.5);
  assert.equal(Core.comboMultiplier(20, false), 3);
  assert.equal(Core.comboMultiplier(25, false), 3.5);
  assert.equal(Core.comboMultiplier(30, false), 4);
  assert.equal(Core.comboMultiplier(99, false), 4);
  assert.equal(Core.comboMultiplier(-3, false), 1);
});

test('overdrive doubles the multiplier', () => {
  assert.equal(Core.comboMultiplier(0, true), 2);
  assert.equal(Core.comboMultiplier(10, true), 4);
  assert.equal(Core.comboMultiplier(30, true), 8);
});

test('scoreHit classifies bullseye, hit, graze and miss', () => {
  const bull = Core.scoreHit(0, 50, 0, false);
  assert.equal(bull.base, 150);
  assert.equal(bull.label, 'BULLSEYE');
  assert.equal(bull.bullseye, true);
  assert.equal(bull.points, 150);

  const edgeBull = Core.scoreHit(16.5, 50, 0, false); // ratio 0.33 exactly
  assert.equal(edgeBull.label, 'BULLSEYE');

  const hit = Core.scoreHit(25, 50, 0, false); // ratio 0.5
  assert.equal(hit.base, 100);
  assert.equal(hit.label, 'HIT');
  assert.equal(hit.bullseye, false);

  const graze = Core.scoreHit(45, 50, 0, false); // ratio 0.9
  assert.equal(graze.base, 60);
  assert.equal(graze.label, 'GRAZE');

  const miss = Core.scoreHit(60, 50, 0, false); // ratio 1.2
  assert.equal(miss.base, 0);
  assert.equal(miss.points, 0);
  assert.equal(miss.label, 'MISS');
  assert.equal(miss.mult, 0);
});

test('scoreHit applies combo and overdrive multipliers, rounded to 5s', () => {
  assert.equal(Core.scoreHit(0, 50, 5, false).points, 225); // 150 * 1.5
  assert.equal(Core.scoreHit(0, 50, 5, true).points, 450); // 150 * 1.5 * 2
  assert.equal(Core.scoreHit(25, 50, 15, false).points, 250); // 100 * 2.5
  assert.equal(Core.scoreHit(45, 50, 30, true).points, 480); // 60 * 4 * 2
  assert.equal(Core.scoreHit(0, 0, 0, false).label, 'BULLSEYE');
});

test('accuracyPercent rounds and clamps', () => {
  assert.equal(Core.accuracyPercent(8, 10), 80);
  assert.equal(Core.accuracyPercent(1, 3), 33);
  assert.equal(Core.accuracyPercent(0, 0), 0);
  assert.equal(Core.accuracyPercent(10, 10), 100);
  assert.equal(Core.accuracyPercent(11, 10), 100);
});

test('normalizeInitials keeps up to three alphanumerics', () => {
  assert.equal(Core.normalizeInitials('ab'), 'AB');
  assert.equal(Core.normalizeInitials('abcdef').length, 3);
  assert.equal(Core.normalizeInitials('abcdef'), 'ABC');
  assert.equal(Core.normalizeInitials('a-b_ c!').length <= 3, true);
  assert.equal(Core.normalizeInitials(''), 'C9');
  assert.equal(Core.normalizeInitials(null), 'C9');
  assert.equal(Core.normalizeInitials('!!', 'zz'), 'ZZ');
});

test('tierFor boundaries', () => {
  assert.equal(Core.tierFor(0).name, 'ROOKIE');
  assert.equal(Core.tierFor(2999).name, 'ROOKIE');
  assert.equal(Core.tierFor(3000).name, 'ACADEMY');
  assert.equal(Core.tierFor(5999).name, 'ACADEMY');
  assert.equal(Core.tierFor(6000).name, 'STARTER');
  assert.equal(Core.tierFor(9999).name, 'STARTER');
  assert.equal(Core.tierFor(10000).name, 'PRO');
  assert.equal(Core.tierFor(15999).name, 'PRO');
  assert.equal(Core.tierFor(16000).name, 'STAR PLAYER');
  assert.equal(Core.tierFor(24999).name, 'STAR PLAYER');
  assert.equal(Core.tierFor(25000).name, 'C9 LEGEND');
  assert.equal(Core.tierFor(99999).name, 'C9 LEGEND');
});

test('formatScore adds thousands separators', () => {
  assert.equal(Core.formatScore(0), '0');
  assert.equal(Core.formatScore(999), '999');
  assert.equal(Core.formatScore(1000), '1,000');
  assert.equal(Core.formatScore(1234567), '1,234,567');
  assert.equal(Core.formatScore('4500'), '4,500');
});

test('rankScores sorts, ranks, filters and limits', () => {
  const ranked = Core.rankScores(
    [
      { id: 'a', initials: 'AAA', score: 1000, bullseyes: 1, accuracy: 50, ts: 5 },
      { id: 'b', initials: 'BBB', score: 3000, bullseyes: 1, accuracy: 50, ts: 5 },
      { id: 'c', initials: 'CCC', score: 3000, bullseyes: 4, accuracy: 50, ts: 5 },
      { id: 'd', initials: 'DDD', score: 3000, bullseyes: 4, accuracy: 60, ts: 5 },
      { id: 'e', initials: 'EEE', score: 3000, bullseyes: 4, accuracy: 60, ts: 2 },
      { id: 'bad', initials: 'BAD', score: 'nope' },
      null
    ],
    10
  );
  assert.deepEqual(
    ranked.map((r) => r.id),
    ['e', 'd', 'c', 'b', 'a']
  );
  assert.deepEqual(
    ranked.map((r) => r.rank),
    [1, 2, 3, 4, 5]
  );
  assert.equal(Core.rankScores(Array.from({ length: 15 }, (_, i) => ({ score: i })), 10).length, 10);
});

test('qualifies fills the board then admits only strictly higher scores', () => {
  const nine = Array.from({ length: 9 }, (_, i) => ({ score: 1000 + i, initials: 'P' + i }));
  assert.equal(Core.qualifies(nine, 1), true);
  const ten = nine.concat([{ score: 1000, initials: 'LAST' }]);
  assert.equal(Core.qualifies(ten, 999), false);
  assert.equal(Core.qualifies(ten, 1000), false);
  assert.equal(Core.qualifies(ten, 1001), true);
  assert.equal(Core.qualifies([], 0), true);
});

test('addScore inserts, ranks, trims and sanitizes', () => {
  const existing = [
    { id: 'x1', initials: 'ONE', score: 5000, accuracy: 80, bullseyes: 5, ts: 1 },
    { id: 'x2', initials: 'TWO', score: 1000, accuracy: 50, bullseyes: 1, ts: 1 }
  ];
  const res = Core.addScore(existing, { id: 'new', initials: 'ab!', score: 3000, accuracy: 70, ts: 9 });
  assert.equal(res.rank, 2);
  assert.equal(res.entry.initials, 'AB');
  assert.equal(res.scores.length, 3);
  assert.deepEqual(
    res.scores.map((s) => s.id),
    ['x1', 'new', 'x2']
  );
});

test('addScore keeps at most 50 entries', () => {
  let list = [];
  for (let i = 0; i < 60; i += 1) {
    list = Core.addScore(list, { id: 'r' + i, initials: 'ZZ', score: i * 10, ts: i }).scores;
  }
  assert.equal(list.length, 50);
  assert.equal(list[0].score, 590);
  assert.equal(list[49].score, 100);
});

test('sanitizeEntry clamps values and drops unknown keys', () => {
  const entry = Core.sanitizeEntry({
    score: 1200.4,
    initials: 'q!',
    accuracy: 500,
    bullseyes: -2,
    bestStreak: 999999,
    avgReactionMs: -50,
    ts: 123,
    cheat: true
  });
  assert.equal(entry.score, 1200);
  assert.equal(entry.initials, 'Q');
  assert.equal(entry.accuracy, 100);
  assert.equal(entry.bullseyes, 0);
  assert.equal(entry.bestStreak, 100000);
  assert.equal(entry.avgReactionMs, 0);
  assert.equal('cheat' in entry, false);
});

test('run constants match the published game rules', () => {
  assert.equal(Core.RUN_SECONDS, 45);
  assert.equal(Core.MAX_SCORES, 10);
  assert.equal(Core.CHARGE_MAX, 10);
  assert.equal(Core.OVERDRIVE_SECONDS, 8);
  assert.equal(Core.DECOY_PENALTY, 250);
});
