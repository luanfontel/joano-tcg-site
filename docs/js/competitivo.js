/* Página Competitivo: rankings, uso de cartas e aprovação de torneios oficiais. */
(function () {
  'use strict';
  var root = document.getElementById('cp-root'), tview = document.getElementById('cp-torneio-view');
  if (!root) return;
  var S = { tab: 'geral', ok: [], others: [], sched: [], err: '' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  function norm(e) { return String(e || '').trim().toLowerCase(); }
  function user() { try { return window.JoanoAuth && JoanoAuth.currentUser ? JoanoAuth.currentUser() : null; } catch (e) { return null; } }
  function isAdmin() { var u = user(); if (!u) return false; var raw = window.ADMIN_EMAILS || []; var l = Array.isArray(raw) ? raw : String(raw).split(','); return l.some(function (e) { return norm(e) === norm(u.email); }); }
  function fmt(d) { if (!d) return ''; var x = new Date(String(d).slice(0, 10) + 'T12:00:00'); return isNaN(x) ? '' : x.toLocaleDateString('pt-BR'); }
  var byNome = {}, byArq = {};
  (window.CARDS || []).forEach(function (c) { if (c.nome && !byNome[c.nome]) byNome[c.nome] = c; if (c.arquivo) byArq[c.arquivo] = c; });
  function cardImg(a) { return 'assets/cards/' + esc(a) + (/^arena-/.test(a) ? '.jpg' : '-256.webp'); }
  function thumb(c) { return c ? '<img src="' + cardImg(c.arquivo) + '" alt="" loading="lazy" width="28" height="50">' : '<i></i>'; }

  /* ---------- estatísticas (só torneios aprovados) ---------- */
  function stats() {
    var pl = {}, dk = {}, used = {}, ban = {}, withDeck = 0;
    S.ok.forEach(function (t) {
      var k = norm(t.campeao_nome); if (k) { pl[k] = pl[k] || { nome: t.campeao_nome, n: 0 }; pl[k].n++; if (t.foto) pl[k].foto = t.foto; }
      if (t.deck_id && t.deck) { dk[t.deck_id] = dk[t.deck_id] || { nome: t.deck.nome, id: t.deck_id, n: 0 }; dk[t.deck_id].n++; if (!dk[t.deck_id].t || String(t.inicio || '') > String(dk[t.deck_id].t.inicio || '')) dk[t.deck_id].t = t; }
      (t.decks || []).forEach(function (d) { dk[d.id] = dk[d.id] || { nome: d.nome + ' · ' + t.campeao_nome, id: d.id, n: 0, t: t }; dk[d.id].n++; });
      var seen = {};
      (t.decks || (t.deck ? [t.deck] : [])).forEach(function (d) { (d.deck_cards || []).forEach(function (x) { seen[x.arquivo] = 1; }); });
      if (Object.keys(seen).length) { withDeck++; Object.keys(seen).forEach(function (a) { used[a] = (used[a] || 0) + 1; }); }
      (t.banidas || []).forEach(function (b) { ban[b] = (ban[b] || 0) + 1; });
    });
    function arr(o) { return Object.keys(o).map(function (k) { return o[k]; }).sort(function (a, b) { return b.n - a.n; }); }
    var usedA = Object.keys(used).map(function (a) { return { c: byArq[a], n: used[a] }; }).filter(function (x) { return x.c; }).sort(function (a, b) { return b.n - a.n; });
    var banA = Object.keys(ban).map(function (n) { return { c: byNome[n], nome: n, n: ban[n] }; }).sort(function (a, b) { return b.n - a.n; });
    return { players: arr(pl), decks: arr(dk), used: usedA, ban: banA, withDeck: withDeck };
  }
  function table(rows, head) {
    if (!rows.length) return '<p class="cp-empty">Ainda sem dados. Aparece aqui quando o primeiro torneio for aprovado.</p>';
    return '<table class="cp-tb"><thead><tr><th>#</th><th>' + head + '</th><th>Títulos</th></tr></thead><tbody>' + rows.map(function (r, i) { return '<tr><td>' + (i + 1) + 'º</td><td>' + r[0] + '</td><td><b>' + r[1] + '</b></td></tr>'; }).join('') + '</tbody></table>';
  }
  function bars(items, max, red, fmtv) {
    if (!items.length) return '<p class="cp-empty">Ainda sem dados.</p>';
    var top = items[0].n || 1;
    return '<ul class="cp-bars">' + items.slice(0, max).map(function (x) { var nm = x.c ? x.c.nome : x.nome; return '<li>' + thumb(x.c) + '<span class="cp-bn">' + esc(nm) + '</span><span class="cp-bw"><i class="' + (red ? 'red' : '') + '" style="width:' + Math.max(6, Math.round(x.n / top * 100)) + '%"></i></span><b>' + fmtv(x) + '</b></li>'; }).join('') + '</ul>';
  }
  function box(t, sub, body) { return '<section class="cp-box"><h3>' + t + '</h3>' + (sub ? '<p class="cp-sub">' + sub + '</p>' : '') + body + '</section>'; }

  function pPlayers(st, n) { return box('🏆 Ranking de jogadores', 'Quem mais venceu torneios oficiais', table(st.players.slice(0, n).map(function (p) { return [(p.foto ? '<img class="cp-av" src="' + p.foto + '" alt="" width="24" height="24" style="border-radius:50%;object-fit:cover;vertical-align:middle;margin-right:.5rem">' : avatarJogador(p.nome)) + esc(p.nome), p.n]; }), 'Jogador')); }
  function pDecks(st, n) { return box('🃏 Ranking de decks', 'Decks que mais venceram', table(st.decks.slice(0, n).map(function (d) { var t = d.t || {}, m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t.inicio || ''), dt = m ? m[3] + '.' + m[2] + '.' + m[1].slice(2) : '';
      var info = [t.campeao_nome, dt, t.local_nome].filter(Boolean).map(esc).join(' - ');
      return ['<a href="decks.html#deck=' + esc(d.id) + '">' + esc(d.nome) + '</a>' + (info ? '<small class="cp-dinfo">' + info + '</small>' : ''), d.n]; }), 'Deck')); }
  function pCards(st, n) {
    var tot = st.withDeck || 1;
    return box('📊 Uso de cartas', 'Baseado em torneios aprovados', '<div class="cp-two"><div><h4>Mais usadas nos decks campeões</h4>' + bars(st.used, n, false, function (x) { return Math.round(x.n / tot * 100) + '%'; }) + '</div><div><h4>Mais banidas</h4>' + bars(st.ban, n, true, function (x) { return x.n + 'x'; }) + '</div></div>');
  }
  var IG = [['hit legends', 'hitlegendsbelem'], ['hey! hero', 'heyheropokestore'], ['hey hero', 'heyheropokestore'], ['supra', 'supracards_'], ['imperium', 'imperiumcard.games'], ['ver-o-brick', 'verobrick'], ['corujão', 'corujao.geek'], ['corujao', 'corujao.geek'], ['pokéroom', 'pokeroompa'], ['pokeroom', 'pokeroompa']];
  var COORD = { 'hitlegendsbelem': [-1.4549349, -48.4873763], 'heyheropokestore': [-1.4291032, -48.4707157], 'verobrick': [-1.4475285, -48.4662336], 'supracards_': [-1.4022386, -48.4493434], 'imperiumcard.games': [-1.4461525, -48.4870308], 'corujao.geek': [-1.4581865, -48.489231] };
  function igOf(nome) { var n = norm(nome); for (var i = 0; i < IG.length; i++) if (n.indexOf(IG[i][0]) >= 0) return IG[i][1]; return ''; }
  var IGSVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>';
  function igBtn(nome) { var h = igOf(nome); return h ? '<a class="cp-ig" href="https://www.instagram.com/' + h + '/" target="_blank" rel="noopener">' + IGSVG + '<span>@' + h + '</span></a>' : ''; }
  var FACE2 = { 'esquilograma-carta-v2': [45, 30], 'carta-emma-v2': [45, 19] };
  function bubbles(deckCards) {
    var rows = (deckCards || []).map(function (x) { return { c: byArq[x.arquivo], a: x.arquivo, q: +x.qtd || 1 }; }).filter(function (x) { return x.c; });
    rows.sort(function (a, b) { return (a.c.tipo === 'Efeito') - (b.c.tipo === 'Efeito') || b.q - a.q; });
    var total = rows.reduce(function (n, x) { return n + x.q; }, 0);
    if (!rows.length) return null;
    return { total: total, html: '<ul class="cp-us" style="--n:' + rows.length + '">' + rows.map(function (x) {
      var f = FACE2[x.a] || [50, 20], ef = x.c.tipo === 'Efeito';
      return '<li title="' + esc(x.c.nome) + ' ×' + x.q + '"><span class="cp-uc"><i class="cp-uf' + (ef ? ' ef' : '') + '" style="--fx:' + f[0] + ';--fy:' + f[1] + '"><img src="' + cardImg(x.a) + '" alt="' + esc(x.c.nome) + '" loading="lazy" width="256" height="456"></i></span><b class="cp-qt">×' + x.q + '</b><small>' + esc(x.c.nome) + '</small></li>';
    }).join('') + '</ul>' };
  }
  function usedBubbles(t) {
    if (t.decks && t.decks.length > 1) return multiDecks(t.decks);
    var one = t.decks && t.decks[0], u = bubbles((one || t.deck || {}).deck_cards);
    return (u ? '<p class="cp-lab">🃏 Cartas usadas · ' + u.total + ' cartas no deck</p>' + u.html : '') +
      (one ? '<p class="cp-deckbtn"><a class="btn btn-red btn-sm" href="decks.html#deck=' + esc(one.id) + '">Ver deck campeão</a></p>' : '');
  }
  function multiDecks(decks) {
    var list = decks.map(function (d) { return bubbles(d.deck_cards); });
    return '<div class="cp-multi"><div class="cp-dtabs" role="tablist" aria-label="Decks do campeão">' + decks.map(function (d, i) {
      return '<button type="button" role="tab" aria-selected="' + (!i) + '" class="' + (i ? '' : 'on') + '" data-cp="deck" data-i="' + i + '">Deck ' + (i + 1) + ' · ' + esc(d.nome) + '</button>';
    }).join('') + '</div>' + list.map(function (u, i) { return '<div class="cp-dpanel" role="tabpanel"' + (i ? ' hidden' : '') + '>' + (u ? u.html : '') + '<p class="cp-deckbtn"><a class="btn btn-red btn-sm" href="decks.html#deck=' + esc(decks[i].id) + '">Ver deck ' + (i + 1) + '</a></p></div>'; }).join('') + '</div>';
  }
  /* Torneios multideck cadastrados em config.js */
  function multi() {
    return (window.TORNEIOS_MULTIDECK || []).map(function (m) {
      return Object.assign({}, m, { status: 'aprovado', banidas: [], decks: m.decks.map(function (d) {
        return { id: d.id, nome: d.nome, deck_cards: d.cartas.split(' ').map(function (p) { var x = p.split(':'); return { arquivo: x[0], qtd: +x[1] }; }) };
      }) });
    });
  }
  function withMulti(l) {
    return l.concat(multi()).sort(function (a, b) { return String(b.inicio || '').localeCompare(String(a.inicio || '')); });
  }
  function orgSmall(t) {
    var f = window.fotoJogador ? fotoJogador(t.organizador) : '';
    return '<span class="cp-org">' + (f ? '<img src="' + f + '" alt="" width="20" height="20" loading="lazy">' : '') + 'ORGANIZADOR ' + esc(t.organizador) + '</span>';
  }
  function metaOk(t, ig) {
    var pe = t.local_tipo === 'evento' ? '🎪' : '📍', co = COORD[ig];
    var pin = co ? '<a class="cp-pin" href="https://www.google.com/maps/dir/?api=1&destination=' + co[0] + ',' + co[1] + '" target="_blank" rel="noopener" aria-label="Como chegar em ' + esc(t.local_nome) + '" title="Como chegar">' + pe + '</a>' : '<span class="cp-pin" aria-hidden="true">' + pe + '</span>';
    var local = ig ? '<a class="cp-igl" href="https://www.instagram.com/' + ig + '/" target="_blank" rel="noopener">' + IGSVG + '@' + esc(ig) + '</a>' : '<span class="cp-igl plain">' + esc(t.local_nome) + '</span>';
    return '<div class="cp-meta">' + pin + local + (t.inicio ? '<span class="cp-mi cp-dt">📅 ' + fmt(t.inicio) + '</span>' : '') + (t.jogadores ? '<span class="cp-mi">' + t.jogadores + ' JOGADORES</span>' : '') + '</div>';
  }
  function tItem(t, admin) {
    var ig = igOf(t.local_nome);
    var loc = (t.local_tipo === 'evento' ? '🎪 Evento: ' : '📍 ') + (ig ? '<a class="cp-loc" href="https://www.instagram.com/' + ig + '/" target="_blank" rel="noopener">' + esc(t.local_nome) + '</a>' : esc(t.local_nome));
    var ok = t.status === 'aprovado';
    var st = ok ? '' : t.status === 'recusado' ? '<span class="cp-tag bad">Recusado</span>' : '<span class="cp-tag wait">⏳ Aguardando aprovação</span>';
    var foto = t.foto || (window.fotoJogador ? fotoJogador(t.campeao_nome) : '');
    var champ = '<div class="cp-champ">' + '<span class="cp-ring">' + (foto ? '<img class="cp-big" src="' + foto + '" alt="' + esc(t.campeao_nome) + '" width="150" height="150" loading="lazy">' : '<span class="cp-big ph">🏆</span>') + '<i class="cp-dm n"></i><i class="cp-dm e"></i><i class="cp-dm s"></i><i class="cp-dm w"></i></span>' + '<p class="cp-cl">🏆 CAMPEÃO</p><b>' + esc(t.campeao_nome) + '</b></div>';
    var bans = (t.banidas || []).length ? '<div class="cp-banbox"><span class="cp-banlab">🚫 BANIDAS</span>' + bansHtml(t.banidas) + '</div>' : '';
    return '<article class="cp-t' + (ok ? ' cp-win' : '') + '">' + (ok ? '<i class="cp-dm fr n"></i><i class="cp-dm fr e"></i><i class="cp-dm fr s"></i><i class="cp-dm fr w"></i>' + champ : '') + '<div class="cp-tmain"><div class="cp-th"><b class="cp-tn">' + esc(t.nome) + '</b>' + (ok && t.organizador ? orgSmall(t) : '') + st + '</div>' + (ok ? metaOk(t, ig) : '<p class="cp-ts">' + loc + ' · 👤 ' + avatarJogador(t.organizador) + esc(t.organizador) + (t.inicio ? ' · ' + fmt(t.inicio) : '') + (t.jogadores ? ' · ' + t.jogadores + ' jogadores' : '') + '</p>') +
      (ok ? '' : '<p class="cp-ts">🏆 Campeão: ' + avatarJogador(t.campeao_nome) + '<b>' + esc(t.campeao_nome) + '</b>' + (t.deck ? ' · deck <a href="decks.html#deck=' + esc(t.deck.id) + '">' + esc(t.deck.nome) + '</a>' : '') + '</p>') +
      (ok ? usedBubbles(t) + (t.deck ? '<p class="cp-deckbtn"><a class="btn btn-red btn-sm" href="decks.html#deck=' + esc(t.deck.id) + '">Ver deck campeão</a></p>' : '') + '' : '') +
      (t.status === 'recusado' && t.motivo ? '<p class="cp-ts">Motivo: ' + esc(t.motivo) + '</p>' : '') +
      (admin && t.status === 'pendente' ? '<p class="cp-act"><button class="btn btn-red btn-sm" data-cp="ap" data-id="' + esc(t.id) + '">Aprovar</button> <button class="btn btn-ghost btn-sm" data-cp="rec" data-id="' + esc(t.id) + '">Recusar</button></p>' : '') + '</div>' + (ok ? bans : '') + '</article>';
  }
  function view() {
    var st = stats(), adm = isAdmin(), pend = S.others.filter(function (t) { return t.status === 'pendente'; });
    var tabs = [['geral', 'Visão geral'], ['torneios', 'Torneios'], ['ranking', 'Ranking'], ['cartas', 'Cartas']]; if (adm) tabs.push(['aprov', 'Aprovações' + (pend.length ? ' (' + pend.length + ')' : '')]);
    var h = '<nav class="cp-tabs" aria-label="Competitivo">' + tabs.map(function (t) { return '<button class="' + (S.tab === t[0] ? 'on' : '') + '" data-cp="tab" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</nav>';
    if (S.err) h += '<p class="cp-empty">' + esc(S.err) + '</p>';
    if (S.tab === 'geral') {
      var last = S.ok[0];
      if (S.sched.length) h += box('Próximos torneios', 'Agendados pela equipe Joano', S.sched.map(function (t) { return '<article class="cp-t"><div class="cp-tin"><h4>' + esc(t.nome) + '</h4><p class="cp-ts">📍 ' + esc(t.local_nome) + (t.inicio ? ' · 📅 ' + fmt(t.inicio) : '') + ' · 👤 ' + esc(t.organizador) + (t.formato ? ' · ' + esc(t.formato) : '') + '</p>' + (t.descricao ? '<p class="cp-ts">' + esc(t.descricao) + '</p>' : '') + '</div></article>'; }).join(''));
      h += box('Último torneio oficial', '', last ? tItem(last, false) : '<p class="cp-empty">Nenhum torneio oficial aprovado ainda. Seja o primeiro: crie um torneio e envie o resultado para aprovação.</p>') + '<div class="cp-two">' + pPlayers(st, 5) + pDecks(st, 5) + '</div>' + pCards(st, 5);
    } else if (S.tab === 'torneios') {
      var mine = S.others.filter(function (t) { return !adm; });
      h += box('Torneios oficiais aprovados', '', S.ok.length ? S.ok.map(function (t) { return tItem(t, false); }).join('') : '<p class="cp-empty">Nenhum ainda.</p>');
      if (mine.length) h += box('Meus envios', 'Aguardando ou recusados', mine.map(function (t) { return tItem(t, false); }).join(''));
    } else if (S.tab === 'ranking') h += '<div class="cp-two">' + pPlayers(st, 50) + pDecks(st, 50) + '</div>';
    else if (S.tab === 'cartas') h += pCards(st, 15);
    else if (S.tab === 'aprov' && adm) h += box('Aprovações pendentes', 'Só administradores veem esta aba. Confira e aprove para entrar no ranking.', S.others.length ? S.others.map(function (t) { return tItem(t, true); }).join('') : '<p class="cp-empty">Nada pendente.</p>');
    root.innerHTML = h;
    fit();
  }
  /* Banner do campeão desenhado numa prancheta fixa de 2000×541 e escalado para a largura da tela (desktop) */
  function fit() {
    var on = window.innerWidth > 900;
    Array.prototype.forEach.call(document.querySelectorAll('.cp-win'), function (a) {
      var w = a.parentNode;
      if (!w.classList.contains('cp-abw')) { w = document.createElement('div'); w.className = 'cp-abw'; a.parentNode.insertBefore(w, a); w.appendChild(a); }
      if (on) { var k = w.clientWidth / 2000; a.style.transform = 'scale(' + k + ')'; w.style.height = Math.round(541 * k) + 'px'; }
      else { a.style.transform = ''; w.style.height = ''; }
    });
  }
  window.addEventListener('resize', fit);
  function load() {
    var C = window.JoanoComp; if (!C || !C.enabled()) { S.err = 'Rankings indisponíveis neste ambiente.'; view(); return; }
    C.listApproved().then(function (l) { S.ok = withMulti(l || []); S.err = ''; }).catch(function (e) { S.err = e.message || String(e); })
      .then(function () { return C.listScheduled ? C.listScheduled().then(function (l) { S.sched = l || []; }).catch(function () {}) : null; })
      .then(function () { return C.listOthers().then(function (l) { S.others = l || []; }).catch(function () {}); }).then(view);
  }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cp]'); if (!b) return; var a = b.dataset.cp;
    if (a === 'tab') { S.tab = b.dataset.t; view(); return; }
    if (a === 'deck') {
      var w = b.closest('.cp-multi'), n = +b.dataset.i;
      Array.prototype.forEach.call(w.querySelectorAll('[data-cp="deck"]'), function (x, i) { x.classList.toggle('on', i === n); x.setAttribute('aria-selected', i === n); });
      Array.prototype.forEach.call(w.querySelectorAll('.cp-dpanel'), function (x, i) { x.hidden = i !== n; });
      return;
    }
    if (a === 'ap' || a === 'rec') {
      var motivo = ''; if (a === 'rec') { motivo = prompt('Motivo da recusa (opcional):') || ''; }
      b.disabled = true;
      JoanoComp.setStatus(b.dataset.id, a === 'ap' ? 'aprovado' : 'recusado', motivo).then(load).catch(function (er) { b.disabled = false; alert(er.message || er); });
    }
  });
  /* ---------- rota: #criar abre o assistente de torneio ---------- */
  function route() {
    var h = (location.hash || '').replace('#', ''), criar = h === 'criar' || h.indexOf('torneio') === 0;
    document.body.classList.toggle('cp-criar-mode', criar);
    if (tview) { tview.hidden = !criar; if (criar && window.JoanoTorneio) window.JoanoTorneio.show(tview); }
    root.hidden = criar;
    if (!criar) load();
  }
  window.addEventListener('hashchange', route);
  document.addEventListener('DOMContentLoaded', route);
  if (document.readyState !== 'loading') route();
})();
