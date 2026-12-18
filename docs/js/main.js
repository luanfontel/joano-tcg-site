(function () {
  'use strict';
  var CARDS = window.CARDS || [];
  var byFile = {};
  CARDS.forEach(function (c) { byFile[c.arquivo] = c; });

  /* menu mobile */
  var btn = document.querySelector('.menu-btn'), menu = document.getElementById('menu');
  if (btn) btn.addEventListener('click', function () {
    var open = menu.classList.toggle('open');
    btn.setAttribute('aria-expanded', open);
  });

  /* revelar ao rolar */
  var els = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: 0.12 });
    els.forEach(function (el) { io.observe(el); });
  } else els.forEach(function (el) { el.classList.add('in'); });

  /* galeria da home */
  var gal = document.getElementById('gallery');
  function esc(s) { return String(s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  function paint(f) {
    var list = CARDS.filter(function (c) {
      return (!window.SHOW || window.SHOW.indexOf(c.arquivo) >= 0) && c.versao !== 'Natal 2026' && c.versao !== 'Promocional' && (f === 'all' || c.tipo === f);
    });
    gal.innerHTML = list.map(function (c) {
      return '<button class="card-thumb" data-card="' + c.arquivo + '" aria-label="Ver detalhes: ' + esc(c.nome) + '">' +
        '<img src="assets/cards/' + c.arquivo + '.jpg" alt="Carta ' + esc(c.nome) + '" loading="lazy" width="638" height="1134"></button>';
    }).join('');
  }
  if (gal) {
    paint('all');
    document.querySelectorAll('.chip').forEach(function (ch) {
      ch.addEventListener('click', function () {
        document.querySelectorAll('.chip').forEach(function (x) { x.classList.remove('on'); });
        ch.classList.add('on'); paint(ch.dataset.f);
      });
    });
  }

  /* modal de carta */
  var modal = document.getElementById('modal'), body = document.getElementById('modal-body'), lastFocus;
  function row(k, v) { return v ? '<dt>' + k + '</dt><dd>' + esc(v) + '</dd>' : ''; }
  function open(file) {
    var c = byFile[file]; if (!c) return;
    lastFocus = document.activeElement;
    var stats = '';
    if (c.tipo === 'Personagem') {
      stats = '<ul class="stats">' + ['FOR', 'RES', 'AGI', 'CAR', 'INT', 'ALM'].map(function (k) {
        return '<li><b>' + c[k] + '</b><span>' + k + '</span></li>';
      }).join('') + '</ul>';
    }
    var meta = c.tipo === 'Personagem'
      ? [c.raca, c.categoria].filter(Boolean).join(' / ') + (c.valor != null ? ' · valor ' + c.valor : '')
      : (c.categoria || '') + (c.duracao ? ' · ' + c.duracao : '');
    body.innerHTML = '<div class="mc"><img src="assets/cards/' + c.arquivo + '.jpg" alt="Carta ' + esc(c.nome) + '">' +
      '<div><h3>' + esc(c.nome) + '</h3><p class="meta">' + esc(meta) + '</p>' + stats +
      '<dl>' + row('Frase', c.frase) + row('Efeito', c.efeito) + row('Habilidade', c.habilidade) +
      row('Requisito', c.requisito) + row('Código', c.codigo) + row('Ilustração', c.ilustrador) + '</dl></div></div>';
    modal.hidden = false; document.body.style.overflow = 'hidden';
    modal.querySelector('.modal-x').focus();
  }
  function close() { modal.hidden = true; document.body.style.overflow = ''; if (lastFocus) lastFocus.focus(); }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-card]');
    if (t) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) return; /* deixa Ctrl/Cmd/meio abrir a página da carta */
      if (t.tagName === 'A' && t.getAttribute('href')) e.preventDefault();
      return open(t.dataset.card);
    }
    if (e.target === modal || e.target.closest('.modal-x')) close();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !modal.hidden) close(); });

  /* formulário de representante (front-end apenas) */
  var form = document.getElementById('rep-form');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    var msg = document.getElementById('form-msg');
    var ok = ['nome', 'cidade', 'contato'].every(function (n) { return form.elements[n].value.trim(); });
    msg.textContent = ok
      ? 'Obrigado! (Protótipo: o envio ainda não está conectado a um e-mail ou WhatsApp.)'
      : 'Preencha nome, cidade e contato.';
  });
})();

/* Inicializa carrosséis/animações só quando o bloco fica perto da viewport */
function whenVisible(el, fn, margin) {
  if (!('IntersectionObserver' in window)) { fn(); return; }
  var io = new IntersectionObserver(function (es) {
    if (es[0].isIntersecting) { io.disconnect(); fn(); }
  }, { rootMargin: margin || '160px' });
  io.observe(el);
}

