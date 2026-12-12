
/* Задание 3 — сначала разбросанные карточки по колонкам, потом соединение.*/

(function () {
  'use strict';
  var S = window.Shlyapa;
  S.Tasks = S.Tasks || {};

  var pathState = null;

  function makePaths(level) {
    var n = S.LEVELS[level].paths.pairs;
    var picked = S.pick(S.WORDS, n);
    var pairs = picked.map(function (w) { return { word: w.w, def: w.d, id: w.w }; });
    // определения перемешиваем отдельно от слов
    var defs = S.shuffle(pairs.map(function (p) { return { id: p.id, text: p.def }; }));
    return {
      pairs: pairs,
      words: S.shuffle(pairs.map(function (p) { return { id: p.id, text: p.word }; })),
      defs: defs
    };
  }

  // точка входа: ядро вызывает её через S.Tasks, передавая контекст
  S.Tasks.paths = function (ctx) {
    var area = ctx.area, $ = ctx.$;
    var right = ctx.right, wrong = ctx.wrong, doneTask = ctx.done;
    var resetArea = ctx.resetArea, cleanup = ctx.cleanup;
    var level = ctx.level, isRunning = ctx.isRunning;

    resetArea();
    $('hint').textContent = 'Задание 3 из 4 — разложите карточки и соедините слово с определением';

    var q = makePaths(level);
    var total = q.pairs.length;
    var blocks = total * 2;

    var phase = 'sort';                 // 'sort' — раскладываем, 'link' — соединяем
    var sorted = 0, solved = 0;
    var wordEls = {}, defEls = {};
    var selectedId = null, selectedEl = null;
    var flashTimer = null, hintTimer = null;
    var fieldItems = [];                // { el, slot, jx, jy, rot } — где лежит каждая карточка

    var task = document.createElement('p');
    task.className = 'task';
    area.appendChild(task);

    var sortHint = document.createElement('p');
    sortHint.className = 'sort-hint';
    area.appendChild(sortHint);

    // поле, по которому разбросаны карточки
    var field = document.createElement('div');
    field.className = 'sort-field';

    field.style.display = 'grid';
    field.style.justifyItems = 'center';
    field.style.alignItems = 'center';
    area.appendChild(field);

    var board = document.createElement('div');
    board.className = 'board sorting';

    var layer = document.createElement('div');
    layer.className = 'lines-wrap';
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'lines');
    layer.appendChild(svg);
    board.appendChild(layer);

    var colL = document.createElement('div'), colR = document.createElement('div');
    colL.className = 'col col-left';
    colR.className = 'col col-right';
    board.appendChild(colL);
    board.appendChild(colR);
    area.appendChild(board);

    colL.appendChild(head('слова'));
    colR.appendChild(head('определения'));

    function head(text) {
      var h = document.createElement('div');
      h.className = 'col-head';
      h.textContent = text;
      return h;
    }

    function setTaskText() {
      task.textContent = phase === 'sort'
        ? 'Разложите карточки: левая кнопка — слова, правая — определения. Осталось: ' + (blocks - sorted)
        : 'Соедините слово с его значением: ' + solved + ' из ' + total;
    }
    setTaskText();

    function flash(msg) {
      sortHint.textContent = msg;
      if (flashTimer) clearTimeout(flashTimer);
      flashTimer = setTimeout(function () { sortHint.textContent = ''; flashTimer = null; }, 1900);
    }

    //карточки 

    function makeCard(item, kind) {
      var el = document.createElement('div');
      el.className = 'block';
      el.dataset.id = item.id;
      el.dataset.kind = kind;
      el.textContent = item.text;
      el.title = 'Левая кнопка — слова, правая — определения';
      // страховка: карточка сидит в ячейке сетки, а не висит на координатах.
      el.style.position = 'relative';

      el.addEventListener('click', function () {
        if (!isRunning()) return;
        if (el.__swallow) { el.__swallow = false; return; }
        if (phase === 'sort') { putTo(el, 'left'); return; }
        if (el.classList.contains('done')) return;
        if (kind === 'word') selectWord(el.dataset.id, el);
        else pickDef(el);
      });

      el.addEventListener('contextmenu', function (ev) {
        ev.preventDefault();
        if (!isRunning() || phase !== 'sort') return;
        putTo(el, 'right');
      });

      // тап — слова, долгое нажатие — определения (правой кнопки на тач-экране нет)
      el.addEventListener('touchstart', function () {
        if (phase !== 'sort') return;
        el.__lp = setTimeout(function () {
          el.__lp = null;
          el.__swallow = true;
          putTo(el, 'right');
        }, 550);
      }, { passive: true });

      el.addEventListener('touchend', function () {
        if (!el.__lp) return;                 // долгое нажатие уже сработало
        clearTimeout(el.__lp);
        el.__lp = null;
        el.__swallow = true;
        putTo(el, 'left');
      }, { passive: true });

      el.addEventListener('touchmove', function () {
        // палец поехал — это не нажатие, значит и не долгое нажатие
        if (el.__lp) { clearTimeout(el.__lp); el.__lp = null; }
      }, { passive: true });

      field.appendChild(el);
      fieldItems.push({ el: el, slot: 0, jx: 0, jy: 0, rot: 0 });
    }

    q.words.forEach(function (w) { makeCard(w, 'word'); });
    q.defs.forEach(function (d) { makeCard(d, 'def'); });

    // раскладка по полю 

    // карточки получают случайные ячейки сетки, плюс сдвиг и наклон:
    function scatter() {
      var slots = [];
      for (var i = 0; i < fieldItems.length; i++) slots.push(i);
      slots = S.shuffle(slots);

      fieldItems.forEach(function (item, i) {
        item.slot = slots[i];
        item.jx = Math.random() * 2 - 1;              // −1…1
        item.jy = Math.random() * 2 - 1;
        item.rot = (Math.random() * 2 - 1) * 4;       // ±4°
      });
      layout();
    }

    var CARD_W = 172;          // совпадает с max-width у .block
    var ROW_GAP = 12;

    function place() {
      if (!fieldItems.length) return;
      var W = field.clientWidth || 720;

      var cols = Math.max(2, Math.min(4, Math.round(W / 250)));
      var rows = Math.max(1, Math.ceil(blocks / cols));
      var cellW = W / cols;

      // поле — система координат для карточек, а не сетка
      field.style.position = 'relative';
      field.style.display = 'block';

      // ширину задаём в пикселях: при absolute-позиционировании width: 100%
      var cardH = 74;
      fieldItems.forEach(function (item) {
        item.el.style.width = CARD_W + 'px';
        var h = item.el.offsetHeight || 0;
        if (h > cardH) cardH = h;
      });
      var rowH = cardH + ROW_GAP;

      // высота фиксирована на все строки сразу: пустые строки не исчезают
      field.style.height = Math.max(240, rows * rowH) + 'px';
      field.style.minHeight = '';

      var padX = Math.max(4, (cellW - CARD_W) / 2);
      var dxMax = Math.min(26, Math.max(6, (cellW - 196) / 2));
      var dyMax = 12;

      fieldItems.forEach(function (item) {
        var c = item.slot % cols, r = Math.floor(item.slot / cols);
        var h = item.el.offsetHeight || cardH;
        item.el.style.position = 'absolute';
        item.el.style.left = Math.round(c * cellW + padX) + 'px';
        item.el.style.top = Math.round(r * rowH + (rowH - h) / 2) + 'px';
        item.el.style.setProperty('--dx', (item.jx * dxMax).toFixed(1) + 'px');
        item.el.style.setProperty('--dy', (item.jy * dyMax).toFixed(1) + 'px');
        item.el.style.setProperty('--rot', item.rot.toFixed(1) + 'deg');
      });
    }

    var layoutTries = 0;
    function layout() {
      if (!field.clientWidth && layoutTries < 3) {
        layoutTries++;
        (window.requestAnimationFrame || function (fn) { setTimeout(fn, 16); })(layout);
        return;
      }
      place();
    }

    scatter();
    layout();

    // перенос карточки в колонку

    function putTo(el, side) {
      if (phase !== 'sort') return;
      var idx = indexOfCard(el);
      if (idx < 0) return;

      var kind = el.dataset.kind;
      var want = kind === 'word' ? 'left' : 'right';

      if (side !== want) {
        el.classList.remove('shake');
        void el.offsetWidth;                  // перезапуск анимации
        el.classList.add('shake');
        setTimeout(function () { el.classList.remove('shake'); }, 420);
        flash(kind === 'word'
          ? 'Это слово — ему место в левой колонке (левая кнопка).'
          : 'Это определение — ему место в правой колонке (правая кнопка).');
        return;
      }

      // карточка уходит с поля и прилетает в свою колонку
      fieldItems.splice(idx, 1);
      el.classList.add('leaving');
      el.style.pointerEvents = 'none';

      setTimeout(function () {
        el.classList.remove('block', 'leaving', 'shake');
        el.classList.add(kind === 'word' ? 'word' : 'def', 'landing');
        el.removeAttribute('style');
        el.removeAttribute('title');
        (side === 'left' ? colL : colR).appendChild(el);
        (kind === 'word' ? wordEls : defEls)[el.dataset.id] = el;

        sorted++;
        sortHint.textContent = '';
        setTaskText();
        if (sorted === blocks) startLink();
      }, 170);
    }

    function indexOfCard(el) {
      for (var i = 0; i < fieldItems.length; i++) {
        if (fieldItems[i].el === el) return i;
      }
      return -1;
    }

    // фаза 2 

    function startLink() {
      phase = 'link';
      // страховка на случай, если карточка переехала мимо putTo
      [].forEach.call(board.querySelectorAll('[title]'), function (el) {
        if (!el.classList.contains('handle')) el.removeAttribute('title');
      });
      collapseField();
      board.classList.remove('sorting');
      setTaskText();
      q.pairs.forEach(function (p) { attachHandle(wordEls[p.id], p.id); });
      scheduleDraw();
    }

    function collapseField() {
      field.classList.add('empty');
      var from = field.offsetHeight;
      field.style.minHeight = '0px';
      field.style.height = from + 'px';
      field.style.overflow = 'hidden';
      field.style.transition = 'height .26s ease, opacity .26s ease, margin .26s ease';

      var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
      raf(function () {
        field.style.height = '0px';
        field.style.opacity = '0';
        field.style.marginTop = '0px';
        field.style.marginBottom = '0px';
      });

      // подсказка о промахе 
      setTimeout(function () {
        field.style.display = 'none';
        sortHint.style.display = 'none';
      }, 280);
    }

    function attachHandle(el, id) {
      if (!el || el.querySelector('.handle')) return;
      var handle = document.createElement('span');
      handle.className = 'handle';
      handle.title = 'Потяните дорожку к определению';
      el.appendChild(handle);

      handle.addEventListener('pointerdown', function (ev) {
        if (!isRunning() || phase !== 'link' || el.classList.contains('done')) return;
        ev.preventDefault();
        ev.stopPropagation();
        if (handle.setPointerCapture) handle.setPointerCapture(ev.pointerId);
        var br = board.getBoundingClientRect();
        var hr = handle.getBoundingClientRect();
        el.classList.add('dragging');
        pathState = {
          id: id, el: el,
          x1: hr.left + hr.width / 2 - br.left,
          y1: hr.top + hr.height / 2 - br.top
        };
        dragLine(pathState.x1, pathState.y1, ev.clientX - br.left, ev.clientY - br.top);
      });

      handle.addEventListener('pointermove', function (ev) {
        if (!pathState) return;
        var br = board.getBoundingClientRect();
        dragLine(pathState.x1, pathState.y1, ev.clientX - br.left, ev.clientY - br.top);
        // подсвечиваем определение под курсором
        var under = document.elementFromPoint
          ? document.elementFromPoint(ev.clientX, ev.clientY) : null;
        var defEl = under && under.closest ? under.closest('.def') : null;
        [].forEach.call(colR.children, function (d) { d.classList.remove('over'); });
        if (defEl && !defEl.classList.contains('done')) defEl.classList.add('over');
      });

      handle.addEventListener('pointercancel', function () {
        if (el) el.classList.remove('dragging');
        [].forEach.call(colR.children, function (d) { d.classList.remove('over'); });
        clearDragLine();
        pathState = null;
        draw();
      });

      handle.addEventListener('pointerup', function (ev) {
        if (!pathState) return;
        var under = document.elementFromPoint
          ? document.elementFromPoint(ev.clientX, ev.clientY) : null;
        var defEl = under && under.closest ? under.closest('.def') : null;
        el.classList.remove('dragging');
        [].forEach.call(colR.children, function (d) { d.classList.remove('over'); });
        clearDragLine();
        var st = pathState;
        pathState = null;
        if (defEl) tryLink(st.id, st.el, defEl);
        else draw();
      });
    }

    //  соединение 

    function selectWord(id, el) {
      if (phase !== 'link') return;
      if (selectedEl) selectedEl.classList.remove('selected');
      if (selectedId === id) { selectedId = null; selectedEl = null; return; }
      selectedId = id;
      selectedEl = el;
      el.classList.add('selected');
    }

    function pickDef(defEl) {
      if (phase !== 'link' || defEl.classList.contains('done')) return;
      if (selectedEl) { tryLink(selectedEl.dataset.id, selectedEl, defEl); return; }
      // клик по определению без выбранного слова — не ошибка
      hintPickWord(defEl);
    }

    // мягкая подсказка: подсвечиваем колонку со словами
    function hintPickWord(defEl) {
      defEl.classList.add('need-word');
      [].forEach.call(colL.children, function (w) {
        if (w.classList && w.classList.contains('word') && !w.classList.contains('done')) {
          w.classList.add('nudge');
        }
      });
      if (hintTimer) clearTimeout(hintTimer);
      hintTimer = setTimeout(function () {
        hintTimer = null;
        if (defEl) defEl.classList.remove('need-word');
        [].forEach.call(colL.children, function (w) { w.classList.remove('nudge'); });
      }, 600);
    }

    function tryLink(id, wordEl, defEl) {
      if (phase !== 'link') return;
      if (!wordEl || wordEl.classList.contains('done')) return;
      if (!defEl || defEl.classList.contains('done')) return;

      if (id === defEl.dataset.id) {
        wordEl.classList.add('done');
        defEl.classList.add('done');
        var hd = wordEl.querySelector('.handle');
        if (hd) hd.remove();
        if (selectedEl) selectedEl.classList.remove('selected');
        selectedId = null;
        selectedEl = null;
        solved++;
        right();
        setTaskText();
        draw();
        if (solved === total) doneTask();
      } else {
        defEl.classList.add('shake');
        wordEl.classList.add('shake');
        [].forEach.call(colR.children, function (d) { d.classList.remove('over'); });
        [].forEach.call(colL.children, function (w2) {
          if (!w2.classList) return;
          w2.classList.remove('dragging');
          w2.classList.remove('selected');
        });
        if (selectedEl) selectedEl.classList.remove('selected');
        selectedId = null;
        selectedEl = null;
        clearDragLine();
        draw();
        setTimeout(function () {
          defEl.classList.remove('shake');
          wordEl.classList.remove('shake');
        }, 500);
        wrong();
      }
    }

    //  линии 

    var dragPath = null;

    function dragLine(x1, y1, x2, y2) {
      var br = board.getBoundingClientRect();
      svg.setAttribute('width', br.width);
      svg.setAttribute('height', br.height);
      if (!dragPath) {
        dragPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        dragPath.setAttribute('stroke', '#f9a826');
        dragPath.setAttribute('stroke-width', '3');
        dragPath.setAttribute('stroke-dasharray', '8 6');
        dragPath.setAttribute('fill', 'none');
        dragPath.setAttribute('stroke-linecap', 'round');
        svg.appendChild(dragPath);
      }
      var mid = (x1 + x2) / 2;
      dragPath.setAttribute('d', 'M' + x1 + ',' + y1 + ' C' + mid + ',' + y1 + ' ' + mid + ',' + y2 + ' ' + x2 + ',' + y2);
    }

    function clearDragLine() {
      if (dragPath && dragPath.parentNode) dragPath.parentNode.removeChild(dragPath);
      dragPath = null;
    }

    function draw() {
      if (phase !== 'link') return;
      clearDragLine();
      var br = board.getBoundingClientRect();
      svg.setAttribute('width', br.width);
      svg.setAttribute('height', br.height);
      svg.innerHTML = '';
      q.pairs.forEach(function (p) {
        var a = wordEls[p.id], b = defEls[p.id];
        if (!a || !b) return;                    // ещё не разложены
        if (!a.classList.contains('done')) return;
        var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        var x1 = ra.right - br.left, y1 = ra.top + ra.height / 2 - br.top;
        var x2 = rb.left - br.left, y2 = rb.top + rb.height / 2 - br.top;
        var mid = (x1 + x2) / 2;
        var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', 'M' + x1 + ',' + y1 + ' C' + mid + ',' + y1 + ' ' + mid + ',' + y2 + ' ' + x2 + ',' + y2);
        path.setAttribute('stroke', '#f9a826');
        path.setAttribute('stroke-width', '3');
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke-linecap', 'round');
        svg.appendChild(path);
      });
    }

    // линии пересчитываем и при изменении размера доски
    var pending = false;
    function scheduleDraw() {
      if (pending) return;
      pending = true;
      var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
      raf(function () {
        pending = false;
        if (document.body.contains(board)) draw();
      });
    }

    // при смене размера окна карточки остаются в своих ячейках, но пересчитываем
    function relayout() {
      if (phase === 'sort') place();
      scheduleDraw();
    }

    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(scheduleDraw);
      ro.observe(field);
    }
    window.addEventListener('resize', relayout);

    cleanup.push(function () {
      window.removeEventListener('resize', relayout);
      if (ro) ro.disconnect();
      if (hintTimer) { clearTimeout(hintTimer); hintTimer = null; }
      if (flashTimer) { clearTimeout(flashTimer); flashTimer = null; }
      pathState = null;
      fieldItems.length = 0;
    });
  };
})();
