/* Contador de pontos do Joano (até 25) + dado de atributos. Funciona offline, guarda o placar no aparelho. */
(function () {
  var root = document.getElementById('ct'); if (!root) return;
  var KEY = 'joano-contador-v1', MAX = 25;
  var ATTR = { 1: ['FOR', 'Força'], 2: ['AGI', 'Agilidade'], 3: ['INT', 'Inteligência'], 4: ['RES', 'Resistência'], 5: ['CAR', 'Carisma'], 6: ['ALM', 'Alma'] };
  var PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  var S = { p: [0, 0], goal: 10, hist: [] };
  try { var sv = JSON.parse(localStorage.getItem(KEY) || 'null'); if (sv && sv.p) S = sv; } catch (e) {}
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s) { return [].slice.call(document.querySelectorAll(s)); };
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function buzz(n) { if (navigator.vibrate) navigator.vibrate(n || 12); }
  var timers = [null, null];
  function paint() {
    S.p.forEach(function (v, i) {
      var n = $('.ct-p[data-p="' + i + '"] .ct-n b'); n.textContent = v;
      $('.ct-p[data-p="' + i + '"]').classList.toggle('lead', v > S.p[1 - i]);
    });
    $('#ct-goal').textContent = S.goal;
    $$('[data-goal]').forEach(function (b) { b.classList.toggle('on', +b.dataset.goal === S.goal); });
    save();
  }
  function delta(i, d) {
    var el = $('.ct-p[data-p="' + i + '"] .ct-delta'); if (!el) return;
    el.dataset.v = (+el.dataset.v || 0) + d; el.textContent = (el.dataset.v > 0 ? '+' : '') + el.dataset.v; el.classList.toggle('show', +el.dataset.v !== 0);
    clearTimeout(timers[i]); timers[i] = setTimeout(function () { el.classList.remove('show'); el.dataset.v = 0; }, 1400);
  }
  function change(i, d) {
    var nv = Math.max(0, Math.min(MAX, S.p[i] + d)); if (nv === S.p[i]) { buzz(30); return; }
    S.hist.push(S.p.slice()); if (S.hist.length > 60) S.hist.shift();
    var was = S.p[i]; S.p[i] = nv; delta(i, nv - was); buzz(); paint();
    if (was < S.goal && nv >= S.goal) win(i);
  }
  function win(i) {
    $('#ct-win-t').textContent = 'Jogador ' + (i + 1) + ' venceu!'; $('#ct-win-s').textContent = 'Chegou a ' + S.goal + ' pontos'; $('#ct-win').hidden = false; buzz([40, 60, 40]);
  }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-d]'); if (b) { change(+b.closest('.ct-p').dataset.p, +b.dataset.d); return; }
    var a = e.target.closest('[data-act]'); if (!a) return; var t = a.dataset.act;
    if (t === 'menu') $('#ct-menu').hidden = false;
    if (t === 'close') { $('#ct-menu').hidden = true; $('#ct-dice').hidden = true; $('#ct-win').hidden = true; }
    if (t === 'undo') { if (S.hist.length) { S.p = S.hist.pop(); paint(); } $('#ct-menu').hidden = true; }
    if (t === 'reset') { if (confirm('Zerar o placar dos dois jogadores?')) { S.hist.push(S.p.slice()); S.p = [0, 0]; paint(); $('#ct-menu').hidden = true; $('#ct-win').hidden = true; } }
    if (t === 'newgame') { S.p = [0, 0]; S.hist = []; paint(); $('#ct-win').hidden = true; }
    if (t === 'dice') { $('#ct-menu').hidden = true; $('#ct-dice').hidden = false; }
    if (t === 'roll') roll();
    if (a.dataset.goal) { S.goal = +a.dataset.goal; paint(); }
  });
  function faceHtml(n) { return '<span class="ct-face">' + PIPS[n].map(function (k) { return '<i style="grid-area:' + (Math.floor((k - 1) / 3) + 1) + '/' + ((k - 1) % 3 + 1) + '"></i>'; }).join('') + '</span>'; }
  var rolling = false;
  function roll() {
    if (rolling) return; rolling = true;
    var d = $('#ct-die'), out = $('#ct-res'), list = $$('#ct-attrs li'); out.textContent = 'Rolando…'; list.forEach(function (l) { l.classList.remove('hit'); });
    d.classList.add('rolling'); var n = 1, k = 0, iv = setInterval(function () { n = 1 + Math.floor(Math.random() * 6); d.innerHTML = faceHtml(n); buzz(6); if (++k > 12) { clearInterval(iv); fin(); } }, 80);
    function fin() {
      n = 1 + Math.floor(Math.random() * 6); d.innerHTML = faceHtml(n); d.classList.remove('rolling');
      out.innerHTML = '<b>' + ATTR[n][0] + '</b><span>' + ATTR[n][1] + '</span>';
      list.forEach(function (l) { l.classList.toggle('hit', +l.dataset.n === n); }); buzz([30, 40, 30]); rolling = false;
    }
  }
  $('#ct-die').innerHTML = faceHtml(1);
  $('#ct-attrs').innerHTML = [1, 2, 3, 4, 5, 6].map(function (n) { return '<li data-n="' + n + '">' + faceHtml(n) + '<b>' + ATTR[n][0] + '</b></li>'; }).join('');
  if ('wakeLock' in navigator) { try { navigator.wakeLock.request('screen').catch(function () {}); } catch (e) {} }
  paint();
})();
