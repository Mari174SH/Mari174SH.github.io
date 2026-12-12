// проверяем имя и переходим на страницу игры
(function () {
  'use strict';
  var inp = document.getElementById('nameInp');
  var err = document.getElementById('err');

  // подставляем прошлое имя, если оно уже сохранено
  inp.value = window.Shlyapa.getPlayer();

  inp.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') go();
  });

  document.getElementById('startBtn').addEventListener('click', go);

  // Enter работает так же, как кнопка

  function go() {
    var name = inp.value.trim();
    if (!name) { err.textContent = 'Введите имя'; return; }
    if (name.length < 2) { err.textContent = 'Имя не короче 2 символов'; return; }
    err.textContent = '';
    window.Shlyapa.savePlayer(name);
    // имя передаём в адресе, чтобы игра его подхватила
    location.href = 'game.html?player=' + encodeURIComponent(name);
  }
})();