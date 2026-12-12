/* Задание 1 — найти слово по признаку.*/

(function () {
  'use strict';
  var S = window.Shlyapa;
  S.Tasks = S.Tasks || {};

  // Скорость в px/с, по уровню. 
  var SPEED = [42, 54, 66];

  // Две полосы: в каждой полный набор слов, идут навстречу друг другу.
  var LANES = 2;

  function makeSearch(level) {
    var cfg = S.LEVELS[level].search;
    var type = (cfg.crit === 'letter') ? S.one(['first', 'last']) : cfg.crit;

    var target = S.one(S.WORDS);
    var others = notMatching(target, type);

    var guard = 0;
    while (others.length < cfg.tiles - 1 && guard++ < 300) {
      target = S.one(S.WORDS);
      others = notMatching(target, type);
    }

    return {
      pool: S.shuffle([target].concat(S.pick(others, cfg.tiles - 1))),
      target: target,
      type: type
    };
  }

  function notMatching(target, type) {
    return S.WORDS.filter(function (w) {
      return w !== target && !matches(w, target, type);
    });
  }

  function matches(a, b, type) {
    if (type === 'first') return a.w[0] === b.w[0];
    if (type === 'last') return a.w[a.w.length - 1] === b.w[b.w.length - 1];
    if (type === 'len') return a.w.length === b.w.length;
    if (type === 'syl') return a.s.length === b.s.length;
    return false;
  }

  // как сформулировать условие в задании
  function criterion(q) {
    var len = q.target.w.length;
    var syl = q.target.s.length;
    if (q.type === 'first') return 'начинается на «' + q.target.w[0] + '»';
    if (q.type === 'last') return 'заканчивается на «' + q.target.w[len - 1] + '»';
    if (q.type === 'len') return 'состоит из ' + len + ' букв';
    return 'состоит из ' + syl + ' слогов';
  }

  function media(query) {
    return !!(window.matchMedia && window.matchMedia(query).matches);
  }

  var FALLBACK = [
    '.ticker{display:grid;gap:12px;max-width:780px;margin:0 auto}',
    '.ticker .lane{overflow:hidden;border-radius:12px;border:1px solid #2b2b47;',
    'background:#1b1b2f;padding:8px 0}',
    '.ticker .lane-track{display:flex;width:max-content;animation:lane-scroll 14s linear infinite;',
    'animation-play-state:paused}',
    '.ticker .lane.running .lane-track{animation-play-state:running}',
    '.ticker .lane:has(:focus-visible) .lane-track{animation-play-state:paused}',
    '.ticker .lane-group{display:flex;gap:12px;padding-right:12px}',
    '.ticker .lane-group .tile{flex:0 0 auto;white-space:nowrap;padding:12px 18px;font-size:16px}',
    '.ticker.still .lane{overflow-x:auto}',
    '.ticker.still .lane-track{animation:none}',
    '@keyframes lane-scroll{from{transform:translateX(0)}',
    'to{transform:translateX(calc(-1 * var(--shift,50%)))}}'
  ].join('\n');

  function ensureStyles(lane) {
    if (!lane || !window.getComputedStyle) return false;
    if (window.getComputedStyle(lane).overflow === 'hidden') return false;
    if (document.getElementById('ticker-fallback')) return true;

    var st = document.createElement('style');
    st.id = 'ticker-fallback';
    st.textContent = FALLBACK;
    (document.head || document.documentElement).appendChild(st);
    return true;
  }

  // точка входа: ядро вызывает её через S.Tasks, передавая контекст
  S.Tasks.search = function (ctx) {
    var area = ctx.area, $ = ctx.$;
    var right = ctx.right, wrong = ctx.wrong, doneTask = ctx.done;
    var resetArea = ctx.resetArea, cleanup = ctx.cleanup;
    var level = ctx.level, isRunning = ctx.isRunning;

    resetArea();
    $('hint').textContent = 'Задание 1 из 4 — найдите нужное слово';

    var q = makeSearch(level);

    var task = document.createElement('p');
    task.className = 'task';
    task.textContent = 'Найдите слово, которое ' + criterion(q);
    area.appendChild(task);

    var board = document.createElement('div');
    area.appendChild(board);

    var byWord = {};
    q.pool.forEach(function (w) { byWord[w.w] = w; });

    var solved = false;

    function tile(w) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tile';
      b.dataset.id = w.w;
      b.textContent = w.w;
      return b;
    }

    // все копии слова на табло: одно слово повторяется в каждой петле строки
    function copies(id) {
      return [].slice.call(board.querySelectorAll('.tile')).filter(function (b) {
        return b.dataset.id === id;
      });
    }

    // полоса, в которой лежит плитка 
    function laneOf(el) {
      while (el && el !== board) {
        if (el.classList && el.classList.contains('lane')) return el;
        el = el.parentNode;
      }
      return null;
    }

    // погасить слово только в той полосе, где нажали.

    function takeInLane(btn, classes) {
      var lane = laneOf(btn);
      var idx = [].indexOf.call(btn.parentNode.children, btn);

      function paint(el) {
        if (!el || !el.classList || !el.classList.contains('tile')) return;
        classes.forEach(function (c) { el.classList.add(c); });
      }

      if (!lane) { paint(btn); return; }
      [].forEach.call(lane.querySelectorAll('.lane-group'), function (g) {
        paint(g.children[idx]);
      });
    }

    // Клик ловим на общей обёртке, а не на каждой кнопке
    board.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('.tile') : null;
      if (!btn || !board.contains(btn)) return;
      if (solved || !isRunning()) return;

      var w = byWord[btn.dataset.id];
      if (!w) return;

      if (w === q.target) {
        solved = true;
        takeInLane(btn, ['correct', 'fly']);
        right();
        doneTask();
        return;
      }

      // Гасим копии только в нажатой полосе. 
      takeInLane(btn, ['wrong', 'taken']);
      btn.classList.add('shake');
      wrong();
    });

    if (media('(hover: none)')) {
      board.className = 'grid';
      S.shuffle(q.pool).forEach(function (w) { board.appendChild(tile(w)); });
      return;
    }

    var animated = !media('(prefers-reduced-motion: reduce)');

    board.className = 'ticker';
    if (!animated) board.classList.add('still');

    if (!animated) {
      var note = document.createElement('p');
      note.className = 'ticker-note';
      note.textContent = 'Анимация отключена в системе — слова стоят на месте, полосы листаются';
      area.appendChild(note);
    }

    var base = SPEED[level] || SPEED[0];
    var lanes = [];

    for (var k = 0; k < LANES; k++) {
      var lane = document.createElement('div');
      lane.className = 'lane';

      var track = document.createElement('div');
      track.className = 'lane-track';

      var group = document.createElement('div');
      group.className = 'lane-group';

      // В каждой полосе весь пул. Перемешиваем независимо
      S.shuffle(q.pool).forEach(function (w) { group.appendChild(tile(w)); });

      track.appendChild(group);
      lane.appendChild(track);
      board.appendChild(lane);

      lanes.push({
        lane: lane, track: track, group: group,
        slot: k,
        speed: base,
        // Первая полоса едет вправо, вторая влево. 
        dir: k === 0 ? 'reverse' : 'normal'
      });
    }

    function fill() {
      lanes.forEach(function (info) {
        if (!animated) return;
        [].forEach.call(info.track.querySelectorAll('.lane-group'), function (g, n) {
          if (n > 0) g.parentNode.removeChild(g);        // пересобираем с нуля
        });

        var groupW = info.group.getBoundingClientRect().width;
        var laneW = info.lane.getBoundingClientRect().width;

        if (!groupW) groupW = info.group.children.length * 110;
        if (!laneW) laneW = 760;

        var need = Math.max(2, Math.ceil(laneW / groupW) + 1);
        for (var n = 1; n < need; n++) {
          var clone = info.group.cloneNode(true);

          clone.setAttribute('aria-hidden', 'true');
          [].forEach.call(clone.querySelectorAll('.tile'), function (b) { b.tabIndex = -1; });
          info.track.appendChild(clone);
        }

        if (!animated) return;   // полосы стоят, прокрутка вбок из CSS

        var dur = groupW / info.speed;

        info.track.style.setProperty('--shift', groupW + 'px');
        info.track.style.animationDuration = dur.toFixed(2) + 's';
        info.track.style.animationDirection = info.dir;

        if (info.slot === 1) {
          info.track.style.animationDelay = (-dur / 2).toFixed(2) + 's';
        }

        info.lane.classList.add('running');
      });
    }

    ensureStyles(lanes[0].lane);

    fill();
    var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
    raf(fill);        

    var onResize = function () { fill(); };
    window.addEventListener('resize', onResize);
    cleanup.push(function () { window.removeEventListener('resize', onResize); });
  };
})();
