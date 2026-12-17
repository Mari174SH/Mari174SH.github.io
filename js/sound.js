/* Звук на WebAudio, без файлов */

(function () {
  'use strict';

  var ctx = null, master = null, on = true;

  try { on = localStorage.getItem('shlyapa_sound') !== '0'; } catch (e) {  }

  function ac() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { ctx = null; return null; }
    master = ctx.createGain();
    master.gain.value = 0.3;
    master.connect(ctx.destination);
    return ctx;
  }

  function wake() {
    var c = ac();
    if (c && c.state === 'suspended' && c.resume) c.resume();
  }

  function tone(freq, delay, dur, opts) {
    if (!on) return;
    var c = ac();
    if (!c) return;
    opts = opts || {};
    var t0 = c.currentTime + (delay || 0);
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);

    var peak = opts.gain || 0.45;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function ok() {
    wake();
    tone(660, 0, 0.10, { type: 'triangle', gain: 0.5 });
    tone(990, 0.07, 0.16, { type: 'triangle', gain: 0.38 });
  }

  function err() {
    wake();
    tone(210, 0, 0.17, { type: 'sawtooth', to: 130, gain: 0.32 });
  }

  function tap() {
    wake();
    tone(520, 0, 0.05, { type: 'square', gain: 0.16 });
  }

  function pick() {
    wake();
    tone(880, 0, 0.06, { type: 'square', gain: 0.15 });
  }

  function done() {
    wake();
    [523, 659, 784].forEach(function (f, i) {
      tone(f, i * 0.08, 0.2, { type: 'triangle', gain: 0.4 });
    });
  }

  function win() {
    wake();
    [523, 659, 784, 1047].forEach(function (f, i) {
      tone(f, i * 0.11, 0.28, { type: 'triangle', gain: 0.45 });
    });
  }

  function lose() {
    wake();
    [420, 330, 247].forEach(function (f, i) {
      tone(f, i * 0.13, 0.3, { type: 'sine', gain: 0.35 });
    });
  }

  window.Sound = {
    ok: ok,
    err: err,
    tap: tap,
    pick: pick,
    done: done,
    win: win,
    lose: lose,
    wake: wake,
    isOn: function () { return on; },
    toggle: function () {
      on = !on;
      try { localStorage.setItem('shlyapa_sound', on ? '1' : '0'); } catch (e) {  }
      return on;
    }
  };

  document.addEventListener('pointerdown', wake, { once: true });
})();
