/*
 * CLUTCHLINE — booth display screen (second monitor).
 * Shows the top 10 from wherever the board lives: booth server (LAN) or
 * localStorage + BroadcastChannel (single laptop, offline).
 */
(function () {
  'use strict';

  var Core = window.ClutchCore;
  var LB = window.ClutchLeaderboard;

  var boardEl = document.getElementById('board');
  var tickerEl = document.getElementById('ticker');
  var clockEl = document.getElementById('clock');
  var updatedEl = document.getElementById('board-updated');
  var modeEl = document.getElementById('mode-badge');

  var seen = {};
  var firstRender = true;
  var freshUntil = 0;
  var freshId = null;
  var tickerTimer = null;

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function updateClock() {
    if (!clockEl) return;
    var d = new Date();
    clockEl.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }

  function clearTickerLater() {
    window.clearTimeout(tickerTimer);
    tickerTimer = window.setTimeout(function () {
      tickerEl.classList.add('quiet');
      tickerEl.textContent = 'Next run — step up and take your shot.';
    }, 12000);
  }

  function render(list) {
    var ranked = Core.rankScores(list, 10);
    var now = Date.now();
    boardEl.textContent = '';

    if (!ranked.length) {
      var empty = document.createElement('li');
      empty.className = 'board-empty';
      empty.textContent = 'No runs yet. Be the first name on the board.';
      boardEl.appendChild(empty);
      return;
    }

    var newest = null;
    for (var i = 0; i < ranked.length; i += 1) {
      var e = ranked[i];
      if (!firstRender && !seen[e.id]) {
        newest = e;
      }
      seen[e.id] = true;
    }
    if (newest) {
      freshId = newest.id;
      freshUntil = now + 8000;
      tickerEl.classList.remove('quiet');
      tickerEl.textContent = 'NEW  #' + newest.rank + '  ' + newest.initials + '  —  ' + Core.formatScore(newest.score) + ' PTS';
      clearTickerLater();
    } else if (firstRender) {
      tickerEl.classList.add('quiet');
      tickerEl.textContent = 'Top score to beat: ' + ranked[0].initials + ' · ' + Core.formatScore(ranked[0].score) + ' pts';
      clearTickerLater();
    }
    firstRender = false;

    for (var r = 0; r < ranked.length; r += 1) {
      var row = ranked[r];
      var li = document.createElement('li');
      li.className = 'board-row';
      if (row.rank === 1) li.classList.add('top1');
      if (row.rank === 2) li.classList.add('top2');
      if (row.rank === 3) li.classList.add('top3');
      if (row.id === freshId && now < freshUntil) li.classList.add('fresh');

      var rank = document.createElement('span');
      rank.className = 'board-rank';
      rank.textContent = String(row.rank);

      var initials = document.createElement('span');
      initials.className = 'board-initials';
      initials.textContent = row.initials;

      var score = document.createElement('span');
      score.className = 'board-score';
      score.textContent = Core.formatScore(row.score);

      var meta = document.createElement('span');
      meta.className = 'board-meta';
      meta.textContent = (row.accuracy || 0) + '% · streak ' + (row.bestStreak || 0);

      li.appendChild(rank);
      li.appendChild(initials);
      li.appendChild(score);
      li.appendChild(meta);
      boardEl.appendChild(li);
    }

    if (updatedEl) {
      var d = new Date(now);
      updatedEl.textContent = 'updated ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    }
  }

  function refresh() {
    LB.list()
      .then(render)
      .catch(function () {
        /* keep the last rendered board on screen */
      });
  }

  function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(function () {});
      } else {
        document.exitFullscreen().catch(function () {});
      }
    } catch (err) {
      /* ignore */
    }
  }

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'f' || ev.key === 'F') toggleFullscreen();
  });
  document.addEventListener('click', toggleFullscreen);

  LB.init().then(function (mode) {
    if (modeEl) modeEl.textContent = mode === 'booth' ? 'LIVE · LAN' : 'LOCAL';
    refresh();
    LB.subscribe(refresh);
    window.setInterval(refresh, 3000);
  });

  updateClock();
  window.setInterval(updateClock, 1000);
  window.setInterval(function () {
    if (freshId && Date.now() > freshUntil) {
      var fresh = boardEl.querySelector('.fresh');
      if (fresh) fresh.classList.remove('fresh');
    }
  }, 1000);
})();