/* Sliders da home */
(function () {
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('.hslider').forEach(function (sl) {
    whenVisible(sl, function () {
      var slides = [].slice.call(sl.querySelectorAll('.hs-slide')), dots = [].slice.call(sl.querySelectorAll('.hs-dots button')), i = 0, t, paused = false;
      function show(n) {
        i = (n + slides.length) % slides.length;
        slides.forEach(function (s, k) { s.classList.toggle('on', k === i); });
        dots.forEach(function (d, k) { d.classList.toggle('on', k === i); d.setAttribute('aria-selected', k === i); });
      }
      function start() { if (reduce || slides.length < 2) return; clearInterval(t); t = setInterval(function () { if (!paused) show(i + 1); }, +sl.dataset.interval || 5000); }
      dots.forEach(function (d, k) { d.addEventListener('click', function () { show(k); start(); }); });
      sl.addEventListener('mouseenter', function () { paused = true; });
      sl.addEventListener('mouseleave', function () { paused = false; });
      sl.addEventListener('focusin', function () { paused = true; });
      sl.addEventListener('focusout', function () { paused = false; });
      start();
    }, '120px');
  });
})();

/* Cartas: inclinação 3D e brilho que seguem o mouse */
(function () {
  if (!window.matchMedia || !matchMedia('(hover:hover)').matches) return;
  if (!document.querySelector('.card-thumb')) return;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.addEventListener('pointermove', function (e) {
    var t = e.target.closest && e.target.closest('.card-thumb'); if (!t) return;
    var r = t.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    t.style.setProperty('--mx', (x * 100) + '%'); t.style.setProperty('--my', (y * 100) + '%');
    if (!reduce) { t.style.setProperty('--ry', ((x - .5) * 24) + 'deg'); t.style.setProperty('--rx', ((.5 - y) * 24) + 'deg'); }
  });
  document.addEventListener('pointerout', function (e) {
    var t = e.target.closest && e.target.closest('.card-thumb'); if (!t || t.contains(e.relatedTarget)) return;
    t.style.removeProperty('--rx'); t.style.removeProperty('--ry');
  });
})();

/* Fundo fixo: um único fundo contínuo definido no CSS (sem troca nem parallax ao rolar). */

/* Vídeo tutorial: fachada local (poster + botão). O iframe do YouTube só é criado ao clicar. */
(function () {
  var box = document.getElementById('ht-video'); if (!box) return;
  var id = box.dataset.yt || '';
  if (!id) {
    var v = (window.JOANO_CONFIG || {}).youtube || '';
    var m = String(v).match(/(?:v=|youtu\.be\/|embed\/)([\w-]{11})/), fallback = m ? m[1] : (/^[\w-]{11}$/.test(v) ? v : '');
    if (!fallback) return;
    id = fallback;
    box.dataset.yt = id;
    if (!box.querySelector('.ht-play')) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'ht-play'; b.setAttribute('aria-label', 'Assistir ao vídeo tutorial de Como jogar Joano');
      b.innerHTML = '<span class="ht-play-ic" aria-hidden="true">▶</span>'; box.insertBefore(b, box.firstChild);
    }
  }
  function play() {
    if (box.dataset.playing) return; box.dataset.playing = '1';
    var f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0';
    f.title = 'Como jogar Joano'; f.loading = 'lazy';
    f.allow = 'accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
    box.innerHTML = ''; box.appendChild(f);
  }
  box.addEventListener('click', function () { if (!box.querySelector('iframe')) play(); });
})();

/* Galeria de cartas: busca e filtro */
(function () {
  var box = document.getElementById('g-search'); if (!box) return;
  var cards = [].slice.call(document.querySelectorAll('.g-card')), secs = [].slice.call(document.querySelectorAll('.g-exp')), t = 'all', cnt = document.getElementById('g-count');
  function run() {
    var q = box.value.trim().toLowerCase(), n = 0;
    cards.forEach(function (li) { var ok = (t === 'all' || li.dataset.tipo === t) && (!q || li.dataset.q.indexOf(q) >= 0); li.hidden = !ok; if (ok) n++; });
    secs.forEach(function (s) { s.hidden = !s.querySelector('.g-card:not([hidden])'); });
    cnt.textContent = n + (n === 1 ? ' carta' : ' cartas');
  }
  box.addEventListener('input', run);
  document.querySelectorAll('[data-t]').forEach(function (b) { b.addEventListener('click', function () {
    document.querySelectorAll('[data-t]').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); t = b.dataset.t; run(); }); });
  run();
})();

/* Galeria de fotos (slides que passam sozinhos) */
(function () {
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('.photo-slider').forEach(function (sl) {
    whenVisible(sl, function () {
      var slides = [].slice.call(sl.querySelectorAll('.ps-slide')), i = 0, t, paused = false, cnt = sl.querySelector('.ps-count');
      function loadSlide(s) {
        if (!s) return;
        var im = s.querySelector('.ps-img'), bg = s.querySelector('.ps-bg');
        if (bg && bg.dataset.src) { bg.src = bg.dataset.src; delete bg.dataset.src; }
        if (im && im.dataset.src) { im.src = im.dataset.src; if (im.dataset.srcset) im.srcset = im.dataset.srcset; delete im.dataset.src; delete im.dataset.srcset; }
      }
      function show(n) { i = (n + slides.length) % slides.length; slides.forEach(function (s, k) { s.classList.toggle('on', k === i); }); if (cnt) cnt.textContent = (i + 1) + ' / ' + slides.length; loadSlide(slides[i]); loadSlide(slides[(i + 1) % slides.length]); }
      function start() { clearInterval(t); if (reduce) return; t = setInterval(function () { if (!paused) show(i + 1); }, +sl.dataset.interval || 4500); }
      sl.querySelector('.prev').addEventListener('click', function () { show(i - 1); start(); });
      sl.querySelector('.next').addEventListener('click', function () { show(i + 1); start(); });
      sl.addEventListener('mouseenter', function () { paused = true; }); sl.addEventListener('mouseleave', function () { paused = false; });
      var x0 = null; sl.addEventListener('pointerdown', function (e) { x0 = e.clientX; });
      sl.addEventListener('pointerup', function (e) { if (x0 == null) return; var dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 40) { show(i + (dx < 0 ? 1 : -1)); start(); } });
      show(0); start();
    }, '200px');
  });
})();

