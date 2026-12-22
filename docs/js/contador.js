/* Contador de pontos do Joano (até 25) + dado de atributos. Funciona offline, guarda o placar no aparelho. */
(function () {
  var root = document.getElementById('ct'); if (!root) return;
  var KEY = 'joano-contador-v1', MAX = 25;
  var ATTR = { 1: ['FOR', 'Força'], 2: ['AGI', 'Agilidade'], 3: ['INT', 'Inteligência'], 4: ['RES', 'Resistência'], 5: ['CAR', 'Carisma'], 6: ['ALM', 'Alma'] };
  var PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  var S = { p: [0, 0], goal: 10, hist: [], rolls: [] };
  try { var sv = JSON.parse(localStorage.getItem(KEY) || 'null'); if (sv && sv.p) { S = sv; S.rolls = S.rolls || []; } } catch (e) {}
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
    stopClock();
    $('#ct-win-t').textContent = 'Jogador ' + (i + 1) + ' venceu!'; $('#ct-win-s').textContent = 'Chegou a ' + S.goal + ' pontos'; $('#ct-win').hidden = false; buzz([40, 60, 40]);
  }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-d]'); if (b) { change(+b.closest('.ct-p').dataset.p, +b.dataset.d); return; }
    var a = e.target.closest('[data-act]'); if (!a) return; var t = a.dataset.act;
    if (t === 'menu') $('#ct-menu').hidden = false;
    if (t === 'close') { $('#ct-menu').hidden = true; $('#ct-win').hidden = true; $('#ct-log').hidden = true; }
    if (t === 'log') { $('#ct-menu').hidden = true; renderLog(); $('#ct-log').hidden = false; }
    if (t === 'clearlog') { S.rolls = []; save(); renderLog(); }
    if (t === 'fs') { fullscreen(); $('#ct-menu').hidden = true; }
    if (t === 'undo') { if (S.hist.length) { S.p = S.hist.pop(); paint(); } $('#ct-menu').hidden = true; }
    if (t === 'reset') { if (confirm('Zerar o placar dos dois jogadores?')) { S.hist.push(S.p.slice()); S.p = [0, 0]; S.rolls = []; stopClock(); paint(); $('#ct-menu').hidden = true; $('#ct-win').hidden = true; } }
    if (t === 'newgame') { S.p = [0, 0]; S.hist = []; S.rolls = []; stopClock(); paint(); $('#ct-win').hidden = true; }
        if (t === 'roll') roll();
    if (a.dataset.goal) { S.goal = +a.dataset.goal; paint(); }
  });
  /* dado 3D com física (dice-box, tema "diceOfRolling" vermelho rochoso) */
  var CDN = 'https://cdn.jsdelivr.net/npm/@3d-dice/', box = null, boxP = null, rolling = false;
  function loadBox() {
    if (boxP) return boxP;
    boxP = import(CDN + 'dice-box@1.1.3/dist/dice-box.es.min.js').then(function (m) {
      var B = m.default, d = new B({ container: '#ct-fly', assetPath: '/assets/', origin: CDN + 'dice-box@1.1.3/dist', theme: 'diceOfRolling',
        externalThemes: { diceOfRolling: CDN + 'dice-themes@0.2.1/themes/diceOfRolling' }, scale: 11, gravity: 2, throwForce: 6, spinForce: 6, startingHeight: 9, settleTimeout: 4000, offscreen: false });
      return d.init().then(function () { box = d; return d; });
    }).catch(function () { boxP = null; return null; });
    return boxP;
  }
  function pick(res) { try { var g = res[0]; return +(g.rolls && g.rolls[0] ? g.rolls[0].value : g.value); } catch (e) { return NaN; } }
  function light(n) {
    var res = $('#ct-fres'); lastHit = n; S.rolls.push({ n: n, t: Date.now() }); save(); renderLog();
    $$('.ct-ab li').forEach(function (l) { l.classList.toggle('hit', +l.dataset.n === n); });
    $$('.ct-r').forEach(function (r) { r.innerHTML = 'Caiu <b>' + n + '</b> · ' + ATTR[n][1]; r.classList.add('show'); }); buzz([30, 40, 30]);
  }
  /* cronômetro do turno: 30s a partir do momento em que o dado mostra o atributo */
  var TURNO = 30, clock = null, fim = 0;
  $$('.ct-p').forEach(function (s) {
    s.insertAdjacentHTML('beforeend', '<div class="ct-time" role="timer" hidden><b></b><i><u></u></i></div><button type="button" class="ct-alarm" hidden><b>Tempo esgotado!</b><small>toque para fechar</small></button>');
    $('.ct-alarm', s).addEventListener('click', stopClock);
  });
  function stopClock() { clearInterval(clock); clock = null; $$('.ct-time, .ct-alarm').forEach(function (e) { e.hidden = true; }); }
  function tick() {
    var ms = fim - Date.now();
    if (ms <= 0) { stopClock(); $$('.ct-alarm').forEach(function (e) { e.hidden = false; }); buzz([400, 150, 400, 150, 600]); return; }
    $$('.ct-time').forEach(function (e) { $('b', e).textContent = Math.ceil(ms / 1000) + 's'; $('u', e).style.width = (ms / TURNO / 10) + '%'; e.classList.toggle('low', ms <= 10000); });
  }
  function startClock() { stopClock(); fim = Date.now() + TURNO * 1000; $$('.ct-time').forEach(function (e) { e.hidden = false; }); tick(); clock = setInterval(tick, 200); }
  var lastHit = 0;
  function roll() {
    if (rolling) return; rolling = true; stopClock();
    var res = $('#ct-fres'); $$('.ct-r').forEach(function (r) { r.classList.remove('show'); }); $$('.ct-ab li').forEach(function (l) { l.classList.remove('hit'); });
    $('#ct-fly').classList.add('on');
    var iv = setInterval(function () { buzz(8); }, 150);
    loadBox().then(function (d) {
      if (!d) { var n = 1 + Math.floor(Math.random() * 6); return n; }
      d.clear(); return d.roll('1d6').then(pick);
    }).then(function (n) {
      clearInterval(iv); if (!(n >= 1 && n <= 6)) n = 1 + Math.floor(Math.random() * 6);
      light(n); startClock();
      setTimeout(function () { if (box) box.clear(); $('#ct-fly').classList.remove('on'); res.classList.remove('show'); rolling = false; }, 2600);
    });
  }
  window.addEventListener('load', function () { setTimeout(loadBox, 800); });
  function renderLog() {
    var l = $('#ct-loglist'), c = $('#ct-logn'); if (c) c.textContent = S.rolls.length ? '(' + S.rolls.length + ')' : '';
    if (!l) return;
    if (!S.rolls.length) { l.innerHTML = '<li class="empty">Nenhuma rolagem nesta partida ainda.</li>'; return; }
    l.innerHTML = S.rolls.map(function (r, i) {
      var d = new Date(r.t), hh = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
      return '<li><em>#' + (i + 1) + '</em><span class="ct-mini">' + faceMini(r.n) + '</span><span>Caiu <b>' + r.n + '</b> — <b>' + ATTR[r.n][1] + '</b> <small>(' + ATTR[r.n][0] + ')</small></span><time>' + hh + '</time></li>';
    }).reverse().join('');
  }
  function faceMini(n) { return '<span class="ct-face">' + PIPS[n].map(function (k) { return '<i style="grid-area:' + (Math.floor((k - 1) / 3) + 1) + '/' + ((k - 1) % 3 + 1) + '"></i>'; }).join('') + '</span>'; }
  function fullscreen() {
    var el = document.documentElement, on = document.fullscreenElement || document.webkitFullscreenElement;
    if (on) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    var rq = el.requestFullscreen || el.webkitRequestFullscreen;
    if (rq) { try { var r = rq.call(el); if (r && r.catch) r.catch(fsFail); } catch (e) { fsFail(); } } else fsFail();
  }
  function fsFail() { alert('Este navegador não deixa abrir em tela cheia por aqui. No iPhone: toque em Compartilhar e em "Adicionar à Tela de Início"; o contador abre sem as barras do navegador.'); }
  function fsLabel() { var b = $('#ct-fsb'); if (b) b.textContent = (document.fullscreenElement || document.webkitFullscreenElement) ? 'Sair da tela cheia' : 'Usar em tela cheia'; }
  document.addEventListener('fullscreenchange', fsLabel); document.addEventListener('webkitfullscreenchange', fsLabel);
  renderLog();
  if ('wakeLock' in navigator) { try { navigator.wakeLock.request('screen').catch(function () {}); } catch (e) {} }
  paint();
})();
