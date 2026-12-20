/* Decks da Comunidade — lista, gate de login, registro, detalhe e avaliação.
   Dados: js/decks-store.js (localStorage ou Supabase REST). Auth: js/auth.js.
   Todo texto vindo de usuário é escapado com esc() antes de entrar no innerHTML. */
(function () {
  'use strict';
  var Store = window.JoanoDecks, Auth = window.JoanoAuth;
  var grid = document.getElementById('dk-grid');
  if (!Store || !Auth || !grid) return;

  var CARDS = window.CARDS || [];
  var byFile = {};
  CARDS.forEach(function (c) { byFile[c.arquivo] = c; });
  var listView = document.getElementById('dk-list-view');
  var detailView = document.getElementById('dk-detail-view');
  var authModal = document.getElementById('dk-auth-modal');
  var formModal = document.getElementById('dk-form-modal');
  var robotsMeta = document.querySelector('meta[name="robots"]');
  var robotsOrig = robotsMeta ? robotsMeta.getAttribute('content') : '';

  var pendingAfterLogin = null;
  var onlyMine = false;
  var listSeq = 0, detailSeq = 0;
  var gateMode = 'login', gateGoogleReady = false, gateGoogleLoading = false;
  var toastEl = null;

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }
  function normEmail(e) { return String(e == null ? '' : e).trim().toLowerCase(); }
  function fmtNota(n) { return n == null ? '—' : (+n).toFixed(1).replace('.', ',') + ' ★'; }
  function fmtDate(iso) {
    var d = new Date(iso); if (isNaN(d)) return '';
    return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear();
  }
  function starsHtml(nota) {
    var n = nota == null ? 0 : Math.max(0, Math.min(5, Math.round(nota)));
    var out = '';
    for (var i = 1; i <= 5; i++) out += i <= n ? '★' : '☆';
    return '<span class="stars read" aria-hidden="true">' + out + '</span>';
  }
  function user() { return Auth.currentUser(); }
  function isAdmin(u) {
    if (!u) return false;
    var raw = window.ADMIN_EMAILS || [];
    var list = Array.isArray(raw) ? raw : String(raw).split(',');
    var em = normEmail(u.email);
    return list.some(function (e) { return normEmail(e) === em; });
  }
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('on');
    clearTimeout(toast.t); toast.t = setTimeout(function () { toastEl.classList.remove('on'); }, 2400);
  }
  function parseHash() {
    var h = (location.hash || '').replace(/^#/, '');
    try { h = decodeURIComponent(h); } catch (e) { /* mantém */ }
    if (h.indexOf('deck=') === 0) return { view: 'deck', id: h.slice(5) };
    if (h === 'registrar') return { view: 'registrar' };
    if (h === 'torneio' || h.indexOf('torneio') === 0) return { view: 'torneio' };
    return { view: 'list' };
  }
  function setRobotsForRoute(view) {
    if (!robotsMeta) return;
    robotsMeta.setAttribute('content', view === 'list' ? robotsOrig : 'noindex, follow');
  }

  /* ---------- cabeçalho / linha do usuário ---------- */
  function updateHeaderUser() {
    var u = user(), l = $('#tool-conta .t-label');
    if (l) l.textContent = u ? String(u.nome || '').split(' ')[0] || 'Conta' : 'Entrar';
    try {
      var c = JSON.parse(localStorage.getItem('joano_cart') || '[]'), n = 0;
      for (var i = 0; i < c.length; i++) if (c[i] && c[i].q) n += +c[i].q || 0;
      $$('.cart-count').forEach(function (b) { b.textContent = n; b.hidden = !n; });
    } catch (e) { /* ignore */ }
  }
  function renderUserLine(myCount) {
    renderCheck();
    var el = $('#dk-user-line'); if (!el) return;
    var u = user();
    if (!u) {
      el.innerHTML = '<span class="meta">Você pode navegar e ver todos os decks. Entre para registrar um deck ou avaliar.</span>';
      return;
    }
    var nome = esc(String(u.nome || '').split(' ')[0] || u.email || '');
    el.innerHTML = '<span class="dk-logged">Logado como <b>' + nome + '</b> <span class="meta">(' + esc(u.email) + ')</span></span>' +
      '<span class="dk-logged-actions">' +
      '<button type="button" class="link" id="dk-my-toggle" aria-pressed="' + (onlyMine ? 'true' : 'false') + '">' + (onlyMine ? 'Ver todos os decks' : 'Meus decks (' + (+myCount || 0) + ')') + '</button>' +
      (isAdmin(u) ? ' <a class="link" href="decks-meta.html">Painel do Meta</a>' : '') +
      ' <button type="button" class="link" id="dk-logout">Sair</button></span>';
  }

  function renderStats(all) {
    var el = $('#dk-stats'); if (!el || !all || !all.length) return;
    var av = 0, au = {};
    all.forEach(function (d) { av += +d.totalAvaliacoes || 0; if (d.autor && d.autor.nome) au[d.autor.nome] = 1; });
    el.innerHTML = '<div class="dk-stat"><b>' + all.length + '</b><small>DECKS</small></div><div class="dk-stat"><b>' + av + '</b><small>AVALIAÇÕES</small></div><div class="dk-stat"><b>' + Object.keys(au).length + '</b><small>JOGADORES</small></div>';
  }
  function renderCheck() {
    var el = $('#dk-check'); if (!el) return;
    var u = user();
    if (!u || !Auth.accountStatus) { el.innerHTML = '<p class="dk-check-t">Para registrar um deck você precisa de</p><ul><li class="dk-check-li"><span class="dk-check-no"></span>Conta no site <a class="dk-check-go" href="entrar.html">Entrar →</a></li><li class="dk-check-li"><span class="dk-check-no"></span>E-mail confirmado</li><li class="dk-check-li"><span class="dk-check-no"></span>Nome e foto no perfil</li></ul>'; return; }
    var st = Auth.accountStatus(u);
    var rows = [['Conta criada', true, ''], ['E-mail confirmado', !!st.emailVerificado, ''], ['Foto de perfil', !!st.fotoOk, 'Adicionar →'], ['Nome no perfil', !!st.nomeOk, 'Completar →']];
    el.innerHTML = '<p class="dk-check-t">Para registrar um deck você precisa de</p><ul>' + rows.map(function (r) {
      return '<li class="dk-check-li"><span class="' + (r[1] ? 'dk-check-ok' : 'dk-check-no') + '">' + (r[1] ? '✓' : '') + '</span>' + r[0] + (!r[1] && r[2] ? ' <a class="dk-check-go" href="conta.html">' + r[2] + '</a>' : '') + '</li>';
    }).join('') + '</ul>';
  }
  document.addEventListener('click', function (e) { if (e.target.closest('[data-dk-first]')) { var b = $('#dk-register-btn'); if (b) b.click(); } });
  function refreshMyCount() {
    return Store.myDecks().then(function (mine) {
      renderUserLine(mine.length);
      return mine;
    }).catch(function () { renderUserLine(0); return []; });
  }

  /* ---------- lista pública ---------- */
  var q = $('#dk-q'), sortSel = $('#dk-sort'), fEst = $('#dk-f-est'), fFmt = $('#dk-f-fmt'), countEl = $('#dk-count'), tabs = $('#dk-tabs'), storeNote = $('#dk-store-note');
  var strategiesFilled = false;
  function fillStrategies(decks) {
    if (strategiesFilled || !fEst) return;
    var vals = [];
    decks.forEach(function (d) { if (d.estrategia && vals.indexOf(d.estrategia) < 0) vals.push(d.estrategia); });
    vals.sort();
    vals.forEach(function (v) { var o = document.createElement('option'); o.value = v; o.textContent = v; fEst.appendChild(o); });
    if (tabs) {
      tabs.innerHTML = ['Todos'].concat(vals).map(function (v, i) {
        return '<button type="button" class="pill-tab' + (i === 0 ? ' on' : '') + '" data-dk-est="' + esc(i === 0 ? '' : v) + '">' + esc(v) + '</button>';
      }).join('');
    }
    strategiesFilled = true;
  }
  /* ---------- selo de campeão ---------- */
  var champSeen = {}, latestChamp = '';
  function champDate(d) { return (d.campeao && d.campeao.data) || String(d.criadoEm || '').slice(0, 10); }
  function noteChamps(list) {
    list.forEach(function (d) { if (d.campeao) champSeen[d.id] = champDate(d) + '|' + (d.criadoEm || ''); });
    var best = '', bk = '';
    Object.keys(champSeen).forEach(function (k) { if (champSeen[k] > bk) { bk = champSeen[k]; best = k; } });
    latestChamp = best;
  }
  function champLine(d) { var c = d.campeao; return c ? '<span class="dk-champ">🏆 ' + (d.id === latestChamp ? 'Último campeão' : 'Campeão') + ' · ' + esc(c.torneio) + ' · ' + esc(c.local) + '</span>' : ''; }
  function cardHtml(d) {
    var capa = esc(d.capa || (d.cartas[0] && d.cartas[0].arquivo) || '');
    var nota = d.notaMedia != null
      ? starsHtml(d.notaMedia) + ' <b>' + fmtNota(d.notaMedia) + '</b> · ' + d.totalAvaliacoes + (d.totalAvaliacoes === 1 ? ' avaliação' : ' avaliações')
      : '<span class="meta">Sem avaliações da comunidade ainda</span>';
    return '<li><a class="dk-card" href="#deck=' + encodeURIComponent(d.id) + '" data-deck-id="' + esc(d.id) + '" aria-label="Abrir deck ' + esc(d.nome) + '">' +
      '<img class="dk-bg" src="assets/cards/' + capa + '.jpg" alt="" loading="lazy" decoding="async">' +
      '<span class="dk-badge' + (d.exemplo ? ' dk-example' : '') + (d.campeao ? ' dk-champ-b' : '') + '">' + (d.exemplo ? 'Exemplo' : d.campeao ? '🏆 Campeão' : 'Comunidade') + '</span>' +
      '<span class="dk-info"><b class="dk-name">' + esc(d.nome) + '</b>' +
      '<span class="dk-sub">' + esc(d.estrategia) + '</span>' + champLine(d) +
      '<span class="dk-rating">' + nota + '</span>' +
      '<span class="dk-row"><span>' + d.formatoLabel + '</span><span>' + d.usos + ' usos</span><span>' + fmtDate(d.criadoEm) + '</span></span>' +
      '<span class="dk-row dk-pilot"><span>por</span><b>' + esc(d.autor.nome) + '</b></span></span></a></li>';
  }
  function renderList() {
    var seq = ++listSeq;
    var opts = { sort: sortSel ? sortSel.value : 'rating', search: q ? q.value.trim() : '', estrategia: fEst ? fEst.value : '', formato: fFmt ? fFmt.value : '', mine: onlyMine };
    if (storeNote) storeNote.textContent = Store.isSupabase ? '' : 'Dados locais deste navegador (localStorage) · os decks marcados como Exemplo são demonstração.';
    return Store.listDecks(opts).then(function (decks) {
      if (seq !== listSeq) return;
      noteChamps(decks);
      grid.innerHTML = decks.length ? decks.map(cardHtml).join('') : (!onlyMine && !opts.search && !opts.estrategia && !opts.formato ? '<li class="dk-empty dk-empty-big"><b>Seja o primeiro a registrar</b><span>Ainda não há decks publicados. Monte o seu em poucos minutos e apareça aqui.</span><button type="button" class="btn btn-red" data-dk-first>REGISTRAR MEU DECK →</button></li>' : '<li class="dk-empty">Nenhum deck encontrado com esses filtros.' + (onlyMine ? ' <button type="button" class="link" id="dk-my-empty-all">Ver todos os decks</button>' : '') + '</li>');
      if (countEl) countEl.textContent = (onlyMine ? 'Meus decks: ' : '') + decks.length + (decks.length === 1 ? ' deck' : ' decks') + ' · todos públicos';
      if (!strategiesFilled) {
        return Store.listDecks({ sort: 'recent' }).then(function (all) { if (seq === listSeq) { fillStrategies(all); renderStats(all); noteChamps(all); grid.innerHTML = decks.length ? decks.map(cardHtml).join('') : grid.innerHTML; } });
      }
    }).catch(function (err) {
      if (seq !== listSeq) return;
      grid.innerHTML = '<li class="dk-empty">Não foi possível carregar os decks: ' + esc(err && err.message || err) + '</li>';
    });
  }
  if (q) q.addEventListener('input', renderList);
  if (sortSel) sortSel.addEventListener('change', renderList);
  if (fFmt) fFmt.addEventListener('change', renderList);
  if (fEst) fEst.addEventListener('change', function () {
    if (tabs) $$('[data-dk-est]', tabs).forEach(function (b) { b.classList.toggle('on', b.dataset.dkEst === fEst.value); });
    renderList();
  });
  if (tabs) tabs.addEventListener('click', function (e) {
    var b = e.target.closest('[data-dk-est]'); if (!b) return;
    if (fEst) { fEst.value = b.dataset.dkEst; }
    $$('[data-dk-est]', tabs).forEach(function (x) { x.classList.toggle('on', x === b); });
    renderList();
  });
  document.addEventListener('click', function (e) {
    var my = e.target.closest('#dk-my-toggle'); if (my) {
      onlyMine = !onlyMine; refreshMyCount(); renderList(); return;
    }
    var logout = e.target.closest('#dk-logout'); if (logout) {
      Auth.logout(); onlyMine = false; closeModals(); updateHeaderUser(); refreshMyCount(); route();
      toast('Você saiu da conta.'); return;
    }
    var emptyAll = e.target.closest('#dk-my-empty-all'); if (emptyAll) { onlyMine = false; refreshMyCount(); renderList(); return; }
  });

  /* ---------- detalhe do deck (#deck=ID) ---------- */
  var detail = { id: null, data: null, selection: 0 };
  function selectorOptions(groups) { return groups; }
  /* Conexões do deck (versão D): resumo + cobertura + alertas + cartão por efeito */
  function isArena(a) { return /^arena-/.test(a); }
  function cardSrc(a) { return 'assets/cards/' + esc(a) + (isArena(a) ? '.jpg' : '-256.webp'); }
  function deckConexoesHtml(d) {
    var CX = window.JoanoConexoes; if (!CX) return '';
    var inDeck = d.cartas.map(function (c) { return { c: c, info: byFile[c.arquivo] }; }).filter(function (x) { return x.info; });
    var chars = inDeck.filter(function (x) { return x.info.tipo === 'Personagem'; });
    var seenEff = {};
    var effs = CX.effects.filter(function (e) { var k = String(e.c.nome).replace(/\s*\(.*$/, ''); if (seenEff[k] || !inDeck.some(function (x) { return x.info === e.c; })) return false; seenEff[k] = 1; return true; });
    if (!effs.length) return '<section class="dkd-box dkc"><h3 class="dkd-lab">Conexões do deck</h3><p class="dkd-side-note">Este deck não tem cartas de efeito que mudam status, então não há conexões para mostrar.</p></section>';
    var helped = {}, hurt = {}, nConex = 0;
    function face(x) { return '<img src="' + cardSrc(x.info.arquivo) + '" alt="" loading="lazy" width="40" height="71">'; }
    function chip(x, cls) { return '<span class="dkc-ch ' + cls + '"><i class="dkc-f">' + face(x) + '</i><b>' + esc(String(x.info.nome).replace(/\s*\(.*$/, '')) + '</b>' + (x.c.qtd > 1 ? ' <small>×' + x.c.qtd + '</small>' : '') + '</span>'; }
    var cards = effs.map(function (e) {
      var segs = e.segs.map(function (s) {
        var good = CX.net(s.mods) >= 0;
        var hit = s.self ? [] : chars.filter(function (x) { return s.all || s.groups.some(function (g) { return CX.matches(x.info, g); }); });
        if (!s.adv) hit.forEach(function (x) { nConex++; (good ? helped : hurt)[x.info.arquivo] = 1; });
        var body = s.self ? '<p class="dkc-note">Vale só para quem usa a carta.</p>'
          : s.adv ? '<p class="dkc-note">Atinge os personagens do adversário.</p>'
          : hit.length ? '<div class="dkc-chs">' + hit.map(function (x) { return chip(x, good ? 'good' : 'bad'); }).join('') + '</div>'
          : '<p class="dkc-note">Nenhum personagem do seu deck é alvo desta parte.</p>';
        return '<div class="dkc-seg ' + (good ? 'good' : 'bad') + '"><div class="dkc-h"><span class="dkc-tag">' + (good ? '▲ AJUDA' : '▼ PREJUDICA') + '</span> <b>' + esc(s.label) + '</b> <span class="dkc-mods">' + esc(CX.modTxt(s.mods)) + '</span></div>' + body + '</div>';
      }).join('');
      return '<div class="dkc-eff"><div class="dkc-eh"><img src="' + cardSrc(e.c.arquivo) + '" alt="" loading="lazy" width="36" height="64"><b>' + esc(String(e.c.nome).replace(/\s*\(.*$/, '')) + '</b></div>' + segs + '</div>';
    }).join('');
    var nChars = chars.length, nHelped = chars.filter(function (x) { return helped[x.info.arquivo]; }).length;
    var pct = nChars ? Math.round(100 * nHelped / nChars) : 0;
    var lonely = chars.filter(function (x) { return !helped[x.info.arquivo]; }).map(function (x) { return esc(String(x.info.nome).replace(/\s*\(.*$/, '')); });
    var onlyHurt = chars.filter(function (x) { return hurt[x.info.arquivo] && !helped[x.info.arquivo]; }).map(function (x) { return esc(String(x.info.nome).replace(/\s*\(.*$/, '')); });
    var alerts = [];
    if (onlyHurt.length) alerts.push(onlyHurt.join(', ') + ' só é prejudicado pelos efeitos do deck');
    if (lonely.length) alerts.push('Sem reforço: ' + lonely.join(', '));
    if (!alerts.length) alerts.push('Todos os personagens têm pelo menos um reforço');
    return '<section class="dkd-box dkc"><h3 class="dkd-lab">Conexões do deck <small>(quem cada efeito reforça ou enfraquece)</small></h3>' +
      '<div class="dkc-grid"><div class="dkc-side">' +
        '<div class="dkc-kpis"><div class="dkc-kpi"><b>' + nConex + '</b><small>conexões</small></div><div class="dkc-kpi"><b>' + nHelped + '</b><small>reforçadas</small></div><div class="dkc-kpi"><b>' + (nChars - nHelped) + '</b><small>sem reforço</small></div></div>' +
        '<div class="dkc-cov"><span>Cobertura do deck</span><div class="dkc-bar"><i style="width:' + pct + '%"></i></div><small>' + pct + '% dos personagens têm ao menos 1 reforço</small></div>' +
        '<ul class="dkc-alerts">' + alerts.map(function (a) { return '<li>' + a + '</li>'; }).join('') + '</ul>' +
      '</div><div class="dkc-effs">' + cards + '</div></div></section>';
  }
  /* Fundo do banner do deck conforme a composição dos personagens */
  function deckBannerBg(d) {
    var tot = 0, c = { animal: 0, mistico: 0, ladrao: 0, caravaneiro: 0, etheri: 0, humano: 0 };
    function nn(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); }
    d.cartas.forEach(function (x) {
      var i = byFile[x.arquivo]; if (!i || i.tipo !== 'Personagem') return; tot += x.qtd;
      var cats = String(i.categoria || '').split('/').map(nn);
      if (i.raca === 'Animal' || cats.indexOf('animal') >= 0) c.animal += x.qtd;
      if (cats.indexOf('mistico') >= 0) c.mistico += x.qtd;
      if (cats.indexOf('ladrao') >= 0) c.ladrao += x.qtd;
      if (cats.indexOf('caravaneiro') >= 0) c.caravaneiro += x.qtd;
      if (i.raca === 'Étheri') c.etheri += x.qtd;
      if (i.raca === 'Humano') c.humano += x.qtd;
    });
    if (!tot) return '';
    var s = {}; Object.keys(c).forEach(function (k) { s[k] = c[k] / tot; });
    if (s.humano >= 0.3 && s.etheri >= 0.3) return 'pixel';
    var ordem = [['animal', 'arena'], ['mistico', 'cemiterio'], ['ladrao', 'muro'], ['caravaneiro', 'caravana'], ['etheri', 'caverna'], ['humano', 'castelo']];
    var best = '', bv = 0.4;
    ordem.forEach(function (o) { if (s[o[0]] > bv + 1e-9) { bv = s[o[0]]; best = o[1]; } });
    return best;
  }
  /* Bolinhas do hero: rosto de cada personagem do deck, com a quantidade ao lado */
  /* Centro do rosto de cada personagem (% da arte da carta) */
  var FACE = {"aprendiz":[38,20],"andria-e-andrey":[55,17],"bhanda-bhenda-bhinda-bhonda-e-januario":[50,20],"ryzu-e-gora":[55,14],"floriano-e-cao-bola":[45,17],"joano-promo":[50,23],"toon-ryzu-copia":[70,17],"toon-cao-bola-teste":[50,24],"toon-joano-teste-copia":[60,18],"carta-esquilograma-da-copa-v2":[55,17],"carta-ryzu-v2":[45,17],"joano-carta-v2":[50,18],"andria-carta-v2":[50,19],"carta-andrey-v2":[50,18],"carta-emma-v2":[45,19],"carta-gregory-v2":[43,14],"gora-carta-v2":[52,13],"celena-carta-v2":[50,14],"esquilograma-carta-v2":[45,30],"cao-bola-marrom-carta-v2":[50,30],"joano-e-kynos":[48,11],"carta-apodrecido-full-v2":[62,22],"guarda-carta-v2":[43,18],"cacador-carta-v3":[40,14],"carta-preguica-v2":[52,17],"assassino-carta-v2":[45,21],"ryco-carta-v2":[50,17],"carta-astolfo-v2":[55,17],"arqueiro-carta-v3":[38,22],"carta-javaleo-v2":[42,25],"desarmador-carta-v2":[52,14],"ladrao-carta-v3":[45,16],"carta-rod-v2":[40,17],"formiga-lume-carta-v2":[50,20],"carta-varez-v2":[40,15],"andria-carta-full-v2":[50,22],"mirian-carta-v2":[45,17],"funga-funga-carta-v2":[38,32],"floriano-carta-v2":[45,18],"mauricio-carta-v2":[45,15],"sentinela-velho-carta-v2":[40,27],"fred-carta-v2":[55,17],"sentinela-novo-carta-v2":[50,17],"andy-carta-v2":[52,17],"dih-carta-v2":[45,18],"caranga-gigante-carta-v2":[45,20],"cao-bola-marrom-full-3-carta-v2":[45,20],"trio-full-chico":[40,15],"andrey-full-weeby":[71,14],"carta-palla-v2":[38,19],"carta-faella-v2":[42,18],"carta-zele-v2":[45,14],"carta-matilda-v2":[45,17],"carta-kuri-v2":[62,14],"carta-cici-v2":[50,17],"carta-lotu-v2":[42,18],"carta-brike-v2":[45,14],"carta-mineiro-v2":[45,15],"esquilograma-full-cassio":[42,28],"joano-full-pixel":[62,38],"ryzu-full-pixel":[52,35],"carta-rei-carlos-v2":[57,14],"carta-celena-full-v2":[50,35],"agricultor-de-teto":[36,21],"athos":[45,17],"alquimista":[50,19],"porthos":[48,15],"artesao":[50,17],"seu-ferreira":[42,17],"coletor":[47,17],"raposa-de-crifre":[27,37],"joseney":[38,17],"furao-da-meia-noite":[48,33],"aramis":[50,17],"besta-de-feno":[55,30],"toon-varez":[50,16],"ryco-full-art-hot-prata":[29,28],"dih-full-art-hot-dourado":[30,50]};
  function faceStyle(f) { var p = FACE[f] || [50, 20]; return '--fx:' + p[0] + ';--fy:' + p[1]; }
  function deckBubblesHtml(d) {
    var items = d.cartas.filter(function (c) { var i = byFile[c.arquivo]; return i && (i.tipo === 'Personagem' || i.tipo === 'Efeito'); });
    items.sort(function (a, b) { return (byFile[a.arquivo].tipo === 'Efeito') - (byFile[b.arquivo].tipo === 'Efeito'); });
    if (!items.length) return '';
    return '<ul class="dkb-wrap" aria-label="Cartas do deck">' + items.map(function (c) {
      var i = byFile[c.arquivo];
      return '<li class="dkb" style="' + (i.tipo === 'Efeito' ? '--fx:50;--fy:40' : faceStyle(c.arquivo)) + '" title="' + esc(i.nome) + (c.qtd > 1 ? ' ×' + c.qtd : '') + '"><span class="dkb-c"><i class="dkb-f"><img src="' + cardSrc(c.arquivo) + '" alt="' + esc(i.nome) + '" loading="lazy" width="256" height="456"></i>' +
        (c.qtd > 1 ? '<em class="dkb-n" aria-label="' + c.qtd + ' unidades">' + c.qtd + '</em>' : '') + '</span><small>' + esc(String(i.nome).replace(/\s*\(.*$/, '')) + '</small></li>';
    }).join('') + '</ul>';
  }
  function champBoxHtml(d) {
    var c = d.campeao; if (!c) return '';
    return '<section class="dkd-champ-strip"><div class="dkd-champ-in">' +
      ((c.foto || fotoJogador(c.vencedor)) ? '<img src="' + esc(c.foto || fotoJogador(c.vencedor)) + '" alt="Foto de ' + esc(c.vencedor || 'campeão') + '" width="96" height="96">' : '<i class="dkd-champ-ph">🏆</i>') +
      '<div class="dkd-champ-txt"><span class="dkd-champ-tag">🏆 ' + (d.id === latestChamp ? 'Último campeão' : 'Campeão') + (c.oficial ? ' · torneio oficial' : '') + '</span>' +
      '<p class="dkd-champ-t"><b>' + esc(c.vencedor || d.autor.nome) + '</b> venceu <b>' + esc(c.torneio) + '</b></p>' +
      '<p class="dkd-champ-s">📍 ' + esc(c.local) + (c.data ? ' · ' + fmtDate(c.data + 'T12:00:00') : '') + (c.organizador ? ' · 👤 Organizador: ' + esc(c.organizador) : '') + '</p>' +
      '<p class="dkd-champ-s" id="dkd-champ-mine" hidden>✔ Este título está creditado à sua conta.</p></div>' +
      '<a class="btn btn-ghost btn-sm dkd-champ-go" href="competitivo.html">Ver torneio →</a></div></section>';
  }
  function banBoxHtml(d, cls) {
    var c = d.campeao; if (!c || !c.banidas || !c.banidas.length) return '';
    var by = {}; (window.CARDS || []).forEach(function (x) { if (x.nome && !by[x.nome]) by[x.nome] = x; });
    return '<section class="dkd-box dkd-ban ' + cls + '"><h3 class="dkd-lab">🚫 Cartas banidas neste torneio</h3><p class="dkd-side-note">Não podiam ser usadas por ninguém neste torneio.</p>' + bansHtml(c.banidas, function (f) { return FACE[f] || [50, 20]; }) + '</section>';
  }
  function markChampMine(d) {
    var c = d.campeao, u = user(); if (!c || !c.emailHash || !u || !u.email || !Store.hashEmail) return;
    Store.hashEmail(u.email).then(function (h) { var el = $('#dkd-champ-mine'); if (el && h && h === c.emailHash) el.hidden = false; });
  }
  /* Estrelas no banner */
  function heroStarsHtml(d) {
    var sel = d.minhaAvaliacao || detail.selection || 0, base = sel || Math.round(d.notaMedia || 0);
    return '<div class="dkd-hstars"><div class="stars dkd-stars" id="dkd-stars" role="group" aria-label="Avalie este deck de 1 a 5 estrelas">' +
      [1, 2, 3, 4, 5].map(function (i) { return '<button type="button" data-dk-star="' + i + '" class="' + (i <= base ? 'on' : '') + (sel ? ' mine' : '') + '" aria-label="' + i + ' estrela' + (i > 1 ? 's' : '') + '" aria-pressed="' + (sel === i ? 'true' : 'false') + '">★</button>'; }).join('') +
      '</div><span class="dkd-hstat">' + (d.notaMedia != null ? '<b>' + fmtNota(d.notaMedia) + '</b> · ' + d.totalAvaliacoes + (d.totalAvaliacoes === 1 ? ' avaliação' : ' avaliações') : 'Sem avaliações ainda') + ' · clique numa estrela para avaliar</span></div>';
  }
  function reqItems(st) {
    return [['Conta criada e login feito', !!st.logado], ['E-mail confirmado', !!st.emailVerificado], ['Foto de perfil', !!st.fotoOk], ['Nome de perfil', !!st.nomeOk]];
  }
  function renderCommentBox() {
    var box = $('#dkd-cbox'), d = detail.data; if (!box || !d) return;
    var u = user(), st = Auth.accountStatus ? Auth.accountStatus(u || null) : { logado: !!u };
    box.hidden = false;
    if (d.proprio) { box.innerHTML = '<p class="dkd-cmsg">Você não pode avaliar o seu próprio deck.</p>'; return; }
    if (!u || !st.completo) {
      var rows = reqItems(st);
      box.innerHTML = '<h3 class="dkd-lab">Para avaliar e comentar você precisa cumprir os requisitos da conta</h3><ul class="dkd-reqs">' +
        rows.map(function (r) { return '<li class="' + (r[1] ? 'ok' : 'no') + '"><span>' + (r[1] ? '✓' : '○') + '</span> ' + r[0] + '</li>'; }).join('') + '</ul>' +
        (!u ? '<button type="button" class="btn btn-red btn-sm" id="dkd-login-rate">Entrar na minha conta</button>' : ((!st.fotoOk ? '<div class="dkd-foto"><label class="btn btn-red btn-sm">Adicionar foto de perfil<input type="file" id="dkd-foto-input" accept="image/jpeg,image/png,image/webp" hidden></label><span class="dkd-note" id="dkd-foto-msg" role="status">JPEG, PNG ou WebP, até 2 MB.</span></div>' : '') + '<a class="btn btn-ghost btn-sm" href="conta.html">Ir para minha conta</a>')) +
        '<p class="dkd-note">Sua nota selecionada (' + detail.selection + ' ★) será mantida quando você terminar.</p>';
      return;
    }
    box.innerHTML = '<h3 class="dkd-lab">Sua avaliação: <b>' + detail.selection + ' ★</b> <small>conte o que achou deste deck (opcional)</small></h3>' +
      '<textarea class="input" id="dkd-comment" maxlength="500" rows="3" placeholder="O que você achou deste deck? Combina bem? Qual carta se destaca?">' + esc(detail.myComment || '') + '</textarea>' +
      '<div class="dkd-crow"><small id="dkd-ccount">' + (detail.myComment || '').length + '/500</small><span class="form-status" id="dkd-rate-msg" role="status"></span>' +
      '<button type="button" class="btn btn-red btn-sm" id="dkd-rate-submit">' + (d.minhaAvaliacao ? 'Atualizar avaliação' : 'Enviar avaliação') + '</button></div>';
  }
  function renderComments(list) {
    var el = $('#dkd-comments'); if (!el) return;
    if (!list.length) { el.innerHTML = '<p class="dkd-note">Ainda não há comentários. Seja o primeiro a avaliar este deck.</p>'; return; }
    el.innerHTML = list.map(function (c) {
      var av = c.avatar ? '<img src="' + esc(c.avatar) + '" alt="" width="36" height="36" loading="lazy">' : '<i class="dkd-cav"></i>';
      return '<article class="dkd-comment">' + av + '<div><div class="dkd-chead"><b data-staff-uid="' + esc(c.userId || '') + '">' + esc(c.nome || 'Jogador') + '</b> ' + starsHtml(c.nota) + '<small>' + fmtDate(c.quando) + '</small></div><p>' + esc(c.comentario) + '</p></div></article>';
    }).join('');
  }
  function loadComments(id) {
    return Store.listComments(id).then(function (list) {
      if (detail.id !== id) return;
      var u = user(); detail.myComment = '';
      list.forEach(function (c) { if (u && c.userId && String(c.userId) === String(u.id)) detail.myComment = c.comentario; });
      renderComments(list);
    }).catch(function () { renderComments([]); });
  }
  /* Análise do deck: números, radar de atributos, curva de valor, etiquetas e cartas que se conectam (calculado de qualquer deck) */
  function deckAnaliseHtml(d) {
    var rows = d.cartas.map(function (c) { return { c: c, i: byFile[c.arquivo] }; }).filter(function (x) { return x.i; });
    if (!rows.length) return '';
    var chars = rows.filter(function (x) { return x.i.tipo === 'Personagem'; });
    var isAr = function (x) { return isArena(x.c.arquivo) || /^arena$/i.test(String(x.i.categoria || '')); };
    var effs = rows.filter(function (x) { return x.i.tipo === 'Efeito' && !isAr(x); });
    var arenas = rows.filter(function (x) { return x.i.tipo !== 'Personagem' && (x.i.tipo !== 'Efeito' || isAr(x)); });
    function qsum(a) { return a.reduce(function (n, x) { return n + x.c.qtd; }, 0); }
    var nCh = qsum(chars), nEf = qsum(effs), nAr = qsum(arenas), total = nCh + nEf + nAr;
    var vs = 0, racas = {}, cats = {};
    chars.forEach(function (x) {
      vs += (x.i.valor || 0) * x.c.qtd;
      if (x.i.raca) String(x.i.raca).split('/').forEach(function (r) { r = r.trim(); if (r) racas[r] = (racas[r] || 0) + x.c.qtd; });
      if (x.i.categoria) String(x.i.categoria).split('/').forEach(function (t) { t = t.trim(); if (t) cats[t] = (cats[t] || 0) + x.c.qtd; });
    });
    var media = nCh ? (vs / nCh).toFixed(1).replace('.', ',') : '—';
    var humanos = racas['Humano'] || 0, animais = racas['Animal'] || 0, etheris = racas['Étheri'] || 0;
    var kp = [[total, 'cartas no deck', 1], [nCh, 'guerreiros'], [nEf, 'itens (todos armas)'], [nAr, 'arenas'], [humanos + ' · ' + animais + ' · ' + etheris, 'humanos · animais · étheris'], [media, 'valor médio do guerreiro']];
    var kpis = '<div class="dka-kpis">' + kp.map(function (k) { return '<div class="dka-k' + (k[2] ? ' r' : '') + '"><b>' + k[0] + '</b><span>' + k[1] + '</span></div>'; }).join('') + '</div>';

    /* radar: melhor carta por atributo */
    var AT = [['FOR', 'Força'], ['AGI', 'Agilidade'], ['INT', 'Inteligência'], ['RES', 'Resistência'], ['CAR', 'Carisma'], ['ALM', 'Alma']];
    var best = AT.map(function (a) {
      var b = { v: 0, n: '—' };
      chars.forEach(function (x) { var v = +x.i[a[0]] || 0; if (v > b.v) b = { v: v, n: String(x.i.nome).replace(/\s*\(.*$/, '') }; });
      return { k: a[1], v: b.v, n: b.n };
    });
    var cx = 170, cy = 150, R = 105, ang = function (k) { return -Math.PI / 2 + k * Math.PI / 3; };
    var svg = [0.33, 0.66, 1].map(function (l) { var pts = []; for (var k = 0; k < 6; k++) pts.push((cx + R * l * Math.cos(ang(k))).toFixed(0) + ',' + (cy + R * l * Math.sin(ang(k))).toFixed(0)); return '<polygon points="' + pts.join(' ') + '" fill="none" stroke="#ffffff1f"/>'; }).join('');
    var poly = best.map(function (b, k) { return (cx + R * b.v / 10 * Math.cos(ang(k))).toFixed(0) + ',' + (cy + R * b.v / 10 * Math.sin(ang(k))).toFixed(0); }).join(' ');
    svg += '<polygon points="' + poly + '" fill="#e8505b55" stroke="#e8505b" stroke-width="2"/>';
    svg += best.map(function (b, k) { return '<text x="' + (cx + (R + 30) * Math.cos(ang(k))).toFixed(0) + '" y="' + ((cy + (R + 22) * Math.sin(ang(k))) + 4).toFixed(0) + '" fill="#eef" font-size="12" font-weight="700" text-anchor="middle">' + b.k + ' ' + b.v + '</text>'; }).join('');
    var bars = best.map(function (b) { return '<div class="dka-bar"><span>' + b.k + '</span><div><i style="width:' + (b.v * 10) + '%"></i></div><b>' + b.v + '</b><em>' + esc(b.n) + '</em></div>'; }).join('');
    var weak = best.filter(function (b) { return b.v < 7; }).map(function (b) { return b.k; });
    var radarNote = chars.length ? (weak.length ? 'Atributos sem carta forte (abaixo de 7): ' + weak.join(', ') + '. Se o dado cair neles, o deck depende de habilidades e itens.' : 'Todo atributo sorteado tem uma carta de 7 ou mais.') : '';

    /* curva de valor e limites */
    var vc = { 1: 0, 2: 0, 3: 0, 45: 0 };
    chars.forEach(function (x) { var v = +x.i.valor || 0; var k = v >= 4 ? 45 : v; if (vc[k] != null) vc[k] += x.c.qtd; });
    var LIM = { 1: null, 2: 10, 3: 2, 45: 1 }, mx = Math.max(1, vc[1], vc[2], vc[3], vc[45]);
    var curva = [[1, 'Valor 1'], [2, 'Valor 2'], [3, 'Valor 3'], [45, 'Valor 4-5']].map(function (r) {
      var n = vc[r[0]], l = LIM[r[0]], over = l != null && n > l;
      return '<div class="dka-bar"><span>' + r[1] + '</span><div><i style="width:' + Math.round(n / mx * 100) + '%"' + (over ? ' class="bad"' : '') + '></i></div><b>' + n + '</b><em>' + (l != null ? 'limite ' + l : 'sem limite') + '</em></div>';
    }).join('');

    /* etiquetas */
    function tags(o) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).map(function (k) { return '<span class="dka-tag">' + esc(k) + ' ×' + o[k] + '</span>'; }).join(''); }

    /* cartas que se conectam: habilidade / efeito + alvos no deck */
    function short(t) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > 150 ? t.slice(0, 147) + '…' : t; }
    function thumb(x, n) { return '<figure><img src="' + cardSrc(x.i.arquivo) + '" alt="' + esc(x.i.nome) + '" loading="lazy" width="40" height="71"><b>' + (n || x.c.qtd) + '×</b></figure>'; }
    function targets(txt) {
      var t = String(txt || '').toLowerCase();
      if (!/resgat|recupere|recuper|busque/.test(t)) return null;
      var list = [], label = '';
      if (/human/.test(t)) { list = chars.filter(function (x) { return /Humano/.test(x.i.raca || ''); }); label = 'Humanos no deck'; }
      else if (/animal|animais/.test(t)) { list = chars.filter(function (x) { return /Animal/.test(x.i.raca || ''); }); label = 'Animais no deck'; }
      else if (/étheri|etheri/.test(t)) { list = chars.filter(function (x) { return /Étheri/.test(x.i.raca || ''); }); label = 'Étheris no deck'; }
      else if (/arma|item/.test(t)) { list = effs; label = 'Armas no deck (todo item é arma)'; }
      else if (/montaria|geovo|bolinho/.test(t)) { var m = /montaria/.test(t) ? 'montaria' : (/geovo/.test(t) ? 'geovo' : 'bolinho'); list = rows.filter(function (x) { return String(x.i.nome).toLowerCase().indexOf(m) >= 0; }); label = 'Alvos no deck'; }
      else return null;
      return { label: label, list: list };
    }
    var motors = chars.filter(function (x) { return x.i.habilidade; }).concat(effs.concat(arenas).filter(function (x) { return x.i.efeito; }));
    var seen = {}, conn = motors.filter(function (x) { var k = String(x.i.nome); if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 14).map(function (x) {
      var txt = x.i.habilidade || x.i.efeito, tg = targets(txt);
      return '<div class="dka-row"><div class="dka-mot"><img class="dka-th" src="' + cardSrc(x.i.arquivo) + '" alt="" loading="lazy" width="54" height="96"><div><b>' + esc(String(x.i.nome).replace(/\s*\(.*$/, '')) + (x.c.qtd > 1 ? ' <span class="dka-qt">×' + x.c.qtd + '</span>' : '') + '</b><small>' + esc(x.i.categoria || x.i.tipo || '') + (x.i.valor != null && x.i.tipo === 'Personagem' ? ' · valor ' + esc(x.i.valor) : '') + (x.i.duracao ? ' · ' + esc(x.i.duracao) : '') + '</small></div></div>' +
        '<div class="dka-arr"><i>→</i></div><div class="dka-dst"><p>' + esc(short(txt)) + '</p>' + (tg ? '<h4>' + tg.label + ' <small>(' + qsum(tg.list) + ')</small></h4><div class="dka-th-row">' + tg.list.slice(0, 9).map(function (y) { return thumb(y); }).join('') + '</div>' : '') + '</div></div>';
    }).join('');
    var connBox = conn ? '<section class="dkd-box dka-box"><h3 class="dkd-lab">Quem ativa quem</h3>' + conn + '</section>' : '';
    var nAbil = qsum(chars.filter(function (x) { return x.i.habilidade; }));
    var tipo = '<p class="dka-note">' + nAbil + ' de ' + nCh + ' guerreiros têm habilidade; ' + (nCh - nAbil) + ' não têm (e recebem bônus como o da Cici). ' + (nAr ? '' : 'O deck não usa arenas.') + '</p>';

    return '<section class="dkd-box dka" id="dkd-analise"><h3 class="dkd-lab">Análise do deck</h3>' + kpis +
      '<div class="dka-cols"><div class="dka-c1">' + connBox.replace('dkd-box dka-box', 'dka-inner') + tipo + '</div><div class="dka-c2">' +
      '<div class="dka-inner"><h4 class="dka-h">Cobertura dos 6 atributos (melhor carta)</h4><svg viewBox="0 0 340 300" width="100%" role="img" aria-label="Radar de atributos">' + svg + '</svg>' + bars + (radarNote ? '<p class="dka-note">' + radarNote + '</p>' : '') + '</div>' +
      '<div class="dka-inner"><h4 class="dka-h">Curva de valor (guerreiros)</h4>' + curva + '</div>' +
      '<div class="dka-inner"><h4 class="dka-h">Etiquetas</h4>' + tags(racas) + tags(cats) + '</div></div></div></section>';
  }
  function detailHtml(d) {
    var grupos = { Personagens: [], Efeitos: [], Outras: [] };
    d.cartas.forEach(function (c) {
      var info = byFile[c.arquivo] || { nome: c.arquivo, tipo: '?' };
      var k = info.tipo === 'Personagem' ? 'Personagens' : (info.tipo === 'Efeito' ? 'Efeitos' : 'Outras');
      grupos[k].push({ arquivo: c.arquivo, qtd: c.qtd, info: info });
    });
    var cardsHtml = ['Personagens', 'Efeitos', 'Outras'].filter(function (k) { return grupos[k].length; }).map(function (k) {
      var n = grupos[k].reduce(function (a, x) { return a + x.qtd; }, 0);
      return '<h3 class="dkd-h">' + k + ' <small>(' + n + ')</small></h3><ul class="dkd-cards">' + grupos[k].map(function (x) {
        return '<li class="dkd-c' + (isArena(x.arquivo) ? ' dkd-arena' : '') + '"><button type="button" class="card-thumb" data-card="' + esc(x.arquivo) + '" aria-label="Ver ' + esc(x.info.nome) + '">' +
          '<img src="' + cardSrc(x.arquivo) + '" alt="Carta ' + esc(x.info.nome) + '" loading="lazy" width="' + (isArena(x.arquivo) ? '600' : '638') + '" height="' + (isArena(x.arquivo) ? '338' : '1134') + '"></button>' +
          '<b class="dkd-cname">' + x.qtd + '× ' + esc(x.info.nome) + '</b><small class="meta">' + esc(x.info.categoria || x.info.tipo || '') + (x.info.valor != null ? ' · valor ' + esc(x.info.valor) : '') + '</small></li>';
      }).join('') + '</ul>';
    }).join('');

    var mediaTxt = d.notaMedia != null ? fmtNota(d.notaMedia) + ' <small>· ' + d.totalAvaliacoes + (d.totalAvaliacoes === 1 ? ' avaliação da comunidade' : ' avaliações da comunidade') + '</small>' : '<small>Sem avaliações da comunidade ainda</small>';

    return '<div class="dkd-wrap">' +
      '<div class="dkd-top">' + '<nav class="dkd-crumb" aria-label="Você está em"><a href="decks.html" data-dk-back>Decks</a><i>›</i><span>' + esc(d.nome) + '</span></nav>' + '<button type="button" class="dkd-reg" data-dk-reg>+ Registrar meu deck</button></div>' +
      champBoxHtml(d) +
      '<header class="dkd-hero">' +
        (function () { var bg = deckBannerBg(d); var POS = { arena: 63, pixel: 30, cemiterio: 58, muro: 42, caverna: 45, castelo: 36, caravana: 70 }; return bg ? '<img class="dkd-cover dkd-cover-bg" style="object-position:50% ' + POS[bg] + '%" src="assets/bg/' + bg + '.jpg" alt="" decoding="async">' : '<img class="dkd-cover" src="assets/cards/' + esc(d.capa) + '.jpg" alt="" loading="lazy">'; })() +
        '<div class="dkd-hero-in"><div class="dkd-hero-l">' +
          (d.exemplo ? '<p class="dkd-demo">DECK DE EXEMPLO · demonstração da comunidade</p>' : '') +
          '<h2 class="dkd-title">' + esc(d.nome) + '</h2>' +
          '<p class="dkd-by">por <b data-staff-uid="' + esc(d.autor.id || '') + '">' + esc(d.autor.nome) + '</b> · ' + esc(d.formatoLabel) + '</p>' +
          '<ul class="dkd-tags"><li>' + d.formatoLabel + '</li>' + (d.estrategia ? '<li>' + esc(d.estrategia) + '</li>' : '') + '<li>Publicado em ' + fmtDate(d.criadoEm) + '</li></ul>' +
          heroStarsHtml(d) +
        '</div>' + deckBubblesHtml(d) + '</div>' +
      '</header>' +
      '<section class="dkd-box dkd-cbox" id="dkd-cbox" hidden></section>' +
      '<div class="dkd-actions"><a class="btn btn-ghost btn-sm" href="decks.html" data-dk-back>← Todos os decks</a><button type="button" class="btn btn-ghost btn-sm" id="dkd-copy">Copiar lista</button>' + ((isAdmin(user()) || d.proprio) ? '<button type="button" class="btn btn-ghost btn-sm dkd-del" id="dkd-del">Excluir deck' + (isAdmin(user()) ? ' (admin)' : '') + '</button>' : '') + '<span class="meta" id="dkd-msg" role="status"></span></div>' +
      banBoxHtml(d, 'dkd-ban-m') + '<div class="dkd-cols"><main class="dkd-main">' + deckConexoesHtml(d) + deckAnaliseHtml(d) +
        '<section class="dkd-box dkd-strat-m"><h3 class="dkd-lab">Estratégia do autor</h3><p>' + esc(d.estrategia) + '</p>' + (d.resultados ? '<p class="dkd-results"><b>Resultados recentes:</b> ' + esc(d.resultados) + '</p>' : '') + '</section>' +
        '<section class="dkd-box dkd-rate" id="dkd-rate-block"><h3 class="dkd-lab">Avaliações da comunidade</h3>' +
          '<div class="dkd-rate-grid"><div class="dkd-avg"><div class="dkd-avg-num">' + (d.notaMedia != null ? fmtNota(d.notaMedia) : '—') + '</div><div>' + mediaTxt + '</div></div>' +
          '</div>' +
          '<div id="dkd-comments" class="dkd-comments"><p class="dkd-note">Carregando comentários…</p></div>' +
        '</section>' +
        '<section class="dkd-box"><h3 class="dkd-lab">Lista de cartas <small>(' + d.totalCartas + ' cartas)</small></h3>' + cardsHtml + '</section>' +
      '</main><aside class="dkd-side">' +
        banBoxHtml(d, 'dkd-ban-d') +
        '<section class="dkd-box dkd-strat-d"><h3 class="dkd-lab">Estratégia do autor</h3><p>' + esc(d.estrategia) + '</p>' + (d.resultados ? '<p class="dkd-results"><b>Resultados recentes:</b> ' + esc(d.resultados) + '</p>' : '') + '</section>' +
        '<section class="dkd-box"><h3 class="dkd-lab">Como funciona</h3><p class="dkd-side-note">1 avaliação por usuário logado por deck. Você pode alterar a sua nota depois. O autor não pode avaliar o próprio deck.</p></section>' +
      '</aside></div></div>';
  }
  function renderDetail(id, opts) {
    var seq = ++detailSeq;
    detail.id = id; detail.selection = 0;
    setRobotsForRoute('deck');
    document.body.classList.add('dk-detail-mode');
    if (listView) listView.hidden = true;
    if (detailView) { detailView.hidden = false; detailView.innerHTML = '<p class="lead">Carregando deck…</p>'; }
    var track = !(opts && opts.track === false);
    return Store.getDeck(id, { track: track }).then(function (d) {
      if (seq !== detailSeq) return;
      if (!d) {
        detail.data = null;
        detailView.innerHTML = '<div class="dkd-wrap"><p class="lead">Deck não encontrado.</p><a class="btn btn-red" href="decks.html" data-dk-back>Ver todos os decks</a></div>';
        return;
      }
      detail.data = d; detail.selection = d.minhaAvaliacao || 0;
      detailView.innerHTML = detailHtml(d);
      detailView.dataset.deckId = d.id;
      noteChamps([d]); markChampMine(d);
      loadComments(d.id);
    }).catch(function (err) {
      if (seq !== detailSeq) return;
      detailView.innerHTML = '<div class="dkd-wrap"><p class="lead">Não foi possível abrir o deck: ' + esc(err && err.message || err) + '</p><a class="btn btn-red" href="decks.html" data-dk-back>Ver todos os decks</a></div>';
    });
  }
  document.addEventListener('change', function (e) {
    var inp = e.target; if (!inp || inp.id !== 'dkd-foto-input') return;
    var f = inp.files && inp.files[0]; if (!f) return;
    var msg = $('#dkd-foto-msg'), er = Auth.validateAvatarFile && Auth.validateAvatarFile(f);
    if (er) { if (msg) msg.textContent = er; inp.value = ''; return; }
    if (msg) msg.textContent = 'Enviando…';
    Auth.uploadAvatar(f).then(function () { renderCommentBox(); toast('Foto de perfil salva.'); })
      .catch(function (err) { if (msg) msg.textContent = (err && err.message) || 'Não foi possível enviar a foto.'; });
  });
  function leaveTorneio() { var tv = document.getElementById('dk-torneio-view'); if (tv) tv.hidden = true; document.body.classList.remove('dk-torneio-mode'); }
  function showTorneio() {
    detailSeq++; setRobotsForRoute('list');
    document.body.classList.remove('dk-detail-mode'); document.body.classList.add('dk-torneio-mode');
    if (detailView) { detailView.hidden = true; detailView.innerHTML = ''; }
    if (listView) listView.hidden = true;
    var tv = document.getElementById('dk-torneio-view'); if (tv) { tv.hidden = false; if (window.JoanoTorneio) window.JoanoTorneio.show(tv); }
  }
  function showList() {
    leaveTorneio();
    detailSeq++;
    setRobotsForRoute('list');
    document.body.classList.remove('dk-detail-mode');
    if (detailView) { detailView.hidden = true; detailView.innerHTML = ''; }
    if (listView) listView.hidden = false;
    refreshMyCount();
    renderList();
  }
  function paintDetailStars(n) {
    $$('#dkd-stars [data-dk-star]').forEach(function (b) {
      b.classList.toggle('on', (+b.dataset.dkStar) <= n);
      b.setAttribute('aria-pressed', (+b.dataset.dkStar === n) ? 'true' : 'false');
    });
  }
  document.addEventListener('input', function (e) { if (e.target && e.target.id === 'dkd-comment') { var c = $('#dkd-ccount'); if (c) c.textContent = e.target.value.length + '/500'; } });
  document.addEventListener('click', function (e) {
    var back = e.target.closest('[data-dk-back]'); if (back) {
      e.preventDefault();
      if (location.hash) { try { history.pushState(null, '', location.pathname + location.search); } catch (er) { location.hash = ''; } route(); }
      else route();
      return;
    }
    var star = e.target.closest('#dkd-stars [data-dk-star]'); if (star) {
      detail.selection = +star.dataset.dkStar;
      paintDetailStars(detail.selection);
      renderCommentBox();
      var cb = $('#dkd-cbox'); if (cb && cb.scrollIntoView) cb.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    var reg = e.target.closest('[data-dk-reg]'); if (reg) { var rb = $('#dk-register-btn'); if (rb) rb.click(); return; }
    var loginRate = e.target.closest('#dkd-login-rate'); if (loginRate) {
      pendingAfterLogin = { action: 'rate', deckId: detail.id };
      openAuth('login');
      return;
    }
    var submit = e.target.closest('#dkd-rate-submit'); if (submit) {
      var d = detail.data; if (!d || !detail.selection) return;
      var msg = $('#dkd-rate-msg'); submit.disabled = true;
      Store.rateDeck(d.id, detail.selection, ($('#dkd-comment') || {}).value || '').then(function (res) {
        toast(res && res.semComentario ? 'Nota enviada. Os comentários ainda não estão liberados no servidor.' : 'Avaliação enviada. Obrigado!');
        renderDetail(d.id, { track: false });
      }).catch(function (err) {
        submit.disabled = false;
        if (msg) { msg.className = 'form-status bad'; msg.textContent = (err && err.message) || String(err) || 'Não foi possível enviar a avaliação.'; }
      });
      return;
    }
    var del = e.target.closest('#dkd-del'); if (del) {
      var dd = detail.data; if (!dd) return;
      if (!confirm('Excluir o deck "' + dd.nome + '" do site?\n\nSó o deck montado e as avaliações dele serão removidos. As cartas do jogo não são afetadas. Não dá para desfazer.')) return;
      del.disabled = true;
      Store.deleteDeck(dd.id).then(function () {
        toast('Deck excluído.');
        try { history.pushState(null, '', location.pathname + location.search); } catch (er) { location.hash = ''; }
        route();
      }).catch(function (err) { del.disabled = false; toast((err && err.message) || 'Não foi possível excluir.'); });
      return;
    }
    var copy = e.target.closest('#dkd-copy'); if (copy) {
      var dd = detail.data; if (!dd) return;
      var lines = [dd.nome + ' · por ' + dd.autor.nome + ' · ' + dd.formatoLabel, ''];
      dd.cartas.forEach(function (c) { lines.push(c.qtd + 'x ' + ((byFile[c.arquivo] && byFile[c.arquivo].nome) || c.arquivo)); });
      var txt = lines.join('\n');
      var msg2 = $('#dkd-msg');
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { if (msg2) msg2.textContent = 'Lista copiada!'; }, function () { if (msg2) msg2.textContent = 'Não foi possível copiar automaticamente.'; });
    }
  });

  /* ---------- roteamento por hash ---------- */
  function route() {
    if (authModal && !authModal.hidden) return; /* não troca de tela enquanto o gate está aberto */
    var r = parseHash();
    if (r.view === 'deck') { leaveTorneio(); renderDetail(r.id); return; }
    if (r.view === 'torneio') { showTorneio(); return; }
    if (r.view === 'registrar') {
      if (user()) { showList(); openForm(); }
      else { showList(); pendingAfterLogin = { action: 'register' }; openAuth('login'); }
      return;
    }
    showList();
  }
  window.addEventListener('hashchange', route);

  /* ---------- modais ---------- */
  function closeModals() {
    [authModal, formModal].forEach(function (m) { if (m) m.hidden = true; });
    document.body.style.overflow = '';
  }
  function closeModal(name) {
    var m = name === 'auth' ? authModal : formModal;
    if (m) m.hidden = true;
    if ((!authModal || authModal.hidden) && (!formModal || formModal.hidden)) document.body.style.overflow = '';
  }
  document.addEventListener('click', function (e) {
    var c = e.target.closest('[data-dk-close]'); if (!c) return;
    closeModal(c.dataset.dkClose);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (authModal && !authModal.hidden) { closeModal('auth'); return; }
    if (formModal && !formModal.hidden) closeModal('form');
  });

  /* ---------- gate de login (Google + e-mail/senha + criar conta) ---------- */
  function setGateView(mode) {
    gateMode = mode === 'create' ? 'create' : 'login';
    var lv = $('#dk-gate-view'), cv = $('#dk-gate-create');
    if (lv) lv.hidden = gateMode !== 'login';
    if (cv) cv.hidden = gateMode !== 'create';
    var lf = $('#dk-login-form'), cf = $('#dk-create-form');
    if (lf) clearFormErrors(lf);
    if (cf) clearFormErrors(cf);
    ['#dk-login-msg', '#dk-create-msg'].forEach(function (s) { var x = $(s); if (x) x.textContent = ''; });
  }
  function setMsg(sel, msg, kind) {
    var el = $(sel); if (!el) return;
    el.textContent = msg || '';
    el.className = kind ? 'err form-status ' + kind : (el.classList.contains('err') ? 'err' : 'form-status');
  }
  function setFieldError(form, name, msg) {
    var el = form.elements[name]; if (!el) return;
    var p = el.closest('label') || el.parentNode;
    p.querySelectorAll('small.err').forEach(function (m) { m.remove(); });
    if (msg) { var m = document.createElement('small'); m.className = 'err'; m.textContent = msg; p.appendChild(m); el.setAttribute('aria-invalid', 'true'); }
    else el.removeAttribute('aria-invalid');
  }
  function clearFormErrors(form) {
    if (!form) return;
    form.querySelectorAll('small.err').forEach(function (m) { m.remove(); });
    form.querySelectorAll('[aria-invalid]').forEach(function (el) { el.removeAttribute('aria-invalid'); });
  }
  function wireStrength(form) {
    var inp = form.querySelector('input[data-pw-strength]'); if (!inp) return;
    var group = inp.closest('.pw-group'), bar = group && group.querySelector('.pw-meter i'), txt = group && group.querySelector('.pw-strength');
    function upd() {
      var r = Auth.passwordStrength ? Auth.passwordStrength(inp.value) : { score: inp.value.length >= 8 ? 2 : 0, label: inp.value.length >= 8 ? 'Senha válida' : 'Curta' };
      if (bar) { bar.style.width = Math.round((r.score / 4) * 100) + '%'; bar.setAttribute('data-score', String(r.score)); }
      if (txt) { txt.textContent = inp.value ? r.label : 'Mínimo de 8 caracteres.'; txt.setAttribute('data-score', String(r.score)); }
    }
    inp.addEventListener('input', upd); upd();
  }
  function gateGoogleConfigured() {
    var id = '';
    try { id = typeof GOOGLE_CLIENT_ID !== 'undefined' ? GOOGLE_CLIENT_ID : (window.GOOGLE_CLIENT_ID || ''); } catch (e) { id = window.GOOGLE_CLIENT_ID || ''; }
    return !!id && id.indexOf('COLE_SEU') !== 0 && /\.apps\.googleusercontent\.com$/.test(id);
  }
  function gateIsLocal() { return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname); }
  function setupGateGoogle() {
    var wrap = $('#dk-google-btn'), btn = $('#dk-google-disabled'), note = $('#dk-google-note');
    if (!wrap || !btn || !note) return;
    if (!gateGoogleConfigured()) {
      btn.disabled = true; note.hidden = false; note.textContent = 'Login Google ainda não configurado. Use e-mail e senha.';
      return;
    }
    if (gateIsLocal()) {
      btn.disabled = false; btn.style.display = '';
      btn.onclick = function () {
        note.hidden = false;
        note.textContent = 'O login Google real funciona no domínio publicado (joano.com.br). Neste ambiente local, use e-mail e senha.';
      };
      return;
    }
    if (gateGoogleReady || gateGoogleLoading) return;
    gateGoogleLoading = true;
    wrap.hidden = false; btn.style.display = 'none';
    var load = function () {
      if (window.google && window.google.accounts && window.google.accounts.id) return Promise.resolve();
      return new Promise(function (resolve, reject) {
        var s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.defer = true;
        s.onload = resolve; s.onerror = function () { reject(new Error('Não foi possível carregar o Google.')); };
        document.head.appendChild(s);
      });
    };
    load().then(function () {
      gateGoogleLoading = false; gateGoogleReady = true;
      var raw = '';
      try { raw = typeof GOOGLE_CLIENT_ID !== 'undefined' ? GOOGLE_CLIENT_ID : (window.GOOGLE_CLIENT_ID || ''); } catch (e) { raw = window.GOOGLE_CLIENT_ID || ''; }
      window.google.accounts.id.initialize({
        client_id: String(raw).trim(),
        callback: function (res) {
          try {
            var p = decodeJwt(res && res.credential);
            if (!p || !p.email) throw new Error('Token sem e-mail.');
            Auth.loginWithGoogle({ email: p.email, nome: p.name || String(p.email).split('@')[0], foto: p.picture || '', sub: p.sub || '' }).then(function (u) {
              finishLogin(u);
            }).catch(function (err) { note.hidden = false; note.textContent = (err && err.message) || 'Não foi possível entrar com Google.'; });
          } catch (e) { note.hidden = false; note.textContent = 'Não foi possível entrar com Google. Tente novamente.'; }
        },
        auto_select: false, cancel_on_tap_outside: true, ux_mode: 'popup', context: 'signin', hl: 'pt-BR'
      });
      wrap.innerHTML = '';
      window.google.accounts.id.renderButton(wrap, { theme: 'outline', size: 'large', type: 'standard', text: 'signin_with', shape: 'pill', logo_alignment: 'left', width: 280 });
    }).catch(function () {
      gateGoogleLoading = false; wrap.hidden = true; btn.style.display = ''; btn.disabled = true;
      note.hidden = false; note.textContent = 'Não foi possível carregar o login Google agora. Use e-mail e senha.';
    });
  }
  function decodeJwt(token) {
    var parts = String(token || '').split('.'); if (parts.length < 2) throw new Error('Token inválido.');
    var b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/'); while (b64.length % 4) b64 += '=';
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var json = (typeof TextDecoder !== 'undefined') ? new TextDecoder('utf-8').decode(bytes) : decodeURIComponent(escape(bin));
    return JSON.parse(json);
  }
  function openAuth(mode) {
    if (formModal) formModal.hidden = true;
    if (!authModal) return;
    authModal.hidden = false; document.body.style.overflow = 'hidden';
    setGateView(mode || 'login');
    setupGateGoogle();
    setTimeout(function () {
      var f = gateMode === 'create' ? $('#dk-create-form') : $('#dk-login-form');
      var inp = f && f.querySelector('input'); if (inp) { try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); } }
    }, 50);
  }
  function finishLogin(u) {
    closeModal('auth');
    updateHeaderUser();
    var pending = pendingAfterLogin; pendingAfterLogin = null;
    if (pending && pending.action === 'register') {
      refreshMyCount();
      if (parseHash().view === 'deck') {
        try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
        showList();
      }
      openForm();
      return;
    }
    if (pending && pending.action === 'rate') {
      var r = parseHash();
      if (r.view === 'deck' && r.id === pending.deckId) renderDetail(pending.deckId, { track: false });
      else location.hash = 'deck=' + encodeURIComponent(pending.deckId);
      refreshMyCount();
      return;
    }
    refreshMyCount();
    route();
    toast('Você entrou na sua conta.');
  }
  var dkShowCreate = $('#dk-show-create'), dkShowLogin = $('#dk-show-login');
  if (dkShowCreate) dkShowCreate.addEventListener('click', function () { setGateView('create'); });
  if (dkShowLogin) dkShowLogin.addEventListener('click', function () { setGateView('login'); });
  var gateLoginForm = $('#dk-login-form');
  if (gateLoginForm) {
    gateLoginForm.addEventListener('input', function (e) { if (e.target && e.target.name) setFieldError(gateLoginForm, e.target.name, ''); });
    gateLoginForm.addEventListener('submit', function (e) {
      e.preventDefault(); clearFormErrors(gateLoginForm);
      var f = gateLoginForm, em = f.elements.email.value.trim().toLowerCase(), pw = f.elements.senha.value, ok = true;
      if (!Auth.validEmail(em)) { setFieldError(f, 'email', 'Digite um e-mail válido.'); ok = false; }
      if (!pw) { setFieldError(f, 'senha', 'Digite sua senha.'); ok = false; }
      if (!ok) return;
      var btn = f.querySelector('button[type="submit"]'); if (btn) btn.disabled = true;
      setMsg('#dk-login-msg', '');
      Auth.login(em, pw).then(function (u) { if (btn) btn.disabled = false; f.reset(); finishLogin(u); })
        .catch(function (err) {
          if (btn) btn.disabled = false;
          setMsg('#dk-login-msg', (err && err.message) ? err.message : (typeof err === 'string' ? err : 'Não foi possível entrar.'), 'bad');
        });
    });
  }
  var gateCreateForm = $('#dk-create-form');
  if (gateCreateForm) {
    wireStrength(gateCreateForm);
    gateCreateForm.addEventListener('input', function (e) { if (e.target && e.target.name) setFieldError(gateCreateForm, e.target.name, ''); });
    gateCreateForm.addEventListener('submit', function (e) {
      e.preventDefault(); clearFormErrors(gateCreateForm);
      var f = gateCreateForm, ok = true;
      var nome = f.elements.nome.value.trim(), em = f.elements.email.value.trim().toLowerCase(), pw = f.elements.senha.value, pw2 = f.elements.senha2.value;
      if (nome.split(/\s+/).filter(Boolean).length < 2) { setFieldError(f, 'nome', 'Informe nome e sobrenome.'); ok = false; }
      if (!Auth.validEmail(em)) { setFieldError(f, 'email', 'Digite um e-mail válido.'); ok = false; }
      if (pw.length < 8) { setFieldError(f, 'senha', 'Use ao menos 8 caracteres.'); ok = false; }
      if (pw2 !== pw) { setFieldError(f, 'senha2', 'As senhas não coincidem.'); ok = false; }
      if (!ok) return;
      var btn = f.querySelector('button[type="submit"]'); if (btn) { btn.disabled = true; btn.textContent = 'Criando conta…'; }
      setMsg('#dk-create-msg', '');
      Auth.register({ nome: nome, email: em, senha: pw }).then(function (u) {
        if (btn) { btn.disabled = false; btn.textContent = 'Criar conta e continuar'; }
        f.reset(); finishLogin(u);
      }).catch(function (err) {
        if (btn) { btn.disabled = false; btn.textContent = 'Criar conta e continuar'; }
        var m = (err && err.message) ? err.message : (typeof err === 'string' ? err : 'Não foi possível criar a conta.');
        if (/e-mail/i.test(m)) setFieldError(f, 'email', m); else setMsg('#dk-create-msg', m, 'bad');
      });
    });
  }

  /* ---------- formulário de registro + montador ---------- */
  var builder = { built: false, rows: {}, qty: {}, total: 0, target: 20, authorRating: 0 };
  function shortVersao(v) {
    v = String(v || '');
    var m = v.match(/^Ver\.\s*(\d+\.\d+)/); if (m) return 'Ver. ' + m[1];
    return v || 'Joano TCG';
  }
  function maxCopies(arquivo) { return Store.copyLimit(arquivo); }
  function valOf(arquivo) { var c = byFile[arquivo]; return (c && c.tipo === 'Personagem' && c.valor != null) ? c.valor : null; }
  function valueUsed(v) { var n = 0; Object.keys(builder.qty).forEach(function (f) { if (valOf(f) === v) n += builder.qty[f]; }); return n; }
  function renderValueLimits() {
    var el = $('#dk-valor-limits'); if (!el) return;
    el.innerHTML = [2, 3, 4, 5].map(function (v) {
      var l = Store.valueLimit(v), u = valueUsed(v);
      return '<span class="dk-vl-chip' + (u >= l ? ' full' : '') + '">Valor ' + v + ': ' + u + '/' + l + '</span>';
    }).join('') + '<span class="dk-vl-chip free">Valor 0, 1 e armas: sem limite</span>';
  }
  /* Checklist da conta e do deck; habilita "Publicar deck" só quando tudo está ok */
  function refreshReqs() {
    var f = $('#dk-deck-form'), btn = $('#dk-publish-btn'); if (!f || !btn) return;
    var u = user(), st = (u && Auth.accountStatus) ? Auth.accountStatus(u) : null;
    var acc = [['E-mail confirmado', !!(st && st.emailVerificado)], ['Foto de perfil', !!(st && st.fotoOk)], ['Nome no perfil', !!(st && st.nomeOk)]];
    var nome = (f.elements.nome.value || '').trim(), est = (f.elements.estrategia.value || '').trim();
    var deck = [['Nome do deck (mínimo 3 letras)', nome.length >= 3], ['Estratégia preenchida', est.length > 0 && est.length <= 180],
      ['Exatamente ' + builder.target + ' cartas (você tem ' + builder.total + ')', builder.total === builder.target], ['Sua nota de 1 a 5 estrelas', !!builder.authorRating]];
    function li(r) { return '<li class="dk-req ' + (r[1] ? 'ok' : 'no') + '"><span aria-hidden="true">' + (r[1] ? '✓' : '○') + '</span> ' + esc(r[0]) + '</li>'; }
    var ac = $('#dk-form-account-checklist'); if (ac) ac.innerHTML = '<ul class="dk-req-list">' + acc.map(li).join('') + '</ul>';
    var dc = $('#dk-deck-checklist'); if (dc) dc.innerHTML = deck.map(li).join('');
    var accOk = acc.every(function (r) { return r[1]; });
    var acts = $('#dk-form-account-actions'); if (acts) acts.hidden = accOk;
    var ov = $('#dk-form-open-verify'), op = $('#dk-form-open-profile');
    if (ov) ov.hidden = !!(st && st.emailVerificado); if (op) op.hidden = !!(st && st.fotoOk && st.nomeOk);
    btn.disabled = !(accOk && deck.every(function (r) { return r[1]; })) || btn.textContent === 'Publicando…';
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest('#dk-form-open-profile, #dk-form-open-verify')) location.href = 'conta.html';
  });
  function updateCounter() {
    if (!builder.built) return;
    builder.total = Object.keys(builder.qty).reduce(function (n, k) { return n + builder.qty[k]; }, 0);
    var cnt = $('#dk-deck-count'), tgt = $('#dk-deck-target'), box = $('#dk-deck-counter'), msg = $('#dk-builder-msg');
    if (cnt) cnt.textContent = builder.total;
    if (tgt) tgt.textContent = builder.target;
    if (box) { box.classList.toggle('over', builder.total > builder.target); box.classList.toggle('ok', builder.total === builder.target); }
    Object.keys(builder.rows).forEach(function (f) {
      var q = builder.qty[f] || 0, lim = maxCopies(f), row = builder.rows[f];
      if (!row) return;
      var span = row.querySelector('[data-qty]'); if (span) span.textContent = q;
      var minus = row.querySelector('[data-d="-1"]'), plus = row.querySelector('[data-d="1"]');
      if (minus) minus.disabled = q <= 0;
      var vv = valOf(f), vl = vv == null ? 0 : Store.valueLimit(vv);
      if (plus) plus.disabled = q >= lim || (vl && valueUsed(vv) >= vl);
      row.classList.toggle('on', q > 0);
    });
    if (msg) {
      msg.className = 'dk-builder-msg';
      if (builder.total === builder.target) msg.textContent = '✓ Deck completo: ' + builder.total + '/' + builder.target + ' cartas. Dê sua nota e publique.';
      else if (builder.total > builder.target) { msg.classList.add('error'); msg.textContent = 'O deck passou do limite do formato (' + builder.target + ' cartas). Tire ' + (builder.total - builder.target) + '.'; }
      else msg.textContent = 'Faltam ' + (builder.target - builder.total) + (builder.target - builder.total === 1 ? ' carta' : ' cartas') + ' para fechar o deck de ' + builder.target + '.';
    }    renderValueLimits();
    refreshReqs();
  }
  function flashBuilder(text) {
    var msg = $('#dk-builder-msg'); if (!msg) return;
    msg.className = 'dk-builder-msg error'; msg.textContent = text;
    clearTimeout(flashBuilder.t);
    flashBuilder.t = setTimeout(updateCounter, 1800);
  }
  function applyBuilderFilter() {
    if (!builder.built) return;
    var qq = ($('#dk-card-search') && $('#dk-card-search').value || '').trim().toLowerCase();
    var exp = $('#dk-card-exp') ? $('#dk-card-exp').value : '';
    var typ = $('#dk-card-type') ? $('#dk-card-type').value : '';
    var val = $('#dk-card-val') ? $('#dk-card-val').value : '';
    var ra = $('#dk-card-raca') ? $('#dk-card-raca').value : '', cl = $('#dk-card-classe') ? $('#dk-card-classe').value : '', hb = $('#dk-card-hab') ? $('#dk-card-hab').value : '';
    var shown = 0;
    CARDS.forEach(function (c) {
      var row = builder.rows[c.arquivo]; if (!row) return;
      var okx = (!ra || c.raca === ra) && (!cl || String(c.categoria || '').split('/').some(function (x) { return x.trim() === cl; })) && (!hb || (hb === 'com' ? !!c.habilidade : !c.habilidade));
      var ok = okx && (!qq || String(c.nome).toLowerCase().indexOf(qq) >= 0) &&
        (!exp || shortVersao(c.versao) === exp) && (!typ || c.tipo === typ) &&
        (!val || (val === 'arma' ? (c.tipo !== 'Personagem' || c.valor == null) : (c.tipo === 'Personagem' && String(c.valor) === val)));
      row.hidden = !ok; if (ok) shown++;
    });
    var empty = $('#dk-builder-empty'); if (empty) empty.hidden = shown > 0;
  }
  function buildBuilderOnce() {
    if (builder.built) return;
    var list = $('#dk-builder-list'), expSel = $('#dk-card-exp'); if (!list) return;
    var exps = [];
    CARDS.forEach(function (c) { var v = shortVersao(c.versao); if (exps.indexOf(v) < 0) exps.push(v); });
    exps.sort();
    var rs = $('#dk-card-raca'), cs = $('#dk-card-classe'), rl = [], cl2 = [];
    CARDS.forEach(function (c) { if (c.tipo !== 'Personagem') return; if (c.raca && rl.indexOf(c.raca) < 0) rl.push(c.raca); String(c.categoria || '').split('/').forEach(function (x) { x = x.trim(); if (x && cl2.indexOf(x) < 0) cl2.push(x); }); });
    if (rs) rl.sort().forEach(function (v) { var o = document.createElement('option'); o.value = v; o.textContent = v; rs.appendChild(o); });
    if (cs) cl2.sort().forEach(function (v) { var o = document.createElement('option'); o.value = v; o.textContent = v; cs.appendChild(o); });
    if (expSel) exps.forEach(function (v) { var o = document.createElement('option'); o.value = v; o.textContent = v; expSel.appendChild(o); });
    list.innerHTML = CARDS.map(function (c) {
      var lim = maxCopies(c.arquivo);
      var meta = [shortVersao(c.versao), c.tipo, c.categoria, (c.tipo === 'Personagem' && c.valor != null) ? ('valor ' + c.valor) : ''].filter(Boolean).join(' · ');
      return '<li class="dk-card-row" data-arquivo="' + esc(c.arquivo) + '">' +
        '<img class="dk-card-mini" src="' + cardSrc(c.arquivo) + '" alt="" loading="lazy" width="36" height="64">' +
        '<div class="dk-card-line"><b>' + esc(c.nome) + '</b><small>' + esc(meta) + '</small><small>máx. ' + lim + (lim === 1 ? ' cópia' : ' cópias') + '</small></div>' +
        '<div class="dk-card-qty"><button type="button" data-d="-1" aria-label="Tirar uma cópia de ' + esc(c.nome) + '" disabled>−</button><span data-qty>0</span><button type="button" data-d="1" aria-label="Pôr uma cópia de ' + esc(c.nome) + '">+</button></div>' +
        '</li>';
    }).join('') + '<li class="dk-builder-empty" id="dk-builder-empty" hidden>Nenhuma carta encontrada com essa busca/filtro.</li>';
    CARDS.forEach(function (c) { builder.rows[c.arquivo] = list.querySelector('[data-arquivo="' + (window.CSS && CSS.escape ? CSS.escape(c.arquivo) : c.arquivo) + '"]'); });
    builder.built = true;
    updateCounter();
  }
  function resetForm() {
    var f = $('#dk-deck-form'); if (!f) return;
    f.reset(); clearFormErrors(f);
    builder.qty = {}; builder.authorRating = 0;
    var radios = $$('input[name="formato"]', f); if (radios[0]) radios[0].checked = true;
    if (radios[1]) radios[1].checked = false;
    builder.target = 20;
    paintAuthorStars(0);
    var rr = $('#dk-author-rating-read'); if (rr) rr.textContent = 'Sua nota: —';
    var cnt = $('#dk-strategy-count'); if (cnt) cnt.textContent = '0/180 caracteres';
    var ps = $('#dk-publish-status'); if (ps) { ps.textContent = ''; ps.className = 'form-status'; }
    var se = $('#dk-card-search'), ex = $('#dk-card-exp'), ty = $('#dk-card-type'), va = $('#dk-card-val');
    ['#dk-card-val', '#dk-card-raca', '#dk-card-classe', '#dk-card-hab'].forEach(function (i) { var e = $(i); if (e) e.value = ''; });
    if (se) se.value = ''; if (ex) ex.value = ''; if (ty) ty.value = '';
    applyBuilderFilter();
    updateCounter();
  }
  function paintAuthorStars(n) {
    setTimeout(refreshReqs, 0);
    $$('#dk-author-stars [data-star]').forEach(function (b) { b.classList.toggle('on', +b.dataset.star <= n); b.setAttribute('aria-pressed', (+b.dataset.star === n) ? 'true' : 'false'); });
  }
  /* Deck de campeão de torneio: dados vindos da tela de torneios (sessionStorage) */
  var CHAMP_KEY = 'joano-campeao-pend';
  function pendChamp() { try { var c = JSON.parse(sessionStorage.getItem(CHAMP_KEY) || 'null'); return c && c.torneio && c.local ? c : null; } catch (e) { return null; } }
  function applyChampBanner() {
    var b = $('#dk-champ-banner'); if (!b) return; var c = pendChamp();
    if (!c) { b.hidden = true; b.innerHTML = ''; return; }
    b.hidden = false;
    b.innerHTML = (c.foto ? '<img src="' + esc(c.foto) + '" alt="" width="56" height="56">' : '<i>🏆</i>') + '<div><b>Registrando o deck do campeão</b><span>' + esc(c.vencedor || '') + ' · ' + esc(c.torneio) + ' · ' + esc(c.local) + '</span></div><button type="button" class="btn btn-ghost btn-sm" data-champ-cancel>Não é deck de campeão</button>';
    var n = $('#dk-deck-name'), r = $('#dk-results');
    if (n && !n.value && c.vencedor) n.value = ('Deck de ' + c.vencedor).slice(0, 60);
    if (r && !r.value) r.value = ('Campeão de ' + c.torneio).slice(0, 120);
  }
  document.addEventListener('click', function (e) { if (e.target.closest('[data-champ-cancel]')) { try { sessionStorage.removeItem(CHAMP_KEY); } catch (x) {} applyChampBanner(); } });
  function openForm() {
    var u = user();
    if (!u) { pendingAfterLogin = { action: 'register' }; openAuth('login'); return; }
    if (authModal) authModal.hidden = true;
    if (!formModal) return;
    formModal.hidden = false; document.body.style.overflow = 'hidden';
    buildBuilderOnce();
    applyChampBanner();
    updateCounter();
    setTimeout(function () { var n = $('#dk-deck-name'); if (n) { try { n.focus({ preventScroll: true }); } catch (e) { n.focus(); } } }, 60);
  }
  var regBtn = $('#dk-register-btn');
  if (regBtn) regBtn.addEventListener('click', function () {
    if (user()) openForm();
    else { pendingAfterLogin = { action: 'register' }; openAuth('login'); }
  });
  var deckForm = $('#dk-deck-form');
  if (deckForm) {
    deckForm.addEventListener('input', function (e) {
      setTimeout(refreshReqs, 0);
      if (e.target && e.target.name) setFieldError(deckForm, e.target.name, '');
      if (e.target && e.target.id === 'dk-deck-strategy') {
        var c = $('#dk-strategy-count'); if (c) c.textContent = e.target.value.length + '/180 caracteres';
      }
      if (e.target && e.target.name === 'formato') {
        builder.target = +e.target.value === 50 ? 50 : 20;
        updateCounter();
      }
    });
    $$('#dk-author-stars [data-star]').forEach(function (b) {
      b.addEventListener('click', function () {
        builder.authorRating = +b.dataset.star;
        paintAuthorStars(builder.authorRating);
        var rr = $('#dk-author-rating-read'); if (rr) rr.textContent = 'Sua nota: ' + builder.authorRating + ' de 5 ★';
      });
    });
    var blist = $('#dk-builder-list');
    if (blist) blist.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-d]'); if (!btn) return;
      var row = btn.closest('.dk-card-row'); if (!row) return;
      var f = row.dataset.arquivo, step = +btn.dataset.d, q = builder.qty[f] || 0, lim = maxCopies(f);
      if (step > 0) {
        if (q >= lim) { flashBuilder('Limite de ' + lim + (lim === 1 ? ' cópia' : ' cópias') + ' por carta atingido em “' + ((byFile[f] && byFile[f].nome) || f) + '”.'); return; }
        var vv2 = valOf(f), vl2 = vv2 == null ? 0 : Store.valueLimit(vv2);
        if (vl2 && valueUsed(vv2) >= vl2) { flashBuilder('Limite de cartas de valor ' + vv2 + ': máximo ' + vl2 + '.'); return; }
        if (builder.total >= builder.target) { flashBuilder('Limite do formato: ' + builder.target + ' cartas. Tire uma carta ou mude para Longa (50).'); return; }
        builder.qty[f] = q + 1;
      } else {
        if (q <= 0) return;
        builder.qty[f] = q - 1; if (!builder.qty[f]) delete builder.qty[f];
      }
      updateCounter();
    });
    ['#dk-card-search', '#dk-card-exp', '#dk-card-type', '#dk-card-val', '#dk-card-raca', '#dk-card-classe', '#dk-card-hab'].forEach(function (sel) {
      var el = $(sel); if (el) { el.addEventListener('input', applyBuilderFilter); el.addEventListener('change', applyBuilderFilter); }
    });
    deckForm.addEventListener('submit', function (e) {
      e.preventDefault(); clearFormErrors(deckForm);
      var ps = $('#dk-publish-status'); if (ps) { ps.textContent = ''; ps.className = 'form-status'; }
      var nome = deckForm.elements.nome.value.trim(), est = deckForm.elements.estrategia.value.trim();
      var resultados = deckForm.elements.resultados ? deckForm.elements.resultados.value.trim() : '';
      var faltas = [];
      if (nome.length < 3) { setFieldError(deckForm, 'nome', 'Dê um nome ao deck (mínimo 3 caracteres).'); faltas.push('nome do deck'); }
      if (est.length > 180) { setFieldError(deckForm, 'estrategia', 'Máximo de 180 caracteres.'); faltas.push('estratégia curta (até 180 caracteres)'); }
      if (!est) { setFieldError(deckForm, 'estrategia', 'Escreva a estratégia/descrição curta.'); faltas.push('estratégia'); }
      if (builder.total !== builder.target) faltas.push('fechar o deck em ' + builder.target + ' cartas (está com ' + builder.total + ')');
      if (!builder.authorRating) faltas.push('escolher sua nota de 1 a 5 estrelas');
      if (faltas.length) {
        if (ps) { ps.className = 'form-status bad'; ps.textContent = 'Falta: ' + faltas.join('; ') + '.'; }
        return;
      }
      var btn = $('#dk-publish-btn'); if (btn) { btn.disabled = true; btn.textContent = 'Publicando…'; }
      var cartas = Object.keys(builder.qty).filter(function (k) { return builder.qty[k] > 0; }).map(function (k) { return { arquivo: k, qtd: builder.qty[k] }; });
      Store.createDeck({ nome: nome, estrategia: est, formato: builder.target, cartas: cartas, notaAutor: builder.authorRating, resultados: resultados, campeao: pendChamp() })
        .then(function (deck) {
          var hadChamp = !!pendChamp(); try { sessionStorage.removeItem(CHAMP_KEY); } catch (x) {}
          if (btn) { btn.disabled = false; btn.textContent = 'Publicar deck'; }
          closeModal('form'); resetForm();
          refreshMyCount();
          toast(deck && deck.semSelo ? 'Deck publicado, mas o selo de campeão ainda não está ativo no servidor.' : hadChamp ? 'Deck do campeão publicado com o selo de campeão!' : 'Deck publicado! Ele é público e já aparece na lista.');
          if (('#deck=' + encodeURIComponent(deck.id)) === location.hash) renderDetail(deck.id, { track: false });
          else location.hash = 'deck=' + encodeURIComponent(deck.id);
        }).catch(function (err) {
          if (btn) { btn.disabled = false; btn.textContent = 'Publicar deck'; }
          if (ps) { ps.className = 'form-status bad'; ps.textContent = friendlyErr((err && err.message) ? err.message : (typeof err === 'string' ? err : '')); }
        });
    });
    var cancel = deckForm.querySelector('[data-dk-close="form"]');
  }

  function friendlyErr(m) {
    m = String(m || '');
    if (/row-level|violates|policy|42501|permission|403/i.test(m)) return 'Não foi possível publicar. Confirme se seu e-mail está confirmado e se o perfil tem nome e foto (veja a lista no topo da página).';
    if (/jwt|token|expired|401/i.test(m)) return 'Sua sessão expirou. Saia, entre de novo e tente publicar outra vez.';
    if (/exatamente|cartas/i.test(m)) return m;
    return m || 'Não foi possível publicar o deck. Tente de novo em instantes.';
  }
  /* ---------- init ---------- */
  updateHeaderUser();
  route();
  refreshMyCount();
  window.JoanoDecksUI = {
    openAuth: openAuth, openForm: openForm, finishLogin: finishLogin, refresh: route, refreshList: renderList, refreshMyCount: refreshMyCount,
    simulateGoogle: function (profile) { return Auth.loginWithGoogle(profile).then(finishLogin); }
  };
})();
