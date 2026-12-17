/* Decks da Comunidade: lista, filtros e detalhe. Dados em js/decks.js (window.DECKS). */
(function () {
  var grid = document.getElementById('dk-grid'); if (!grid) return;
  var DECKS = (window.DECKS || []).filter(function (d) { return d.status !== 'rascunho'; });
  var byFile = {}; (window.CARDS || []).forEach(function (c) { byFile[c.arquivo] = c; });
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  function total(d) { return d.cartas.reduce(function (n, c) { return n + c.qtd; }, 0); }
  function fdate(s) { var p = s.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  var STATUS = { demonstracao: 'Deck de demonstração', publicado: 'Publicado' };
  var q = document.getElementById('dk-q'), fs = { estrategia: 'dk-f-est', formato: 'dk-f-fmt', categoria: 'dk-f-cat' }, sort = document.getElementById('dk-sort'), cnt = document.getElementById('dk-count');

  /* filtros montados a partir dos dados: novos decks entram sem mexer no layout */
  Object.keys(fs).forEach(function (k) {
    var el = document.getElementById(fs[k]), vals = [];
    DECKS.forEach(function (d) { if (d[k] && vals.indexOf(d[k]) < 0) vals.push(d[k]); });
    vals.sort().forEach(function (v) { var o = document.createElement('option'); o.value = v; o.textContent = v; el.appendChild(o); });
    el.addEventListener('change', draw);
  });
  q.addEventListener('input', draw); sort.addEventListener('change', draw);

  function cardHtml(d) {
    var cover = byFile[d.capa];
    return '<li class="dk-card"><button class="dk-open" data-deck="' + esc(d.id) + '" aria-label="Ver deck ' + esc(d.nome) + '">' +
      '<span class="dk-cover">' + (cover ? '<img src="assets/cards/' + esc(d.capa) + '.jpg" alt="Carta principal do deck ' + esc(d.nome) + '" loading="lazy">' : '') + '</span>' +
      '<span class="dk-body"><span class="dk-tag">' + esc(STATUS[d.status] || d.status) + '</span><b class="dk-name">' + esc(d.nome) + '</b>' +
      '<span class="dk-by"><img src="' + esc(d.criador.foto) + '" alt="Foto de ' + esc(d.criador.nome) + '" width="44" height="44"><span><small>Criado por</small>' + esc(d.criador.nome) + '</span></span>' +
      '<span class="dk-sum">' + esc(d.resumo) + '</span>' +
      '<span class="dk-meta"><span>' + total(d) + ' cartas</span><span>' + esc(d.formato) + '</span><span>Atualizado em ' + fdate(d.atualizado) + '</span></span>' +
      '<span class="dk-cta">Ver deck completo <i>→</i></span></span></button></li>';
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

  /* detalhe */
  var M = document.getElementById('dk-modal'), box = document.getElementById('dk-box'), cur, last;
  function groups(d) {
    var g = {}, order = [];
    d.cartas.forEach(function (c) {
      var k = byFile[c.arquivo] ? (byFile[c.arquivo].tipo === 'Personagem' ? 'Personagens' : 'Efeitos') : 'Outras'; if (!g[k]) { g[k] = []; order.push(k); } g[k].push(c);
    });
    return order.map(function (k) { return { nome: k, cartas: g[k] }; });
  }
  function listText(d) {
    var out = [d.nome + (d.status === 'demonstracao' ? ' (DECK DE DEMONSTRAÇÃO)' : '') + ' · por ' + d.criador.nome + ' · ' + total(d) + ' cartas', ''];
    groups(d).forEach(function (g) { out.push(g.nome + ' (' + g.cartas.reduce(function (n, c) { return n + c.qtd; }, 0) + ')'); g.cartas.forEach(function (c) { out.push(c.qtd + 'x ' + (byFile[c.arquivo] ? byFile[c.arquivo].nome : c.arquivo)); }); out.push(''); });
    return out.join('\n').trim() + '\n';
  }
  function openDeck(id) {
    var d = DECKS.filter(function (x) { return x.id === id; })[0]; if (!d) return; cur = d; last = document.activeElement;
    box.innerHTML = '<button class="dk-x" aria-label="Fechar">✕</button>' +
      (d.status === 'demonstracao' ? '<p class="dk-demo">DECK DE DEMONSTRAÇÃO · conteúdo de exemplo, não é uma lista competitiva</p>' : '') +
      '<div class="dk-head"><img class="dk-av" src="' + esc(d.criador.foto) + '" alt="Foto de ' + esc(d.criador.nome) + '" width="84" height="84"><div><p class="dk-eyebrow">Criador do deck</p><h2>' + esc(d.nome) + '</h2><p class="dk-who">por <b>' + esc(d.criador.nome) + '</b></p></div></div>' +
      '<ul class="dk-facts"><li><b>' + total(d) + '</b><span>cartas</span></li><li><b>' + esc(d.formato) + '</b><span>formato</span></li><li><b>' + esc(d.categoria) + '</b><span>categoria</span></li><li><b>' + fdate(d.publicado) + '</b><span>publicado</span></li><li><b>' + fdate(d.atualizado) + '</b><span>atualizado</span></li></ul>' +
      '<h3>Estratégia</h3><p class="dk-text">' + esc(d.descricao) + '</p>' +
      '<div class="dk-actions"><button class="btn btn-red" data-act="copy">Copiar lista</button><button class="btn btn-ghost" data-act="export">Exportar (.txt)</button><span class="meta" id="dk-msg" role="status"></span></div>' +
      groups(d).map(function (g) {
        return '<h3>' + g.nome + ' <small>' + g.cartas.reduce(function (n, c) { return n + c.qtd; }, 0) + '</small></h3><ul class="dk-cards">' + g.cartas.map(function (c) {
          var k = byFile[c.arquivo] || { nome: c.arquivo, categoria: '' };
          return '<li><button class="card-thumb" data-card="' + esc(c.arquivo) + '" aria-label="Ver ' + esc(k.nome) + '"><img src="assets/cards/' + esc(c.arquivo) + '.jpg" alt="Carta ' + esc(k.nome) + '" loading="lazy" width="638" height="1134"></button><span class="dk-qty">×' + c.qtd + '</span><b>' + esc(k.nome) + '</b><small>' + esc(k.categoria || k.tipo || '') + '</small></li>';
        }).join('') + '</ul>';
      }).join('');
    M.hidden = false; document.body.style.overflow = 'hidden'; box.querySelector('.dk-x').focus();
  }
  function closeDeck() { M.hidden = true; document.body.style.overflow = ''; if (last && last.focus) last.focus(); }
  document.addEventListener('click', function (e) {
    var o = e.target.closest('[data-deck]'); if (o) return openDeck(o.dataset.deck);
    if (!M.hidden && (e.target === M || e.target.closest('.dk-x'))) return closeDeck();
    var a = e.target.closest('#dk-box [data-act]'); if (!a || !cur) return;
    var msg = document.getElementById('dk-msg'), txt = listText(cur);
    if (a.dataset.act === 'copy') {
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { msg.textContent = 'Lista copiada!'; }, function () {
        var t = document.createElement('textarea'); t.value = txt; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); msg.textContent = 'Lista copiada!'; } catch (x) { msg.textContent = 'Não foi possível copiar.'; } t.remove();
      });
    } else {
      var l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8' })); l.download = cur.id + '.txt'; document.body.appendChild(l); l.click(); l.remove(); msg.textContent = 'Lista exportada.';
    }
  });
  document.addEventListener('keydown', function (e) { var v = document.querySelector('.v3d'); if (e.key === 'Escape' && !M.hidden && (!v || v.hidden)) closeDeck(); });
  draw();
  if (location.hash.indexOf('#deck=') === 0) openDeck(decodeURIComponent(location.hash.slice(6)));
})();
