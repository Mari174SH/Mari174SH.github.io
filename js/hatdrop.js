/* Падающие буквы: физика, отскок, анимация шляпы */

(function () {
  'use strict';

  var LETTERS = 'ШЛЯПАБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ';
  var COLORS = ['#f9a826', '#6fb3e0', '#f0b45e', '#cdd5ea', '#e08c14'];
  var G = 2100; // гравитация
  var BOUNCE = 0.4; // отскок от плашек
  var FRICTION = 0.50;
  var STOP_V = 60;
  var STOP_X = 24;
  var STEPS = 3;
  var RESCAN = 150;
  var CLIP = /^(hidden|clip|scroll|auto)$/;

  function rnd(a, b) { return a + Math.random() * (b - a); }

  function calm() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function canAnimate() {
    return !calm() && typeof window.requestAnimationFrame === 'function';
  }

  function makeLetter(size) {
    var el = document.createElement('span');
    el.className = 'drop-letter';
    el.textContent = LETTERS.charAt(Math.floor(Math.random() * LETTERS.length));
    el.style.width = size + 'px';
    el.style.height = size + 'px';
    el.style.fontSize = size + 'px';
    el.style.color = COLORS[Math.floor(Math.random() * COLORS.length)];
    return el;
  }

  function clear(host) {
    var els = host.querySelectorAll('.drop-letter');
    for (var i = 0; i < els.length; i++) els[i].parentNode.removeChild(els[i]);
  }

  function paint(p) {
    p.el.style.transform =
      'translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px) rotate(' + p.rot.toFixed(1) + 'deg)';
  }

  function rotationOnly(node) {
    var cs = null;
    try { cs = window.getComputedStyle(node); } catch (e) { return false; }
    var t = cs && cs.transform;
    return !!t && t !== 'none' && t.indexOf('matrix') === 0;
  }

  function boxOf(node, axis) {
    var r;
    try { r = node.getBoundingClientRect(); } catch (e) { return null; }
    if (!r || r.width < 5 || r.height < 5) return null;

    if (!axis) {
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom,
        width: r.width, height: r.height };
    }
    var w = node.offsetWidth || r.width;
    var h = node.offsetHeight || r.height;
    var cx = r.left + r.width / 2;
    var cy = r.top + r.height / 2;
    return { left: cx - w / 2, right: cx + w / 2, top: cy - h / 2, bottom: cy + h / 2,
      width: w, height: h };
  }

  function clipAncestors(node) {
    var out = [], el = node.parentElement, guard = 0;
    while (el && guard++ < 5) {
      var cs = null;
      try { cs = window.getComputedStyle(el); } catch (e) { cs = null; }
      if (cs && (CLIP.test(cs.overflowX || '') || CLIP.test(cs.overflowY || ''))) {
        out.push({ el: el, x: CLIP.test(cs.overflowX || ''), y: CLIP.test(cs.overflowY || '') });
      }
      el = el.parentElement;
    }
    return out;
  }

  function measure(node, axis, clips) {
    var b = boxOf(node, axis);
    if (!b) return null;
    var left = b.left, right = b.right, top = b.top, bottom = b.bottom;
    for (var i = 0; i < clips.length; i++) {
      var c = clips[i];
      var cr;
      try { cr = c.el.getBoundingClientRect(); } catch (e) { continue; }
      if (c.x) { left = Math.max(left, cr.left); right = Math.min(right, cr.right); }
      if (c.y) { top = Math.max(top, cr.top); bottom = Math.min(bottom, cr.bottom); }
    }
    if (right - left < 5 || bottom - top < 5) return null;

    return { left: left, right: right, top: top, bottom: bottom,
      fullLeft: b.left, fullRight: b.right, fullTop: b.top,
      width: right - left, height: bottom - top };
  }

  function collect(selector) {
    var out = [];
    if (!selector) return out;
    try {
      var nodes = document.querySelectorAll(selector);
      for (var i = 0; i < nodes.length; i++) {
        var node = nodes[i];
        var sig = String(node.className);

        var c = node.__hd;
        if (!c || c.sig !== sig) {
          c = node.__hd = { sig: sig, axis: rotationOnly(node), clips: clipAncestors(node) };
        }
        var b = measure(node, c.axis, c.clips);
        if (!b) continue;
        out.push({
          el: node, className: sig, axis: c.axis, clips: c.clips,
          left: b.left, right: b.right, top: b.top, bottom: b.bottom,
          fullLeft: b.fullLeft, fullRight: b.fullRight, fullTop: b.fullTop
        });
      }
    } catch (e) { return []; }
    return out;
  }

  function refresh(r) {
    var el = r.el;
    if (!el || !el.isConnected) return false;
    if (String(el.className) !== r.className) return false;
    var b = measure(el, r.axis, r.clips);
    if (!b) return false;
    r.left = b.left; r.right = b.right; r.top = b.top; r.bottom = b.bottom;
    r.fullLeft = b.fullLeft; r.fullRight = b.fullRight; r.fullTop = b.fullTop;
    return true;
  }

  function floorFor(p, prevBottom, rects, ground) {
    for (var attempt = 0; attempt < 4; attempt++) {
      var lim = ground - p.size, hit = null;
      for (var i = 0; i < rects.length; i++) {
        var r = rects[i];

        var mid = p.x + p.size * 0.5;
        if (r.right < mid || r.left > mid) continue;
        if (r.top < prevBottom - 2) continue;
        var cand = r.top - p.size;
        if (cand < lim) { lim = cand; hit = r; }
      }
      if (!hit) return { lim: ground - p.size, hit: null };
      if (refresh(hit)) return { lim: lim, hit: hit };
      rects.splice(rects.indexOf(hit), 1);
    }
    return { lim: ground - p.size, hit: null };
  }

  function drop(p) {
    p.rest = false;
    p.on = null;
    p.onClass = '';
    p.vy = 90;
    p.vx += rnd(-22, 22);
    p.vr += rnd(-40, 40);
  }

  function step(p, dt, rects, ground, width) {
    if (p.rest) {

      if (p.rot) {
        p.rot *= 0.82;
        if (Math.abs(p.rot) < 0.3) p.rot = 0;
      }
      return;
    }
    var prevBottom = p.y + p.size;
    p.vy += G * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;

    var f = floorFor(p, prevBottom, rects, ground);
    if (p.y >= f.lim) {
      p.y = f.lim;

      p.vy = f.hit ? -p.vy * BOUNCE : 0;
      p.vx *= FRICTION;
      p.vr *= 0.7;
      if (Math.abs(p.vy) < STOP_V && Math.abs(p.vx) < STOP_X) {

        p.rest = true;

        p.on = f.hit;
        p.onClass = f.hit ? f.hit.className : '';
        p.off = 0;
        if (f.hit) {

          var room = (f.hit.fullRight - f.hit.fullLeft) - p.size;
          if (room < 0) room = 0;
          p.off = Math.min(Math.max(0, p.x - f.hit.fullLeft), room);
          p.x = f.hit.fullLeft + p.off;
        }
      }
    }
    if (p.x < 0) { p.x = 0; p.vx = Math.abs(p.vx) * 0.5; }
    if (p.x > width - p.size) { p.x = width - p.size; p.vx = -Math.abs(p.vx) * 0.5; }
  }

  function resync(p, width) {
    if (!p.rest || !p.on) return;
    if (!refresh(p.on)) { drop(p); return; }

    var r = p.on;
    if (r.left > width || r.right < 0) { drop(p); return; }

    var nx = r.fullLeft + p.off;
    if (nx + p.size * 0.5 < r.left || nx > r.right) { drop(p); return; }

    p.x = nx;
    p.y = r.top - p.size;
  }

  function settle(p, parts, width) {
    var leftLim = 0;
    var room = Math.max(0, width - p.size);
    for (var guard = 0; guard < 60; guard++) {
      var hit = null;
      for (var i = 0; i < parts.length; i++) {
        var q = parts[i];
        if (q === p || !q.rest || q.on) continue;
        if (p.x < q.x + q.size && q.x < p.x + p.size) { hit = q; break; }
      }
      if (!hit) return;

      var right = hit.x + hit.size + 1;
      if (right <= room) { p.x = right; continue; }
      var left = hit.x - p.size - 1;
      if (left >= leftLim) { p.x = left; continue; }
      return;
    }
  }

  function run(host, parts, rects, ground, width, fadeAfter, selector) {
    var raf = 0, last = 0, born = 0, alive = true, probe = 0;

    if (!canAnimate()) {
      for (var k = 0; k < parts.length; k++) {
        var s = parts[k];
        s.x = Math.min(Math.max(0, s.x), Math.max(0, width - s.size));
        s.y = ground - s.size;
        s.rot = 0;
        paint(s);
      }
      return function () {};
    }

    function frame(t) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      if (!born) { born = last = t; }

      var dt = Math.min((t - last) / 1000, 0.05);
      last = t;

      if (selector && !document.hidden && t - probe > RESCAN) {
        probe = t;
        var fresh = collect(selector);
        if (fresh.length) rects = fresh;
      }

      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        if (p.delay && t - born < p.delay) continue;
        if (!p.shown) { p.shown = true; p.el.style.opacity = 1; }
        resync(p, width);
        for (var st = 0; st < STEPS; st++) step(p, dt / STEPS, rects, ground, width);
        if (p.rest && !p.on && !p.settled) { p.settled = true; settle(p, parts, width); }
        paint(p);
      }

      if (fadeAfter && t - born > fadeAfter) {
        alive = false;
        cancelAnimationFrame(raf);
        var els = host.querySelectorAll('.drop-letter');
        for (var j = 0; j < els.length; j++) els[j].classList.add('off');
        setTimeout(function () { clear(host); }, 600);
      }
    }

    raf = requestAnimationFrame(frame);
    return function () { alive = false; cancelAnimationFrame(raf); };
  }

  function layer() {
    var el = document.getElementById('dropLayer');
    if (!el) {
      el = document.createElement('div');
      el.id = 'dropLayer';
      el.className = 'drop-layer';
      el.setAttribute('aria-hidden', 'true');
    }
    document.body.appendChild(el);
    return el;
  }

  function pour(host, opts) {
    opts = opts || {};
    if (!host) return;
    clear(host);

    var count = opts.count || 20;
    var base = opts.size || 28;
    var stagger = opts.stagger || 60;
    var delay = opts.delay || 0;
    var spread = opts.spread || 0;
    var W = host.clientWidth || 300;
    var H = host.clientHeight || 260;
    var fromX = opts.fromX != null ? opts.fromX : W / 2;
    var fromY = opts.fromY != null ? opts.fromY : 0;
    var parts = [];

    for (var i = 0; i < count; i++) {
      var size = Math.round(base + rnd(-4, 4));
      var el = makeLetter(size);
      el.style.opacity = 0;
      host.appendChild(el);

      var p = {
        el: el, size: size, shown: false, rest: false, settled: false, on: null, onClass: '', off: 0,
        delay: delay + stagger * i,
        x: fromX - size / 2 + rnd(-spread, spread),
        y: fromY + rnd(-6, 6),
        rot: rnd(-30, 30),
        vr: rnd(-520, 520)
      };

      var a = rnd(-Math.PI * 0.84, -Math.PI * 0.16);
      var centr = 1 - Math.abs((a + Math.PI / 2) / (Math.PI / 2));
      var sp = 380 + centr * 520 + rnd(-60, 60);
      p.vx = Math.cos(a) * sp;
      p.vy = Math.sin(a) * sp;

      paint(p);
      parts.push(p);
    }
    run(host, parts, [], H, W, 0, null);
  }

  function shower(opts) {
    opts = opts || {};
    var host = layer();
    clear(host);

    var W = window.innerWidth || 800;
    var H = window.innerHeight || 600;
    var count = opts.count || 12;
    var base = opts.size || 22;
    var rects = collect(opts.obstacles);

    var lo = 0, hi = W;
    if (opts.band) {
      var band = null;
      try { band = document.querySelector(opts.band); } catch (e) { band = null; }
      if (band) {
        var br = band.getBoundingClientRect();
        if (br.width > 60) { lo = br.left; hi = br.right; }
      }
    }

    var parts = [];

    function spawn(delay, seq) {
      var size = Math.round(base + rnd(-5, 5));
      var el = makeLetter(size);
      el.style.opacity = 0;
      host.appendChild(el);

      var leftSide = seq % 2 === 0;
      var pad = Math.round(rnd(4, 28));

      var tilt = rnd(0.08, 0.30);
      var sp = rnd(1550, 2100);

      var p = {
        el: el, size: size, shown: false, rest: false, settled: false, on: null, onClass: '', off: 0,
        delay: delay,
        x: leftSide ? lo + pad : Math.max(lo + pad, hi - size - pad),
        y: H - size - 2,
        vx: (leftSide ? 1 : -1) * Math.sin(tilt) * sp,
        vy: -Math.cos(tilt) * sp,
        rot: rnd(-40, 40),
        vr: rnd(-540, 540)
      };

      paint(p);
      parts.push(p);
      return p;
    }

    for (var i = 0; i < count; i++) spawn(46 * i, i);

    return run(host, parts, rects, H, W, 0, opts.obstacles);
  }

  function hide() {
    var el = document.getElementById('dropLayer');
    if (el) clear(el);
  }

  window.HatDrop = { pour: pour, shower: shower, hide: hide };
})();
