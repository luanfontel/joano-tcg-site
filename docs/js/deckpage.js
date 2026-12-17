/* Decks da Comunidade: lista com filtros. Detalhe em deck.html (js/deckview.js). Dados: js/decks.js */
(function () {
  var grid = document.getElementById('dk-grid'); if (!grid) return;
  var DECKS = (window.DECKS || []).filter(function (d) { return d.status !== 'rascunho'; });
  var byFile = {}; (window.CARDS || []).forEach(function (c) { byFile[c.arquivo] = c; });
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  function total(d) { return d.cartas.reduce(function (n, c) { return n + c.qtd; }, 0); }
  function fdate(s) { var p = s.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  var STATUS = { demonstracao: 'Demonstração', publicado: 'Comunidade' };
  var q = document.getElementById('dk-q'), fs = { estrategia: 'dk-f-est', formato: 'dk-f-fmt', categoria: 'dk-f-cat' }, sort = document.getElementById('dk-sort'), cnt = document.getElementById('dk-count');
  Object.keys(fs).forEach(function (k) {
    var el = document.getElementById(fs[k]), vals = [];
    DECKS.forEach(function (d) { if (d[k] && vals.indexOf(d[k]) < 0) vals.push(d[k]); });
    vals.sort().forEach(function (v) { var o = document.createElement('option'); o.value = v; o.textContent = v; el.appendChild(o); });
    el.addEventListener('change', draw);
  });
  (function () {
    var box = document.getElementById('dk-tabs'), sel = document.getElementById('dk-f-est'); if (!box || !sel) return;
    var ests = []; DECKS.forEach(function (d) { if (d.estrategia && ests.indexOf(d.estrategia) < 0) ests.push(d.estrategia); });
    box.innerHTML = ['Todos'].concat(ests.sort()).map(function (e, i) { return '<button type="button" class="pill-tab' + (i ? '' : ' on') + '" data-e="' + (i ? esc(e) : '') + '">' + esc(e) + '</button>'; }).join('');
    box.addEventListener('click', function (e) { var b = e.target.closest('[data-e]'); if (!b) return; box.querySelectorAll('.pill-tab').forEach(function (x) { x.classList.toggle('on', x === b); }); sel.value = b.dataset.e; sel.dispatchEvent(new Event('change')); });
  })();
  q.addEventListener('input', draw); sort.addEventListener('change', draw);
  function cardHtml(d) {
    return '<li><a class="dk-card" href="deck.html#' + encodeURIComponent(d.id) + '" aria-label="Abrir deck ' + esc(d.nome) + '">' +
      '<img class="dk-bg" src="assets/cards/' + esc(d.capa) + '.jpg" alt="" loading="lazy">' +
      '<span class="dk-badge">' + esc(STATUS[d.status] || d.status) + '</span>' +
      '<span class="dk-info"><b class="dk-name">' + esc(d.nome) + '</b>' +
      '<span class="dk-sub">' + esc(d.resumo) + '</span>' +
      '<span class="dk-row"><span>' + total(d) + ' cartas</span><span>' + esc(d.formato) + '</span><span>Atualizado em ' + fdate(d.atualizado) + '</span></span>' +
      '<span class="dk-row dk-pilot"><span>criado por</span><img src="' + esc(d.criador.foto) + '" alt="" width="22" height="22"><span>' + esc(d.criador.nome) + '</span></span></span></a></li>';
  }
  function draw() {
    var term = q.value.trim().toLowerCase(), by = sort.value;
    var list = DECKS.filter(function (d) {
      return (!term || (d.nome + ' ' + d.criador.nome).toLowerCase().indexOf(term) >= 0) &&
        Object.keys(fs).every(function (k) { var v = document.getElementById(fs[k]).value; return !v || d[k] === v; });
    });
    if (by === 'recentes') list.sort(function (a, b) { return b.atualizado.localeCompare(a.atualizado); });
    grid.innerHTML = list.map(cardHtml).join('') || '<li class="empty">Nenhum deck encontrado.</li>';
    cnt.textContent = list.length + (list.length === 1 ? ' deck' : ' decks');
  }
  draw();
})();
