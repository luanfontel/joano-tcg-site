/* Cartas 3D: frente/verso, inclinação com flutuação e visualizador ampliado */
(function () {
  var BACK = 'assets/verso.jpg';
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hover = window.matchMedia && matchMedia('(hover:hover)').matches;
  var byFile = {}; (window.CARDS || []).forEach(function (c) { byFile[c.arquivo] = c; });

  /* ---------- miniaturas: frente + verso ---------- */
  function upgrade(t) {
    if (t.__c3d) return; var img = t.querySelector('img'); if (!img) return; t.__c3d = 1;
    var w = document.createElement('span'); w.className = 'c3d';
    img.parentNode.insertBefore(w, img); w.appendChild(img); img.classList.add('front');
    var b = new Image(); b.src = BACK; b.alt = ''; b.className = 'back'; b.loading = 'lazy'; b.decoding = 'async'; b.setAttribute('aria-hidden', 'true');
    w.appendChild(b);
  }
  function scan(root) { (root || document).querySelectorAll('.card-thumb').forEach(upgrade); }
  scan();
  if (window.MutationObserver) new MutationObserver(function (ms) {
    ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) { if (n.classList.contains('card-thumb')) upgrade(n); else scan(n); } }); });
  }).observe(document.body, { childList: true, subtree: true });

  /* mouse parado sobre a carta: ela vira e mostra o verso */
  if (hover && !reduce) {
    var timer;
    document.addEventListener('pointerover', function (e) {
      var t = e.target.closest && e.target.closest('.card-thumb'); if (!t || t.contains(e.relatedTarget)) return;
      clearTimeout(timer); timer = setTimeout(function () { t.classList.add('flipped'); }, 1100);
    });
    document.addEventListener('pointerout', function (e) {
      var t = e.target.closest && e.target.closest('.card-thumb'); if (!t || t.contains(e.relatedTarget)) return;
      clearTimeout(timer); t.classList.remove('flipped');
    });
  }

  /* ---------- visualizador ---------- */
  var V, card, pos, nameEl, rx = 0, ry = 0, z = 1, vx = 0, vy = 0, dragging = false, raf, thumb, file, lastFocus, anim;
  function build() {
    V = document.createElement('div'); V.className = 'v3d'; V.hidden = true;
    V.setAttribute('role', 'dialog'); V.setAttribute('aria-modal', 'true'); V.setAttribute('aria-label', 'Visualização da carta');
    V.innerHTML = '<div class="v3d-bg"></div><button class="v3d-x" type="button" aria-label="Fechar visualização">✕</button>' +
      '<div class="v3d-stage"><div class="v3d-pos"><div class="v3d-card"><img class="front" alt=""><img class="back" src="' + BACK + '" alt="Verso da carta"><i class="glare"></i></div></div></div>' +
      '<div class="v3d-bar"><span class="v3d-name"></span>' +
      '<button type="button" data-act="flip">Virar carta</button><button type="button" data-act="in" aria-label="Aproximar">＋</button><button type="button" data-act="out" aria-label="Afastar">－</button>' +
      '<button type="button" data-act="reset">Centralizar</button><button type="button" data-act="info">Ver atributos</button></div>' +
      '<p class="v3d-hint">Arraste para girar · role para aproximar · duplo clique vira a carta</p>';
    document.body.appendChild(V);
    card = V.querySelector('.v3d-card'); pos = V.querySelector('.v3d-pos'); nameEl = V.querySelector('.v3d-name');
    var stage = V.querySelector('.v3d-stage'), lx, ly, moved;
    stage.addEventListener('pointerdown', function (e) { dragging = true; moved = 0; lx = e.clientX; ly = e.clientY; vx = vy = 0; stage.setPointerCapture(e.pointerId); stopAnim(); loop(); });
    stage.addEventListener('pointermove', function (e) {
      if (!dragging) return; var dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      ry += dx * .5; rx = clamp(rx - dy * .5, -80, 80); vx = dx * .5; vy = -dy * .5; draw();
    });
    function up() { dragging = false; if (reduce) { vx = vy = 0; } }
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    stage.addEventListener('dblclick', flip);
    stage.addEventListener('wheel', function (e) { e.preventDefault(); z = clamp(z * (e.deltaY < 0 ? 1.08 : .92), .6, 2.6); draw(); }, { passive: false });
    V.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'), a = b && b.dataset.act;
      if (e.target.closest('.v3d-x') || e.target.classList.contains('v3d-bg')) return close();
      if (a === 'flip') flip(); else if (a === 'in') { z = clamp(z * 1.2, .6, 2.6); draw(); } else if (a === 'out') { z = clamp(z / 1.2, .6, 2.6); draw(); }
      else if (a === 'reset') tween(0, nearest(ry, 180) % 360 === 0 ? 0 : 180, 1, 500);
      else if (a === 'info') { var f = file; close(true); setTimeout(function () { var x = document.createElement('button'); x.dataset.card = f; document.body.appendChild(x); window.__raw = 1; x.click(); window.__raw = 0; x.remove(); }, 20); }
    });
    document.addEventListener('keydown', function (e) {
      if (V.hidden) return;
      if (e.key === 'Escape') close(); else if (e.key === ' ') { e.preventDefault(); flip(); }
      else if (e.key === 'ArrowLeft') { ry -= 12; draw(); } else if (e.key === 'ArrowRight') { ry += 12; draw(); }
      else if (e.key === 'ArrowUp') { rx = clamp(rx + 10, -80, 80); draw(); } else if (e.key === 'ArrowDown') { rx = clamp(rx - 10, -80, 80); draw(); }
    });
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function nearest(v, step) { return Math.round(v / step) * step; }
  function draw() {
    card.style.transform = 'rotateX(' + rx + 'deg) rotateY(' + ry + 'deg) scale(' + z + ')';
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
  function tween(trx, try_, tz, ms) {
    stopAnim(); vx = vy = 0; var s = { x: rx, y: ry, z: z }, t0 = performance.now(); ms = reduce ? 1 : ms;
    (function step(t) {
      var k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      rx = s.x + (trx - s.x) * e; ry = s.y + (try_ - s.y) * e; z = s.z + (tz - s.z) * e; draw();
      if (k < 1) anim = requestAnimationFrame(step); else anim = 0;
    })(t0);
  }
  function flip() { var side = nearest(ry, 180); tween(0, side + 180, z, 700); }

  function size() {
    var h = Math.min(innerHeight * (innerWidth < 700 ? .58 : .72), innerWidth * .86 * 1134 / 638, 780), w = h * 638 / 1134;
    pos.style.width = w + 'px'; pos.style.height = h + 'px';
  }
  function openViewer(f, from) {
    if (!V) build();
    var c = byFile[f]; file = f; thumb = from && from.closest ? from.closest('.card-thumb') || from : null; lastFocus = document.activeElement;
    V.querySelector('.front').src = 'assets/cards/' + f + '.jpg'; V.querySelector('.front').alt = c ? 'Carta ' + c.nome : 'Carta';
    nameEl.textContent = c ? c.nome : ''; rx = 0; ry = 0; z = 1; vx = vy = 0; size(); draw();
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
