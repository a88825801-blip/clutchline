/*
 * CLUTCHLINE — procedural sound effects (Web Audio, no sample files).
 * Everything is synthesised at runtime so the booth build stays offline and
 * free of third-party audio rights.
 */
(function (root) {
  'use strict';

  var ctx = null;
  var master = null;
  var enabled = true;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      return ctx;
    }
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) {
      return null;
    }
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = enabled ? 0.22 : 0;
    master.connect(ctx.destination);
    return ctx;
  }

  function tone(opts) {
    if (!enabled) return;
    var c = ensure();
    if (!c) return;
    var now = c.currentTime + (opts.delay || 0);
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq, now);
    if (opts.to) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), now + (opts.dur || 0.1));
    }
    var vol = opts.vol == null ? 0.5 : opts.vol;
    var attack = opts.attack == null ? 0.004 : opts.attack;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (opts.dur || 0.1));
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + (opts.dur || 0.1) + 0.02);
  }

  function noise(opts) {
    if (!enabled) return;
    var c = ensure();
    if (!c) return;
    var now = c.currentTime + (opts.delay || 0);
    var dur = opts.dur || 0.1;
    var frames = Math.floor(c.sampleRate * dur);
    var buffer = c.createBuffer(1, frames, c.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < frames; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    }
    var src = c.createBufferSource();
    src.buffer = buffer;
    var filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = opts.cutoff || 800;
    var gain = c.createGain();
    gain.gain.setValueAtTime(opts.vol == null ? 0.4 : opts.vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(now);
  }

  var ClutchAudio = {
    unlock: function () {
      ensure();
    },
    setEnabled: function (value) {
      enabled = !!value;
      if (master) {
        master.gain.value = enabled ? 0.22 : 0;
      }
    },
    hit: function (label) {
      if (label === 'BULLSEYE') {
        tone({ type: 'triangle', freq: 880, to: 1320, dur: 0.09, vol: 0.55 });
        tone({ type: 'sine', freq: 1760, to: 2640, dur: 0.12, vol: 0.28, delay: 0.045 });
      } else if (label === 'HIT') {
        tone({ type: 'triangle', freq: 660, to: 880, dur: 0.08, vol: 0.45 });
      } else {
        tone({ type: 'sine', freq: 440, to: 520, dur: 0.07, vol: 0.32 });
      }
    },
    miss: function () {
      tone({ type: 'sawtooth', freq: 150, to: 90, dur: 0.14, vol: 0.18 });
    },
    decoy: function () {
      tone({ type: 'square', freq: 110, to: 60, dur: 0.22, vol: 0.24 });
      noise({ cutoff: 500, dur: 0.2, vol: 0.22 });
    },
    expire: function () {
      tone({ type: 'sine', freq: 300, to: 220, dur: 0.1, vol: 0.16 });
    },
    countdown: function () {
      tone({ type: 'sine', freq: 520, dur: 0.09, vol: 0.35 });
    },
    go: function () {
      tone({ type: 'triangle', freq: 660, to: 990, dur: 0.18, vol: 0.45 });
    },
    tick: function () {
      tone({ type: 'square', freq: 760, dur: 0.045, vol: 0.16 });
    },
    overdrive: function () {
      tone({ type: 'sawtooth', freq: 220, to: 1320, dur: 0.35, vol: 0.28 });
      tone({ type: 'triangle', freq: 880, to: 1760, dur: 0.3, vol: 0.25, delay: 0.05 });
    },
    ready: function () {
      tone({ type: 'sine', freq: 1320, to: 1760, dur: 0.16, vol: 0.32 });
      tone({ type: 'sine', freq: 1760, to: 2200, dur: 0.16, vol: 0.24, delay: 0.08 });
    },
    end: function () {
      tone({ type: 'triangle', freq: 523, dur: 0.22, vol: 0.4 });
      tone({ type: 'triangle', freq: 659, dur: 0.22, vol: 0.36, delay: 0.12 });
      tone({ type: 'triangle', freq: 784, dur: 0.32, vol: 0.36, delay: 0.24 });
    },
    ui: function () {
      tone({ type: 'sine', freq: 880, dur: 0.04, vol: 0.22 });
    }
  };

  root.ClutchAudio = ClutchAudio;
})(typeof window !== 'undefined' ? window : globalThis);
