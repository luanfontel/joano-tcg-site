/* Página Competitivo: rankings, uso de cartas e aprovação de torneios oficiais. */
(function () {
  'use strict';
  var root = document.getElementById('cp-root'), tview = document.getElementById('cp-torneio-view');
  if (!root) return;
  var S = { tab: 'geral', ok: [], others: [], err: '' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  function norm(e) { return String(e || '').trim().toLowerCase(); }
  function user() { try { return window.JoanoAuth && JoanoAuth.currentUser ? JoanoAuth.currentUser() : null; } catch (e) { return null; } }
  function isAdmin() { var u = user(); if (!u) return false; var raw = window.ADMIN_EMAILS || []; var l = Array.isArray(raw) ? raw : String(raw).split(','); return l.some(function (e) { return norm(e) === norm(u.email); }); }
  function fmt(d) { if (!d) return ''; var x = new Date(String(d).slice(0, 10) + 'T12:00:00'); return isNaN(x) ? '' : x.toLocaleDateString('pt-BR'); }
  var byNome = {}, byArq = {};
  (window.CARDS || []).forEach(function (c) { if (c.nome && !byNome[c.nome]) byNome[c.nome] = c; if (c.arquivo) byArq[c.arquivo] = c; });
  function thumb(c) { return c ? '<img src="assets/cards/' + esc(c.arquivo) + '-256.webp" alt="" loading="lazy" width="28" height="50">' : '<i></i>'; }

  /* ---------- estatísticas (só torneios aprovados) ---------- */
  function stats() {
    var pl = {}, dk = {}, used = {}, ban = {}, withDeck = 0;
    S.ok.forEach(function (t) {
      var k = norm(t.campeao_nome); if (k) { pl[k] = pl[k] || { nome: t.campeao_nome, n: 0 }; pl[k].n++; }
      if (t.deck_id && t.deck) { dk[t.deck_id] = dk[t.deck_id] || { nome: t.deck.nome, id: t.deck_id, n: 0 }; dk[t.deck_id].n++; }
      if (t.deck && t.deck.deck_cards && t.deck.deck_cards.length) { withDeck++; t.deck.deck_cards.forEach(function (x) { used[x.arquivo] = (used[x.arquivo] || 0) + 1; }); }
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

  function pPlayers(st, n) { return box('🏆 Ranking de jogadores', 'Quem mais venceu torneios oficiais', table(st.players.slice(0, n).map(function (p) { return [avatarJogador(p.nome) + esc(p.nome), p.n]; }), 'Jogador')); }
  function pDecks(st, n) { return box('🃏 Ranking de decks', 'Decks que mais venceram', table(st.decks.slice(0, n).map(function (d) { return ['<a href="decks.html#deck=' + esc(d.id) + '">' + esc(d.nome) + '</a>', d.n]; }), 'Deck')); }
  function pCards(st, n) {
    var tot = st.withDeck || 1;
    return box('📊 Uso de cartas', 'Baseado em torneios aprovados', '<div class="cp-two"><div><h4>Mais usadas nos decks campeões</h4>' + bars(st.used, n, false, function (x) { return Math.round(x.n / tot * 100) + '%'; }) + '</div><div><h4>Mais banidas</h4>' + bars(st.ban, n, true, function (x) { return x.n + 'x'; }) + '</div></div>');
  }
  function tItem(t, admin) {
    var loc = (t.local_tipo === 'evento' ? '🎪 Evento: ' : '📍 ') + esc(t.local_nome);
    var st = t.status === 'aprovado' ? '<span class="cp-tag ok">Aprovado</span>' : t.status === 'recusado' ? '<span class="cp-tag bad">Recusado</span>' : '<span class="cp-tag wait">⏳ Aguardando aprovação</span>';
    return '<article class="cp-t"><div class="cp-th"><b>' + esc(t.nome) + '</b>' + st + '</div><p class="cp-ts">' + loc + ' · 👤 ' + avatarJogador(t.organizador) + esc(t.organizador) + (t.inicio ? ' · ' + fmt(t.inicio) : '') + (t.jogadores ? ' · ' + t.jogadores + ' jogadores' : '') + '</p>' +
      '<p class="cp-ts">🏆 Campeão: ' + avatarJogador(t.campeao_nome) + '<b>' + esc(t.campeao_nome) + '</b>' + (t.deck ? ' · deck <a href="decks.html#deck=' + esc(t.deck.id) + '">' + esc(t.deck.nome) + '</a>' : '') + '</p>' +
      ((t.banidas || []).length ? '<p class="cp-ts cp-bans">🚫 Banidas: ' + t.banidas.map(function (b) { return '<span>' + esc(b) + '</span>'; }).join('') + '</p>' : '') +
      (t.status === 'recusado' && t.motivo ? '<p class="cp-ts">Motivo: ' + esc(t.motivo) + '</p>' : '') +
      (admin && t.status === 'pendente' ? '<p class="cp-act"><button class="btn btn-red btn-sm" data-cp="ap" data-id="' + esc(t.id) + '">Aprovar</button> <button class="btn btn-ghost btn-sm" data-cp="rec" data-id="' + esc(t.id) + '">Recusar</button></p>' : '') + '</article>';
  }
  function view() {
    var st = stats(), adm = isAdmin(), pend = S.others.filter(function (t) { return t.status === 'pendente'; });
    var tabs = [['geral', 'Visão geral'], ['torneios', 'Torneios'], ['ranking', 'Ranking'], ['cartas', 'Cartas']]; if (adm) tabs.push(['aprov', 'Aprovações' + (pend.length ? ' (' + pend.length + ')' : '')]);
    var h = '<nav class="cp-tabs" aria-label="Competitivo">' + tabs.map(function (t) { return '<button class="' + (S.tab === t[0] ? 'on' : '') + '" data-cp="tab" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</nav>';
    if (S.err) h += '<p class="cp-empty">' + esc(S.err) + '</p>';
    if (S.tab === 'geral') {
      var last = S.ok[0];
      h += box('Último torneio oficial', '', last ? tItem(last, false) : '<p class="cp-empty">Nenhum torneio oficial aprovado ainda. Seja o primeiro: crie um torneio e envie o resultado para aprovação.</p>') + '<div class="cp-two">' + pPlayers(st, 5) + pDecks(st, 5) + '</div>' + pCards(st, 5);
    } else if (S.tab === 'torneios') {
      var mine = S.others.filter(function (t) { return !adm; });
      h += box('Torneios oficiais aprovados', '', S.ok.length ? S.ok.map(function (t) { return tItem(t, false); }).join('') : '<p class="cp-empty">Nenhum ainda.</p>');
      if (mine.length) h += box('Meus envios', 'Aguardando ou recusados', mine.map(function (t) { return tItem(t, false); }).join(''));
    } else if (S.tab === 'ranking') h += '<div class="cp-two">' + pPlayers(st, 50) + pDecks(st, 50) + '</div>';
    else if (S.tab === 'cartas') h += pCards(st, 15);
    else if (S.tab === 'aprov' && adm) h += box('Aprovações pendentes', 'Só administradores veem esta aba. Confira e aprove para entrar no ranking.', S.others.length ? S.others.map(function (t) { return tItem(t, true); }).join('') : '<p class="cp-empty">Nada pendente.</p>');
    root.innerHTML = h;
  }
  function load() {
    var C = window.JoanoComp; if (!C || !C.enabled()) { S.err = 'Rankings indisponíveis neste ambiente.'; view(); return; }
    C.listApproved().then(function (l) { S.ok = l || []; S.err = ''; }).catch(function (e) { S.err = e.message || String(e); })
      .then(function () { return C.listOthers().then(function (l) { S.others = l || []; }).catch(function () {}); }).then(view);
  }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cp]'); if (!b) return; var a = b.dataset.cp;
    if (a === 'tab') { S.tab = b.dataset.t; view(); return; }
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
