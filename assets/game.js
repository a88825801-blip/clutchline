/*
 * CLUTCHLINE — Sky's The Limit Reflex Combine (event mini game).
 * Canvas game engine: no framework, no build step, no network calls at runtime
 * (the only optional network feature is the local booth leaderboard server).
 */
(function () {
  'use strict';

  var Core = window.ClutchCore;
  var A = window.ClutchAudio;
  var LB = window.ClutchLeaderboard;

  var W = 1280;
  var H = 720;
  var TAU = Math.PI * 2;
  var FONT = '"JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';

  var C = {
    cyan: '#3fe0ff',
    cyanLight: '#b9f4ff',
    white: '#f2fbff',
    dim: 'rgba(206,232,255,0.64)',
    faint: 'rgba(140,190,230,0.35)',
    gold: '#ffd166',
    goldSoft: 'rgba(255,209,102,0.55)',
    red: '#ff5470',
    ink: '#04101f',
    panel: 'rgba(5,16,34,0.78)',
    panelLine: 'rgba(110,200,255,0.30)'
  };

  var canvas = document.getElementById('game');
  var stage = document.getElementById('stage');
  var liveEl = document.getElementById('live');
  var ctx = canvas.getContext('2d');

  var dpr = Math.min(window.devicePixelRatio || 1, 2);

  // ---------------------------------------------------------------- state
  var state = 'attract'; // attract | countdown | playing | paused | result
  var runElapsed = 0;
  var countdownLeft = 0;
  var countdownShown = 4;
  var goFlash = 0;
  var score = 0;
  var combo = 0;
  var bestStreak = 0;
  var hits = 0;
  var clicks = 0;
  var bullseyes = 0;
  var leaks = 0;
  var decoysClicked = 0;
  var reactions = [];
  var charge = 0;
  var overdriveLeft = 0;
  var spawnIn = 0;
  var nextDecoyIn = 0;
  var lastTickSec = -1;
  var shake = 0;
  var level = 1;

  var targets = [];
  var particles = [];
  var floaters = [];
  var waves = [];

  var mouse = { x: W / 2, y: H / 2, in: false };

  var board = [];
  var boardReady = false;
  var qualify = false;
  var saved = false;
  var savedRank = 0;
  var resultIdle = 0;
  var initialsRaw = '';
  var initialsDirty = false;
  var clearArmedAt = 0;

  var soundOn = true;
  try {
    soundOn = window.localStorage.getItem('clutchline.sound.v1') !== 'off';
  } catch (err) {
    soundOn = true;
  }
  A.setEnabled(soundOn);

  // ---------------------------------------------------------------- utils
  function clamp(v, a, b) {
    return Math.min(b, Math.max(a, v));
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function rand(a, b) {
    return a + Math.random() * (b - a);
  }
  function dist(ax, ay, bx, by) {
    var dx = ax - bx;
    var dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function hitRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }
  function roundRect(x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }
  function say(msg) {
    if (liveEl) liveEl.textContent = msg;
  }
  function text(str, x, y, opts) {
    var o = opts || {};
    ctx.save();
    ctx.font = (o.weight || '600') + ' ' + (o.size || 16) + 'px ' + FONT;
    ctx.fillStyle = o.color || C.white;
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = o.baseline || 'alphabetic';
    ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    if (o.letter != null) {
      try {
        ctx.letterSpacing = o.letter + 'px';
      } catch (e) {
        /* older browsers */
      }
    }
    if (o.shadow) {
      ctx.shadowColor = o.shadow;
      ctx.shadowBlur = o.blur || 18;
    }
    ctx.fillText(String(str), x, y);
    ctx.restore();
  }

  // ---------------------------------------------------------------- background
  function seeded(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function makeBackground() {
    var c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    var g = c.getContext('2d');
    var rnd = seeded(20261230);
    var grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#030712');
    grad.addColorStop(0.5, '#06152f');
    grad.addColorStop(1, '#0c2750');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    for (var i = 0; i < 150; i += 1) {
      var x = rnd() * W;
      var y = rnd() * H * 0.72;
      var r = rnd() * 1.5 + 0.3;
      g.globalAlpha = 0.15 + rnd() * 0.6;
      g.fillStyle = '#bfe9ff';
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;

    // horizon glow
    var hg = g.createLinearGradient(0, H * 0.6, 0, H);
    hg.addColorStop(0, 'rgba(20,90,160,0)');
    hg.addColorStop(1, 'rgba(32,140,220,0.32)');
    g.fillStyle = hg;
    g.fillRect(0, H * 0.6, W, H * 0.4);

    // skyline silhouette with lit windows
    g.fillStyle = 'rgba(3,10,24,0.9)';
    var bx = -10;
    while (bx < W) {
      var bw = 22 + rnd() * 48;
      var bh = 18 + rnd() * 78;
      g.fillStyle = 'rgba(3,10,24,0.9)';
      g.fillRect(bx, H - bh - 4, bw, bh + 4);
      for (var wy = H - bh + 2; wy < H - 16; wy += 12) {
        for (var wx = bx + 5; wx < bx + bw - 5; wx += 10) {
          if (rnd() < 0.22) {
            g.fillStyle = 'rgba(90,205,255,' + (0.2 + rnd() * 0.5).toFixed(2) + ')';
            g.fillRect(wx, wy, 3, 4);
          }
        }
      }
      bx += bw + 2 + rnd() * 10;
    }

    var vg = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = vg;
    g.fillRect(0, 0, W, H);
    return c;
  }

  function makeCloud() {
    var c = document.createElement('canvas');
    c.width = 380;
    c.height = 150;
    var g = c.getContext('2d');
    var blobs = [
      [100, 86, 72],
      [168, 68, 88],
      [240, 84, 68],
      [296, 98, 48],
      [64, 104, 44]
    ];
    for (var i = 0; i < blobs.length; i += 1) {
      var b = blobs[i];
      var rg = g.createRadialGradient(b[0], b[1], 2, b[0], b[1], b[2]);
      rg.addColorStop(0, 'rgba(120,195,255,0.42)');
      rg.addColorStop(1, 'rgba(120,195,255,0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(b[0], b[1], b[2], 0, TAU);
      g.fill();
    }
    return c;
  }

  var bg = null;
  var cloudSprite = null;
  var clouds = [
    { x: 60, y: 150, s: 1.25, v: 9, a: 0.75 },
    { x: 520, y: 90, s: 0.9, v: 6, a: 0.55 },
    { x: 980, y: 210, s: 1.4, v: 11, a: 0.65 },
    { x: 300, y: 520, s: 1.1, v: 7, a: 0.35 },
    { x: 1120, y: 600, s: 1.3, v: 8, a: 0.4 }
  ];

  function drawBackground(t) {
    ctx.drawImage(bg, 0, 0);
    if (state === 'playing' && overdriveLeft > 0) {
      var pulse = 0.1 + 0.05 * Math.sin(t * 8);
      ctx.fillStyle = 'rgba(255,175,60,' + pulse.toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    for (var i = 0; i < clouds.length; i += 1) {
      var cl = clouds[i];
      var x = ((cl.x + t * cl.v) % (W + 500)) - 250;
      ctx.save();
      ctx.globalAlpha = cl.a;
      ctx.drawImage(cloudSprite, x, cl.y, 380 * cl.s, 150 * cl.s);
      ctx.restore();
    }
    // subtle scanline grid
    ctx.save();
    ctx.globalAlpha = 0.05;
    ctx.strokeStyle = '#7fd8ff';
    ctx.lineWidth = 1;
    for (var gx = 0; gx <= W; gx += 64) {
      ctx.beginPath();
      ctx.moveTo(gx + 0.5, 0);
      ctx.lineTo(gx + 0.5, H);
      ctx.stroke();
    }
    for (var gy = 0; gy <= H; gy += 64) {
      ctx.beginPath();
      ctx.moveTo(0, gy + 0.5);
      ctx.lineTo(W, gy + 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- rects / buttons
  function soundRect() {
    return { x: W - 142, y: 18, w: 62, h: 30 };
  }
  function fsRect() {
    return { x: W - 74, y: 18, w: 56, h: 30 };
  }
  function displayRectAttract() {
    return { x: W - 250, y: H - 52, w: 200, h: 34 };
  }
  function startRect() {
    return { x: W / 2 - 190, y: 336, w: 380, h: 76 };
  }
  function overdriveRect() {
    return { x: W / 2 - 200, y: H - 66, w: 400, h: 48 };
  }
  function resumeRect() {
    return { x: W / 2 - 190, y: 396, w: 380, h: 58 };
  }
  function quitRect() {
    return { x: W / 2 - 190, y: 468, w: 380, h: 50 };
  }
  function playAgainRect() {
    return { x: 64, y: 632, w: 300, h: 56 };
  }
  function displayRectResult() {
    return { x: 376, y: 632, w: 224, h: 56 };
  }
  function clearRect() {
    return { x: 1094, y: 640, w: 118, h: 30 };
  }
  function saveRect() {
    return { x: 276, y: 432, w: 156, h: 52 };
  }
  function slotRect(i) {
    return { x: 64 + i * 64, y: 432, w: 54, h: 52 };
  }
  function delRect() {
    return { x: 552, y: 560, w: 76, h: 28 };
  }
  var KEY_ROWS = ['ABCDEFGHIJKL', 'MNOPQRSTUVWX', 'YZ0123456789'];
  function keyRect(row, col) {
    return { x: 64 + col * 40, y: 496 + row * 32, w: 36, h: 28 };
  }
  function keyAt(px, py) {
    for (var r = 0; r < KEY_ROWS.length; r += 1) {
      for (var c = 0; c < KEY_ROWS[r].length; c += 1) {
        if (hitRect(px, py, keyRect(r, c))) {
          return KEY_ROWS[r][c];
        }
      }
    }
    return null;
  }

  function drawMiniButton(rect, label, opts) {
    var o = opts || {};
    var active = o.active;
    ctx.save();
    roundRect(rect.x, rect.y, rect.w, rect.h, o.radius == null ? 8 : o.radius);
    ctx.fillStyle = active ? 'rgba(63,224,255,0.22)' : 'rgba(8,22,44,0.72)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = active ? C.cyan : C.panelLine;
    ctx.stroke();
    ctx.restore();
    text(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, {
      size: o.size || 13,
      weight: '700',
      color: o.color || (active ? C.cyanLight : C.dim),
      align: 'center',
      baseline: 'middle',
      letter: 1
    });
  }

  function drawButton(rect, label, sub, opts) {
    var o = opts || {};
    var hover = mouse.in && hitRect(mouse.x, mouse.y, rect);
    ctx.save();
    ctx.shadowColor = o.glow || 'rgba(63,224,255,0.55)';
    ctx.shadowBlur = hover ? 30 : 18;
    roundRect(rect.x, rect.y, rect.w, rect.h, 14);
    var g = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
    if (o.gold) {
      g.addColorStop(0, hover ? '#ffe39a' : '#ffd166');
      g.addColorStop(1, '#f0a92e');
    } else {
      g.addColorStop(0, hover ? 'rgba(80,235,255,0.95)' : 'rgba(63,224,255,0.85)');
      g.addColorStop(1, hover ? '#18b6f0' : '#0e9ed6');
    }
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
    ctx.save();
    roundRect(rect.x, rect.y, rect.w, rect.h, 14);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    text(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + (sub ? -6 : 1), {
      size: o.size || 24,
      weight: '800',
      color: o.gold ? '#1b1200' : '#02131f',
      align: 'center',
      baseline: 'middle',
      letter: 1.5
    });
    if (sub) {
      text(sub, rect.x + rect.w / 2, rect.y + rect.h - 17, {
        size: 11,
        weight: '700',
        color: o.gold ? 'rgba(27,18,0,0.7)' : 'rgba(2,19,31,0.72)',
        align: 'center',
        baseline: 'middle',
        letter: 1.5
      });
    }
  }

  // ---------------------------------------------------------------- targets
  function currentRadius(tg) {
    var k = clamp(tg.age / tg.life, 0, 1);
    return lerp(tg.rMax, tg.rMin, k);
  }

  function countTargets() {
    var n = 0;
    for (var i = 0; i < targets.length; i += 1) {
      if (targets[i].kind === 'target') n += 1;
    }
    return n;
  }

  function spotFree(x, y, radius) {
    for (var i = 0; i < targets.length; i += 1) {
      if (dist(x, y, targets[i].x, targets[i].y) < radius) return false;
    }
    return true;
  }

  function randomSpot(minGap) {
    for (var i = 0; i < 50; i += 1) {
      var x = rand(120, W - 120);
      var y = rand(122, 578);
      if (spotFree(x, y, minGap)) return { x: x, y: y };
    }
    return { x: rand(140, W - 140), y: rand(140, 560) };
  }

  function scheduleSpawn() {
    var t = (level - 1) / 4;
    var base = lerp(0.94, 0.56, t);
    if (overdriveLeft > 0) base *= 0.62;
    spawnIn = base * rand(0.86, 1.14);
  }

  function spawnTarget() {
    var spot = randomSpot(128);
    var t = (level - 1) / 4;
    var life = lerp(1.52, 0.86, t) * (overdriveLeft > 0 ? 0.92 : 1);
    targets.push({
      kind: 'target',
      x: spot.x,
      y: spot.y,
      age: 0,
      life: life,
      rMax: 62,
      rMin: 22,
      gold: overdriveLeft > 0
    });
  }

  function spawnDecoy() {
    var spot = randomSpot(150);
    targets.push({ kind: 'decoy', x: spot.x, y: spot.y, age: 0, life: 1.25, rMax: 30, rMin: 30 });
  }

  function burst(x, y, color, n) {
    for (var i = 0; i < n; i += 1) {
      var ang = rand(0, TAU);
      var sp = rand(60, 330);
      particles.push({
        x: x,
        y: y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: rand(0.25, 0.6),
        max: 0.6,
        size: rand(2, 5),
        color: color
      });
    }
  }

  function floater(x, y, str, color, size, weight) {
    floaters.push({ x: x, y: y, text: str, color: color || C.cyanLight, size: size || 22, weight: weight || '800', life: 0.85, max: 0.85 });
  }

  function addWave(x, y, max, color) {
    waves.push({ x: x, y: y, r: 8, max: max, life: 0.42, maxLife: 0.42, color: color || C.cyan });
  }

  // ---------------------------------------------------------------- run control
  function resetRun() {
    runElapsed = 0;
    score = 0;
    combo = 0;
    bestStreak = 0;
    hits = 0;
    clicks = 0;
    bullseyes = 0;
    leaks = 0;
    decoysClicked = 0;
    reactions = [];
    charge = 0;
    overdriveLeft = 0;
    spawnIn = 0.32;
    nextDecoyIn = rand(4.5, 7.0);
    lastTickSec = -1;
    shake = 0;
    level = 1;
    targets = [];
    particles = [];
    floaters = [];
    waves = [];
    qualify = false;
    saved = false;
    savedRank = 0;
    resultIdle = 0;
    initialsRaw = LB.getInitials();
    initialsDirty = false;
  }

  function startCountdown() {
    A.unlock();
    resetRun();
    state = 'countdown';
    countdownLeft = 3.0;
    countdownShown = 4;
    goFlash = 0;
    say('Get ready. 3, 2, 1.');
  }

  function goAttract() {
    resetRun();
    state = 'attract';
    say('CLUTCHLINE. Click or press Space to start a 45 second run.');
    refreshBoard();
  }

  function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    say('Paused.');
  }

  function resumeGame() {
    if (state !== 'paused') return;
    state = 'playing';
    say('Go.');
  }

  function accuracyNow() {
    return Core.accuracyPercent(hits, clicks);
  }

  function avgReactionNow() {
    if (!reactions.length) return 0;
    var sum = 0;
    for (var i = 0; i < reactions.length; i += 1) sum += reactions[i];
    return Math.round(sum / reactions.length);
  }

  function endRun() {
    targets = [];
    state = 'result';
    resultIdle = 0;
    goFlash = 0;
    qualify = Core.qualifies(board, score);
    saved = !qualify;
    savedRank = 0;
    if (qualify) {
      initialsRaw = LB.getInitials();
      initialsDirty = false;
    }
    A.end();
    say('Run complete. Score ' + Core.formatScore(score) + '. ' + Core.tierFor(score).name + '.');
    refreshBoard();
  }

  function submitScore() {
    if (saved || !qualify) return;
    var entry = Core.sanitizeEntry({
      initials: Core.normalizeInitials(initialsRaw),
      score: Math.round(score),
      accuracy: accuracyNow(),
      bullseyes: bullseyes,
      hits: hits,
      bestStreak: bestStreak,
      leaks: leaks,
      avgReactionMs: avgReactionNow(),
      ts: Date.now()
    });
    entry.id = 'run-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1679616).toString(36);
    LB.rememberInitials(entry.initials);
    saved = true;
    savedRank = 0;
    LB.submit(entry)
      .then(function (res) {
        savedRank = res && res.rank ? res.rank : 0;
        say('Score saved. Rank ' + savedRank + '.');
        refreshBoard();
      })
      .catch(function () {
        refreshBoard();
      });
  }

  function handlePlayAgain() {
    if (qualify && !saved) {
      submitScore();
    }
    startCountdown();
  }

  function handleClear() {
    var now = performance.now();
    if (now - clearArmedAt < 2600) {
      clearArmedAt = 0;
      LB.clear().then(refreshBoard);
      A.decoy();
    } else {
      clearArmedAt = now;
      A.ui();
    }
  }

  function pressKey(ch) {
    if (!initialsDirty) {
      initialsRaw = '';
      initialsDirty = true;
    }
    if (ch === 'DEL') {
      initialsRaw = initialsRaw.slice(0, -1);
    } else if (initialsRaw.length < Core.INITIALS_MAX) {
      initialsRaw += ch;
    }
    A.ui();
  }

  function toggleSound() {
    soundOn = !soundOn;
    A.setEnabled(soundOn);
    try {
      window.localStorage.setItem('clutchline.sound.v1', soundOn ? 'on' : 'off');
    } catch (err) {
      /* ignore */
    }
    if (soundOn) A.ui();
  }

  function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        (stage || document.documentElement).requestFullscreen().catch(function () {});
      } else {
        document.exitFullscreen().catch(function () {});
      }
    } catch (err) {
      /* ignore */
    }
  }

  function openDisplay() {
    window.open('display.html', 'clutchline-display');
  }

  function refreshBoard() {
    LB.list()
      .then(function (list) {
        board = list;
        boardReady = true;
      })
      .catch(function () {
        boardReady = true;
      });
  }

  // ---------------------------------------------------------------- gameplay input
  function activateOverdrive() {
    if (overdriveLeft > 0 || charge < Core.CHARGE_MAX) return;
    charge = 0;
    overdriveLeft = Core.OVERDRIVE_SECONDS;
    A.overdrive();
    floater(W / 2, 150, 'OVERDRIVE ×2!', C.gold, 42, '800');
    addWave(W / 2, H / 2, 520, C.gold);
    shake = Math.max(shake, 6);
  }

  function missClick(x, y) {
    combo = 0;
    floater(x, y - 14, 'MISS', 'rgba(255,120,140,0.9)', 18, '700');
    A.miss();
  }

  function handlePlayClick(px, py) {
    clicks += 1;
    var best = null;
    var bestD = 1e9;
    for (var i = targets.length - 1; i >= 0; i -= 1) {
      var tg = targets[i];
      var r = tg.kind === 'decoy' ? tg.rMax : currentRadius(tg);
      var d = dist(px, py, tg.x, tg.y);
      var pad = tg.kind === 'decoy' ? 4 : 8;
      if (d <= r + pad && d < bestD) {
        best = tg;
        bestD = d;
      }
    }
    if (!best) {
      missClick(px, py);
      return;
    }
    if (best.kind === 'decoy') {
      score = Math.max(0, score - Core.DECOY_PENALTY);
      combo = 0;
      decoysClicked += 1;
      floater(best.x, best.y - 10, '-' + Core.DECOY_PENALTY + ' DECOY', C.red, 24, '800');
      burst(best.x, best.y, C.red, 16);
      addWave(best.x, best.y, 120, C.red);
      shake = Math.max(shake, 11);
      A.decoy();
      targets.splice(targets.indexOf(best), 1);
      return;
    }

    var ring = currentRadius(best);
    var res = Core.scoreHit(bestD, ring, combo, overdriveLeft > 0);
    if (res.points <= 0) {
      missClick(px, py);
      return;
    }
    score += res.points;
    combo += 1;
    hits += 1;
    bestStreak = Math.max(bestStreak, combo);
    reactions.push(best.age * 1000);
    if (res.bullseye) {
      bullseyes += 1;
      if (overdriveLeft <= 0 && charge < Core.CHARGE_MAX) {
        charge += 1;
        if (charge >= Core.CHARGE_MAX) {
          A.ready();
          floater(W / 2, 190, 'OVERDRIVE READY', C.gold, 30, '800');
        }
      }
    }
    var col = res.bullseye || best.gold ? C.gold : C.cyan;
    floater(best.x, best.y - 30, '+' + res.points + ' ' + res.label, col, res.bullseye ? 27 : 22, '800');
    if (res.mult > 1) {
      floater(best.x, best.y - 2, '×' + res.mult.toFixed(1), C.white, 17, '700');
    }
    if (combo > 0 && combo % 10 === 0) {
      floater(W / 2, 130, 'COMBO ×' + combo + '!', C.cyanLight, 34, '800');
    }
    burst(best.x, best.y, col, res.bullseye ? 18 : 10);
    addWave(best.x, best.y, res.bullseye ? 140 : 95, col);
    shake = Math.max(shake, res.bullseye ? 4 : 2);
    A.hit(res.label);
    targets.splice(targets.indexOf(best), 1);
  }

  function refreshLevel() {
    level = Math.min(5, 1 + Math.floor(runElapsed / 9));
  }

  function update(dt) {
    if (state === 'countdown') {
      countdownLeft -= dt;
      var n = Math.ceil(countdownLeft);
      if (n !== countdownShown && n > 0) {
        countdownShown = n;
        A.countdown();
        say(String(n));
      }
      if (countdownLeft <= 0) {
        state = 'playing';
        goFlash = 0.55;
        A.go();
        say('Go! 45 seconds.');
      }
      return;
    }
    if (state === 'result') {
      resultIdle += dt;
      if (resultIdle > 30) {
        if (qualify && !saved) submitScore();
        goAttract();
      }
      return;
    }
    if (state !== 'playing') return;

    runElapsed += dt;
    goFlash = Math.max(0, goFlash - dt);
    shake = Math.max(0, shake - dt * 42);
    refreshLevel();

    // targets age / expiry
    for (var i = targets.length - 1; i >= 0; i -= 1) {
      var tg = targets[i];
      tg.age += dt;
      if (tg.age >= tg.life) {
        if (tg.kind === 'target') {
          leaks += 1;
          combo = 0;
          floater(tg.x, tg.y - 8, 'TOO SLOW', 'rgba(255,120,140,0.95)', 18, '700');
          A.expire();
        }
        targets.splice(i, 1);
      }
    }

    // particles / waves / floaters
    for (var p = particles.length - 1; p >= 0; p -= 1) {
      var pt = particles[p];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 300 * dt;
      pt.vx *= 1 - 1.8 * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(p, 1);
    }
    for (var w = waves.length - 1; w >= 0; w -= 1) {
      var wv = waves[w];
      wv.life -= dt;
      wv.r = lerp(8, wv.max, 1 - wv.life / wv.maxLife);
      if (wv.life <= 0) waves.splice(w, 1);
    }
    for (var f = floaters.length - 1; f >= 0; f -= 1) {
      var fl = floaters[f];
      fl.y -= 44 * dt;
      fl.life -= dt;
      if (fl.life <= 0) floaters.splice(f, 1);
    }

    // overdrive
    if (overdriveLeft > 0) {
      overdriveLeft = Math.max(0, overdriveLeft - dt);
      if (overdriveLeft === 0) {
        floater(W / 2, 170, 'OVERDRIVE OVER', C.white, 26, '800');
      }
    }

    // spawning
    spawnIn -= dt;
    if (spawnIn <= 0) {
      if (countTargets() < 4) spawnTarget();
      scheduleSpawn();
    }
    nextDecoyIn -= dt;
    if (runElapsed >= 8 && overdriveLeft <= 0 && nextDecoyIn <= 0) {
      spawnDecoy();
      nextDecoyIn = rand(3.8, 6.2);
    }

    // final countdown ticks
    var remaining = Math.max(0, Core.RUN_SECONDS - runElapsed);
    var sec = Math.ceil(remaining);
    if (remaining <= 5 && sec !== lastTickSec) {
      lastTickSec = sec;
      if (sec > 0) A.tick();
    }
    if (runElapsed >= Core.RUN_SECONDS) {
      endRun();
    }
  }

  // ---------------------------------------------------------------- drawing: shared
  function drawCloudBg(t) {
    drawBackground(t);
  }

  function drawTopControls() {
    drawMiniButton(soundRect(), soundOn ? '♪ ON' : '♪ OFF', { active: soundOn, size: 12 });
    drawMiniButton(fsRect(), '⛶', { size: 15 });
  }

  function drawTargets(now) {
    for (var i = 0; i < targets.length; i += 1) {
      var tg = targets[i];
      var d = dist(mouse.x, mouse.y, tg.x, tg.y);
      if (tg.kind === 'decoy') {
        var hoverDecoy = d <= tg.rMax + 6;
        var s = tg.rMax;
        var fade = clamp((tg.life - tg.age) / 0.25, 0, 1);
        ctx.save();
        ctx.translate(tg.x, tg.y);
        ctx.rotate(Math.PI / 4 + Math.sin(now * 6) * 0.06);
        ctx.globalAlpha = fade;
        ctx.shadowColor = C.red;
        ctx.shadowBlur = hoverDecoy ? 30 : 18;
        ctx.strokeStyle = C.red;
        ctx.lineWidth = 3.5;
        ctx.fillStyle = 'rgba(255,84,112,0.16)';
        ctx.beginPath();
        ctx.rect(-s * 0.72, -s * 0.72, s * 1.44, s * 1.44);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.strokeStyle = C.red;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tg.x - 10, tg.y - 10);
        ctx.lineTo(tg.x + 10, tg.y + 10);
        ctx.moveTo(tg.x + 10, tg.y - 10);
        ctx.lineTo(tg.x - 10, tg.y + 10);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      var r = currentRadius(tg);
      var col = tg.gold ? C.gold : C.cyan;
      var hover = d <= r + 6;
      var urgent = tg.life - tg.age < 0.42;
      var appear = clamp(tg.age / 0.08, 0, 1);
      ctx.save();
      ctx.globalAlpha = appear;
      // outer ring (shrinks = timer)
      ctx.shadowColor = col;
      ctx.shadowBlur = hover ? 34 : 20 + (urgent ? 10 * Math.abs(Math.sin(now * 16)) : 0);
      ctx.strokeStyle = urgent ? C.red : col;
      ctx.lineWidth = hover ? 4.5 : 3.5;
      ctx.beginPath();
      ctx.arc(tg.x, tg.y, r, 0, TAU);
      ctx.stroke();
      ctx.shadowBlur = 0;
      // bullseye zone
      ctx.beginPath();
      ctx.arc(tg.x, tg.y, r * 0.33, 0, TAU);
      ctx.fillStyle = tg.gold ? 'rgba(255,209,102,0.20)' : 'rgba(63,224,255,0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      // hit boundary
      ctx.beginPath();
      ctx.arc(tg.x, tg.y, r * 0.75, 0, TAU);
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.stroke();
      ctx.setLineDash([]);
      // centre dot
      ctx.beginPath();
      ctx.arc(tg.x, tg.y, Math.max(2.5, r * 0.07), 0, TAU);
      ctx.fillStyle = hover ? '#ffffff' : col;
      ctx.fill();
      ctx.restore();
    }
  }

  function drawEffects() {
    for (var w = 0; w < waves.length; w += 1) {
      var wv = waves[w];
      ctx.save();
      ctx.globalAlpha = clamp(wv.life / wv.maxLife, 0, 1) * 0.7;
      ctx.strokeStyle = wv.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(wv.x, wv.y, wv.r, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    for (var p = 0; p < particles.length; p += 1) {
      var pt = particles[p];
      ctx.save();
      ctx.globalAlpha = clamp(pt.life / pt.max, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    for (var f = 0; f < floaters.length; f += 1) {
      var fl = floaters[f];
      var k = clamp(fl.life / fl.max, 0, 1);
      text(fl.text, fl.x, fl.y, {
        size: fl.size,
        weight: fl.weight,
        color: fl.color,
        align: 'center',
        baseline: 'middle',
        alpha: Math.min(1, k * 2.2),
        shadow: 'rgba(0,0,0,0.65)',
        blur: 10
      });
    }
  }

  function drawCrosshair() {
    if (!mouse.in) return;
    var x = mouse.x;
    var y = mouse.y;
    var hoverTarget = false;
    var hoverDecoy = false;
    for (var i = 0; i < targets.length; i += 1) {
      var tg = targets[i];
      var r = tg.kind === 'decoy' ? tg.rMax : currentRadius(tg);
      if (dist(x, y, tg.x, tg.y) <= r + 6) {
        if (tg.kind === 'decoy') hoverDecoy = true;
        else hoverTarget = true;
      }
    }
    var col = hoverDecoy ? C.red : hoverTarget ? C.cyan : 'rgba(235,250,255,0.92)';
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 2;
    ctx.shadowColor = col;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 20, y);
    ctx.lineTo(x - 12, y);
    ctx.moveTo(x + 12, y);
    ctx.lineTo(x + 20, y);
    ctx.moveTo(x, y - 20);
    ctx.lineTo(x, y - 12);
    ctx.moveTo(x, y + 12);
    ctx.lineTo(x, y + 20);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 1.8, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawHud() {
    // score (top-left)
    text('SCORE', 40, 34, { size: 12, weight: '700', color: C.cyan, letter: 3 });
    text(Core.formatScore(score), 40, 78, { size: 42, weight: '800', color: C.white, shadow: 'rgba(63,224,255,0.45)', blur: 16 });

    // timer (top-centre)
    var remaining = Math.max(0, Core.RUN_SECONDS - runElapsed);
    var frac = remaining / Core.RUN_SECONDS;
    var bw = 420;
    var bx = W / 2 - bw / 2;
    var by = 30;
    ctx.save();
    roundRect(bx, by, bw, 14, 7);
    ctx.fillStyle = 'rgba(6,20,40,0.8)';
    ctx.fill();
    ctx.strokeStyle = C.panelLine;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    roundRect(bx + 2, by + 2, Math.max(4, (bw - 4) * frac), 10, 5);
    ctx.fillStyle = remaining <= 5 ? C.red : remaining <= 12 ? C.gold : C.cyan;
    if (remaining <= 5) {
      ctx.shadowColor = C.red;
      ctx.shadowBlur = 16;
    }
    ctx.fill();
    ctx.restore();
    text(String(Math.ceil(remaining)), bx + bw + 18, by + 12, {
      size: 24,
      weight: '800',
      color: remaining <= 5 ? C.red : C.white,
      baseline: 'middle'
    });
    text('LEFT', bx - 16, by + 12, { size: 11, weight: '700', color: C.dim, align: 'right', baseline: 'middle', letter: 2 });

    // combo (top-right)
    var mult = Core.comboMultiplier(combo, overdriveLeft > 0);
    text('COMBO', W - 40, 34, { size: 12, weight: '700', color: C.cyan, align: 'right', letter: 3 });
    text(String(combo), W - 40, 78, { size: 42, weight: '800', color: combo >= 5 ? C.gold : C.white, align: 'right', shadow: 'rgba(255,209,102,0.35)', blur: 14 });
    text('×' + mult.toFixed(1), W - 40, 106, { size: 20, weight: '800', color: C.gold, align: 'right' });
    var pips = combo % 5;
    for (var i = 0; i < 5; i += 1) {
      var px = W - 40 - (4 - i) * 14 - 6;
      ctx.beginPath();
      ctx.arc(px, 122, 4, 0, TAU);
      ctx.fillStyle = i < pips ? C.gold : 'rgba(255,255,255,0.16)';
      ctx.fill();
    }

    // level
    text('LV ' + level, W / 2, 70, { size: 13, weight: '700', color: C.dim, align: 'center', letter: 2 });

    // overdrive pill
    var od = overdriveRect();
    var ready = overdriveLeft <= 0 && charge >= Core.CHARGE_MAX;
    if (overdriveLeft > 0) {
      var odFrac = overdriveLeft / Core.OVERDRIVE_SECONDS;
      ctx.save();
      ctx.shadowColor = C.gold;
      ctx.shadowBlur = 20;
      roundRect(od.x, od.y, od.w, od.h, 24);
      ctx.fillStyle = 'rgba(50,30,4,0.85)';
      ctx.fill();
      ctx.strokeStyle = C.gold;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
      ctx.save();
      roundRect(od.x + 4, od.y + 4, Math.max(8, (od.w - 8) * odFrac), od.h - 8, 20);
      ctx.fillStyle = 'rgba(255,209,102,0.35)';
      ctx.fill();
      ctx.restore();
      text('OVERDRIVE ×2  ·  ' + overdriveLeft.toFixed(1) + 's', W / 2, od.y + od.h / 2 + 1, {
        size: 20,
        weight: '800',
        color: C.gold,
        align: 'center',
        baseline: 'middle',
        letter: 1.5
      });
    } else if (ready) {
      var pulse = 0.5 + 0.5 * Math.sin(performance.now() / 130);
      ctx.save();
      ctx.shadowColor = C.gold;
      ctx.shadowBlur = 22 + pulse * 20;
      roundRect(od.x, od.y, od.w, od.h, 24);
      var g = ctx.createLinearGradient(od.x, od.y, od.x, od.y + od.h);
      g.addColorStop(0, '#ffe6a1');
      g.addColorStop(1, '#f5b437');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
      text('⚡ OVERDRIVE READY — CLICK / SPACE', W / 2, od.y + od.h / 2 + 1, {
        size: 21,
        weight: '800',
        color: '#1b1200',
        align: 'center',
        baseline: 'middle',
        letter: 0.5
      });
    } else {
      var pillX = od.x + 30;
      var pillW = od.w - 60;
      ctx.save();
      roundRect(pillX, od.y + 2, pillW, od.h - 4, 22);
      ctx.fillStyle = 'rgba(6,20,40,0.72)';
      ctx.fill();
      ctx.strokeStyle = C.panelLine;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
      text('SKY CHARGE', pillX + 22, od.y + od.h / 2 + 1, {
        size: 11,
        weight: '700',
        color: C.dim,
        baseline: 'middle',
        letter: 2
      });
      var segW = 14;
      var gap = 4;
      var total = Core.CHARGE_MAX * segW + (Core.CHARGE_MAX - 1) * gap;
      var sx = pillX + pillW - 20 - total;
      var sy = od.y + od.h / 2 - 4;
      for (var s = 0; s < Core.CHARGE_MAX; s += 1) {
        roundRect(sx + s * (segW + gap), sy, segW, 8, 3);
        ctx.fillStyle = s < charge ? C.cyan : 'rgba(255,255,255,0.14)';
        ctx.fill();
      }
    }
  }

  // ---------------------------------------------------------------- drawing: attract
  function drawAttract(t) {
    drawCloudBg(t);
    drawTopControls();

    // title block
    var glow = 0.55 + 0.25 * Math.sin(t * 1.8);
    var g = ctx.createLinearGradient(W / 2 - 380, 0, W / 2 + 380, 0);
    g.addColorStop(0, '#8fefff');
    g.addColorStop(0.5, '#ffffff');
    g.addColorStop(1, '#3fe0ff');
    ctx.save();
    ctx.font = '800 118px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = g;
    ctx.shadowColor = 'rgba(63,224,255,' + glow.toFixed(2) + ')';
    ctx.shadowBlur = 44;
    ctx.fillText('CLUTCHLINE', W / 2, 210);
    ctx.restore();

    text('CLOUD9 × JETBRAINS  ·  SKY\u2019S THE LIMIT 2026  ·  EVENT MINI GAME', W / 2, 248, {
      size: 15,
      weight: '700',
      color: C.cyanLight,
      align: 'center',
      letter: 3
    });
    text('45 seconds. One cursor. Beat the booth.', W / 2, 290, {
      size: 24,
      weight: '600',
      color: C.dim,
      align: 'center'
    });

    drawButton(startRect(), '▶  START RUN', 'CLICK ANYWHERE OR PRESS SPACE', { size: 28 });

    // today's best (top 3)
    var best = Core.rankScores(board, 3);
    if (best.length) {
      var bx = W - 312;
      var by = 84;
      ctx.save();
      roundRect(bx, by, 248, 30 + best.length * 28 + 12, 12);
      ctx.fillStyle = C.panel;
      ctx.fill();
      ctx.strokeStyle = C.panelLine;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
      text('TODAY\u2019S BEST', bx + 18, by + 24, { size: 11, weight: '700', color: C.cyan, letter: 2 });
      for (var i = 0; i < best.length; i += 1) {
        var row = best[i];
        var ry = by + 54 + i * 28;
        text('#' + row.rank, bx + 18, ry, { size: 13, weight: '700', color: row.rank === 1 ? C.gold : C.dim });
        text(row.initials, bx + 58, ry, { size: 15, weight: '800', color: C.white });
        text(Core.formatScore(row.score), bx + 230, ry, { size: 15, weight: '800', color: C.white, align: 'right' });
      }
    }

    // how-to cards
    var cards = [
      { n: '01', title: 'CLICK', body: 'Cyan targets. Hit the centre before the ring closes.', col: C.cyan },
      { n: '02', title: 'AVOID', body: 'Red decoys. One click costs 250 points and your combo.', col: C.red },
      { n: '03', title: 'OVERDRIVE', body: 'Bullseyes charge the meter. Pop it for ×2 and gold targets.', col: C.gold }
    ];
    var cw = 342;
    var gap = 18;
    var cx = W / 2 - (cw * 3 + gap * 2) / 2;
    for (var c = 0; c < cards.length; c += 1) {
      var card = cards[c];
      var x = cx + c * (cw + gap);
      var y = 478;
      ctx.save();
      roundRect(x, y, cw, 132, 14);
      ctx.fillStyle = C.panel;
      ctx.fill();
      ctx.strokeStyle = 'rgba(110,200,255,0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = card.col;
      ctx.fillRect(x, y + 18, 4, 34);
      ctx.restore();
      text(card.n, x + 22, y + 34, { size: 13, weight: '700', color: card.col, letter: 2 });
      text(card.title, x + 22, y + 68, { size: 26, weight: '800', color: C.white, letter: 1 });
      // wrap body to two lines
      var words = card.body.split(' ');
      var line = '';
      var lines = [];
      var maxW = cw - 44;
      ctx.save();
      ctx.font = '500 14px ' + FONT;
      for (var wi = 0; wi < words.length; wi += 1) {
        var test = line ? line + ' ' + words[wi] : words[wi];
        if (ctx.measureText(test).width > maxW && line) {
          lines.push(line);
          line = words[wi];
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
      ctx.restore();
      for (var li = 0; li < lines.length; li += 1) {
        text(lines[li], x + 22, y + 94 + li * 19, { size: 14, weight: '500', color: C.dim });
      }
    }

    drawMiniButton(displayRectAttract(), 'BOOTH DISPLAY ↗', { size: 12 });
    text('M · sound   F · fullscreen   D · display', 40, H - 30, { size: 12, weight: '600', color: C.faint, letter: 1 });
  }

  // ---------------------------------------------------------------- drawing: countdown
  function drawCountdown(t) {
    drawCloudBg(t);
    var n = Math.max(1, Math.ceil(countdownLeft));
    var frac = countdownLeft - Math.floor(countdownLeft);
    ctx.save();
    ctx.translate(W / 2, H / 2 - 10);
    ctx.strokeStyle = C.cyan;
    ctx.shadowColor = C.cyan;
    ctx.shadowBlur = 30;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 150 + 40 * (1 - frac), 0, TAU);
    ctx.stroke();
    ctx.restore();
    text(String(n), W / 2, H / 2 + 12, { size: 190, weight: '800', color: C.white, align: 'center', baseline: 'middle', shadow: 'rgba(63,224,255,0.8)', blur: 40 });
    text('GET READY', W / 2, H / 2 + 150, { size: 20, weight: '700', color: C.cyanLight, align: 'center', letter: 5 });
  }

  // ---------------------------------------------------------------- drawing: result
  function drawResult(t) {
    drawCloudBg(t);
    drawTopControls();

    var tier = Core.tierFor(score);
    text('RUN COMPLETE', 64, 78, { size: 14, weight: '700', color: C.cyan, letter: 3 });

    text(Core.formatScore(score), 64, 172, { size: 92, weight: '800', color: C.white, shadow: 'rgba(63,224,255,0.5)', blur: 22 });
    text('POINTS', 66, 198, { size: 12, weight: '700', color: C.dim, letter: 3 });

    // tier pill
    ctx.save();
    roundRect(64, 204, 292, 44, 22);
    ctx.fillStyle = 'rgba(63,224,255,0.14)';
    ctx.fill();
    ctx.strokeStyle = tier.name === 'C9 LEGEND' ? C.gold : C.cyan;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    text(tier.name, 210, 227, { size: 22, weight: '800', color: tier.name === 'C9 LEGEND' ? C.gold : C.cyanLight, align: 'center', baseline: 'middle', letter: 1.5 });
    text(tier.tag, 372, 228, { size: 14, weight: '600', color: C.dim, baseline: 'middle' });

    // stats grid
    var stats = [
      ['ACCURACY', accuracyNow() + '%'],
      ['BULLSEYES', String(bullseyes)],
      ['BEST STREAK', String(bestStreak)],
      ['AVG REACTION', (avgReactionNow() || 0) + ' ms'],
      ['TARGETS HIT', String(hits)],
      ['LEAKS', String(leaks) + (decoysClicked ? ' · ' + decoysClicked + ' decoy' : '')]
    ];
    var gx = 64;
    var gy = 264;
    for (var i = 0; i < stats.length; i += 1) {
      var col = i % 3;
      var row = Math.floor(i / 3);
      var x = gx + col * 178;
      var y = gy + row * 70;
      ctx.save();
      roundRect(x, y, 166, 60, 10);
      ctx.fillStyle = 'rgba(6,20,42,0.62)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(110,200,255,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
      text(stats[i][0], x + 12, y + 20, { size: 10, weight: '700', color: C.dim, letter: 1.5 });
      text(stats[i][1], x + 12, y + 46, { size: 22, weight: '800', color: C.white });
    }

    // initials / save area
    if (qualify && !saved) {
      text('NEW TOP-10 — ENTER INITIALS', 64, 420, { size: 13, weight: '700', color: C.gold, letter: 2 });
      for (var s = 0; s < 3; s += 1) {
        var sr = slotRect(s);
        ctx.save();
        roundRect(sr.x, sr.y, sr.w, sr.h, 10);
        ctx.fillStyle = 'rgba(6,20,42,0.8)';
        ctx.fill();
        ctx.strokeStyle = s < initialsRaw.length ? C.gold : C.panelLine;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
        var ch = initialsRaw.charAt(s);
        if (ch) {
          text(ch, sr.x + sr.w / 2, sr.y + sr.h / 2 + 2, { size: 30, weight: '800', color: C.white, align: 'center', baseline: 'middle' });
        } else if (s === initialsRaw.length) {
          text('_', sr.x + sr.w / 2, sr.y + sr.h / 2 + 2, { size: 30, weight: '800', color: C.gold, align: 'center', baseline: 'middle', alpha: 0.5 + 0.5 * Math.sin(t * 5) });
        }
      }
      drawButton(saveRect(), 'SAVE', null, { size: 20, gold: true });
      for (var r = 0; r < KEY_ROWS.length; r += 1) {
        for (var c = 0; c < KEY_ROWS[r].length; c += 1) {
          var kr = keyRect(r, c);
          var hoverKey = mouse.in && hitRect(mouse.x, mouse.y, kr);
          ctx.save();
          roundRect(kr.x, kr.y, kr.w, kr.h, 5);
          ctx.fillStyle = hoverKey ? 'rgba(63,224,255,0.28)' : 'rgba(8,22,44,0.75)';
          ctx.fill();
          ctx.strokeStyle = hoverKey ? C.cyan : 'rgba(110,200,255,0.22)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
          text(KEY_ROWS[r][c], kr.x + kr.w / 2, kr.y + kr.h / 2 + 1, { size: 13, weight: '700', color: C.white, align: 'center', baseline: 'middle' });
        }
      }
      drawMiniButton(delRect(), 'DEL', { size: 12 });
    } else if (saved) {
      if (savedRank > 0) {
        text('SCORE SAVED — RANK #' + savedRank + ' ON THE BOARD', 64, 444, { size: 18, weight: '800', color: C.gold, letter: 1 });
      } else {
        text('SCORE SAVED', 64, 444, { size: 18, weight: '800', color: C.gold, letter: 1 });
      }
      text('One more run? Press SPACE.', 64, 476, { size: 15, weight: '600', color: C.dim });
    } else {
      text('NOT IN THE TOP 10 THIS RUN.', 64, 444, { size: 17, weight: '800', color: C.dim, letter: 1 });
      text('' + (boardReady ? 'The board moves fast — go again.' : 'Loading board…'), 64, 476, { size: 15, weight: '600', color: C.dim });
    }

    // buttons
    drawButton(playAgainRect(), 'PLAY AGAIN', 'SPACE', { size: 22 });
    drawMiniButton(displayRectResult(), 'BOOTH DISPLAY ↗', { size: 13, radius: 14 });
    if (clearArmedAt && performance.now() - clearArmedAt < 2600) {
      drawMiniButton(clearRect(), 'CONFIRM CLEAR', { active: true, color: C.red, size: 11 });
    } else {
      drawMiniButton(clearRect(), 'CLEAR BOARD', { size: 11 });
    }

    // leaderboard panel
    var lx = 700;
    var ly = 64;
    var lw = 516;
    var lh = 548;
    ctx.save();
    roundRect(lx, ly, lw, lh, 16);
    ctx.fillStyle = C.panel;
    ctx.fill();
    ctx.strokeStyle = C.panelLine;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    text('BOOTH LEADERBOARD', lx + 24, ly + 36, { size: 13, weight: '700', color: C.cyan, letter: 3 });
    text('TOP 10' + (LB.mode === 'booth' ? '  ·  LIVE' : ''), lx + lw - 24, ly + 36, { size: 12, weight: '700', color: C.dim, align: 'right', letter: 2 });

    var ranked = Core.rankScores(board, 10);
    if (!ranked.length) {
      text('No runs yet. Be the first name on the board.', lx + lw / 2, ly + 120, { size: 16, weight: '600', color: C.dim, align: 'center' });
    }
    var rowTop = ly + 56;
    for (var r2 = 0; r2 < ranked.length; r2 += 1) {
      var e = ranked[r2];
      var ry2 = rowTop + r2 * 44;
      var isNew = saved && savedRank === e.rank && e.score === Math.round(score) && e.initials === Core.normalizeInitials(initialsRaw);
      if (isNew) {
        ctx.save();
        roundRect(lx + 12, ry2, lw - 24, 38, 8);
        ctx.fillStyle = 'rgba(255,209,102,0.16)';
        ctx.fill();
        ctx.strokeStyle = C.goldSoft;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }
      var colr = r2 === 0 ? C.gold : r2 === 1 ? '#dfe9f5' : r2 === 2 ? '#e8b17a' : C.dim;
      text(String(e.rank), lx + 34, ry2 + 26, { size: 16, weight: '800', color: colr });
      text(e.initials, lx + 78, ry2 + 27, { size: 20, weight: '800', color: C.white });
      text(Core.formatScore(e.score), lx + lw - 120, ry2 + 27, { size: 20, weight: '800', color: C.white, align: 'right' });
      text((e.accuracy || 0) + '%', lx + lw - 28, ry2 + 26, { size: 13, weight: '600', color: C.dim, align: 'right' });
    }
    text('45s · CLICK TARGETS · AVOID DECOYS', lx + 24, ly + lh - 18, { size: 11, weight: '600', color: C.faint, letter: 1 });
  }

  // ---------------------------------------------------------------- drawing: playing / paused
  function drawPlaying(t) {
    drawCloudBg(t);
    drawTargets(t);
    drawEffects();
    drawHud();
    drawCrosshair();

    if (state === 'playing' && goFlash > 0) {
      text('GO!', W / 2, H / 2 + 10, { size: 150, weight: '800', color: C.white, align: 'center', baseline: 'middle', alpha: Math.min(1, goFlash * 2.2), shadow: 'rgba(63,224,255,0.9)', blur: 40 });
    }
  }

  function drawPaused() {
    ctx.save();
    ctx.fillStyle = 'rgba(2,8,18,0.74)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    text('PAUSED', W / 2, 300, { size: 84, weight: '800', color: C.white, align: 'center', shadow: 'rgba(63,224,255,0.7)', blur: 30, letter: 4 });
    drawButton(resumeRect(), 'RESUME', 'P / SPACE / CLICK', { size: 24 });
    drawMiniButton(quitRect(), 'QUIT TO MENU (Q)', { size: 14, radius: 12 });
  }

  // ---------------------------------------------------------------- frame loop
  var bgTime = 0;
  var last = performance.now();

  function frame(now) {
    var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    bgTime += dt;

    update(dt);

    canvas.style.cursor = state === 'playing' ? 'none' : 'default';

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    var sx = canvas.width / W;
    var sy = canvas.height / H;
    ctx.setTransform(sx, 0, 0, sy, 0, 0);

    if (shake > 0.2 && state === 'playing') {
      ctx.translate(rand(-shake, shake), rand(-shake, shake));
    }

    if (state === 'attract') drawAttract(bgTime);
    else if (state === 'countdown') drawCountdown(bgTime);
    else if (state === 'playing') drawPlaying(bgTime);
    else if (state === 'paused') {
      drawPlaying(bgTime);
      drawPaused();
    } else if (state === 'result') drawResult(bgTime);

    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------- events
  function toLogical(ev) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / rect.width) * W,
      y: ((ev.clientY - rect.top) / rect.height) * H
    };
  }

  function onPointerMove(ev) {
    var p = toLogical(ev);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.in = true;
  }

  function onPointerLeave() {
    mouse.in = false;
  }

  function onPointerDown(ev) {
    ev.preventDefault();
    A.unlock();
    var p = toLogical(ev);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.in = true;

    if (state === 'attract') {
      if (hitRect(p.x, p.y, soundRect())) { toggleSound(); return; }
      if (hitRect(p.x, p.y, fsRect())) { toggleFullscreen(); return; }
      if (hitRect(p.x, p.y, displayRectAttract())) { openDisplay(); return; }
      A.ui();
      startCountdown();
      return;
    }
    if (state === 'countdown') {
      return;
    }
    if (state === 'paused') {
      if (hitRect(p.x, p.y, quitRect())) { goAttract(); return; }
      resumeGame();
      return;
    }
    if (state === 'playing') {
      if (overdriveLeft <= 0 && charge >= Core.CHARGE_MAX && hitRect(p.x, p.y, overdriveRect())) {
        activateOverdrive();
        return;
      }
      handlePlayClick(p.x, p.y);
      return;
    }
    if (state === 'result') {
      resultIdle = 0;
      if (hitRect(p.x, p.y, soundRect())) { toggleSound(); return; }
      if (hitRect(p.x, p.y, fsRect())) { toggleFullscreen(); return; }
      if (hitRect(p.x, p.y, playAgainRect())) { handlePlayAgain(); return; }
      if (hitRect(p.x, p.y, displayRectResult())) { openDisplay(); return; }
      if (hitRect(p.x, p.y, clearRect())) { handleClear(); return; }
      if (qualify && !saved) {
        if (hitRect(p.x, p.y, saveRect())) { submitScore(); return; }
        if (hitRect(p.x, p.y, delRect())) { pressKey('DEL'); return; }
        var k = keyAt(p.x, p.y);
        if (k) { pressKey(k); return; }
      }
    }
  }

  function onKeyDown(ev) {
    var k = ev.key;
    if (ev.repeat) return;
    if (k === 'm' || k === 'M') { toggleSound(); return; }
    if (k === 'f' || k === 'F') { toggleFullscreen(); return; }

    if (state === 'attract') {
      if (k === ' ' || k === 'Enter') { ev.preventDefault(); A.unlock(); startCountdown(); }
      else if (k === 'd' || k === 'D') openDisplay();
      return;
    }
    if (state === 'countdown') {
      if (k === 'Escape') goAttract();
      return;
    }
    if (state === 'playing') {
      if (k === ' ' && overdriveLeft <= 0 && charge >= Core.CHARGE_MAX) { ev.preventDefault(); activateOverdrive(); return; }
      if (k === 'p' || k === 'P' || k === 'Escape') { pauseGame(); }
      return;
    }
    if (state === 'paused') {
      if (k === 'p' || k === 'P' || k === ' ' || k === 'Enter') { ev.preventDefault(); resumeGame(); }
      else if (k === 'q' || k === 'Q') goAttract();
      return;
    }
    if (state === 'result') {
      if (k === ' ') { ev.preventDefault(); handlePlayAgain(); return; }
      if (k === 'Enter') { if (qualify && !saved) submitScore(); else handlePlayAgain(); return; }
      if (k === 'Escape') { goAttract(); return; }
      if (qualify && !saved) {
        if (/^[a-zA-Z0-9]$/.test(k)) pressKey(k.toUpperCase());
        else if (k === 'Backspace') { ev.preventDefault(); pressKey('DEL'); }
      }
    }
  }

  // ---------------------------------------------------------------- resize / init
  function resize() {
    var rect = canvas.getBoundingClientRect();
    var w = Math.max(2, Math.round(rect.width * dpr));
    var h = Math.max(2, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function init() {
    bg = makeBackground();
    cloudSprite = makeCloud();
    resize();
    window.addEventListener('resize', resize);
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(resize).observe(canvas);
    }

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && state === 'playing') pauseGame();
    });

    LB.init().then(function () {
      refreshBoard();
      LB.subscribe(refreshBoard);
    });

    if (document.fonts && document.fonts.load) {
      document.fonts.load('800 40px "JetBrains Mono"');
      document.fonts.load('700 16px "JetBrains Mono"');
      document.fonts.load('500 16px "JetBrains Mono"');
    }

    // Small read-only hook for the automated E2E tests / demo recorder.
    window.__clutch = {
      snapshot: function () {
        return {
          state: state,
          score: score,
          combo: combo,
          charge: charge,
          overdriveLeft: overdriveLeft,
          runElapsed: runElapsed,
          level: level,
          hits: hits,
          clicks: clicks,
          bullseyes: bullseyes,
          leaks: leaks,
          board: board.slice(0, 10).map(function (b) { return { rank: b.rank, initials: b.initials, score: b.score }; }),
          targets: targets.map(function (tg) {
            return { kind: tg.kind, x: tg.x, y: tg.y, r: tg.kind === 'decoy' ? tg.rMax : currentRadius(tg), age: tg.age, life: tg.life };
          }),
          qualify: qualify,
          saved: saved,
          savedRank: savedRank,
          mode: LB.mode
        };
      }
    };

    requestAnimationFrame(frame);
    say('CLUTCHLINE. Click or press Space to start a 45 second run.');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
