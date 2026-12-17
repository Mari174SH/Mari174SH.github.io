/* Главный экран: ввод имени */

(function () {
  'use strict';
  var inp = document.getElementById('nameInp');
  var err = document.getElementById('err');

  inp.value = window.Shlyapa.getPlayer();

  inp.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') go();
  });

  document.getElementById('startBtn').addEventListener('click', go);

  var tBtn = document.getElementById('teacherBtn');
  if (tBtn) tBtn.addEventListener('click', function () {
    location.href = 'pages/game.html?teacher=1';
  });

  var stage = document.getElementById('hatStage');
  if (stage && window.HatDrop) {

    HatDrop.pour(stage, {
      count: 30,
      size: 26,
      stagger: 16,
      delay: 2650,
      burst: true,
      spread: 38,
      fromX: stage.clientWidth / 2,
      fromY: 26
    });
  }

  document.addEventListener('pointerdown', function () {
    if (window.Sound) window.Sound.wake();
  }, { once: true });

  var sBtn = document.getElementById('soundBtn');
  if (sBtn && window.Sound) {
    function label() { sBtn.textContent = window.Sound.isOn() ? 'Звук вкл' : 'Звук выкл'; }
    label();
    sBtn.addEventListener('click', function () {
      window.Sound.toggle();
      label();
      if (window.Sound.isOn()) window.Sound.tap();
    });
    document.getElementById('startBtn').addEventListener('click', function () {
      if (window.Sound) window.Sound.tap();
    });
  }

  function go() {
    var name = inp.value.trim();
    if (!name) { err.textContent = 'Введите имя'; return; }
    if (name.length < 2) { err.textContent = 'Имя не короче 2 символов'; return; }
    err.textContent = '';
    window.Shlyapa.savePlayer(name);

    location.href = 'pages/game.html?player=' + encodeURIComponent(name);
  }
})();
