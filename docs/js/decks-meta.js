/* Painel do Meta (decks-meta.html) — noindex; visível somente para e-mails em ADMIN_EMAILS (config.js).
   A proteção real de escrita fica no backend/RLS; aqui é só leitura agregada via decks-store.js. */
(function () {
  'use strict';
  var root = document.getElementById('dkmeta-root');
  if (!root) return;
  var Store = window.JoanoDecks, Auth = window.JoanoAuth;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function normEmail(e) { return String(e == null ? '' : e).trim().toLowerCase(); }
  function adminEmails() {
    var raw = window.ADMIN_EMAILS || [];
    var arr = Array.isArray(raw) ? raw : String(raw).split(',');
    return arr.map(normEmail).filter(Boolean);
  }
  function isAdmin(u) { return !!(u && adminEmails().indexOf(normEmail(u.email)) >= 0); }
  function fmtNota(n) { return n == null ? '—' : (+n).toFixed(1).replace('.', ',') + ' ★'; }
  function fmtDate(iso) { var d = new Date(iso); return isNaN(d) ? '' : ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2); }
  function stars(n) {
    var k = n == null ? 0 : Math.round(n), s = '';
    for (var i = 1; i <= 5; i++) s += i <= k ? '★' : '☆';
    return '<span class="stars read" aria-hidden="true">' + s + '</span>';
  }

  function denied(msg, logged) {
    root.innerHTML = '<div class="dkmeta-denied dkd-box">' +
      '<h2>PAINEL DO META</h2>' +
      '<p class="lead">' + esc(msg) + '</p>' +
      '<p class="fine">Este painel é restrito aos e-mails configurados em <code>ADMIN_EMAILS</code> (config.js).' +
      (logged ? ' A conta atual não tem permissão.' : '') + '</p>' +
      '<div class="row"><a class="btn btn-red" href="' + (logged ? 'decks.html' : 'entrar.html?next=decks-meta.html') + '">' + (logged ? 'Voltar para Decks' : 'Entrar com conta admin') + '</a>' +
      '<a class="btn btn-ghost" href="decks.html">Ver Decks</a></div></div>';
  }

  function render(stats) {
    var u = Auth.currentUser();
    var label = Store.isSupabase ? 'Supabase (REST)' : 'localStorage (dados deste navegador, com exemplos)';
    var maxUso = Math.max.apply(null, (stats.maisUsados || []).map(function (d) { return d.usos; }).concat([1]));
    var maisUsados = (stats.maisUsados || []).map(function (d, i) {
      return '<li class="dkmeta-rank-item"><span class="dkmeta-pos">' + (i + 1) + '</span><span><span class="dkmeta-name">' + esc(d.nome) + '</span><span class="dkmeta-sub">' + esc(d.estrategia || '—') + ' · ' + esc(d.formatoLabel) + ' · ' + fmtDate(d.criadoEm) + '</span></span><span class="dkmeta-val">' + d.usos + ' usos</span></li>';
    }).join('') || '<li class="meta">Sem decks.</li>';
    var maisBem = (stats.maisBemAvaliados || []).map(function (d, i) {
      return '<li class="dkmeta-rank-item"><span class="dkmeta-pos">' + (i + 1) + '</span><span><span class="dkmeta-name">' + esc(d.nome) + '</span><span class="dkmeta-sub">' + (d.totalAvaliacoes ? d.totalAvaliacoes + (d.totalAvaliacoes === 1 ? ' avaliação' : ' avaliações') + ' · autor ' + fmtNota(d.notaAutor) : 'Nota do autor ' + fmtNota(d.notaAutor) + ' · sem avaliações ainda') + '</span></span><span class="dkmeta-val">' + (d.notaMedia != null ? fmtNota(d.notaMedia) : '—') + '</span></li>';
    }).join('') || '<li class="meta">Sem decks.</li>';
    var cartas = (stats.cartasMaisJogadas || []).map(function (c) {
      return '<div class="dkmeta-bar-row"><div class="dkmeta-bar-top"><b>' + esc(c.nome) + '</b><span>' + c.percentual + '% dos decks</span></div><div class="dkmeta-bar-track"><i style="width:' + Math.max(2, c.percentual) + '%"></i></div><small class="meta">' + c.decks + (c.decks === 1 ? ' deck' : ' decks') + ' · ' + c.copias + (c.copias === 1 ? ' cópia' : ' cópias') + '</small></div>';
    }).join('') || '<p class="meta">Sem cartas registradas.</p>';
    var ests = (stats.porEstrategia || []).map(function (e) {
      var pct = e.media != null ? Math.round((e.media / 5) * 100) : 0;
      return '<div class="dkmeta-arch-row"><b>' + esc(e.estrategia) + '</b><span class="dkmeta-bar-track"><i style="width:' + Math.max(2, pct) + '%"></i></span><span class="dkmeta-val">' + (e.media != null ? fmtNota(e.media) : '—') + '</span></div>';
    }).join('') || '<p class="meta">Sem estratégias registradas.</p>';
    var semanas = stats.semanas || [];
    var maxDecks = Math.max.apply(null, semanas.map(function (w) { return w.decks; }).concat([1]));
    var maxAval = Math.max.apply(null, semanas.map(function (w) { return w.avaliacoes; }).concat([1]));
    var weekBars = semanas.length ? '<div class="dkmeta-weeks" aria-hidden="true">' + semanas.map(function (w) {
      return '<div class="dkmeta-week-col"><div class="dkmeta-wb"><i style="height:' + Math.round((w.decks / maxDecks) * 100) + '%"></i><i class="lg2" style="height:' + Math.round((w.avaliacoes / maxAval) * 100) + '%"></i></div><span>' + esc(w.rotulo) + '</span></div>';
    }).join('') + '</div>' +
      '<div class="dkmeta-legend"><span><i></i>decks publicados</span><span><i class="lg2"></i>avaliações recebidas</span></div>' +
      '<table class="dkmeta-table" aria-label="Tendência por semana"><thead><tr><th>Semana</th><th>Decks</th><th>Avaliações</th></tr></thead><tbody>' +
      semanas.map(function (w) { return '<tr><td>' + esc(w.rotulo) + '</td><td>' + w.decks + '</td><td>' + w.avaliacoes + '</td></tr>'; }).join('') +
      '</tbody></table>' : '<p class="meta">Ainda não há dados por semana.</p>';

    root.innerHTML = '<div class="dkmeta-head">' +
      '<div><p class="ca-eyebrow">Uso interno</p><h2 class="page-h">Painel do Meta</h2><p class="lead">Rankings, cartas mais jogadas, nota por estratégia e tendência semanal dos decks públicos.</p></div>' +
      '<div class="dkmeta-head-side"><span class="dkmeta-badge">Admin · ' + esc(u.email) + '</span><span class="dkmeta-badge">' + esc(label) + '</span><button type="button" class="btn btn-ghost btn-sm" id="dkmeta-refresh">Atualizar</button><a class="btn btn-ghost btn-sm" href="decks.html">← Decks</a></div></div>' +
      (Store.isSupabase ? '' : '<p class="fine dkmeta-note">Modo local: os números refletem apenas este navegador e incluem ' + (stats.exemplos || 0) + ' decks de exemplo.</p>') +
      '<div class="dkmeta-kpis">' +
        '<div class="dkmeta-kpi"><b>' + stats.totalDecks + '</b><span>decks públicos</span></div>' +
        '<div class="dkmeta-kpi"><b>' + stats.totalAvaliacoes + '</b><span>avaliações da comunidade</span></div>' +
        '<div class="dkmeta-kpi"><b>' + (stats.mediaGeral != null ? fmtNota(stats.mediaGeral) : '—') + '</b><span>média geral</span></div>' +
        '<div class="dkmeta-kpi"><b>' + (stats.exemplos || 0) + '</b><span>decks de exemplo</span></div>' +
      '</div>' +
      '<div class="dkmeta-grid">' +
        '<section class="dkmeta-card"><h3 class="dkd-lab">Decks mais bem avaliados</h3><ol class="dkmeta-rank">' + maisBem + '</ol><p class="fine dkmeta-note">Média da comunidade (exclui a nota do autor).</p></section>' +
        '<section class="dkmeta-card"><h3 class="dkd-lab">Decks mais usados</h3><ol class="dkmeta-rank">' + maisUsados + '</ol><p class="fine dkmeta-note">Contagem de aberturas do deck por sessão (e usos de exemplo).</p></section>' +
      '</div>' +
      '<div class="dkmeta-grid">' +
        '<section class="dkmeta-card"><h3 class="dkd-lab">Cartas mais jogadas</h3><div class="dkmeta-bars">' + cartas + '</div></section>' +
        '<section class="dkmeta-card"><h3 class="dkd-lab">Nota média por estratégia</h3><div class="dkmeta-bars">' + ests + '</div></section>' +
      '</div>' +
      '<section class="dkmeta-card"><h3 class="dkd-lab">Tendência por semana</h3>' + weekBars + '</section>';
    var ref = document.getElementById('dkmeta-refresh');
    if (ref) ref.addEventListener('click', load);
  }

  function load() {
    var u = Auth.currentUser();
    if (!u) { denied('Entre com uma conta de administrador para ver o painel do Meta.', false); return; }
    if (!isAdmin(u)) { denied('Acesso restrito à equipe Joano.', true); return; }
    root.innerHTML = '<p class="lead">Carregando painel do meta…</p>';
    Store.metaStats().then(function (stats) { render(stats); }).catch(function (err) {
      root.innerHTML = '<div class="dkmeta-denied dkd-box"><h2>PAINEL DO META</h2><p class="lead">Não foi possível carregar as estatísticas: ' + esc(err && err.message || err) + '</p><a class="btn btn-ghost" href="decks.html">← Decks</a></div>';
    });
  }
  load();
})();
