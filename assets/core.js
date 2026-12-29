/*
 * CLUTCHLINE — shared scoring and leaderboard rules.
 * Pure functions only: loaded by the browser (window.ClutchCore) and by the
 * Node test runner (module.exports).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ClutchCore = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var RUN_SECONDS = 45;
  var MAX_SCORES = 10;
  var INITIALS_MAX = 3;
  var CHARGE_MAX = 10;
  var OVERDRIVE_SECONDS = 8;
  var DECOY_PENALTY = 250;

  var TIERS = [
    { min: 25000, name: 'C9 LEGEND', tag: 'Sky\u2019s the limit.' },
    { min: 16000, name: 'STAR PLAYER', tag: 'Main-stage ready.' },
    { min: 10000, name: 'PRO', tag: 'Scouted.' },
    { min: 6000, name: 'STARTER', tag: 'On the roster.' },
    { min: 3000, name: 'ACADEMY', tag: 'Keep grinding.' },
    { min: 0, name: 'ROOKIE', tag: 'First touch.' }
  ];

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function comboMultiplier(combo, overdrive) {
    var steps = Math.floor(Math.max(0, combo) / 5);
    var mult = 1 + Math.min(3, steps * 0.5);
    if (overdrive) {
      mult *= 2;
    }
    return mult;
  }

  /**
   * Score a click on a target.
   * @param {number} distance   pixels from the target centre
   * @param {number} ringRadius current outer-ring radius in pixels
   * @param {number} combo      combo BEFORE this hit
   * @param {boolean} overdrive whether overdrive is active
   */
  function scoreHit(distance, ringRadius, combo, overdrive) {
    var ratio = ringRadius > 0 ? distance / ringRadius : distance > 0 ? 1 : 0;
    var base;
    var label;
    var bullseye = false;
    if (ratio <= 0.33) {
      base = 150;
      label = 'BULLSEYE';
      bullseye = true;
    } else if (ratio <= 0.75) {
      base = 100;
      label = 'HIT';
    } else if (ratio <= 1.0) {
      base = 60;
      label = 'GRAZE';
    } else {
      base = 0;
      label = 'MISS';
    }
    var mult = base > 0 ? comboMultiplier(combo, overdrive) : 0;
    var points = base > 0 ? Math.round((base * mult) / 5) * 5 : 0;
    return { points: points, label: label, bullseye: bullseye, mult: mult, base: base, ratio: ratio };
  }

  function accuracyPercent(hits, clicks) {
    if (!clicks || clicks <= 0) {
      return 0;
    }
    return Math.round(clamp((hits / clicks) * 100, 0, 100));
  }

  function normalizeInitials(raw, fallback) {
    var s = String(raw == null ? '' : raw)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, INITIALS_MAX);
    if (!s) {
      s = fallback == null ? 'C9' : String(fallback).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, INITIALS_MAX) || 'C9';
    }
    return s;
  }

  function tierFor(score) {
    var s = Number(score) || 0;
    for (var i = 0; i < TIERS.length; i += 1) {
      if (s >= TIERS[i].min) {
        return TIERS[i];
      }
    }
    return TIERS[TIERS.length - 1];
  }

  function formatScore(value) {
    var n = Math.round(Number(value) || 0);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function compareScores(a, b) {
    if (b.score !== a.score) return b.score - a.score;
    if ((b.bullseyes || 0) !== (a.bullseyes || 0)) return (b.bullseyes || 0) - (a.bullseyes || 0);
    if ((b.accuracy || 0) !== (a.accuracy || 0)) return (b.accuracy || 0) - (a.accuracy || 0);
    return (a.ts || 0) - (b.ts || 0);
  }

  function sanitizeEntry(input) {
    var src = input || {};
    var score = Math.round(clamp(Number(src.score) || 0, 0, 1000000));
    return {
      id: src.id ? String(src.id).slice(0, 64) : String(sanitizeEntry.seq = (sanitizeEntry.seq || 0) + 1),
      initials: normalizeInitials(src.initials),
      score: score,
      accuracy: Math.round(clamp(Number(src.accuracy) || 0, 0, 100)),
      bullseyes: Math.round(clamp(Number(src.bullseyes) || 0, 0, 100000)),
      hits: Math.round(clamp(Number(src.hits) || 0, 0, 100000)),
      bestStreak: Math.round(clamp(Number(src.bestStreak) || 0, 0, 100000)),
      leaks: Math.round(clamp(Number(src.leaks) || 0, 0, 100000)),
      avgReactionMs: Math.round(clamp(Number(src.avgReactionMs) || 0, 0, 60000)),
      ts: Number(src.ts) || 0
    };
  }

  /** Returns a sorted, rank-labelled copy limited to `limit` entries. */
  function rankScores(scores, limit) {
    var max = limit == null ? MAX_SCORES : limit;
    var list = (Array.isArray(scores) ? scores : [])
      .filter(function (s) {
        return s && typeof s.score === 'number' && isFinite(s.score);
      })
      .slice()
      .sort(compareScores);
    return list.slice(0, max).map(function (s, index) {
      return Object.assign({}, s, { rank: index + 1 });
    });
  }

  function qualifies(scores, score) {
    var ranked = rankScores(scores, MAX_SCORES);
    if (ranked.length < MAX_SCORES) {
      return true;
    }
    return Number(score) > ranked[ranked.length - 1].score;
  }

  /** Merge a new entry into an existing list, keep top 50. Returns {scores, rank}. */
  function addScore(scores, entry) {
    var clean = sanitizeEntry(entry);
    var list = (Array.isArray(scores) ? scores.slice() : []);
    list.push(clean);
    list.sort(compareScores);
    var trimmed = list.slice(0, 50);
    var rank = 0;
    for (var i = 0; i < trimmed.length; i += 1) {
      if (trimmed[i].id === clean.id) {
        rank = i + 1;
        break;
      }
    }
    return { scores: trimmed, rank: rank, entry: clean };
  }

  return {
    RUN_SECONDS: RUN_SECONDS,
    MAX_SCORES: MAX_SCORES,
    INITIALS_MAX: INITIALS_MAX,
    CHARGE_MAX: CHARGE_MAX,
    OVERDRIVE_SECONDS: OVERDRIVE_SECONDS,
    DECOY_PENALTY: DECOY_PENALTY,
    TIERS: TIERS,
    comboMultiplier: comboMultiplier,
    scoreHit: scoreHit,
    accuracyPercent: accuracyPercent,
    normalizeInitials: normalizeInitials,
    tierFor: tierFor,
    formatScore: formatScore,
    compareScores: compareScores,
    sanitizeEntry: sanitizeEntry,
    rankScores: rankScores,
    qualifies: qualifies,
    addScore: addScore
  };
});
