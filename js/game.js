/* Ядро игры: уровни, задания, баллы, таймер */

(function () {
  'use strict';

  var S = window.Shlyapa;
  var qs = new URLSearchParams(location.search);
  var teacher = qs.get('teacher') === '1';

// время, множитель и штраф по уровням
  var LEVELS = [
    {
      time: 180, mult: 1, penalty: 5,
      search:  { tiles: 6,  crit: 'letter' },
      syl:     { minSyl: 2, maxSyl: 2, pool: 8 },
      paths:   { pairs: 3 }
    },
    {
      time: 240, mult: 1.5, penalty: 10,
      search:  { tiles: 8,  crit: 'len' },
      syl:     { minSyl: 3, maxSyl: 3, pool: 12 },
      paths:   { pairs: 5 }
    },
    {
      time: 300, mult: 2, penalty: 15,
      search:  { tiles: 10, crit: 'syl' },
      syl:     { minSyl: 4, maxSyl: 5, pool: 16 },
      paths:   { pairs: 6 }
    }
  ];

  S.LEVELS = LEVELS;
  S.Tasks = S.Tasks || {};

  var player = '', level = 0, score = 0, correct = 0, errors = 0;
  var runId = ''; // id текущей партии
  var taskIndex = 0, tasks = [];
  var timeLeft = 0, timer = null, running = false;

  var $ = function (id) { return document.getElementById(id); };

// звук: состояние запоминается между партиями
  function bindSoundBtn() {
    var b = $('soundBtn');
    if (!b || !window.Sound) return;
    function label() { b.textContent = window.Sound.isOn() ? 'Звук вкл' : 'Звук выкл'; }
    label();
    b.addEventListener('click', function () {
      window.Sound.toggle();
      label();
      if (window.Sound.isOn()) window.Sound.tap();
    });
  }
  var area, toast;

  document.addEventListener('DOMContentLoaded', bindSoundBtn);

  var cleanup = [];

  function resetArea() {
    for (var i = 0; i < cleanup.length; i++) {
      try { cleanup[i](); } catch (e) {  }
    }
    if (window.HatDrop) window.HatDrop.hide();
    cleanup.length = 0;
    area.innerHTML = '';
  }

  function start() {
    if (teacher) {
      player = 'Преподаватель';
      $('hudPlayer').textContent = player;
      $('tNav').classList.remove('hidden');
      $('final').classList.add('hidden');
      running = true;
      bindClicks();
      level = 0; score = 0; correct = 0; errors = 0;
      startLevel(0);
      return;
    }

    var p = qs.get('player');
    player = p || S.getPlayer();
    if (!player) { location.href = '../index.html'; return; }
    S.savePlayer(player);

    $('hudPlayer').textContent = player;
    $('final').classList.add('hidden');
    running = true;
    bindClicks();
    level = 0; score = 0; correct = 0; errors = 0;

    runId = S.newRunId();
    saveProgress(false, '');

    startLevel(0);
  }

  function saveProgress(finished, reason) {
    if (teacher) return;
    S.saveRun({
      id: runId,
      player: player,
      score: score,
      level: level + 1,
      finished: finished,
      passed: finished ? reason === 'Победа' : false,
      reason: reason || ''
    });
  }

  function startLevel(i) {
    level = i; taskIndex = 0;
    $('hudLevel').textContent = (i + 1) + '/3';
    tasks = ['search', 'syl', 'paths', 'riddle'];
    if (teacher) {
      stopTimer();
      timeLeft = LEVELS[i].time;
      $('hudTime').textContent = '—';
      $('hudTime').classList.remove('danger');
    } else {
      startTimer(LEVELS[i].time);
    }
    updateHud();
    nextTask();
  }

  var PANELS = '#app .tile, #app .chip, #app .built, #app .block, #app .word,' +
    ' #app .def, #app .btn, #app .pic-card, #app .card';

  function startShower(kind) {
    if (!window.HatDrop) return;
    HatDrop.shower({
      count: 22, size: 22, obstacles: PANELS, live: PANELS,
      band: kind === 'search' ? '#app .ticker' : null
    });
  }

  function startTimer(sec) {
    stopTimer();
    timeLeft = sec;
    $('hudTime').textContent = sec;
    $('hudTime').classList.remove('danger');
    timer = setInterval(function () {
      timeLeft--;
      $('hudTime').textContent = timeLeft;
      if (timeLeft <= 20) $('hudTime').classList.add('danger');
      if (timeLeft <= 0) { stopTimer(); endGame('Время вышло', false); }
    }, 1000);
  }
  function stopTimer() { if (timer !== null) { clearInterval(timer); timer = null; } }
  function updateHud() { $('hudScore').textContent = score; }

  function bindClicks() {
    if (!area || area.__clicksBound) return;
    area.__clicksBound = true;
    area.addEventListener('pointerdown', function (ev) {
      if (!window.Sound) return;
      var t = ev.target;
      if (t && t.closest && t.closest('.tile, .chip, .block, .word, .def, .pic-card, .btn')) {
        window.Sound.pick();
      }
    });
  }

  function right() {
    var p = Math.round(10 * LEVELS[level].mult);
    score += p; correct++;
    updateHud(); showToast('+' + p, true);
    if (window.Sound) window.Sound.ok();
  }
  function wrong() {
    var p = currentPenalty();

    score -= p;
    errors++;
    updateHud(); showToast('−' + p, false);
    if (window.Sound) window.Sound.err();
  }

  function currentPenalty() {
    var cfg = LEVELS[level] || LEVELS[0];
    return cfg.penalty;
  }
  function showToast(t, good) {
    toast.textContent = t;
    toast.className = 'toast show ' + (good ? 'good' : 'bad');
    setTimeout(function () { toast.className = 'toast'; }, 800);
  }

  function makeCtx() {
    return {
      area: area,
      $: $,
      level: level,
      right: right,
      wrong: wrong,
      done: doneTask,
      resetArea: resetArea,
      cleanup: cleanup,
      isRunning: function () { return running; },

      secondsLeft: function () { return timeLeft; }
    };
  }

  function nextTask() {
    if (taskIndex >= tasks.length) { checkLevel(); return; }
    var kind = tasks[taskIndex];
    var fn = (S.Tasks || {})[kind];
    if (!fn) throw new Error('не загружено задание: js/tasks/' + kind + '.js');
    fn(makeCtx());

    var mine = taskIndex;
    setTimeout(function () { if (mine === taskIndex && running) startShower(kind); }, 90);
  }

  function doneTask() {
    taskIndex++;
    setTimeout(nextTask, 500);
  }

  function checkLevel() {
    stopTimer();

    if (!teacher) {
      if (timeLeft > 0) { score += timeLeft; updateHud(); }
      saveProgress(false, '');
    }
    if (level + 1 >= LEVELS.length) {
      if (teacher) { showToast('Конец', true); return; }
      endGame('Все уровни пройдены!', true);
      return;
    }
    startLevel(level + 1);
  }

  function endGame(reason, passed) {
    running = false;
    stopTimer();
    if (window.HatDrop) window.HatDrop.hide();
    saveProgress(true, passed ? 'Победа' : reason);

    $('fTitle').textContent = passed ? 'Победа!' : 'Игра окончена';
    $('fReason').textContent = reason;
    $('fPlayer').textContent = player;
    $('fLevel').textContent = (level + 1) + ' / 3';
    $('fScore').textContent = score;
    $('fCorrect').textContent = correct;
    $('fErrors').textContent = errors;
    $('final').classList.remove('hidden');
    if (window.Sound) (passed ? window.Sound.win() : window.Sound.lose());

    $('againBtn').onclick = function () {
      $('final').classList.add('hidden');
      running = true;
      bindClicks();
      level = 0; score = 0; correct = 0; errors = 0;
      runId = S.newRunId();
      saveProgress(false, '');
      startLevel(0);
    };
  }

  window.addEventListener('pagehide', function () { if (running) saveProgress(false, ''); });
  window.addEventListener('beforeunload', function () { if (running) saveProgress(false, ''); });

  var finishBtn = $('finishBtn');
  if (finishBtn) finishBtn.addEventListener('click', function () {
    if (teacher) { location.href = '../index.html'; return; }
    if (running) endGame('Вы завершили игру досрочно', false);
  });

  function gotoTask(i) {
    if (!teacher || i < 0 || i >= tasks.length) return;
    taskIndex = i;
    nextTask();
  }

  function gotoLevel(i) {
    if (!teacher || i < 0 || i >= LEVELS.length) return;
    startLevel(i);
  }

  function initTeacherNav() {
    var nav = $('tNav');
    if (!nav) return;
    nav.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.tbtn') : null;
      if (!b) return;
      var a = b.getAttribute('data-t');
      if (a === 'prev') gotoTask(taskIndex - 1);
      else if (a === 'next') gotoTask(taskIndex + 1);
      else if (a === 'lprev') gotoLevel(level - 1);
      else if (a === 'lnext') gotoLevel(level + 1);
    });
  }

  var started = false;

  document.addEventListener('DOMContentLoaded', function () {
    if (started) return;
    started = true;
    area = $('area'); toast = $('toast');
    initTeacherNav();
    start();
  });
  window.addEventListener('beforeunload', function () { stopTimer(); });
})();