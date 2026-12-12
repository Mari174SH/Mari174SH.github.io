// строим таблицу по сохранённым результатам
(function () {
  'use strict';
  var S = window.Shlyapa;
  var body = document.getElementById('body');
  var empty = document.getElementById('empty');

  function render() {
    // getRating уже сортирует по убыванию баллов
    var list = S.getRating();
    body.innerHTML = '';

    if (!list.length) { empty.classList.remove('hidden'); return; }
    empty.classList.add('hidden');

    list.forEach(function (item, i) {
      var tr = document.createElement('tr');
      // первые три места выделяем цветом
      if (i === 0) tr.className = 'gold';
      if (i === 1) tr.className = 'silver';
      if (i === 2) tr.className = 'bronze';

      // партия может быть ещё не закончена — тогда так и пишем,
      // иначе незакрытая игра выглядела бы как проигранная
      var status, cls;
      if (!item.finished) { status = 'В процессе'; cls = 'run'; }
      else if (item.passed) { status = 'Пройдена'; cls = 'ok'; }
      else { status = 'Не пройдена'; cls = 'fail'; }

      var levelText = item.level ? ' · ур. ' + item.level + '/3' : '';

      [i + 1, item.player, item.score, status, item.date]
        .forEach(function (v, k) {
          var td = document.createElement('td');
          td.textContent = v;
          if (k === 2 && item.level) td.title = 'уровень ' + item.level + ' из 3';
          if (k === 3) { td.className = cls; td.title = item.reason || ''; }
          tr.appendChild(td);
        });

      body.appendChild(tr);
    });
  }

  // очистка спрашивает подтверждение — стирает всё сразу
  document.getElementById('clearBtn').addEventListener('click', function () {
    if (confirm('Удалить все результаты?')) { S.clearAll(); render(); }
  });

  render();
})();
