/* Логика игры: уровни, задания, баллы и таймер. */
(function () {
  'use strict';

  var S = window.Shlyapa;

  // Настройки уровней: время в секундах, множитель за верный ответ,
  // штраф за ошибку и параметры заданий.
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
      paths:   { pairs: 7 }
    }
  ];

  // уровни и реестр заданий доступны файлам из js/tasks/
  S.LEVELS = LEVELS;
  S.Tasks = S.Tasks || {};

  // состояние игры
  var player = '', level = 0, score = 0, correct = 0, errors = 0;
  var runId = '';          // id текущей партии — по нему запись в рейтинге обновляется, а не дублируется
  var taskIndex = 0, tasks = [];
  var timeLeft = 0, timer = null, running = false;

  var $ = function (id) { return document.getElementById(id); };
  var area, toast;

  // обработчики, которые надо снять при смене задания
  var cleanup = [];

  function resetArea() {
    for (var i = 0; i < cleanup.length; i++) {
      try { cleanup[i](); } catch (e) { }
    }
    cleanup.length = 0;   // не пересоздаём массив: на него ссылается ctx заданий
    area.innerHTML = '';
  }

  // старт
  function start() {
    var p = new URLSearchParams(location.search).get('player');
    player = p || S.getPlayer();
    if (!player) { location.href = 'index.html'; return; }
    S.savePlayer(player);

    $('hudPlayer').textContent = player;
    $('final').classList.add('hidden');
    running = true;
    level = 0; score = 0; correct = 0; errors = 0;

    // запись в рейтинге появляется уже на старте
    runId = S.newRunId();
    saveProgress(false, '');

    startLevel(0);
  }

  // сохраняем текущее состояние партии
  function saveProgress(finished, reason) {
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
    startTimer(LEVELS[i].time);
    updateHud();
    nextTask();
  }

  // таймер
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

  // баллы
  function right() {
    var p = Math.round(10 * LEVELS[level].mult);
    score += p; correct++;
    updateHud(); showToast('+' + p, true);
  }
  function wrong() {
    var p = currentPenalty();
    // ошибка списывает штраф уровня, счёт может уйти в минус
    score -= p;
    errors++;
    updateHud(); showToast('−' + p, false);
  }

  // штраф текущего уровня
  function currentPenalty() {
    var cfg = LEVELS[level] || LEVELS[0];
    return cfg.penalty;
  }
  function showToast(t, good) {
    toast.textContent = t;
    toast.className = 'toast show ' + (good ? 'good' : 'bad');
    setTimeout(function () { toast.className = 'toast'; }, 800);
  }
  // Переход между заданиями. Сами задания лежат отдельными файлами в js/tasks/
  // и регистрируются в S.Tasks; ядро передаёт каждому общий контекст.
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
      // остаток времени на уровне: заданию нужно знать, сколько у игрока есть,
      // чтобы не тянуть с подсказкой дольше, чем длится сам уровень
      secondsLeft: function () { return timeLeft; }
    };
  }

  function nextTask() {
    if (taskIndex >= tasks.length) { checkLevel(); return; }
    var kind = tasks[taskIndex];
    var fn = (S.Tasks || {})[kind];
    if (!fn) throw new Error('не загружено задание: js/tasks/' + kind + '.js');
    fn(makeCtx());
  }

  function doneTask() {
    taskIndex++;
    setTimeout(nextTask, 500);
  }

  function checkLevel() {
    stopTimer();
    // уровень пройден: бонус за оставшееся время и следующий уровень
    if (timeLeft > 0) { score += timeLeft; updateHud(); }
    saveProgress(false, '');          // набранное видно в рейтинге сразу
    if (level + 1 >= LEVELS.length) { endGame('Все уровни пройдены!', true); return; }
    startLevel(level + 1);
  }


  // конец игры
  function endGame(reason, passed) {
    running = false;
    stopTimer();
    saveProgress(true, passed ? 'Победа' : reason);

    $('fTitle').textContent = passed ? 'Победа!' : 'Игра окончена';
    $('fReason').textContent = reason;
    $('fPlayer').textContent = player;
    $('fLevel').textContent = (level + 1) + ' / 3';
    $('fScore').textContent = score;
    $('fCorrect').textContent = correct;
    $('fErrors').textContent = errors;
    $('final').classList.remove('hidden');

    $('againBtn').onclick = function () {
      $('final').classList.add('hidden');
      running = true;
      level = 0; score = 0; correct = 0; errors = 0;
      runId = S.newRunId();
      saveProgress(false, '');
      startLevel(0);
    };
  }

  // закрыли вкладку посреди партии — сохраняем то, что успели набрать
  window.addEventListener('pagehide', function () { if (running) saveProgress(false, ''); });
  window.addEventListener('beforeunload', function () { if (running) saveProgress(false, ''); });

  // кнопка «Завершить» в HUD
  var finishBtn = $('finishBtn');
  if (finishBtn) finishBtn.addEventListener('click', function () {
    if (running) endGame('Вы завершили игру досрочно', false);
  });

  // защита от повторного запуска: два DOMContentLoaded (или повторное
  // подключение скрипта) не должны заводить вторую запись в рейтинге
  var started = false;

  document.addEventListener('DOMContentLoaded', function () {
    if (started) return;
    started = true;
    area = $('area'); toast = $('toast');
    start();
  });
  window.addEventListener('beforeunload', function () { stopTimer(); });
})();