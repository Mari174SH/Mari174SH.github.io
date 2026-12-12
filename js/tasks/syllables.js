/* Задание 2 — собрать слово из слогов. */

(function () {
  'use strict';
  var S = window.Shlyapa;
  S.Tasks = S.Tasks || {};

  // Задание 2: собрать слово из слогов.
  function makeSyl(level) {
    var cfg = S.LEVELS[level].syl;
    var cands = S.WORDS.filter(function (x) {
      return x.s.length >= cfg.minSyl && x.s.length <= cfg.maxSyl;
    });
    if (!cands.length) cands = S.WORDS.filter(function (x) { return x.s.length >= 2; });

    var word = S.one(cands);

    // лишние слоги берём из других слов, без повторов
    var all = [];
    S.WORDS.forEach(function (x) {
      x.s.forEach(function (syl) {
        if (word.s.indexOf(syl) === -1 && all.indexOf(syl) === -1) all.push(syl);
      });
    });
    var need = Math.max(0, cfg.pool - word.s.length);

    return { word: word, pool: S.shuffle(word.s.concat(S.pick(all, need))) };
  }

  // точка входа: ядро вызывает её через S.Tasks, передавая контекст
  S.Tasks.syl = function (ctx) {
    var area = ctx.area, $ = ctx.$;
    var right = ctx.right, wrong = ctx.wrong, doneTask = ctx.done;
    var resetArea = ctx.resetArea, cleanup = ctx.cleanup;
    var level = ctx.level, isRunning = ctx.isRunning;

    resetArea();
    $('hint').textContent = 'Задание 2 из 4 — поймайте слоги и перетащите в поле (в любое место слова)';

    var q = makeSyl(level);
    var built = [];          // выбранные слоги: {syl, chip}
    var dragState = null;    // что тащим сейчас
    var uidSeq = 1;          // счётчик уникальных id слогов
    var slotIndex = null;    // куда вставить
    var canDrag = !!window.matchMedia;

    var task = document.createElement('p');
    task.className = 'task';
    task.textContent = 'Соберите слово: ' + q.word.d;
    area.appendChild(task);

    var drop = document.createElement('div');
    drop.className = 'drop';
    var pool = document.createElement('div');
    pool.className = 'pool';
    area.appendChild(drop);
    area.appendChild(pool);

    var checkBtn = document.createElement('button');
    checkBtn.className = 'btn';
    checkBtn.textContent = 'Проверить';
    checkBtn.disabled = true;
    area.appendChild(checkBtn);

    function refreshCheck() { checkBtn.disabled = built.length === 0; }

    // гасим подсветку соседей, пока курсор не сдвинется с места
    var hoverLocked = false;
    var lockX = -1e5, lockY = -1e5;   // где был курсор в момент перестановки

    function lockHover(x, y) {
      hoverLocked = true;
      pool.classList.add('nohover');
      if (typeof x === 'number' && typeof y === 'number') {
        lockX = x; lockY = y;
      } else {
        lockX = -1e5; lockY = -1e5;   // координат нет — вернём при любом движении
      }
    }

    function unlockHover(ev) {
      if (!hoverLocked) return;
      if (dragState) return;                       // ещё тащим — подсветка не нужна
      var dx = (ev.clientX || 0) - lockX;
      var dy = (ev.clientY || 0) - lockY;
      if (dx * dx + dy * dy < 36) return;          // курсор почти не сдвинулся (< 6px)
      hoverLocked = false;
      pool.classList.remove('nohover');
    }

    window.addEventListener('pointermove', unlockHover);
    window.addEventListener('pointerdown', unlockHover);
    cleanup.push(function () {
      window.removeEventListener('pointermove', unlockHover);
      window.removeEventListener('pointerdown', unlockHover);
    });

    // Сброс перетаскивания в исходное состояние.

    function resetDrag() {
      if (dragState && dragState.chip && dragState.chip.dataset.done !== '1') {
        dragState.chip.classList.remove('ghost', 'taking');
      }
      if (draggingEl && draggingEl.dataset.done !== '1') {
        draggingEl.classList.remove('ghost', 'held');
        // не убегает сразу после неудачного переноса — успеешь нажать снова
        if (motionOn) draggingEl.__restUntil = lastT + 250;
      }
      dragState = null;
      draggingEl = null;
      pool.classList.remove('dragging');
      clearSlots();
      remeasure();
    }


    var resetTimer = null;
    var dragSeq = 0;      

    function laterReset() {
      if (!dragState) return;
      var token = dragState.token;
      if (resetTimer) clearTimeout(resetTimer);
      // небольшая задержка: dragend приходит в том же тике
      resetTimer = setTimeout(function () {
        resetTimer = null;
        if (!dragState || dragState.token !== token) return;   // это уже другой перенос
        resetDrag();
      }, 50);
    }

    window.addEventListener('mouseup', laterReset);
    window.addEventListener('pointerup', laterReset);
    window.addEventListener('blur', laterReset);
    window.addEventListener('drop', laterReset);
    document.addEventListener('dragend', laterReset, true);
    pool.addEventListener('dblclick', function (ev) {
      ev.preventDefault();
      laterReset();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) laterReset();
    });

    cleanup.push(function () {
      window.removeEventListener('mouseup', laterReset);
      window.removeEventListener('pointerup', laterReset);
      window.removeEventListener('blur', laterReset);
      window.removeEventListener('drop', laterReset);
      document.removeEventListener('dragend', laterReset, true);
      if (resetTimer) clearTimeout(resetTimer);
    });

    // Слог замирает под курсором сразу по нажатию 
    function holdChip(el) {
      if (!el || el.dataset.done === '1') return;
      draggingEl = el;
      el.__restUntil = 0;
      el.classList.add('held');
    }

    function releaseChip() {
      if (dragState) return;                  // идёт настоящий перенос   
      if (draggingEl && draggingEl.dataset.done !== '1') {
        draggingEl.classList.remove('held');
        if (motionOn) draggingEl.__restUntil = lastT + 350;   // пауза, чтобы не убежал
      }
      draggingEl = null;
    }

    window.addEventListener('pointerup', releaseChip);
    window.addEventListener('mouseup', releaseChip);
    window.addEventListener('pointercancel', releaseChip);
    window.addEventListener('touchend', releaseChip);
    window.addEventListener('blur', releaseChip);
    cleanup.push(function () {
      window.removeEventListener('pointerup', releaseChip);
      window.removeEventListener('mouseup', releaseChip);
      window.removeEventListener('pointercancel', releaseChip);
      window.removeEventListener('touchend', releaseChip);
      window.removeEventListener('blur', releaseChip);
    });

    // пул слогов
    q.pool.forEach(function (syl) {
      var chip = document.createElement('div');
      chip.className = 'chip';
      chip.textContent = syl;
      chip.draggable = true;

      // свой id нужен, чтобы отличать одинаковые слоги
      var uid = 'c' + (uidSeq++);
      chip.dataset.uid = uid;

      var press = function (ev) {
        // если предыдущий перенос не закрылся — расчищаем, чтобы не залипло
        if (dragState) resetDrag();
        holdChip(chip);
        if (ev && ev.cancelable && ev.type === 'touchstart') { /* прокрутку не ломаем */ }
      };
      chip.addEventListener('pointerdown', press);
      chip.addEventListener('mousedown', press);
      chip.addEventListener('touchstart', press, { passive: true });

      chip.addEventListener('dragstart', function (ev) {
        if (chip.dataset.done === '1') { ev.preventDefault(); return; }
        // двойной клик может прислать второй dragstart без dragend — снимаем старое
        if (dragState) resetDrag();
        ev.dataTransfer.setData('text/plain', syl);
        ev.dataTransfer.effectAllowed = 'move';
        dragState = { chip: chip, syl: syl, id: uid, inside: false, x: ev.clientX, y: ev.clientY, token: ++dragSeq };

        lockHover(ev.clientX, ev.clientY);
        draggingEl = chip;             // стоит только этот слог, остальные едут дальше
        setTimeout(function () {
          if (chip.dataset.done !== '1') {
            chip.classList.add('ghost');
            pool.classList.add('dragging');
          }
        }, 0);
      });

      chip.addEventListener('dragend', function (ev) {
        // перенос не удался — слог вернулся в пул
        // подсветка держится, пока курсор реально не сдвинется
        lockHover(ev.clientX, ev.clientY);
        resetDrag();
      });

      pool.appendChild(chip);
    });

    // движение слогов по экрану 

    var DRIFT = [
      { speed: 55,  turn: 1400 },   // уровень 1
      { speed: 120, turn: 800  },   // уровень 2
      { speed: 210, turn: 450  }    // уровень 3
    ];
    var drift = DRIFT[Math.min(level, DRIFT.length - 1)];
    var calm = window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
    // без requestAnimationFrame (jsdom, очень старые браузеры) слоги стоят на месте
    var motionOn = !calm && typeof window.requestAnimationFrame === 'function';

    var nodes = [];            // слоги, участвующие в движении
    var poolW = 0, poolH = 0;  // размер области бега
    var safeTop = 0;           // ниже HUD: слоги не закрывают кнопки в шапке
    var draggingEl = null;     // схваченный слог стоит, остальные продолжают ездить
    var rafId = null, lastT = 0, started = false, measureTimer = null;

    function seed(n, t) {
      var a = Math.random() * Math.PI * 2;
      var sp = drift.speed * (0.8 + Math.random() * 0.4);
      n.vx = Math.cos(a) * sp;
      n.vy = Math.sin(a) * sp * 0.8;
      n.nextTurn = t + drift.turn * (0.6 + Math.random() * 0.8);
    }

    // свободное место для нового слога — нижняя половина экрана,
    // чтобы слоги не легли сразу на поле ответа
    function place(el) {
      var w = el.offsetWidth || 80;
      var h = el.offsetHeight || 44;
      var top = safeTop + 12;
      var low = top + Math.max(0, (poolH - top - h - 12) * 0.5);
      var x = 12 + Math.random() * Math.max(1, poolW - w - 24);
      var y = low + Math.random() * Math.max(1, poolH - h - 12 - low);
      el.style.left = Math.round(x) + 'px';
      el.style.top = Math.round(y) + 'px';
    }

    // Верхняя граница полёта — нижний край всего, что стоит над слогами
    function floorOf() {
      var above = [document.querySelector('#app .hud'), $('hint')];
      [].forEach.call(area.children, function (el) {
        if (el !== pool) above.push(el);
      });
      var bottom = 0;
      above.forEach(function (el) {
        if (!el) return;
        var r = el.getBoundingClientRect();
        if (r.bottom > bottom) bottom = r.bottom;
      });
      return bottom;
    }

    // раскладку пересчитываем, когда слог убрали или вернули
    function measure() {
      poolW = pool.clientWidth;
      poolH = pool.clientHeight;
      safeTop = Math.max(0, floorOf() + 12);
      nodes = [];
      [].forEach.call(pool.children, function (el) {
        if (!el.classList.contains('chip')) return;
        if (el.dataset.done === '1') return;         // слог уже в поле ответа
        if (!el.style.left) place(el);               // новый слог — на свободное место
        var n = el.__drift;
        if (!n) {
          n = el.__drift = { el: el, x: 0, y: 0, vx: 0, vy: 0, nextTurn: 0, bx: 0, by: 0, w: 0, h: 0 };
          seed(n, 0);
        }
        n.bx = el.offsetLeft;
        n.by = el.offsetTop;
        n.w = el.offsetWidth;
        n.h = el.offsetHeight;
        nodes.push(n);
      });
    }

    function step(t) {
      rafId = window.requestAnimationFrame(step);
      if (!started) { started = true; lastT = t; return; }   // первый кадр — только запоминаем время
      // dt в секундах с потолком: окно свернули — не прыгаем через полэкрана
      var dt = Math.min((t - lastT) / 1000, 0.05);
      lastT = t;

      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i], el = n.el;
        if (el === draggingEl) continue;         // этот слог держат — пусть стоит
        if (el.__restUntil && t < el.__restUntil) continue;   // только что отпустили
        if (el.dataset.done === '1' || !el.parentNode) continue;

        if (t > n.nextTurn) seed(n, t);          // резко сменил направление

        n.x += n.vx * dt;
        n.y += n.vy * dt;

        // границы — весь экран, но ниже HUD
        var minX = -n.bx, maxX = poolW - n.w - n.bx;
        var minY = safeTop - n.by, maxY = poolH - n.h - n.by;
        if (minX > maxX) { minX = maxX = 0; }
        if (minY > maxY) { minY = maxY = 0; }

        if (n.x < minX) { n.x = minX; n.vx = Math.abs(n.vx); n.nextTurn = 0; }
        else if (n.x > maxX) { n.x = maxX; n.vx = -Math.abs(n.vx); n.nextTurn = 0; }
        if (n.y < minY) { n.y = minY; n.vy = Math.abs(n.vy); n.nextTurn = 0; }
        else if (n.y > maxY) { n.y = maxY; n.vy = -Math.abs(n.vy); n.nextTurn = 0; }

        el.style.transform = 'translate(' + n.x.toFixed(1) + 'px,' + n.y.toFixed(1) + 'px)';
      }
    }

    function remeasure() {
      if (!motionOn) return;
      if (measureTimer) clearTimeout(measureTimer);
      measureTimer = setTimeout(measure, 30);          // дождаться перестроения пула
    }

    if (motionOn) {
      pool.classList.add('wander');
      measure();
      rafId = window.requestAnimationFrame(step);
      window.addEventListener('resize', remeasure);
      cleanup.push(function () {
        if (rafId) window.cancelAnimationFrame(rafId);
        rafId = null;
        if (measureTimer) clearTimeout(measureTimer);
        window.removeEventListener('resize', remeasure);
      });
    }

    // поле сборки
    function renderBuilt() {
      drop.innerHTML = '';
      if (!built.length) {
        var ph = document.createElement('span');
        ph.className = 'ph';
        ph.textContent = 'Перетащите слоги сюда';
        drop.appendChild(ph);
      }
      built.forEach(function (item, idx) {
        var b = document.createElement('div');
        b.className = 'built';
        b.textContent = item.syl;
        b.dataset.idx = idx;
        b.title = 'Нажмите, чтобы вернуть слог в пул';
        b.draggable = true;

        // плашка со слогом и крестиком
        b.textContent = '';
        var txt = document.createElement('span');
        txt.className = 'built-txt';
        txt.textContent = item.syl;
        b.appendChild(txt);

        var x = document.createElement('span');
        x.className = 'built-x';
        x.textContent = '×';
        x.title = 'Вернуть слог в пул';
        // возврат по крестику
        x.addEventListener('mousedown', function (ev) { ev.stopPropagation(); });
        x.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
        x.addEventListener('click', function (ev) {
          ev.stopPropagation();
          ev.preventDefault();
          var at = built.indexOf(item);
          if (at === -1) return;
          returnChip(item, ev);
          built.splice(at, 1);
          renderBuilt();
        });
        b.appendChild(x);

        // клик по плашке тоже возвращает слог
        b.addEventListener('click', function (ev) {
          if (ev.target === x) return;
          var at = built.indexOf(item);
          if (at === -1) return;
          returnChip(item, ev);
          built.splice(at, 1);
          renderBuilt();
        });

        // перетаскивание внутри поля меняет порядок
        b.addEventListener('dragstart', function (ev) {
          ev.dataTransfer.setData('text/plain', item.syl);
          ev.dataTransfer.effectAllowed = 'move';
          b.classList.add('taking');
          dragState = { inside: true, syl: item.syl, id: item.id, chip: item.chip, el: b };
        });
        b.addEventListener('dragend', function () {
          b.classList.remove('taking');
          dragState = null;
          clearSlots();
        });

        drop.appendChild(b);
      });
      refreshCheck();
    }

    function returnChip(item, ev) {
      var chip = item.chip;
      if (!chip) return;
      chip.dataset.done = '0';
      chip.classList.remove('taken-chip', 'taking', 'ghost');
      // пул снова расширился
      if (ev) lockHover(ev.clientX, ev.clientY); else lockHover();
      chip.style.display = '';
      chip.style.visibility = '';
      // вернуть чип на место в пуле
      if (!chip.parentNode) pool.appendChild(chip);
      remeasure();
    }

    // зазоры между плашками — это место вставки
    function clearSlots() {
      slotIndex = null;
      [].forEach.call(drop.querySelectorAll('.gap'), function (g) { g.classList.remove('hot'); });
    }

    // позицию считаем по курсору, а не по последнему подсвеченному зазору
    function highlightAt(x) {
      var pos = positionFromX(x);
      slotIndex = pos;
      [].forEach.call(drop.querySelectorAll('.gap'), function (g) {
        g.classList.toggle('hot', +g.dataset.idx === pos);
      });
      return pos;
    }

    function buildSlots() {
      if (drop.querySelectorAll('.built').length === 0) return;
      var gaps = drop.querySelectorAll('.gap');
      if (gaps.length === built.length + 1) return;   // уже построены
      [].forEach.call(drop.querySelectorAll('.gap'), function (g) { g.remove(); });
      var kids = [].slice.call(drop.children).filter(function (n) {
        return n.classList && n.classList.contains('built');
      });
      for (var i = 0; i <= kids.length; i++) {
        var g = document.createElement('div');
        g.className = 'gap';
        g.dataset.idx = i;
        g.addEventListener('dragover', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          ev.dataTransfer.dropEffect = 'move';
          drop.classList.add('over');
          // индекс зазора не используем — только координату
          highlightAt(ev.clientX);
        });
        drop.insertBefore(g, kids[i] || null);
      }
    }

    drop.addEventListener('dragover', function (ev) {
      ev.preventDefault();
      ev.dataTransfer.dropEffect = 'move';
      drop.classList.add('over');
      buildSlots();
      // курсор может быть и в отступе поля
      if (built.length) highlightAt(ev.clientX);
    });
    drop.addEventListener('dragleave', function (ev) {
      if (ev.target === drop) drop.classList.remove('over');
      // курсор ушёл из поля — снимаем подсветку
      var to = ev.relatedTarget;
      if (!to || !drop.contains(to)) clearSlots();
    });

    drop.addEventListener('drop', function (ev) {
      ev.preventDefault();
      drop.classList.remove('over');
      if (!isRunning()) return;

      // при отпускании позицию берём по курсору
      var pos = (typeof ev.clientX === 'number')
        ? positionFromX(ev.clientX)
        : (slotIndex === null ? 0 : slotIndex);

      // слог уже стоит в поле — меняем порядок
      if (dragState && dragState.inside !== undefined) {
        var from = built.findIndex(function (b) { return b.syl === dragState.syl && b.id === dragState.id; });
        if (from !== -1) {
          var moved = built.splice(from, 1)[0];
          var tgt = (pos > from) ? pos - 1 : pos;
          if (tgt < 0) tgt = 0;
          if (tgt > built.length) tgt = built.length;
          built.splice(tgt, 0, moved);
          clearSlots();
          renderBuilt();
          return;
        }
      }

      // новый слог из пула
      if (!dragState) return;
      var chip = dragState.chip;
      if (!chip || chip.dataset.done === '1') return;

      // один и тот же слог не должен попасть в поле дважды
      var dup = built.some(function (b) { return b.id === dragState.id; });
      if (dup) { clearSlots(); return; }

      chip.dataset.done = '1';
      chip.classList.remove('taking', 'ghost');
      chip.classList.add('taken-chip');
      // сжимаем пул, чтобы не загорелся соседний слог
      lockHover(dragState.x, dragState.y);
      // убираем чип из пула совсем
      if (chip.parentNode) chip.parentNode.removeChild(chip);

      var item = { syl: dragState.syl, id: dragState.id, chip: chip };
      if (pos < 0) pos = 0;
      if (pos > built.length) pos = built.length;
      built.splice(pos, 0, item);

      clearSlots();
      renderBuilt();
      remeasure();
      // поле стало выше или ниже — слоги не должны оказаться на нём
      setTimeout(measure, 0);
    });

    // позиция вставки по горизонтали
    function positionFromX(x) {
      var els = [].slice.call(drop.querySelectorAll('.built'));
      if (!els.length) return 0;
      for (var i = 0; i < els.length; i++) {
        var r = els[i].getBoundingClientRect();
        if (x < r.left + r.width / 2) return i;
      }
      return els.length;
    }

    checkBtn.addEventListener('click', function () {
      if (!isRunning()) return;
      var answer = built.map(function (b) { return b.syl; }).join('');
      if (answer === q.word.w) {
        drop.classList.add('correct');
        right();
        doneTask();
      } else {
        drop.classList.add('shake', 'wrong');
        wrong();
        setTimeout(function () {
          drop.classList.remove('shake', 'wrong');
          built.forEach(function (item) { returnChip(item); });
          built = [];
          slotIndex = null;
          renderBuilt();
        }, 600);
      }
    });

    renderBuilt();
    refreshCheck();
  };
})();
