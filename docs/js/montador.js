/* Montador de deck para iniciantes (deck de 20 cartas) — etapas: Nível 3 a 5, 2, 0 e 1, Mágicas, Revisar */
(function () {
  var root = document.getElementById('mk'); if (!root) return;
  var by = {}; (window.CARDS || []).forEach(function (c) { by[c.arquivo] = c; });
  var L3 = ['carta-rod-v2', 'carta-andrey-v2', 'carta-gregory-v2', 'carta-emma-v2', 'andy-carta-v2', 'carta-brike-v2'];
  var L2 = ['fred-carta-v2', 'dih-carta-v2', 'cao-bola-marrom-carta-v2', 'mirian-carta-v2', 'andria-carta-v2', 'carta-varez-v2', 'celena-carta-v2', 'esquilograma-carta-v2', 'gora-carta-v2', 'carta-ryzu-v2', 'joano-carta-v2', 'carta-javaleo-v2', 'carta-preguica-v2', 'carta-matilda-v2'];
  var L1 = ['floriano-carta-v2', 'cacador-carta-v3', 'guarda-carta-v2', 'assassino-carta-v2', 'ryco-carta-v2', 'arqueiro-carta-v3', 'formiga-lume-carta-v2', 'ladrao-carta-v3', 'funga-funga-carta-v2'];
  var MG = ['viola-v2', 'espada-de-cristal-v2', 'carta-candiru-v2', 'lanca-de-cristal-v2', 'bencao-de-assu-v2', 'a-maldita-caixa-v2', 'runa-floresta-negra-v2', 'carta-confusomelos-v2', 'carta-copalate-noturno-v2', 'carta-bolso-do-andarilho-v2'];
  function fullList(rec, match, valFirst) {
    var extra = (window.CARDS || []).filter(function (c) { return match(c) && rec.indexOf(c.arquivo) < 0; });
    extra.sort(function (a, b) { return (valFirst ? a.valor - b.valor : 0) || a.nome.localeCompare(b.nome, 'pt-BR'); });
    return rec.concat(extra.map(function (c) { return c.arquivo; }));
  }
  var ST = [
    { k: 'n3', t: 'Nível 3 a 5', list: fullList(L3, function (c) { return c.tipo === 'Personagem' && c.valor >= 3; }, true), max: 99, rec: '2 cartas de nível 3', help: 'São as cartas mais fortes do jogo. O ideal é ter 2 de nível 3, e esse é também o máximo permitido. De nível 4 e 5, no máximo 1 de cada.' },
    { k: 'n2', t: 'Nível 2', list: fullList(L2, function (c) { return c.tipo === 'Personagem' && c.valor === 2; }), max: 10, rec: '10 cartas de nível 2', help: 'O coração do deck. O ideal é ter 10 cartas de nível 2, e esse é o máximo permitido.' },
    { k: 'n1', t: 'Nível 0 e 1', list: fullList(L1, function (c) { return c.tipo === 'Personagem' && (c.valor === 0 || c.valor === 1); }), max: 99, rec: 'o resto do deck', help: 'Cartas de nível 0 e 1 não têm limite. Use-as para completar as 20 cartas do deck.' },
    { k: 'mg', t: 'Cartas mágicas', list: fullList(MG, function (c) { return c.tipo !== 'Personagem'; }), max: 99, rec: '3 a 6 cartas mágicas', help: 'Itens e arenas não têm limite, mas o recomendado é ter de 3 a 6 no deck (exceto cartas com "uma cópia por deck"). Leia o efeito de cada uma.' }
  ];
  var KEY = 'joano-montador-v1', S = { step: 0, q: {} }, query = '';
  try { var sv = JSON.parse(localStorage.getItem(KEY) || 'null'); if (sv && sv.q) S = sv; } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  /* Limites por valor (mesmas regras dos decks da comunidade): valor 2 até 10; 3 até 2; 4 a 7 até 1 de cada; valor 0, 1 e efeitos sem limite. */
  var LIM = { 2: 10, 3: 2, 4: 1, 5: 1, 6: 1, 7: 1 };
  function valUsed(v) { return Object.keys(S.q).reduce(function (n, f) { var c = by[f]; return n + (c && c.tipo === 'Personagem' && c.valor === v ? S.q[f] : 0); }, 0); }
  function rulesHtml() {
    return '<ul class="mk-lim" aria-label="Limites por valor">' + [[1, 'sem limite'], [2, 10], [3, 2], [4, 1], [5, 1]].map(function (r) { var n = valUsed(r[0]), full = typeof r[1] === 'number' && n >= r[1]; return '<li class="' + (full ? 'full' : '') + '"><span>Valor ' + r[0] + '</span><b>' + (typeof r[1] === 'number' ? n + '/' + r[1] : n + ' · ∞') + '</b></li>'; }).join('') + '</ul>';
  }
  function sum(list) { return list.reduce(function (n, f) { return n + (S.q[f] || 0); }, 0); }
  function tot() { return Object.keys(S.q).reduce(function (n, f) { return n + S.q[f]; }, 0); }
  function stage(i) { return sum(ST[i].list); }
  function msgFor(i) {
    var n = stage(i);
    if (i === 0) { var n3 = valUsed(3); return n3 === 2 ? ['ok', 'Perfeito! Você escolheu as 2 cartas de nível 3.'] : ['', 'Faltam ' + Math.max(0, 2 - n3) + ' para completar as 2 recomendadas.']; }
    if (i === 1) return n === 10 ? ['ok', 'Perfeito! Você escolheu as 10 cartas de nível 2.'] : ['', 'Faltam ' + Math.max(0, 10 - n) + ' para completar as 10 recomendadas.'];
    if (i === 2) { var f = 20 - tot(); return f > 0 ? ['', 'Ainda faltam ' + f + ' cartas para fechar 20. Deixe pelo menos 3 espaços para as mágicas.'] : ['ok', 'O deck já tem 20 cartas.']; }
    return (n >= 3 && n <= 6) ? ['ok', 'Ótimo! ' + n + ' cartas mágicas está dentro do recomendado (3 a 6).'] : ['', n < 3 ? 'Recomendado: de 3 a 6 cartas mágicas (você tem ' + n + ').' : 'Você tem ' + n + ' mágicas, mais que as 6 recomendadas. Pode, mas tente equilibrar.'];
  }
  function onlyOne(c) { return !!c && (c.efeito || '').concat(' ', c.habilidade || '').toLowerCase().indexOf('uma cópia por deck') >= 0; }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function pic(f, alt, eager, high, sizes) {
    var b = 'assets/cards/' + esc(f), im = '<img src="' + b + '.jpg" alt="' + alt + '" width="638" height="1134"' + (eager ? '' : ' loading="lazy"') + (high ? ' fetchpriority="high"' : '') + ' decoding="async">';
    if (f.indexOf('arena-') === 0) return '<picture>' + im + '</picture>';
    var ss = b + '-256.webp 256w, ' + b + '-320.webp 320w, ' + b + '-480.webp 480w, ' + b + '.webp 638w';
    sizes = sizes || '(max-width: 900px) 43vw, (max-width: 1760px) 14vw, 185px';
    return '<picture><source type="image/webp" srcset="' + ss + '" sizes="' + sizes + '">' + im + '</picture>';
  }
  function cardHtml(f, i, idx) {
    var c = by[f]; if (!c) return ''; var q = S.q[f] || 0, mg = i === 3;
    return '<li class="mk-c' + (q ? ' on' : '') + '" data-f="' + esc(f) + '"><div class="card-thumb">' + pic(f, esc(c.nome), idx < 4, idx < 2) + '</div><b class="mk-nm">' + esc(c.nome) + '</b>' + (mg && c.efeito ? '<small class="mk-fx">' + esc(c.efeito) + '</small>' : '') + '<div class="mk-qty"><button type="button" data-d="-1" aria-label="Tirar uma cópia de ' + esc(c.nome) + '"' + (q ? '' : ' disabled') + '>−</button><span>' + q + '</span><button type="button" data-d="1" aria-label="Pôr uma cópia de ' + esc(c.nome) + '">+</button></div></li>';
  }
  function trail() {
    var labs = ST.map(function (s) { return s.t; }).concat(['Revisar']);
    return '<ol class="mk-trail">' + labs.map(function (l, i) { return '<li class="' + (i < S.step ? 'done' : i === S.step ? 'cur' : '') + '"><button type="button" data-go="' + i + '"><i>' + (i < S.step ? '✓' : i + 1) + '</i><span>' + esc(l) + '</span></button></li>'; }).join('') + '</ol>';
  }
  function side() {
    var t = tot();
    var rows = ST.map(function (s, i) { var n = i === 0 ? valUsed(3) : stage(i), goal = i === 0 ? ' de 2' : i === 1 ? ' de 10' : i === 3 ? ' (ideal 3–6)' : ''; return '<li class="' + (i === S.step ? 'cur' : '') + '"><span>' + (i === 0 ? 'Nível 3' : s.t) + '</span><b>' + n + goal + '</b></li>'; }).join('');
    var seq = []; ST.forEach(function (st) { st.list.forEach(function (f) { for (var k = 0; k < (S.q[f] || 0); k++) seq.push(f); }); });
    var slots = ''; for (var n = 0; n < 20; n++) slots += seq[n] ? '<span class="f" title="' + esc(by[seq[n]].nome) + '">' + pic(seq[n], '', false, false, '48px') + '</span>' : '<span></span>';
    return '<aside class="mk-side" aria-label="Resumo do seu deck"><div class="mk-lab">Seu deck</div><div class="mk-big">' + t + ' <small>/ 20 cartas</small></div><div class="mk-bar"><u style="width:' + Math.min(100, t * 5) + '%"></u></div><ul class="mk-sum">' + rows + '</ul><div class="mk-slots" aria-hidden="true">' + slots + '</div>' +
      rulesHtml() + (S.step < 4 ? '<button type="button" class="mk-next btn btn-red" data-go="' + (S.step + 1) + '">Próximo →</button>' : '') + '<button type="button" class="mk-clear" data-act="clear">Recomeçar</button></aside>';
  }
  function review() {
    var lines = []; ST.forEach(function (s) { s.list.forEach(function (f) { if (S.q[f]) lines.push([s, f]); }); });
    var t = tot(), n3 = valUsed(3), n2 = stage(1), mg = stage(3), max45 = 0;
    Object.keys(S.q).forEach(function (f) { var c = by[f]; if (c && c.tipo === 'Personagem' && (c.valor === 4 || c.valor === 5) && S.q[f] > max45) max45 = S.q[f]; });
    var chk = [[t === 20, 'Total de 20 cartas', t + ' de 20'], [n3 <= 2, 'Nível 3: no máximo 2', n3 + ' de 2'], [max45 <= 1, 'Níveis 4 e 5: no máximo 1 de cada', max45 + ' de 1 cópia por carta'], [n2 <= 10, 'Nível 2: no máximo 10', n2 + ' de 10'], [true, 'Cada carta até 3 cópias', 'o montador já garante']];
    var ok = chk.every(function (r) { return r[0]; });
    var tips = []; if (n3 < 2) tips.push('Você tem menos que 2 cartas de nível 3.'); if (n2 < 10) tips.push('Você tem menos que 10 cartas de nível 2.'); if (mg < 3) tips.push('Recomendado ter ao menos 3 cartas mágicas.'); if (mg > 6) tips.push('Você passou das 6 cartas mágicas recomendadas.');
    return '<div class="mk-rev ' + (ok ? 'ok' : 'bad') + '"><h3>' + (ok ? 'Seu deck está pronto!' : 'Quase lá') + '</h3><p>' + (ok ? 'Ele segue as regras do deck de 20 cartas. Boa partida!' : 'Ainda falta ajustar algo para fechar um deck de 20 cartas.') + '</p><ul class="mk-chk">' + chk.map(function (r) { return '<li class="' + (r[0] ? 'y' : 'n') + '"><b>' + (r[0] ? '✓' : '✕') + '</b><span>' + esc(r[1]) + '<small>' + esc(r[2]) + '</small></span></li>'; }).join('') + '</ul>' + (tips.length ? '<ul class="mk-tips">' + tips.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '</div>' +
      '<ul class="mk-final">' + lines.map(function (l) { var c = by[l[1]]; return '<li><div class="card-thumb">' + pic(l[1], esc(c.nome), false, false, '(max-width: 900px) 28vw, 150px') + '</div><b>' + (S.q[l[1]]) + '× ' + esc(c.nome) + '</b></li>'; }).join('') + '</ul>' +
      '<div class="mk-actions"><button class="btn btn-red" type="button" data-act="copy">Copiar lista</button><button class="btn btn-ghost" type="button" data-act="txt">Baixar (.txt)</button><a class="btn btn-ghost" href="decks.html">Ver decks da comunidade</a><span class="meta" id="mk-msg" role="status"></span></div>';
  }
  function render() {
    var i = S.step, last = i === 4, h = '<div class="mk-wrap">' + trail() + '<div class="mk-row"><div class="mk-main">';
    if (!last) {
      var s = ST[i], m = msgFor(i);
      h += '<div class="mk-tip"><b>Passo ' + (i + 1) + ' — escolha ' + esc(s.rec) + '</b><p>' + esc(s.help) + ' Cada carta pode entrar até 3 vezes.</p><p class="mk-rule">Regras do deck: valor 2 até 10 · valor 3 até 2 · valor 4 e 5 até 1 de cada · valor 1 e mágicas sem limite.</p></div><p class="mk-msg ' + m[0] + '" role="status">' + esc(m[1]) + '</p><div class="mk-busca"><input type="search" class="mk-q" placeholder="Buscar carta" aria-label="Buscar carta"' + (query ? ' value="' + esc(query) + '"' : '') + '><span class="mk-count" aria-live="polite"></span></div><ul class="mk-grid">' + s.list.map(function (f, idx) { return cardHtml(f, i, idx); }).join('') + '</ul><p class="mk-empty" hidden>Nenhuma carta encontrada.</p>';
    } else h += '<div class="mk-tip"><b>Passo 5 — revise seu deck</b><p>Confira o resumo. Você pode voltar a qualquer etapa para ajustar.</p></div>' + review();
    h += '<div class="mk-nav">' + (i > 0 ? '<button class="btn btn-ghost" type="button" data-go="' + (i - 1) + '">← Voltar</button>' : '<span></span>') + (last ? '' : '<button class="btn btn-red" type="button" data-go="' + (i + 1) + '">Próximo: ' + (i === 3 ? 'revisar' : ST[i + 1].t.toLowerCase()) + ' →</button>') + '</div></div>' + side() + '</div></div>';
    root.innerHTML = h; save(); filterGrid();
  }
  function filterGrid() {
    var inp = root.querySelector('.mk-q'); if (!inp) return;
    var q = norm(inp.value), n = 0;
    root.querySelectorAll('.mk-grid .mk-c').forEach(function (li) {
      var c = by[li.dataset.f], ok = !q || (c && norm((c.nome || '') + ' ' + (c.raca || '') + ' ' + (c.categoria || '')).indexOf(q) >= 0);
      li.hidden = !ok; if (ok) n++;
    });
    var cnt = root.querySelector('.mk-count'), emp = root.querySelector('.mk-empty');
    if (cnt) cnt.textContent = n + (n === 1 ? ' carta' : ' cartas');
    if (emp) emp.hidden = n > 0;
  }
  function text() { var o = ['Meu deck de Joano (20 cartas)', '']; ST.forEach(function (s) { s.list.forEach(function (f) { if (S.q[f]) o.push(S.q[f] + 'x ' + by[f].nome); }); }); o.push('', 'Total: ' + tot()); return o.join('\n'); }
  root.addEventListener('input', function (e) {
    if (!e.target.classList.contains('mk-q')) return;
    query = e.target.value; filterGrid();
  });
  root.addEventListener('click', function (e) {
    var g = e.target.closest('[data-go]'); if (g) { S.step = +g.dataset.go; query = ''; render(); var t = document.getElementById('monte'); if (t) t.scrollIntoView({ block: 'start' }); return; }
    var b = e.target.closest('[data-d]');
    if (b) {
      var li = b.closest('.mk-c'), f = li.dataset.f, d = +b.dataset.d, q = S.q[f] || 0, i = S.step, s = ST[i], m = root.querySelector('.mk-msg');
      var why = '';
      if (d > 0) { var cc = by[f], lm = cc && cc.tipo === 'Personagem' ? LIM[cc.valor] : 0; if (onlyOne(cc) && q >= 1) why = 'Esta carta permite apenas uma cópia por deck.'; else if (q >= 3) why = 'Cada carta pode ter no máximo 3 cópias.'; else if (lm && valUsed(cc.valor) >= lm) why = 'Regra do deck: no máximo ' + lm + (lm === 1 ? ' carta' : ' cartas') + ' de valor ' + cc.valor + '.'; else if (stage(i) >= s.max) why = 'Você já chegou ao limite de ' + s.max + ' cartas de ' + s.t.toLowerCase() + '.'; else if (tot() >= 20) why = 'O deck já tem 20 cartas. Tire uma para trocar.'; }
      if (why) { m.className = 'mk-msg bad'; m.textContent = why; return; }
      S.q[f] = Math.max(0, q + d); if (!S.q[f]) delete S.q[f];
      var sc = window.scrollY; render(); window.scrollTo(0, sc); return;
    }
    var a = e.target.closest('[data-act]'); if (!a) return; var msg = document.getElementById('mk-msg');
    if (a.dataset.act === 'clear') { if (confirm('Começar um deck novo? As cartas escolhidas serão removidas.')) { S = { step: 0, q: {} }; query = ''; render(); } }
    if (a.dataset.act === 'copy') { (navigator.clipboard ? navigator.clipboard.writeText(text()) : Promise.reject()).then(function () { msg.textContent = 'Lista copiada!'; }, function () { msg.textContent = 'Não foi possível copiar.'; }); }
    if (a.dataset.act === 'txt') { var l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([text()], { type: 'text/plain' })); l.download = 'meu-deck-joano.txt'; l.click(); }
  });
  render();
})();
