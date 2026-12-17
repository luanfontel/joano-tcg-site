/* Página inteira de um deck (deck.html#id). Dados: js/decks.js + js/cards.js */
(function () {
  var root = document.getElementById('dv'); if (!root) return;
  var DECKS = window.DECKS || [], byFile = {}; (window.CARDS || []).forEach(function (c) { byFile[c.arquivo] = c; });
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  function fdate(s) { var p = s.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  var id = decodeURIComponent(location.hash.slice(1)), d = DECKS.filter(function (x) { return x.id === id; })[0];
  if (!d || d.status === 'rascunho') { root.innerHTML = '<div class="dv-wrap"><p class="lead">Deck não encontrado.</p><a class="btn btn-red" href="decks.html">Ver todos os decks</a></div>'; return; }
  document.title = d.nome + ' · Decks da Comunidade · Joano TCG';
  var lines = d.cartas.map(function (c) { return { c: byFile[c.arquivo] || { nome: c.arquivo, tipo: '?' }, q: c.qtd, f: c.arquivo }; });
  var total = lines.reduce(function (n, l) { return n + l.q; }, 0);
  function count(fn) { var m = {}, o = []; lines.forEach(function (l) { var k = fn(l); if (k == null || k === '') return; if (!(k in m)) { m[k] = 0; o.push(k); } m[k] += l.q; }); return o.map(function (k) { return [k, m[k]]; }); }
  /* Regras de montagem do deck de 20 cartas */
  function checkDeck() {
    var rows = [], one = function (c) { return /somente uma c[óo]pia/i.test([c.efeito, c.habilidade, c.requisito].join(' ')); };
    var sumV = function (fn) { return lines.reduce(function (n, l) { return n + (l.c.tipo === 'Personagem' && fn(Number(l.c.valor)) ? l.q : 0); }, 0); };
    var over = lines.filter(function (l) { return l.q > (one(l.c) ? 1 : 3); });
    var v2 = sumV(function (v) { return v === 2; }), v3 = sumV(function (v) { return v === 3; }), v45 = sumV(function (v) { return v === 4 || v === 5; }), v1 = sumV(function (v) { return v === 1; });
    rows.push([total === 20, 'Total de 20 cartas', total + ' de 20']);
    rows.push([!over.length, 'Até 3 cópias de cada carta', over.length ? over.map(function (l) { return l.c.nome + ' (' + l.q + 'x)'; }).join(', ') : 'tudo certo']);
    rows.push([v2 <= 10, 'Valor 2: no máximo 10 cartas', v2 + ' de 10']);
    rows.push([v3 <= 2, 'Valor 3: no máximo 2 cartas', v3 + ' de 2']);
    rows.push([v45 <= 1, 'Valor 4 ou 5: no máximo 1 carta', v45 + ' de 1']);
    return { ok: rows.every(function (r) { return r[0]; }), rows: rows, v1: v1 };
  }
  var chkR = checkDeck();
  var rulesBox = '<section class="dv-box dv-rules ' + (chkR.ok ? 'ok' : 'bad') + '"><h2 class="dv-lab">Regras do deck de 20 <small>' + (chkR.ok ? 'deck válido' : 'há problemas') + '</small></h2><ul>' + chkR.rows.map(function (r) { return '<li class="' + (r[0] ? 'y' : 'n') + '"><b>' + (r[0] ? '✓' : '✕') + '</b><span>' + esc(r[1]) + '<small>' + esc(r[2]) + '</small></span></li>'; }).join('') + '<li class="i"><b>∞</b><span>Valor 1: sem limite<small>' + chkR.v1 + ' no deck</small></span></li><li class="i"><b>∞</b><span>Efeitos e itens: sem limite<small>salvo se a carta disser o contrário</small></span></li></ul></section>';
  var tipos = count(function (l) { return l.c.tipo === 'Personagem' ? 'Personagens' : l.c.tipo === 'Efeito' ? 'Efeitos' : 'Outras'; });
  var cats = count(function (l) { return l.c.categoria; }).sort(function (a, b) { return b[1] - a[1]; });
  var vals = count(function (l) { return l.c.tipo === 'Personagem' && l.c.valor != null ? l.c.valor : null; }).sort(function (a, b) { return a[0] - b[0]; });
  function bars(rows, suffix) { var mx = Math.max.apply(null, rows.map(function (r) { return r[1]; }).concat(1)); return '<ul class="dv-bars">' + rows.map(function (r) { return '<li><span>' + esc(suffix ? suffix + ' ' + r[0] : r[0]) + '</span><i style="--w:' + (r[1] / mx * 100) + '%"></i><b>' + r[1] + '</b></li>'; }).join('') + '</ul>'; }
  function thumbs(arr, withQty) { return arr.map(function (l) { return '<li class="dv-c"><button class="card-thumb" data-card="' + esc(l.f) + '" aria-label="Ver ' + esc(l.c.nome) + '"><img src="assets/cards/' + esc(l.f) + '.jpg" alt="Carta ' + esc(l.c.nome) + '" loading="lazy" width="638" height="1134"></button>' + (withQty && l.q > 0 ? '<span class="dk-qty">×' + l.q + '</span>' : '') + '</li>'; }).join(''); }
  function groupsOf() { var g = { Personagens: [], Efeitos: [], Outras: [] }; lines.forEach(function (l) { g[l.c.tipo === 'Personagem' ? 'Personagens' : l.c.tipo === 'Efeito' ? 'Efeitos' : 'Outras'].push(l); }); return Object.keys(g).filter(function (k) { return g[k].length; }).map(function (k) { return { n: k, l: g[k] }; }); }
  function imagesView() { return groupsOf().map(function (g) { return '<h3 class="dv-h">' + g.n + ' <small>' + g.l.reduce(function (n, l) { return n + l.q; }, 0) + '</small></h3><ul class="dv-cards">' + thumbs(g.l, true) + '</ul>'; }).join(''); }
  function tableView() {
    return groupsOf().map(function (g) { return '<h3 class="dv-h">' + g.n + ' <small>' + g.l.reduce(function (n, l) { return n + l.q; }, 0) + '</small></h3><table class="dv-t"><thead><tr><th>Qtd</th><th>Carta</th><th>Categoria</th><th>Valor</th></tr></thead><tbody>' +
      g.l.map(function (l) { return '<tr><td>' + l.q + 'x</td><td><button class="dv-link" data-card="' + esc(l.f) + '">' + esc(l.c.nome) + '</button></td><td>' + esc(l.c.categoria || l.c.tipo || '') + '</td><td>' + (l.c.valor != null ? esc(l.c.valor) : '—') + '</td></tr>'; }).join('') + '</tbody></table>'; }).join('');
  }
  function listText() {
    var out = [d.nome + (d.status === 'demonstracao' ? ' (DECK DE DEMONSTRAÇÃO)' : '') + ' · por ' + d.criador.nome + ' · ' + total + ' cartas', ''];
    groupsOf().forEach(function (g) { out.push(g.n + ' (' + g.l.reduce(function (n, l) { return n + l.q; }, 0) + ')'); g.l.forEach(function (l) { out.push(l.q + 'x ' + l.c.nome); }); out.push(''); });
    return out.join('\n').trim() + '\n';
  }
  var others = DECKS.filter(function (x) { return x.id !== d.id && x.status !== 'rascunho'; });
  root.innerHTML =
    '<div class="dv-wrap"><nav class="dv-crumb" aria-label="Você está em"><a href="index.html">Início</a><i>›</i><a href="decks.html">Decks</a><i>›</i><span>' + esc(d.nome) + '</span></nav>' +
    '<header class="dv-hero"><img class="dv-art" src="assets/cards/' + esc(d.capa) + '.jpg" alt=""><div class="dv-hero-in">' +
    (d.status === 'demonstracao' ? '<p class="dv-demo">DECK DE DEMONSTRAÇÃO · conteúdo de exemplo, não é uma lista competitiva</p>' : '') +
    '<h1>' + esc(d.nome) + '</h1>' +
    '<p class="dv-pilot"><img src="' + esc(d.criador.foto) + '" alt="Foto de ' + esc(d.criador.nome) + '" width="40" height="40"><span>criado por <b>' + esc(d.criador.nome) + '</b></span><span class="dv-dot">•</span><span>estratégia: ' + esc(d.estrategia) + '</span></p>' +
    '<ul class="dv-tags"><li class="hot">' + esc(d.formato) + '</li><li>' + esc(d.categoria) + '</li><li>Publicado em ' + fdate(d.publicado) + '</li><li>Atualizado em ' + fdate(d.atualizado) + '</li></ul></div></header>' +
    '<div class="dv-actions"><button class="btn btn-red" data-act="copy">Copiar lista</button><button class="btn btn-ghost" data-act="export">Exportar (.txt)</button><button class="btn btn-ghost" data-act="hand">Mão de teste</button><span class="meta" id="dv-msg" role="status"></span></div>' +
    '<section class="dv-box"><h2 class="dv-lab">Estratégia do criador</h2><p>' + esc(d.descricao) + '</p></section>' +
    '<section class="dv-box" id="dv-hand" hidden><h2 class="dv-lab">Mão de teste <small>7 cartas sorteadas do deck</small></h2><ul class="dv-cards dv-hand-l" id="dv-hand-l"></ul><button class="btn btn-ghost" data-act="hand">Comprar outra mão</button></section>' +
    '<div class="dv-cols"><main class="dv-main"><div class="dv-head"><h2 class="dv-lab">Deck principal <small>(' + total + ' cartas)</small></h2><div class="dv-toggle" role="group" aria-label="Modo de exibição"><button class="on" data-view="img">Imagens</button><button data-view="tab">Tabela</button></div></div><div id="dv-list">' + imagesView() + '</div></main>' +
    '<aside class="dv-side">' + rulesBox + '<section class="dv-box"><h2 class="dv-lab">Tipos de carta</h2>' + bars(tipos) + '</section>' +
    (cats.length ? '<section class="dv-box"><h2 class="dv-lab">Categorias</h2>' + bars(cats) + '</section>' : '') +
    (vals.length ? '<section class="dv-box"><h2 class="dv-lab">Curva de valor <small>personagens</small></h2>' + bars(vals, 'Valor') + '</section>' : '') +
    (others.length ? '<section class="dv-box"><h2 class="dv-lab">Outros decks</h2><ul class="dv-oth">' + others.map(function (o) { return '<li><a href="deck.html#' + encodeURIComponent(o.id) + '">' + esc(o.nome) + '<small>' + esc(o.criador.nome) + '</small></a></li>'; }).join('') + '</ul></section>' : '') +
    '</aside></div></div>';
  var list = document.getElementById('dv-list');
  root.addEventListener('click', function (e) {
    var v = e.target.closest('[data-view]'); if (v) { root.querySelectorAll('[data-view]').forEach(function (b) { b.classList.toggle('on', b === v); }); list.innerHTML = v.dataset.view === 'tab' ? tableView() : imagesView(); return; }
    var a = e.target.closest('[data-act]'); if (!a) return; var msg = document.getElementById('dv-msg'), t = a.dataset.act;
    if (t === 'copy') {
      var txt = listText(); (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { msg.textContent = 'Lista copiada!'; }, function () {
        var x = document.createElement('textarea'); x.value = txt; document.body.appendChild(x); x.select(); try { document.execCommand('copy'); msg.textContent = 'Lista copiada!'; } catch (er) { msg.textContent = 'Não foi possível copiar.'; } x.remove(); });
    } else if (t === 'export') {
      var l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([listText()], { type: 'text/plain;charset=utf-8' })); l.download = d.id + '.txt'; document.body.appendChild(l); l.click(); l.remove(); msg.textContent = 'Lista exportada.';
    } else if (t === 'hand') {
      var pool = []; lines.forEach(function (l) { for (var i = 0; i < l.q; i++) pool.push(l); });
      for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = pool[i]; pool[i] = pool[j]; pool[j] = x; }
      var hand = pool.slice(0, 7).map(function (l) { return { c: l.c, f: l.f, q: 0 }; });
      document.getElementById('dv-hand-l').innerHTML = thumbs(hand, false); document.getElementById('dv-hand').hidden = false;
      document.getElementById('dv-hand').scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
})();
