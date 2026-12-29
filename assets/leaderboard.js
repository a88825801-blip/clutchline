/*
 * CLUTCHLINE — leaderboard client.
 *
 * Two storage back-ends behind one small API:
 *  - "local":  localStorage, for the static GitHub Pages demo and single-laptop booths.
 *  - "booth":  the optional Python booth server (booth/booth_server.py) on the same
 *              origin, so a second screen (display.html) sees scores live over LAN.
 */
(function (root) {
  'use strict';

  var Core = root.ClutchCore;
  var STORAGE_KEY = 'clutchline.scores.v1';
  var INITIALS_KEY = 'clutchline.initials.v1';
  var CHANNEL_NAME = 'clutchline-lb';
  var mode = 'local';
  var channel = null;

  function getChannel() {
    if (!channel && typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME);
    }
    return channel;
  }

  function readLocal() {
    try {
      var raw = root.localStorage.getItem(STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return [];
    }
  }

  function writeLocal(scores) {
    try {
      root.localStorage.setItem(STORAGE_KEY, JSON.stringify(scores.slice(0, 50)));
    } catch (err) {
      /* storage full or disabled: the round still plays, the board just stays empty */
    }
  }

  function announce() {
    var ch = getChannel();
    if (ch) {
      try {
        ch.postMessage({ type: 'scores-updated', ts: Date.now() });
      } catch (err) {
        /* ignore */
      }
    }
  }

  function apiUrl(path) {
    return new URL(String(path).replace(/^\//, ''), root.location.href).toString();
  }

  function api(path, options) {
    var opts = options || {};
    opts.headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    return root.fetch(apiUrl(path), opts).then(function (res) {
      if (!res.ok) {
        return res.json().catch(function () { return {}; }).then(function (body) {
          throw new Error(body.error || ('HTTP ' + res.status));
        });
      }
      return res.json();
    });
  }

  var ClutchLeaderboard = {
    get mode() {
      return mode;
    },

    init: function () {
      if (!root.fetch || root.location.protocol === 'file:') {
        mode = 'local';
        return Promise.resolve(mode);
      }
      return root
        .fetch(apiUrl('api/health'), { cache: 'no-store' })
        .then(function (res) {
          return res.ok ? res.json() : null;
        })
        .then(function (body) {
          mode = body && body.booth ? 'booth' : 'local';
          return mode;
        })
        .catch(function () {
          mode = 'local';
          return mode;
        });
    },

    list: function () {
      if (mode === 'booth') {
        return api('/api/scores', { cache: 'no-store' }).then(function (body) {
          return Core.rankScores(body.scores || [], Core.MAX_SCORES);
        });
      }
      return Promise.resolve(Core.rankScores(readLocal(), Core.MAX_SCORES));
    },

    submit: function (entry) {
      if (mode === 'booth') {
        return api('/api/scores', { method: 'POST', body: JSON.stringify(entry) }).then(function (body) {
          announce();
          return body;
        });
      }
      var result = Core.addScore(readLocal(), entry);
      writeLocal(result.scores);
      announce();
      return Promise.resolve({ rank: result.rank, entry: result.entry, scores: result.scores.slice(0, Core.MAX_SCORES) });
    },

    clear: function () {
      if (mode === 'booth') {
        return api('/api/reset', { method: 'POST', body: '{}' }).then(function (body) {
          announce();
          return body;
        });
      }
      writeLocal([]);
      announce();
      return Promise.resolve({ ok: true });
    },

    /** Subscribe to any board change. Returns an unsubscribe function. */
    subscribe: function (callback) {
      var ch = getChannel();
      var onMessage = function () {
        callback();
      };
      if (ch) {
        ch.addEventListener('message', onMessage);
      }
      var onStorage = function (event) {
        if (event.key === STORAGE_KEY) callback();
      };
      root.addEventListener('storage', onStorage);
      var timer = null;
      if (mode === 'booth') {
        timer = root.setInterval(callback, 4000);
      }
      return function () {
        if (ch) ch.removeEventListener('message', onMessage);
        root.removeEventListener('storage', onStorage);
        if (timer) root.clearInterval(timer);
      };
    },

    getInitials: function () {
      try {
        var raw = root.localStorage.getItem(INITIALS_KEY) || '';
        return String(raw).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, Core.INITIALS_MAX);
      } catch (err) {
        return '';
      }
    },

    rememberInitials: function (initials) {
      try {
        root.localStorage.setItem(INITIALS_KEY, Core.normalizeInitials(initials));
      } catch (err) {
        /* ignore */
      }
    }
  };

  root.ClutchLeaderboard = ClutchLeaderboard;
})(typeof window !== 'undefined' ? window : globalThis);