/* Promos: loja ↔ carta exclusiva (brilho) */
(function () {
  var pills = [].slice.call(document.querySelectorAll('.pp[data-store]')), row = document.querySelector('.promo-row');
  if (!pills.length || !row) return;
  function set(store, on) {
    row.classList.toggle('dim', on && !!store);
    [].forEach.call(row.querySelectorAll('li'), function (li) { li.classList.toggle('glow', on && !!store && li.dataset.store === store); });
    pills.forEach(function (p) { p.classList.toggle('on', on && p.dataset.store === store); });
  }
  pills.forEach(function (p) {
    var s = p.dataset.store;
    p.addEventListener('mouseenter', function () { set(s, true); });
    p.addEventListener('mouseleave', function () { set(s, false); });
    p.addEventListener('focus', function () { set(s, true); });
    p.addEventListener('blur', function () { set(s, false); });
    p.addEventListener('touchstart', function () { set(s, true); }, { passive: true });
  });
  [].forEach.call(row.querySelectorAll('li[data-store]'), function (li) {
    if (!li.dataset.store) return;
    li.addEventListener('mouseenter', function () { set(li.dataset.store, true); });
    li.addEventListener('mouseleave', function () { set(li.dataset.store, false); });
  });
  document.addEventListener('touchstart', function (e) { if (!e.target.closest('.pp,.promo-row li')) set(null, false); }, { passive: true });
})();

/* Dado D6: rola e acende o atributo sorteado */
(function () {
  var d = document.getElementById('d6'); if (!d) return;
  var cube = d.querySelector('.cube'), out = document.getElementById('d6-result'), tiles = [].slice.call(document.querySelectorAll('.dice li[data-n]'));
  var face = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] }, rx = -24, ry = -32, busy = false;
  var names = { 1: 'Força', 2: 'Agilidade', 3: 'Inteligência', 4: 'Resistência', 5: 'Carisma', 6: 'Alma' };
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  d.addEventListener('click', function () {
    if (busy) return; busy = true; d.classList.add('rolling'); var h = document.getElementById('d6-hint'); if (h) h.textContent = 'Clique para girar de novo';
    tiles.forEach(function (t) { t.classList.remove('hit'); });
    var n = 1 + Math.floor(Math.random() * 6), f = face[n];
    out.textContent = 'Rolando…';
    function finish() {
      out.textContent = 'Caiu ' + n + ': ' + names[n] + '!';
      tiles.forEach(function (t) { t.classList.toggle('hit', +t.dataset.n === n); });
      d.classList.remove('rolling'); busy = false;
    }
    if (window.D6 && D6.ready) { D6.roll(n, finish); return; }
    rx = Math.ceil(rx / 360) * 360 + 720 + f[0]; ry = Math.ceil(ry / 360) * 360 + 1080 + f[1];
    cube.style.transform = 'rotateX(' + rx + 'deg) rotateY(' + ry + 'deg)';
    setTimeout(finish, reduce ? 50 : 1650);
  });
})();

/* barra inferior mobile: aba ativa + painel "Mais" */
(function () {
  var bar = document.querySelector('.tabbar'); if (!bar) return;
  var pg = document.body.dataset.page, more = document.getElementById('tab-more'), sh = document.getElementById('more-sheet'), hit = false;
  bar.querySelectorAll('a').forEach(function (a) { if (a.dataset.p.split(' ').indexOf(pg) >= 0) { a.classList.add('on'); hit = true; } });
  if (!hit) more.classList.add('on');
  function set(o) { sh.hidden = !o; more.setAttribute('aria-expanded', o); document.body.classList.toggle('sheet-open', o); }
  more.addEventListener('click', function () { set(sh.hidden); });
  sh.addEventListener('click', function (e) { if (e.target.closest('[data-close]') || e.target.closest('a')) set(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
})();
/* revenda: esconde o botão fixo quando o formulário aparece */
(function () {
  var c = document.getElementById('rep-cta'), f = document.getElementById('rep-form'); if (!c || !f || !('IntersectionObserver' in window)) return;
  new IntersectionObserver(function (es) { c.style.display = es[0].isIntersecting ? 'none' : ''; }, { threshold: .15 }).observe(f);
})();
