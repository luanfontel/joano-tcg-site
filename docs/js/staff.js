/* Painel Staff (staff.html) — noindex. Torneios (rascunho/agendado/publicado), decks da comunidade e registro de campeões.
   A proteção real fica no Supabase (RLS + is_admin()); aqui só mostramos o painel a quem o servidor confirmou como Staff. */
(function () {
  'use strict';
  var root = document.getElementById('st-root'); if (!root) return;
  var Auth = window.JoanoAuth, Store = window.JoanoDecks, Comp = window.JoanoComp;
  var S = { tab: 'torneios', torneios: [], decks: [], edit: null, editDeck: null, msg: '', busy: false };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function norm(e) { return String(e == null ? '' : e).trim().toLowerCase(); }
  function user() { try { return Auth && Auth.currentUser ? Auth.currentUser() : null; } catch (e) { return null; } }
  function isStaff(u) {
    if (!u) return false;
    var raw = window.ADMIN_EMAILS || [], l = Array.isArray(raw) ? raw : String(raw).split(',');
    return l.some(function (e) { return norm(e) === norm(u.email); });
  }
  function fmt(d) { if (!d) return ''; var x = new Date(String(d).slice(0, 10) + 'T12:00:00'); return isNaN(x) ? '' : x.toLocaleDateString('pt-BR'); }
  var STATUS = { rascunho: 'Rascunho', agendado: 'Agendado', aprovado: 'Publicado', pendente: 'Pendente', recusado: 'Recusado' };

  function denied(logged) {
    root.innerHTML = '<div class="dkd-box st-denied"><h2>PAINEL STAFF</h2><p class="lead">' + (logged ? 'Esta conta não é Staff.' : 'Entre com uma conta Staff para ver o painel.') + '</p>' +
      '<div class="st-row"><a class="btn btn-red" href="' + (logged ? 'index.html' : 'entrar.html?next=staff.html') + '">' + (logged ? 'Voltar ao site' : 'Entrar') + '</a></div></div>';
  }
  function toast(t, bad) { S.msg = t; S.bad = !!bad; var m = document.getElementById('st-msg'); if (m) { m.textContent = t; m.className = 'st-msg' + (bad ? ' bad' : ' ok'); } }

  /* ---------- torneios ---------- */
  function tRow(t) {
    return '<li class="st-item"><div><b>' + esc(t.nome) + '</b> <span class="st-badge ' + esc(t.status) + '">' + esc(STATUS[t.status] || t.status) + '</span>' +
      '<small>' + esc(t.local_nome) + ' · ' + esc(t.organizador) + (t.inicio ? ' · ' + fmt(t.inicio) : '') + (t.campeao_nome ? ' · 🏆 ' + esc(t.campeao_nome) : '') + '</small></div>' +
      '<div class="st-acts"><button class="btn btn-ghost btn-sm" data-st="t-edit" data-id="' + esc(t.id) + '">Editar</button>' +
      '<button class="btn btn-ghost btn-sm st-danger" data-st="t-del" data-id="' + esc(t.id) + '">Excluir</button></div></li>';
  }
  function tForm() {
    var t = S.edit || {};
    function v(k) { return esc(t[k] == null ? '' : t[k]); }
    function sel(k, val, label) { return '<option value="' + val + '"' + ((t[k] || (k === 'status' ? 'rascunho' : 'loja')) === val ? ' selected' : '') + '>' + label + '</option>'; }
    return '<form class="st-form" id="st-tform" novalidate><h3>' + (t.id ? 'Editar torneio' : 'Novo torneio') + '</h3>' +
      '<div class="st-grid">' +
      '<label class="st-c2">Nome do torneio<input name="nome" maxlength="80" required value="' + v('nome') + '"></label>' +
      '<label>Onde<select name="local_tipo">' + sel('local_tipo', 'loja', 'Loja') + sel('local_tipo', 'evento', 'Evento') + '</select></label>' +
      '<label>Nome do local<input name="local_nome" maxlength="80" required value="' + v('local_nome') + '"></label>' +
      '<label>Organizador<input name="organizador" maxlength="60" required value="' + v('organizador') + '"></label>' +
      '<label>Data<input type="date" name="inicio" value="' + esc(String(t.inicio || '').slice(0, 10)) + '"></label>' +
      '<label>Formato<input name="formato" maxlength="30" placeholder="Ex.: Suíço, 20 cartas" value="' + v('formato') + '"></label>' +
      '<label>Nº de jogadores<input type="number" name="jogadores" min="2" max="1024" value="' + v('jogadores') + '"></label>' +
      '<label class="st-c2">Descrição (opcional)<textarea name="descricao" maxlength="500" rows="2">' + v('descricao') + '</textarea></label>' +
      '<label>Situação<select name="status">' + sel('status', 'rascunho', 'Rascunho (só a equipe vê)') + sel('status', 'agendado', 'Agendado (aparece como próximo torneio)') + sel('status', 'aprovado', 'Publicado (com campeão, entra no ranking)') + '</select></label>' +
      '<label>Campeão (para Publicado)<input name="campeao" maxlength="60" value="' + v('campeao_nome') + '"></label>' +
      '<label class="st-c2">Cartas banidas (separe por vírgula)<input name="banidas" value="' + esc((t.banidas || []).join(', ')) + '"></label>' +
      '</div><div class="st-row"><button class="btn btn-red" type="submit">' + (t.id ? 'Salvar alterações' : 'Salvar torneio') + '</button>' +
      (t.id ? '<button class="btn btn-ghost" type="button" data-st="t-cancel">Cancelar edição</button>' : '') + '</div></form>';
  }
  function tabTorneios() {
    var drafts = S.torneios.filter(function (t) { return t.status === 'rascunho'; }), sch = S.torneios.filter(function (t) { return t.status === 'agendado'; }),
      pend = S.torneios.filter(function (t) { return t.status === 'pendente'; }), pub = S.torneios.filter(function (t) { return t.status === 'aprovado' || t.status === 'recusado'; });
    function grp(title, l) { return l.length ? '<h4 class="st-h">' + title + ' <small>(' + l.length + ')</small></h4><ul class="st-list">' + l.map(tRow).join('') + '</ul>' : ''; }
    return '<div class="dkd-box">' + tForm() + '</div><div class="dkd-box">' +
      (S.torneios.length ? grp('Rascunhos', drafts) + grp('Agendados', sch) + grp('Enviados pela comunidade (aguardando)', pend) + grp('Publicados e recusados', pub) : '<p class="st-empty">Nenhum torneio ainda. Crie o primeiro acima.</p>') + '</div>';
  }

  /* ---------- decks ---------- */
  function tabDecks() {
    var d = S.editDeck;
    var form = d ? '<form class="st-form" id="st-dform" novalidate><h3>Editar deck</h3><div class="st-grid">' +
      '<label class="st-c2">Nome<input name="nome" maxlength="60" required value="' + esc(d.nome) + '"></label>' +
      '<label class="st-c2">Estratégia (até 180)<textarea name="estrategia" maxlength="180" rows="2">' + esc(d.estrategia) + '</textarea></label>' +
      '<label class="st-c2">Resultados<input name="resultados" maxlength="120" value="' + esc(d.resultados || '') + '"></label></div>' +
      '<div class="st-row"><button class="btn btn-red" type="submit">Salvar deck</button><button class="btn btn-ghost" type="button" data-st="d-cancel">Cancelar</button></div></form>' : '';
    return (form ? '<div class="dkd-box">' + form + '</div>' : '') + '<div class="dkd-box"><h3>Decks da comunidade <small>(' + S.decks.length + ')</small></h3>' +
      (S.decks.length ? '<ul class="st-list">' + S.decks.map(function (k) {
        return '<li class="st-item"><div><b>' + esc(k.nome) + '</b>' + (k.campeao ? ' <span class="st-badge aprovado">🏆 Campeão</span>' : '') + '<small>por ' + esc(k.autor) + ' · ' + esc(k.totalCartas) + ' cartas · ' + fmt(k.criadoEm) + '</small></div>' +
          '<div class="st-acts"><a class="btn btn-ghost btn-sm" href="decks.html#deck=' + esc(k.id) + '">Abrir</a><button class="btn btn-ghost btn-sm" data-st="d-edit" data-id="' + esc(k.id) + '">Editar</button>' +
          '<button class="btn btn-ghost btn-sm st-danger" data-st="d-del" data-id="' + esc(k.id) + '">Excluir</button></div></li>';
      }).join('') + '</ul>' : '<p class="st-empty">Nenhum deck.</p>') +
      '<p class="st-note">Excluir remove só o deck montado e as avaliações dele. As cartas do jogo não são afetadas.</p></div>';
  }

  /* ---------- campeões ---------- */
  function tabCampeoes() {
    var opts = '<option value="">— preencher à mão —</option>' + S.torneios.filter(function (t) { return t.status !== 'rascunho'; }).map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.nome) + (t.inicio ? ' (' + fmt(t.inicio) + ')' : '') + '</option>'; }).join('');
    return '<div class="dkd-box"><form class="st-form" id="st-cform" novalidate><h3>Registrar deck de campeão</h3>' +
      '<p class="st-note">Preencha os dados do título e siga para montar o deck de 20 cartas do campeão. Ele entra com o selo 🏆 e aparece no Competitivo.</p><div class="st-grid">' +
      '<label class="st-c2">Copiar dados de um torneio<select id="st-cpick">' + opts + '</select></label>' +
      '<label class="st-c2">Torneio<input name="torneio" maxlength="80" required></label>' +
      '<label>Local<input name="local" maxlength="80" required></label><label>Organizador<input name="organizador" maxlength="60"></label>' +
      '<label>Data<input type="date" name="data" value="' + new Date().toISOString().slice(0, 10) + '"></label><label>Campeão (nome)<input name="vencedor" maxlength="60" required></label>' +
      '<label class="st-c2">Foto do campeão (endereço da imagem, opcional)<input name="foto" type="url" placeholder="https://…"></label>' +
      '<label class="st-c2">Cartas banidas (vírgula)<input name="banidas"></label>' +
      '<label class="st-chk"><input type="checkbox" name="oficial" checked> Torneio oficial</label></div>' +
      '<div class="st-row"><button class="btn btn-red" type="submit">Continuar e montar o deck →</button></div></form></div>';
  }

  function view() {
    var tabs = [['torneios', 'Torneios'], ['campeoes', 'Campeões'], ['decks', 'Decks da comunidade']];
    root.innerHTML = '<p class="st-hello">Staff: <b>' + esc((user() || {}).nome || '') + '</b> · <a href="competitivo.html">Ver Competitivo</a> · <a href="decks-meta.html">Painel do Meta</a></p>' +
      '<nav class="cp-tabs" aria-label="Painel Staff">' + tabs.map(function (t) { return '<button class="' + (S.tab === t[0] ? 'on' : '') + '" data-st="tab" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</nav>' +
      '<p class="st-msg' + (S.bad ? ' bad' : ' ok') + '" id="st-msg" role="status">' + esc(S.msg) + '</p>' +
      (S.tab === 'torneios' ? tabTorneios() : S.tab === 'decks' ? tabDecks() : tabCampeoes());
  }
  function load() {
    var u = user(); if (!u) { denied(false); return; }
    if (!isStaff(u)) { root.innerHTML = '<p class="lead">Verificando permissão…</p>'; clearTimeout(load.t); load.t = setTimeout(function () { var u2 = user(); if (!u2 || !isStaff(u2)) denied(!!u2); }, 2500); return; }
    clearTimeout(load.t);
    Promise.all([
      Comp && Comp.staffList ? Comp.staffList().catch(function (e) { toast(e.message, true); return []; }) : Promise.resolve([]),
      Store ? Store.listDecks({ sort: 'recent' }).catch(function () { return []; }) : Promise.resolve([])
    ]).then(function (r) { S.torneios = r[0] || []; S.decks = r[1] || []; view(); });
  }

  /* ---------- ações ---------- */
  function byId(l, id) { return l.filter(function (x) { return x.id === id; })[0]; }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-st]'); if (!b) return; var a = b.dataset.st, id = b.dataset.id;
    if (a === 'tab') { S.tab = b.dataset.t; S.msg = ''; view(); return; }
    if (a === 't-edit') { S.edit = byId(S.torneios, id) || null; S.tab = 'torneios'; view(); window.scrollTo(0, 0); return; }
    if (a === 't-cancel') { S.edit = null; view(); return; }
    if (a === 't-del') {
      var t = byId(S.torneios, id); if (!t || !confirm('Excluir o torneio "' + t.nome + '"? Não dá para desfazer.')) return;
      Comp.staffRemove(id).then(function () { S.msg = 'Torneio excluído.'; S.bad = false; load(); }).catch(function (er) { toast(er.message, true); });
      return;
    }
    if (a === 'd-edit') { S.editDeck = byId(S.decks, id) || null; view(); window.scrollTo(0, 0); return; }
    if (a === 'd-cancel') { S.editDeck = null; view(); return; }
    if (a === 'd-del') {
      var d = byId(S.decks, id); if (!d || !confirm('Excluir o deck "' + d.nome + '" da comunidade?\n\nSó o deck montado e as avaliações dele saem. As cartas do jogo não são afetadas. Não dá para desfazer.')) return;
      Store.deleteDeck(id).then(function () { S.msg = 'Deck excluído.'; S.bad = false; load(); }).catch(function (er) { toast(er.message, true); });
    }
  });
  root.addEventListener('change', function (e) {
    if (e.target.id !== 'st-cpick') return;
    var t = byId(S.torneios, e.target.value), f = document.getElementById('st-cform'); if (!t || !f) return;
    f.elements.torneio.value = t.nome || ''; f.elements.local.value = t.local_nome || ''; f.elements.organizador.value = t.organizador || '';
    if (t.inicio) f.elements.data.value = String(t.inicio).slice(0, 10); f.elements.vencedor.value = t.campeao_nome || ''; f.elements.banidas.value = (t.banidas || []).join(', ');
  });
  root.addEventListener('submit', function (e) {
    e.preventDefault(); var f = e.target;
    if (f.id === 'st-tform') {
      var q = f.elements, st = q.status.value;
      if (q.nome.value.trim().length < 2 || !q.local_nome.value.trim() || q.organizador.value.trim().length < 2) { toast('Preencha nome, local e organizador.', true); return; }
      if (st === 'aprovado' && !q.campeao.value.trim()) { toast('Para publicar, informe o campeão. Sem campeão, deixe como Agendado ou Rascunho.', true); return; }
      Comp.staffSave(S.edit && S.edit.id, { nome: q.nome.value, localTipo: q.local_tipo.value, localNome: q.local_nome.value, organizador: q.organizador.value, inicio: q.inicio.value, formato: q.formato.value, jogadores: q.jogadores.value, descricao: q.descricao.value, status: st, campeao: q.campeao.value, banidas: q.banidas.value.split(',') })
        .then(function () { S.msg = 'Torneio salvo como ' + (STATUS[st] || st).toLowerCase() + '.'; S.bad = false; S.edit = null; load(); })
        .catch(function (er) { toast(er.message, true); });
    } else if (f.id === 'st-dform' && S.editDeck) {
      var qd = f.elements;
      Store.updateDeck(S.editDeck.id, { nome: qd.nome.value, estrategia: qd.estrategia.value, resultados: qd.resultados.value })
        .then(function () { S.msg = 'Deck atualizado.'; S.bad = false; S.editDeck = null; load(); }).catch(function (er) { toast(er.message, true); });
    } else if (f.id === 'st-cform') {
      var c = f.elements; if (!c.torneio.value.trim() || !c.local.value.trim() || !c.vencedor.value.trim()) { toast('Informe torneio, local e nome do campeão.', true); return; }
      var pend = { torneio: c.torneio.value.trim().slice(0, 80), local: c.local.value.trim().slice(0, 80), organizador: c.organizador.value.trim().slice(0, 60), oficial: c.oficial.checked, data: c.data.value || new Date().toISOString().slice(0, 10), vencedor: c.vencedor.value.trim().slice(0, 60), foto: c.foto.value.trim(), emailHash: '', banidas: c.banidas.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 10) };
      try { sessionStorage.setItem('joano-campeao-pend', JSON.stringify(pend)); } catch (x) { /* ignore */ }
      location.href = 'decks.html#registrar';
    }
  });
  window.addEventListener('joano-auth-change', load);
  load();
})();
