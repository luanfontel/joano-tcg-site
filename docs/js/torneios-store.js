/* Torneios oficiais (Competitivo) no Supabase: enviar para aprovação, listar aprovados, aprovar/recusar. */
(function () {
  'use strict';
  var SEL = 'id,owner_id,nome,local_tipo,local_nome,organizador,inicio,formato,jogadores,campeao_nome,banidas,status,motivo,criado_em,deck_id,deck:decks(id,nome,deck_cards(arquivo,qtd))';
  function token() {
    try { return Promise.resolve(window.JoanoAuth && JoanoAuth.getAccessToken ? JoanoAuth.getAccessToken() : '').then(function (t) { return t || ''; }).catch(function () { return ''; }); }
    catch (e) { return Promise.resolve(''); }
  }
  function enabled() { return !!(window.SUPABASE_URL && window.SUPABASE_ANON_KEY); }
  function friendly(t, status) {
    var j = null; try { j = JSON.parse(t); } catch (e) { j = null; }
    var m = String((j && (j.message || j.hint || j.details)) || t || status);
    if (/row-level security/i.test(m)) return 'Ação bloqueada: entre na conta, com e-mail confirmado e perfil completo (nome e foto).';
    if (/relation .*torneios|schema cache|Could not find/i.test(m)) return 'O Competitivo ainda não foi ativado no servidor (falta rodar competitivo.sql).';
    return 'Servidor: ' + m;
  }
  function req(path, opts, tok) {
    opts = opts || {};
    return fetch(window.SUPABASE_URL + '/rest/v1' + path, {
      method: opts.method || 'GET',
      headers: Object.assign({ apikey: window.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + (tok || window.SUPABASE_ANON_KEY), 'Content-Type': 'application/json', Accept: 'application/json' }, opts.headers || {}),
      body: opts.body != null ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(friendly(t, r.status)); });
      if (r.status === 204) return null;
      return r.text().then(function (t) { return t ? JSON.parse(t) : null; });
    });
  }
  function clean(s, n) { return String(s == null ? '' : s).replace(/[<>]/g, '').trim().slice(0, n); }
  window.JoanoComp = {
    enabled: enabled,
    listApproved: function () { return req('/torneios?status=eq.aprovado&order=inicio.desc.nullslast,criado_em.desc&limit=300&select=' + SEL); },
    /* Meus envios (e, para admin, todos os pendentes/recusados) */
    listOthers: function () { return token().then(function (t) { if (!t) return []; return req('/torneios?status=in.(pendente,recusado)&order=criado_em.desc&limit=200&select=' + SEL, null, t); }); },
    submit: function (p) {
      return token().then(function (t) {
        if (!t) throw new Error('Entre na sua conta para enviar o torneio para aprovação.');
        var body = {
          nome: clean(p.nome, 80), local_tipo: p.localTipo === 'evento' ? 'evento' : 'loja', local_nome: clean(p.localNome, 80),
          organizador: clean(p.organizador, 60), inicio: /^\d{4}-\d{2}-\d{2}/.test(p.inicio || '') ? String(p.inicio).slice(0, 10) : null,
          formato: clean(p.formato, 30) || null, jogadores: Math.max(2, Math.min(1024, +p.jogadores || 2)), campeao_nome: clean(p.campeao, 60),
          deck_id: p.deckId || null, banidas: (p.banidas || []).map(function (b) { return clean(b, 60); }).filter(Boolean).slice(0, 10)
        };
        return req('/torneios', { method: 'POST', body: body, headers: { Prefer: 'return=representation' } }, t).then(function (r) { return r && r[0]; });
      });
    },
    listScheduled: function () { return req('/torneios?status=eq.agendado&order=inicio.asc.nullslast&limit=50&select=' + SEL + ',descricao'); },
    /* Staff: todos os torneios (inclui rascunhos) */
    staffList: function () { return token().then(function (t) { if (!t) return []; return req('/torneios?order=criado_em.desc&limit=300&select=' + SEL + ',descricao,aprovado_em', null, t); }); },
    staffSave: function (id, p) {
      return token().then(function (t) {
        if (!t) throw new Error('Entre como Staff.');
        var st = ['rascunho', 'agendado', 'aprovado', 'pendente', 'recusado'].indexOf(p.status) >= 0 ? p.status : 'rascunho';
        var body = {
          nome: clean(p.nome, 80), local_tipo: p.localTipo === 'evento' ? 'evento' : 'loja', local_nome: clean(p.localNome, 80),
          organizador: clean(p.organizador, 60), inicio: /^\d{4}-\d{2}-\d{2}/.test(p.inicio || '') ? String(p.inicio).slice(0, 10) : null,
          formato: clean(p.formato, 30) || null, jogadores: p.jogadores ? Math.max(2, Math.min(1024, +p.jogadores || 2)) : null,
          campeao_nome: clean(p.campeao, 60) || null, descricao: clean(p.descricao, 500) || null, status: st,
          banidas: (p.banidas || []).map(function (b) { return clean(b, 60); }).filter(Boolean).slice(0, 10)
        };
        if (st === 'aprovado') body.aprovado_em = new Date().toISOString();
        if (id) return req('/torneios?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: body, headers: { Prefer: 'return=representation' } }, t)
          .then(function (r) { if (!r || !r.length) throw new Error('Sem permissão para editar (só Staff).'); return r[0]; });
        delete body.aprovado_em;
        return req('/torneios', { method: 'POST', body: body, headers: { Prefer: 'return=representation' } }, t).then(function (r) { return r && r[0]; });
      });
    },
    staffRemove: function (id) {
      return token().then(function (t) {
        if (!t) throw new Error('Entre como Staff.');
        return req('/torneios?id=eq.' + encodeURIComponent(id), { method: 'DELETE', headers: { Prefer: 'return=representation' } }, t)
          .then(function (r) { if (!r || !r.length) throw new Error('Sem permissão para excluir (só Staff).'); return true; });
      });
    },
    setStatus: function (id, status, motivo) {
      return token().then(function (t) {
        if (!t) throw new Error('Entre como administrador.');
        return req('/torneios?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: { status: status, motivo: clean(motivo, 300) || null, aprovado_em: status === 'aprovado' ? new Date().toISOString() : null }, headers: { Prefer: 'return=representation' } }, t)
          .then(function (r) { if (!r || !r.length) throw new Error('Sem permissão para aprovar (só administradores).'); return r[0]; });
      });
    }
  };
})();
