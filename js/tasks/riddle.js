/* Задание 4 — загадка с картинками.
*/

(function () {
  'use strict';
  var S = window.Shlyapa;
  S.Tasks = S.Tasks || {};

  // сколько миллисекунд картинка висит на экране, по уровням 1-3
  var LIFE = [4200, 2900, 1900];
  // сколько картинок одновременно на поле
  var SLOTS = [3, 4, 5];
  // пауза между исчезновением обманки и её появлением в другом месте
  var GAP = [700, 550, 420];
  // пауза перед первым появлением — чтобы успеть прочитать загадку
  var START_DELAY = 900;
  // сколько миллисекунд отгадка отдыхает ВНЕ экрана, прежде чем появиться снова.
  var ANSWER_REST = [1000, 1800, 2600];
  // два щелчка по одной картинке считаются выбором, если уложились в это время
  var DOUBLE_MS = 450;

  // правила вынесены наружу: по ним проверяется «чем выше уровень, тем меньше время»
  S.RIDDLE_RULES = { life: LIFE, slots: SLOTS, gap: GAP, answerRest: ANSWER_REST };

  function riddlePool(lvl) {
    var pool = S.RIDDLES.filter(function (r) { return r.lvl === lvl; });
    return pool.length ? pool : S.RIDDLES;
  }

  // путь к картинке по ответу
  function iconOf(answer) {
    var id = S.PICTURES && S.PICTURES[answer];
    return id ? 'img/answers/' + id + '.svg' : '';
  }

  S.Tasks.riddle = function (ctx) {
    var area = ctx.area, $ = ctx.$;
    var right = ctx.right, wrong = ctx.wrong, doneTask = ctx.done;
    var resetArea = ctx.resetArea, cleanup = ctx.cleanup;
    var level = Math.min(Math.max(ctx.level | 0, 0), 2);
    var isRunning = ctx.isRunning;

    resetArea();
    $('hint').textContent = 'Задание 4 из 4 — найдите отгадку среди картинок';

    var r = S.one(riddlePool(level + 1));
    var answer = r.a;

    var task = document.createElement('p');
    task.className = 'task riddle-text';
    task.textContent = r.q;
    area.appendChild(task);

    var note = document.createElement('p');
    note.className = 'pic-note';
    note.textContent = 'Картинки появляются ненадолго — щёлкните по отгадке дважды.';
    area.appendChild(note);

    var field = document.createElement('div');
    field.className = 'pic-field';
    area.appendChild(field);

    var life = LIFE[level], gap = GAP[level], count = SLOTS[level];
    var rest = ANSWER_REST[level];

    var firstLife = Math.round(life * 0.5);

    var cards = [];          // { el, img, bar, answer, isAnswer, state }
    var timers = [];
    var finished = false;
    var answerCard = null;   // плашка, на которой сейчас отгадка
    var answerBackAt = 0;    // раньше этого момента отгадку не показываем

    // Отгадка не выходит первой: первые появления отданы обманкам, а она
    // появляется на плашке со случайным номером.
    var answerGate = count + Math.floor(Math.random() * 2);
    var shown = 0;        // сколько картинок уже вышло с начала задания

    var readMs = 2200 + Math.min(4000, (r.q || '').length * 45);

    // Момент, раньше которого отгадки на поле не будет
    var startedAt = Date.now();
    var answerFrom = START_DELAY + readMs + firstLife + gap * count +
                     Math.random() * (firstLife + gap * count);


    // Отводим на ожидание не больше трети остатка — даже в худшем случае правильная картинка успеет
    // показаться несколько раз
    var left = ctx.secondsLeft ? ctx.secondsLeft() : 0;
    if (left > 0) answerFrom = Math.min(answerFrom, Math.max(1500, left * 1000 / 3));
    var answerLeftAt = 0;    // когда отгадка в последний раз ушла с поля

    // все ответы, для которых есть картинка, кроме отгадки — из них берём обманки
    var others = [];
    (S.RIDDLES || []).forEach(function (x) {
      if (x.a !== answer && iconOf(x.a) && others.indexOf(x.a) === -1) others.push(x.a);
    });

    function later(fn, ms) {
      var id = setTimeout(function () {
        var at = timers.indexOf(id);
        if (at !== -1) timers.splice(at, 1);   // сработавший таймер держать незачем
        if (!finished) fn();
      }, ms);
      timers.push(id);
      return id;
    }

    function cancel(id) {
      if (!id) return;
      clearTimeout(id);
      var at = timers.indexOf(id);
      if (at !== -1) timers.splice(at, 1);
    }


    function schedule(card, fn, ms) {
      cancel(card.t);
      card.t = later(function () {
        card.t = 0;
        fn();
      }, ms);
    }

    function stopAll() {
      for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]);
      timers.length = 0;
    }

    function pickDistractor() {
      return others.length ? others[Math.floor(Math.random() * others.length)] : answer;
    }

    // расстояние до ближайшей уже стоящей картинки — чтобы плашки не ложились друг на друга
    function nearest(x, y, skip) {
      var min = Infinity;
      for (var i = 0; i < cards.length; i++) {
        var c = cards[i];
        if (c.el === skip || c.state !== 'live') continue;
        var cw = c.el.offsetWidth || 104, ch = c.el.offsetHeight || 104;
        var dx = (parseFloat(c.el.style.left) || 0) + cw / 2 - x;
        var dy = (parseFloat(c.el.style.top) || 0) + ch / 2 - y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < min) min = d;
      }
      return min === Infinity ? 9999 : min;
    }

    function place(el) {
      var fw = field.clientWidth || 660;
      var fh = field.clientHeight || 340;
      var w = el.offsetWidth || 104;
      var h = el.offsetHeight || 104;
      var pad = 10;
      var maxX = Math.max(pad, fw - w - pad);
      var maxY = Math.max(pad, fh - h - pad);
      var best = { x: pad, y: pad }, bestD = -1;

      // несколько попыток: берём место подальше от соседей
      for (var i = 0; i < 24; i++) {
        var x = pad + Math.random() * Math.max(1, maxX - pad);
        var y = pad + Math.random() * Math.max(1, maxY - pad);
        var d = nearest(x + w / 2, y + h / 2, el);
        if (d > bestD) { bestD = d; best = { x: x, y: y }; }
        if (d > 150) break;
      }
      el.style.left = Math.round(best.x) + 'px';
      el.style.top = Math.round(best.y) + 'px';
    }

    // перезапустить полоску-таймер: анимация должна начаться с начала
    function restartBar(card) {
      var bar = card.bar;
      bar.style.animation = 'none';
      void bar.offsetWidth;
      bar.style.animation = '';
    }

    function takeAnswerRole() {
      if (answerCard) return false;                 // отгадка уже на поле
      if (shown < answerGate) return false;         // ещё идут первые обманки

      // Игрок ещё не дочитал загадку — правильную картинку не показываем
      if (Date.now() - startedAt < answerFrom) return false;

      // После ухода отгадка отдыхает
      if (Date.now() < answerBackAt) return false;
      if (answerLeftAt && Date.now() - answerLeftAt < rest + 2400 &&
          Math.random() > 0.55) return false;

      return true;
    }

    function spawn(card, onceLife) {
      if (finished || !isRunning()) return;

      var dur = onceLife || life;

      card.isAnswer = takeAnswerRole();
      shown++;
      card.answer = card.isAnswer ? answer : pickDistractor();
      if (card.isAnswer) answerCard = card;

      card.img.setAttribute('src', iconOf(card.answer));   
      card.el.dataset.pic = (S.PICTURES && S.PICTURES[card.answer]) || '';
      card.el.classList.remove('out', 'wrong', 'right', 'freeze');
      card.el.classList.add('show');
      card.el.style.setProperty('--life', dur + 'ms');
      place(card.el);
      restartBar(card);

      card.state = 'live';
      card.el.dataset.shown = String(Date.now());
      schedule(card, function () { expire(card); }, dur);
    }

    function expire(card) {
      if (finished || !isRunning()) return;

      var wasAnswer = card.isAnswer;
      if (wasAnswer) {
        // отгадка уходит с экрана, как и все остальные, — но возвращается
        // на эту же плашку через rest, а не через общую паузу
        answerCard = null;
        answerBackAt = Date.now() + rest + Math.floor(Math.random() * 500);
        answerLeftAt = Date.now();
      }

      card.state = 'gap';
      card.el.classList.remove('show');
      card.el.classList.add('out');
      schedule(card, function () {
        card.el.classList.remove('out');
        spawn(card);
      }, gap);
    }

    function activate(card) {
      if (finished || !isRunning() || card.state !== 'live') return;

      if (card.isAnswer) {
        finished = true;
        answerCard = null;
        stopAll();
        card.el.classList.add('right');
        cards.forEach(function (c) {
          if (c !== card) c.el.classList.add('freeze');
        });
        right();
        doneTask();
        return;
      }

      // ошибка: картинка краснеет и уходит с поля, штраф начисляется
      wrong();
      card.state = 'gap';
      card.el.classList.add('wrong');
      schedule(card, function () {
        card.el.classList.remove('wrong', 'show');
        card.el.classList.add('out');
        schedule(card, function () {
          card.el.classList.remove('out');
          spawn(card);
        }, gap);
      }, 380);
    }

    function bind(card) {
      var last = 0;
      card.el.addEventListener('click', function (ev) {
        ev.preventDefault();
        if (finished) return;
        var now = Date.now();
        if (now - last < DOUBLE_MS) {
          last = 0;
          activate(card);
        } else {
          last = now;
        }
      });
      card.el.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          activate(card);            
        }
      });
    }

    for (var i = 0; i < count; i++) {
      var el = document.createElement('div');
      el.className = 'pic-card';
      el.setAttribute('role', 'button');
      el.tabIndex = 0;

      var img = document.createElement('img');
      img.alt = '';                  
      img.draggable = false;
      el.appendChild(img);

      var bar = document.createElement('span');
      bar.className = 'pic-bar';
      el.appendChild(bar);

      var card = { el: el, img: img, bar: bar, answer: '', isAnswer: false, state: 'gap', t: 0 };
      bind(card);
      field.appendChild(el);
      place(el);
      cards.push(card);
    }

    // первые появления — обманки: отгадку выдаёт takeAnswerRole
    cards.forEach(function (card, idx) {
      later(function () { spawn(card, firstLife); }, START_DELAY + idx * 240);
    });

    // при изменении размера окна картинки не должны вылезти за поле
    function onResize() {
      cards.forEach(function (c) {
        if (c.state === 'live') place(c.el);
      });
    }
    window.addEventListener('resize', onResize);

    cleanup.push(function () {
      finished = true;
      stopAll();
      window.removeEventListener('resize', onResize);
    });
  };
})();
