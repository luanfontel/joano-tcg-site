/* Cartas 3D: frente/verso, inclinação com flutuação e visualizador ampliado */
(function () {
  var BACK = 'assets/verso-joano.jpg';
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hover = window.matchMedia && matchMedia('(hover:hover)').matches;
  var byFile = {}; (window.CARDS || []).forEach(function (c) { byFile[c.arquivo] = c; });

  /* ---------- miniaturas: frente + verso ---------- */
  function upgrade(t) {
    if (t.__c3d) return; var img = t.querySelector('img'); if (!img) return; t.__c3d = 1;
    var media = img.closest && img.closest('picture') ? img.closest('picture') : img;
    var w = document.createElement('span'); w.className = 'c3d';
    media.parentNode.insertBefore(w, media); w.appendChild(media); img.classList.add('front');
    var b = new Image(); b.alt = ''; b.className = 'back'; b.loading = 'lazy'; b.decoding = 'async'; b.setAttribute('aria-hidden', 'true');
    if (window.HTMLImageElement && 'srcset' in b) {
      var cw = Math.max(40, Math.round((t.getBoundingClientRect && t.getBoundingClientRect().width) || 180));
      b.srcset = 'assets/verso-joano-256.jpg 256w, assets/verso-joano-320.jpg 320w, assets/verso-joano-480.jpg 480w, assets/verso-joano-638.jpg 638w';
      b.sizes = cw + 'px';
      b.src = 'assets/verso-joano-480.jpg';
    } else { b.src = BACK; }
    w.appendChild(b);
    if (t.closest && t.closest('.side-slider')) {
      var tw = Math.max(60, t.getBoundingClientRect().width || 160), th = tw * 2.5 / 300; w.classList.add('thick'); w.style.setProperty('--t', th + 'px');
      for (var k = 0; k < 9; k++) { var e = document.createElement('i'); e.className = 'ed'; e.style.transform = 'translateZ(' + (((k - 4) / 10) * th) + 'px)'; w.insertBefore(e, w.firstChild); }
    }
  }
  /* Só monta frente+verso 3D quando a carta se aproxima da viewport (menos DOM e menos imagens no carregamento) */
  var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); upgrade(e.target); } });
  }, { rootMargin: '420px 0px' }) : null;
  function scan(root) {
    (root || document).querySelectorAll('.card-thumb').forEach(function (t) {
      if (t.__c3d || t.__c3dW) return;
      if (io) { t.__c3dW = 1; io.observe(t); } else upgrade(t);
    });
  }
  scan();
  if (window.MutationObserver) new MutationObserver(function (ms) {
    ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) { if (n.classList.contains('card-thumb')) { if (!n.__c3d && !n.__c3dW) { if (io) { n.__c3dW = 1; io.observe(n); } else upgrade(n); } } else scan(n); } }); });
  }).observe(document.body, { childList: true, subtree: true });

  /* mouse parado sobre a carta: ela vira e mostra o verso */
  if (hover && !reduce) {
    var timer;
    document.addEventListener('pointerover', function (e) {
      var t = e.target.closest && e.target.closest('.card-thumb'); if (!t || t.contains(e.relatedTarget)) return;
      clearTimeout(timer); timer = setTimeout(function () { t.classList.add('flipped'); }, 600);
    });
    document.addEventListener('pointerout', function (e) {
      var t = e.target.closest && e.target.closest('.card-thumb'); if (!t || t.contains(e.relatedTarget)) return;
      clearTimeout(timer); t.classList.remove('flipped');
    });
  }

  /* ---------- visualizador ---------- */
  var V, card, pos, nameEl, rx = 0, ry = 0, z = 1, tx = 0, ty = 0, lastTap = 0, vx = 0, vy = 0, dragging = false, raf, thumb, file, lastFocus, anim;
  function build() {
    V = document.createElement('div'); V.className = 'v3d'; V.hidden = true;
    V.setAttribute('role', 'dialog'); V.setAttribute('aria-modal', 'true'); V.setAttribute('aria-label', 'Visualização da carta');
    V.innerHTML = '<div class="v3d-bg"></div><button class="v3d-x" type="button" aria-label="Fechar visualização">✕</button>' +
      '<div class="v3d-stage"><div class="v3d-pos"><div class="v3d-card"><img class="front" alt=""><img class="back" src="' + BACK + '" alt="Verso da carta"><i class="glare"></i></div></div></div>' +
      '<p class="v3d-hint">Toque duas vezes ou role para ampliar · arraste para girar ou mover</p>';
    document.body.appendChild(V);
    card = V.querySelector('.v3d-card'); for (var ei = 0; ei < 9; ei++) { var ed = document.createElement('i'); ed.className = 'ed'; ed.dataset.k = (ei - 4) / 10; card.insertBefore(ed, card.firstChild); }
    card = V.querySelector('.v3d-card'); pos = V.querySelector('.v3d-pos'); nameEl = {};
    var stage = V.querySelector('.v3d-stage'), lx, ly, moved;
    stage.addEventListener('pointerdown', function (e) { dragging = true; moved = 0; lx = e.clientX; ly = e.clientY; vx = vy = 0; stage.setPointerCapture(e.pointerId); stopAnim(); loop(); });
    stage.addEventListener('pointermove', function (e) {
      if (!dragging) return; var dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      if (z > 1.05) { tx += dx; ty += dy; limit(); }
      else { ry += dx * .5; rx = clamp(rx - dy * .5, -80, 80); vx = dx * .5; vy = -dy * .5; }
      draw();
    });
    function up(e) {
      dragging = false; if (reduce) { vx = vy = 0; }
      if (e.type === 'pointerup' && moved < 8) { var n = Date.now(); if (n - lastTap < 350) { lastTap = 0; toggleZoom(e.clientX, e.clientY); } else lastTap = n; }
    }
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', function (e) {
      e.preventDefault(); var nz = clamp(z * (e.deltaY < 0 ? 1.12 : .89), 1, 3.2);
      if (nz > 1.05 && z <= 1.05) { rx = 0; ry = nearest(ry, 360); }
      z = nz; if (z <= 1.05) { tx = ty = 0; } limit(); draw();
    }, { passive: false });
    V.addEventListener('click', function (e) { if (e.target.closest('.v3d-x') || e.target.classList.contains('v3d-bg')) close(); });
    document.addEventListener('keydown', function (e) {
      if (V.hidden) return;
      if (e.key === 'Escape') close(); else if (e.key === ' ') { e.preventDefault(); flip(); } else if (e.key === '+' || e.key === '=') toggleZoom(); else if (e.key === '-') { tween(0, nearest(ry, 360), 1, 350, 0, 0); }
      else if (e.key === 'ArrowLeft') { ry -= 12; draw(); } else if (e.key === 'ArrowRight') { ry += 12; draw(); }
      else if (e.key === 'ArrowUp') { rx = clamp(rx + 10, -80, 80); draw(); } else if (e.key === 'ArrowDown') { rx = clamp(rx - 10, -80, 80); draw(); }
    });
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function nearest(v, step) { return Math.round(v / step) * step; }
  function draw() {
    card.style.transform = 'translate(' + tx + 'px,' + ty + 'px) rotateX(' + rx + 'deg) rotateY(' + ry + 'deg) scale(' + z + ')';
    var n = ((ry % 360) + 540) % 360 - 180; /* -180..180 */
    card.style.setProperty('--gx', (50 + clamp(n, -90, 90) * .5) + '%'); card.style.setProperty('--gy', (50 - rx * .5) + '%');
    card.style.setProperty('--gl', Math.max(0, Math.cos((ry % 360) * Math.PI / 180)).toFixed(2));
  }
  function loop() {
    cancelAnimationFrame(raf);
    (function step() {
      if (V.hidden) return;
      if (!dragging) { vx *= .93; vy *= .93; if (Math.abs(vx) < .02 && Math.abs(vy) < .02) return; ry += vx; rx = clamp(rx + vy, -80, 80); draw(); }
      raf = requestAnimationFrame(step);
    })();
  }
  function stopAnim() { if (anim) { cancelAnimationFrame(anim); anim = 0; } }
  function limit() { var w = pos.offsetWidth * (z - 1) / 2 + 30, h = pos.offsetHeight * (z - 1) / 2 + 30; tx = clamp(tx, -w, w); ty = clamp(ty, -h, h); }
  function tween(trx, try_, tz, ms, ttx, tty) {
    stopAnim(); vx = vy = 0; var s = { x: rx, y: ry, z: z, tx: tx, ty: ty }, t0 = performance.now(); ms = reduce ? 1 : ms; ttx = ttx || 0; tty = tty || 0;
    (function step(t) {
      var k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      rx = s.x + (trx - s.x) * e; ry = s.y + (try_ - s.y) * e; z = s.z + (tz - s.z) * e; tx = s.tx + (ttx - s.tx) * e; ty = s.ty + (tty - s.ty) * e; draw();
      if (k < 1) anim = requestAnimationFrame(step); else anim = 0;
    })(t0);
  }
  function toggleZoom(px, py) {
    if (z > 1.2) return tween(0, nearest(ry, 360), 1, 380, 0, 0);
    var Z = 2.4, r = pos.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    var ox = px == null ? 0 : (px - cx), oy = px == null ? 0 : (py - cy);
    var w = r.width * (Z - 1) / 2 + 30, h = r.height * (Z - 1) / 2 + 30;
    tween(0, nearest(ry, 360), Z, 420, clamp(-ox * (Z - 1), -w, w), clamp(-oy * (Z - 1), -h, h));
  }
  function flip() { var side = nearest(ry, 180); tween(0, side + 180, z, 700, tx, ty); }

  function size() {
    var h = Math.min(innerHeight * (innerWidth < 700 ? .74 : .86), innerWidth * .9 * 1134 / 638, 940), w = h * 638 / 1134;
    pos.style.width = w + 'px'; pos.style.height = h + 'px';
    var t = w * 2.5 / 300; card.style.setProperty('--t', t + 'px'); card.querySelectorAll('.ed').forEach(function (e) { e.style.transform = 'translateZ(' + (parseFloat(e.dataset.k) * t) + 'px)'; });
  }
  function openViewer(f, from) {
    if (!V) build();
    var c = byFile[f]; file = f; thumb = from && from.closest ? from.closest('.card-thumb') || from : null; lastFocus = document.activeElement;
    V.querySelector('.front').src = 'assets/cards/' + f + '.jpg'; V.querySelector('.front').alt = c ? 'Carta ' + c.nome : 'Carta';
    rx = 0; ry = 0; z = 1; tx = ty = 0; vx = vy = 0; size(); draw();
    V.hidden = false; document.body.style.overflow = 'hidden'; V.classList.remove('out');
    var r = thumb && thumb.getBoundingClientRect(), p = pos.getBoundingClientRect();
    if (r && !reduce && pos.animate) {
      var dx = r.left + r.width / 2 - (p.left + p.width / 2), dy = r.top + r.height / 2 - (p.top + p.height / 2), s = r.width / p.width;
      pos.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ')' }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
      thumb.style.visibility = 'hidden';
    }
    V.querySelector('.v3d-x').focus({ preventScroll: true });
  }
  function close(quick) {
    if (!V || V.hidden) return;
    cancelAnimationFrame(raf); stopAnim();
    function done() { V.hidden = true; document.body.style.overflow = ''; if (thumb) thumb.style.visibility = ''; if (!quick && lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); }
    var r = thumb && document.contains(thumb) && thumb.getBoundingClientRect(), p = pos.getBoundingClientRect();
    if (quick || reduce || !pos.animate) return done();
    V.classList.add('out');
    var inView = r && r.bottom > 0 && r.top < innerHeight;
    var kf = inView ? [{ transform: 'none' }, { transform: 'translate(' + (r.left + r.width / 2 - (p.left + p.width / 2)) + 'px,' + (r.top + r.height / 2 - (p.top + p.height / 2)) + 'px) scale(' + (r.width / p.width) + ')' }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.9)' }];
    card.style.transition = 'transform .45s cubic-bezier(.3,.7,.2,1)'; card.style.transform = 'none';
    pos.animate(kf, { duration: 420, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).onfinish = function () { card.style.transition = ''; done(); pos.getAnimations().forEach(function (a) { a.cancel(); }); };
  }
  addEventListener('resize', function () { if (V && !V.hidden) size(); });

  document.addEventListener('click', function (e) {
    if (window.__raw) return;
    var t = e.target.closest && e.target.closest('[data-card]'); if (!t) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1 || e.button === 2) return; /* Ctrl/Cmd/meio abre a página da carta */
    e.preventDefault(); e.stopImmediatePropagation(); openViewer(t.dataset.card, t);
  }, true);
  window.Card3D = { open: openViewer };
})();

/* Loja: produtos flutuam e inclinam com o cursor (cada card individualmente) */
(function () {
  if (!window.matchMedia || !matchMedia('(hover:hover)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var raf = 0;
  document.addEventListener('pointermove', function (e) {
    var p = e.target.closest && e.target.closest('.product'); if (!p) return;
    var im = p.querySelector('.p-img'); if (!im) return;
    var r = im.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    x = Math.max(0, Math.min(1, x)); y = Math.max(0, Math.min(1, y));
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      p.style.setProperty('--py', ((x - .5) * 14) + 'deg'); p.style.setProperty('--px', ((.5 - y) * 12) + 'deg');
      p.style.setProperty('--gx', (x * 100) + '%'); p.style.setProperty('--gy', (y * 100) + '%');
    });
  });
  document.addEventListener('pointerout', function (e) {
    var p = e.target.closest && e.target.closest('.product'); if (!p || p.contains(e.relatedTarget)) return;
    p.style.removeProperty('--px'); p.style.removeProperty('--py');
  });
})();
