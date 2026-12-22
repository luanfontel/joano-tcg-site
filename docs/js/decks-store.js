/* Decks da Comunidade — camada única de dados.
   Interface: listDecks, getDeck, createDeck, rateDeck, myDecks, metaStats.
   Adaptadores:
   - localStorage (padrão/fallback): semeia 4–5 decks de exemplo (window.DECKS) marcados como exemplo.
   - Supabase REST (fetch, sem biblioteca): ativado quando window.SUPABASE_URL e
     window.SUPABASE_ANON_KEY existirem em config.js (não coloque service_role no frontend).
     Tabelas: profiles (display_name, avatar_url), decks (owner_id -> profiles),
     deck_cards, ratings (unique deck_id+user_id; autor não avalia o próprio deck).
     Segurança real: RLS + CHECKs em planejamento/supabase/schema.sql; aqui também
     validamos no cliente (checklist de conta: logado, e-mail verificado, nome, foto;
     e todos os campos do deck).
   Textos são sanitizados na entrada e SEMPRE escapados na renderização (ver esc() em deckpage.js / decks-meta.js). */
(function () {
  'use strict';

  var LOCAL_DECKS = 'joano_decks_local_v1';
  var LOCAL_RATINGS = 'joano_deck_ratings_v1';
  var MAX_COPY_DEFAULT = 3;
  var DAILY_DECK_LIMIT = 5;
  var SUPABASE_URL = String(window.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  var SUPABASE_KEY = String(window.SUPABASE_ANON_KEY || '').trim();
  var SB_ENABLED = !!(SUPABASE_URL && SUPABASE_KEY && !/SEU_|sua_|xxxx|placeholder/i.test(SUPABASE_URL + SUPABASE_KEY));
  var CARDS = window.CARDS || [];
  var cardBy = {};
  CARDS.forEach(function (c) { cardBy[c.arquivo] = c; });

  function normEmail(e) {
    if (window.JoanoAuth && JoanoAuth.normalizeEmail) return JoanoAuth.normalizeEmail(e);
    return String(e == null ? '' : e).trim().toLowerCase();
  }
  function currentAuthUser() {
    return (window.JoanoAuth && JoanoAuth.currentUser) ? JoanoAuth.currentUser() : null;
  }
  /* Requisitos de conta para POSTAR/AVALIAR (mesmas regras das policies RLS). */
  function accountRequirementError(user, actionLabel) {
    if (!user) return 'Entre na sua conta para ' + actionLabel + '.';
    if (window.JoanoAuth && typeof JoanoAuth.accountStatus === 'function') {
      var st = JoanoAuth.accountStatus(user);
      if (st.completo) return '';
      var faltas = (st.faltas || []).slice();
      return 'Para ' + actionLabel + ', falta: ' + faltas.join(', ') + '.';
    }
    return '';
  }
  function load(k, fb) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? fb : v; } catch (e) { return fb; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function round1(n) { return Math.round(n * 10) / 10; }
  function clampInt(v, a, b) { v = +v; if (!isFinite(v)) return a; return Math.max(a, Math.min(b, Math.round(v))); }

  /* Sanitização de texto: remove controles e < > e limita tamanho; a renderização ainda escapa tudo. */
  function sanitizeText(s, max) {
    var out = String(s == null ? '' : s)
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/[<>]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (max && out.length > max) out = out.slice(0, max).trim();
    return out;
  }
  /* Limite de cartas por valor (soma de todas as cartas Personagem daquele valor). Valor 0/1 e armas: sem limite. */
  var VALUE_LIMITS = { 2: 10, 3: 2, 4: 1, 5: 1, 6: 1, 7: 1 };
  function valueLimit(v) { return (v != null && VALUE_LIMITS[v]) ? VALUE_LIMITS[v] : 0; }
  function copyLimitFor(card) {
    if (!card) return MAX_COPY_DEFAULT;
    var txt = [card.efeito, card.habilidade, card.requisito].join(' ');
    return /somente uma c[óo]pia/i.test(txt) ? 1 : MAX_COPY_DEFAULT;
  }
  function maxCopyForFile(arquivo) { return copyLimitFor(cardBy[arquivo]); }
  function formatoLabel(f) { return +f === 50 ? 'Longa · 50 cartas' : 'Simplificado · 20 cartas'; }
  function formatoFromRaw(v, num) {
    if (num != null) return +num === 50 ? 50 : 20;
    if (typeof v === 'number') return v === 50 ? 50 : 20;
    return /longa|50/.test(String(v || '')) ? 50 : 20;
  }
  function normalizeDate(v) {
    if (!v) return new Date().toISOString();
    var d = new Date(v); return isNaN(d) ? new Date().toISOString() : d.toISOString();
  }
  function legacyCards(raw) {
    var out = [], seen = {};
    (Array.isArray(raw.cartas) ? raw.cartas : []).forEach(function (c) {
      if (!c || typeof c.arquivo !== 'string') return;
      var q = clampInt(c.qtd != null ? c.qtd : 1, 0, MAX_COPY_DEFAULT);
      if (!q) return;
      if (seen[c.arquivo] != null) out[seen[c.arquivo]].qtd = Math.min(MAX_COPY_DEFAULT, out[seen[c.arquivo]].qtd + q);
      else { seen[c.arquivo] = out.length; out.push({ arquivo: c.arquivo, qtd: q }); }
    });
    return out;
  }
  function normalizeDeck(raw) {
    raw = raw || {};
    var formato = formatoFromRaw(raw.formato, raw.formatoNum != null ? raw.formatoNum : raw.formato_num);
    var cartas = legacyCards(raw);
    var autorRaw = raw.autor || {};
    var criadorRaw = raw.criador || {};
    var ownerId = String(raw.ownerId || raw.owner_id || autorRaw.id || '').trim();
    var email = normEmail(autorRaw.email || raw.ownerEmail || raw.owner_email || (raw.exemplo ? 'exemplo@joano.local' : ''));
    var nome = sanitizeText(autorRaw.nome || criadorRaw.nome || raw.owner_name || 'Treinador da Comunidade', 60) || 'Treinador da Comunidade';
    var criado = normalizeDate(raw.criadoEm || raw.criado_em || (raw.publicado ? raw.publicado + 'T12:00:00.000Z' : null));
    var atualizado = normalizeDate(raw.atualizadoEm || raw.atualizado_em || raw.atualizado || criado);
    return {
      id: String(raw.id == null ? '' : raw.id),
      ownerId: ownerId,
      nome: sanitizeText(raw.nome || '', 60),
      estrategia: sanitizeText(raw.estrategia || raw.descricao || '', 180),
      descricao: sanitizeText(raw.descricao || raw.estrategia || '', 400),
      resultados: sanitizeText(raw.resultados || '', 120),
      formato: formato,
      formatoLabel: formatoLabel(formato),
      notaAutor: clampInt(raw.notaAutor != null ? raw.notaAutor : (raw.nota_autor != null ? raw.nota_autor : 0), 0, 5),
      autor: { id: ownerId, email: email, nome: nome, foto: String(autorRaw.foto || autorRaw.avatar_url || criadorRaw.foto || '') },
      capa: String(raw.capa || (cartas[0] && cartas[0].arquivo) || ''),
      cartas: cartas,
      criadoEm: criado,
      atualizadoEm: atualizado,
      usos: Math.max(0, +raw.usos || 0),
      exemplo: !!(raw.exemplo || raw.status === 'demonstracao'),
      campeao: sanitizeCampeao(raw.campeao)
    };
  }
  /* Selo de campeão (opcional): torneio, loja, data, vencedor, foto pequena e assinatura (hash) do e-mail do campeão */
  function sanitizeCampeao(c) {
    if (!c || typeof c !== 'object') return null;
    var torneio = sanitizeText(c.torneio, 80), local = sanitizeText(c.local, 80);
    if (!torneio || !local) return null;
    var data = String(c.data || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) data = '';
    var foto = String(c.foto || ''); if (foto.indexOf('data:image/') !== 0 || foto.length > 120000) foto = '';
    var h = String(c.emailHash || '').toLowerCase(); if (!/^[0-9a-f]{64}$/.test(h)) h = '';
    return { torneio: torneio, local: local, organizador: sanitizeText(c.organizador, 60), oficial: !!c.oficial, data: data, vencedor: sanitizeText(c.vencedor, 60), banidas: (Array.isArray(c.banidas) ? c.banidas : []).map(function (x) { return sanitizeText(x, 60); }).filter(Boolean).slice(0, 10), foto: foto, emailHash: h };
  }
  function hashEmail(email) {
    var e = normEmail(email); if (!e || !window.crypto || !crypto.subtle) return Promise.resolve('');
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(e)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
  }
  function validateDeckPayload(data) {
    data = data || {};
    var errors = [];
    var rawNome = String(data.nome == null ? '' : data.nome).trim();
    var nome = sanitizeText(rawNome, 60);
    if (nome.length < 3) errors.push('Dê um nome ao deck (mínimo 3 caracteres).');
    var rawEst = String(data.estrategia == null ? '' : data.estrategia).trim();
    if (rawEst.length > 180) errors.push('A estratégia deve ter até 180 caracteres.');
    var estrategia = sanitizeText(rawEst, 180);
    if (!estrategia) errors.push('Escreva a estratégia/descrição curta do deck.');
    var formato = +data.formato;
    if (formato !== 20 && formato !== 50) errors.push('Escolha o formato Simplificado (20) ou Longa (50).');
    var nota = +data.notaAutor;
    if (!(nota >= 1 && nota <= 5) || Math.round(nota) !== nota) errors.push('Escolha sua nota de 1 a 5 estrelas.');
    var resultados = sanitizeText(data.resultados, 120);
    var merged = {}, order = [], cartas = [];
    (Array.isArray(data.cartas) ? data.cartas : []).forEach(function (c) {
      if (!c || typeof c.arquivo !== 'string' || !c.arquivo.trim()) return;
      var q = +c.qtd;
      if (!(q >= 1) || Math.floor(q) !== q) { errors.push('Quantidade inválida em ' + c.arquivo + '.'); return; }
      if (!merged[c.arquivo]) order.push(c.arquivo);
      merged[c.arquivo] = (merged[c.arquivo] || 0) + q;
    });
    cartas = order.map(function (a) { return { arquivo: a, qtd: merged[a] }; });
    if (!cartas.length) errors.push('Escolha as cartas do deck.');
    var total = 0, negadas = [];
    cartas.forEach(function (c) {
      total += c.qtd;
      var cInfo = cardBy[c.arquivo];
      if (CARDS.length && !cInfo) { errors.push('Carta desconhecida no deck: ' + c.arquivo + '.'); return; }
      var lim = copyLimitFor(cInfo);
      if (c.qtd > lim) negadas.push((cInfo ? cInfo.nome : c.arquivo) + ' (máx. ' + lim + ')');
    });
    if (negadas.length) errors.push('Limite de cópias excedido: ' + negadas.join(', ') + '.');
    var porValor = {};
    cartas.forEach(function (c) { var ci = cardBy[c.arquivo]; if (ci && ci.tipo === 'Personagem' && ci.valor != null) porValor[ci.valor] = (porValor[ci.valor] || 0) + c.qtd; });
    Object.keys(porValor).forEach(function (v) { var l = valueLimit(+v); if (l && porValor[v] > l) errors.push('Limite de cartas de valor ' + v + ': máximo ' + l + ' (você tem ' + porValor[v] + ').'); });
    if ((formato === 20 || formato === 50) && total !== formato) errors.push('O deck precisa ter exatamente ' + formato + ' cartas (atual: ' + total + ').');
    return {
      ok: !errors.length, errors: errors,
      value: { nome: nome, estrategia: estrategia, resultados: resultados, formato: formato, notaAutor: Math.round(nota), cartas: cartas, campeao: sanitizeCampeao(data.campeao) }
    };
  }

  /* ---------- estatísticas compartilhadas ---------- */
  function sameRater(r, cur) {
    if (!cur) return false;
    if (cur.id && r.userId) return String(r.userId) === String(cur.id);
    var em = normEmail(cur.email);
    return !!(em && r.userEmail && normEmail(r.userEmail) === em);
  }
  function enrichDeck(raw, ratings, curUser) {
    var d = normalizeDeck(raw);
    var cur = curUser || null;
    var curEmail = cur ? normEmail(cur.email) : '';
    var curId = cur && cur.id ? String(cur.id) : '';
    var deckRatings = (ratings || []).filter(function (r) { return String(r.deckId) === d.id; });
    function raterIsOwner(r) {
      if (d.ownerId && r.userId) return String(r.userId) === d.ownerId;
      return !!(d.autor.email && r.userEmail && normEmail(r.userEmail) === d.autor.email);
    }
    var others = deckRatings.filter(function (r) { return !raterIsOwner(r); });
    var soma = others.reduce(function (n, r) { return n + (+r.nota || 0); }, 0);
    d.totalAvaliacoes = others.length;
    d.notaMedia = others.length ? round1(soma / others.length) : null;
    d.totalCartas = d.cartas.reduce(function (n, c) { return n + c.qtd; }, 0);
    d.proprio = !!(cur && ((curId && d.ownerId) ? curId === d.ownerId : (curEmail && curEmail === d.autor.email)));
    var meu = (cur && !d.proprio) ? deckRatings.filter(function (r) { return sameRater(r, cur); })[0] : null;
    d.minhaAvaliacao = meu ? +meu.nota : null;
    d.podeAvaliar = !!(cur && !d.proprio);
    return d;
  }
  function sortDecks(decks, sort) {
    var s = sort || 'rating';
    return decks.sort(function (a, b) {
      if (s === 'recent') return new Date(b.criadoEm) - new Date(a.criadoEm);
      if (s === 'uses') return (b.usos - a.usos) || ((b.notaMedia || 0) - (a.notaMedia || 0));
      var am = a.notaMedia == null ? -1 : a.notaMedia, bm = b.notaMedia == null ? -1 : b.notaMedia;
      return (bm - am) || (b.totalAvaliacoes - a.totalAvaliacoes) || (b.notaAutor - a.notaAutor) || (new Date(b.criadoEm) - new Date(a.criadoEm));
    });
  }
  function filterDecks(decks, opts) {
    opts = opts || {};
    var term = String(opts.search || '').trim().toLowerCase();
    return decks.filter(function (d) {
      if (opts.mine && !d.proprio) return false;
      if (opts.formato && String(d.formato) !== String(opts.formato)) return false;
      if (opts.estrategia && d.estrategia !== opts.estrategia) return false;
      if (term) {
        var hay = (d.nome + ' ' + d.autor.nome + ' ' + d.estrategia + ' ' + d.resultados).toLowerCase();
        if (hay.indexOf(term) < 0) return false;
      }
      return true;
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function weekStart(value) {
    var d = new Date(value); if (isNaN(d)) return null;
    d.setHours(0, 0, 0, 0);
    var wd = (d.getDay() + 6) % 7; /* segunda-feira = 0 */
    d.setDate(d.getDate() - wd);
    return d;
  }
  function summary(d) {
    return {
      id: d.id, nome: d.nome, autor: d.autor.nome, autorEmail: d.autor.email, formato: d.formato, formatoLabel: d.formatoLabel,
      estrategia: d.estrategia, notaMedia: d.notaMedia, notaAutor: d.notaAutor, totalAvaliacoes: d.totalAvaliacoes,
      usos: d.usos, exemplo: d.exemplo, criadoEm: d.criadoEm, totalCartas: d.totalCartas
    };
  }
  function computeMeta(decks, ratings) {
    var totalDecks = decks.length;
    var totalAval = 0, somaNotas = 0;
    decks.forEach(function (d) { totalAval += d.totalAvaliacoes; if (d.notaMedia != null) somaNotas += d.notaMedia * d.totalAvaliacoes; });
    var mediaGeral = totalAval ? round1(somaNotas / totalAval) : null;
    var maisUsados = decks.slice().sort(function (a, b) { return (b.usos - a.usos) || ((b.notaMedia || 0) - (a.notaMedia || 0)); }).slice(0, 5).map(summary);
    var maisBemAvaliados = decks.slice().sort(function (a, b) {
      return ((b.notaMedia == null ? -1 : b.notaMedia) - (a.notaMedia == null ? -1 : a.notaMedia)) || (b.totalAvaliacoes - a.totalAvaliacoes) || (b.notaAutor - a.notaAutor);
    }).slice(0, 5).map(summary);

    var cardsMap = {};
    decks.forEach(function (d) {
      var vistos = {};
      d.cartas.forEach(function (c) {
        var k = c.arquivo;
        if (!cardsMap[k]) cardsMap[k] = { arquivo: k, nome: (cardBy[k] && cardBy[k].nome) || k, decks: 0, copias: 0 };
        cardsMap[k].copias += c.qtd;
        if (!vistos[k]) { vistos[k] = 1; cardsMap[k].decks += 1; }
      });
    });
    var cartasMaisJogadas = Object.keys(cardsMap).map(function (k) {
      var c = cardsMap[k]; c.percentual = totalDecks ? Math.round((c.decks / totalDecks) * 100) : 0; return c;
    }).sort(function (a, b) { return (b.decks - a.decks) || (b.copias - a.copias) || a.nome.localeCompare(b.nome); }).slice(0, 12);

    var estMap = {};
    decks.forEach(function (d) {
      var k = d.estrategia || 'Sem estratégia';
      if (!estMap[k]) estMap[k] = { estrategia: k, decks: 0, totalAvaliacoes: 0, _soma: 0 };
      estMap[k].decks += 1;
      if (d.notaMedia != null) { estMap[k].totalAvaliacoes += d.totalAvaliacoes; estMap[k]._soma += d.notaMedia * d.totalAvaliacoes; }
    });
    var porEstrategia = Object.keys(estMap).map(function (k) {
      var e = estMap[k]; return { estrategia: e.estrategia, decks: e.decks, totalAvaliacoes: e.totalAvaliacoes, media: e.totalAvaliacoes ? round1(e._soma / e.totalAvaliacoes) : null };
    }).sort(function (a, b) { return ((b.media == null ? -1 : b.media) - (a.media == null ? -1 : a.media)) || (b.decks - a.decks); });

    /* tendência por semana (publicações de decks x avaliações recebidas) */
    var byWeek = {};
    function entry(ws) { var k = ymd(ws); if (!byWeek[k]) byWeek[k] = { chave: k, inicio: ws, decks: 0, avaliacoes: 0 }; return byWeek[k]; }
    var minW = null, maxW = null;
    decks.forEach(function (d) { var ws = weekStart(d.criadoEm); if (!ws) return; entry(ws).decks += 1; if (!minW || ws < minW) minW = ws; if (!maxW || ws > maxW) maxW = ws; });
    (ratings || []).forEach(function (r) { var ws = weekStart(r.criadoEm || r.atualizadoEm); if (!ws) return; entry(ws).avaliacoes += 1; if (!minW || ws < minW) minW = ws; if (!maxW || ws > maxW) maxW = ws; });
    var semanas = [];
    if (minW && maxW) {
      var cur = new Date(minW), guard = 0;
      while (cur <= maxW && guard < 60) {
        var e = byWeek[ymd(cur)];
        if (!e) e = { chave: ymd(cur), inicio: new Date(cur), decks: 0, avaliacoes: 0 };
        var fim = new Date(cur); fim.setDate(fim.getDate() + 6);
        semanas.push({ chave: e.chave, rotulo: pad2(cur.getDate()) + '/' + pad2(cur.getMonth() + 1), inicio: e.inicio.toISOString(), fim: fim.toISOString(), decks: e.decks, avaliacoes: e.avaliacoes });
        cur.setDate(cur.getDate() + 7); guard += 1;
      }
      semanas = semanas.slice(-8);
    }
    return {
      totalDecks: totalDecks, totalAvaliacoes: totalAval, mediaGeral: mediaGeral,
      exemplos: decks.filter(function (d) { return d.exemplo; }).length,
      maisUsados: maisUsados, maisBemAvaliados: maisBemAvaliados,
      cartasMaisJogadas: cartasMaisJogadas, porEstrategia: porEstrategia, semanas: semanas
    };
  }

  /* ============================================================
     ADAPTADOR (a): localStorage
     ============================================================ */
  function seedLocalIfNeeded() {
    var raw = load(LOCAL_DECKS, null);
    if (!Array.isArray(raw)) {
      var base = (window.DECKS || []).slice(0, 5);
      var decks = base.map(function (d) {
        var fmt = formatoFromRaw(d.formato, d.formatoNum);
        return {
          id: d.id, nome: d.nome, estrategia: d.estrategia || d.descricao || '', descricao: d.descricao || d.estrategia || '',
          resultados: d.resultados || '', formatoNum: fmt, notaAutor: +d.notaAutor || 4,
          ownerEmail: normEmail(d.ownerEmail || (d.autor && d.autor.email) || 'exemplo@joano.local'),
          criador: { nome: (d.criador && d.criador.nome) || 'Treinador da Comunidade' },
          cartas: legacyCards({ cartas: d.cartas || [] }), capa: d.capa || ((d.cartas || [])[0] || {}).arquivo || '',
          criadoEm: normalizeDate(d.criadoEm || (d.publicado ? d.publicado + 'T12:00:00.000Z' : null)),
          atualizadoEm: normalizeDate(d.atualizadoEm || (d.atualizado ? d.atualizado + 'T12:00:00.000Z' : null)),
          usos: +d.usos || 0, exemplo: d.exemplo !== false, status: 'demonstracao',
          avaliacoesExemplo: Array.isArray(d.avaliacoesExemplo) ? d.avaliacoesExemplo : null
        };
      });
      if (!decks.length) {
        decks = [{
          id: 'exemplo-comunidade', nome: 'Deck de Exemplo', estrategia: 'Deck de exemplo da comunidade.',
          formatoNum: 20, notaAutor: 4, ownerEmail: 'exemplo@joano.local', criador: { nome: 'Treinador da Comunidade' },
          cartas: _fallbackCards(20), capa: '', criadoEm: new Date().toISOString(), atualizadoEm: new Date().toISOString(),
          usos: 10, exemplo: true, status: 'demonstracao', avaliacoesExemplo: [4, 5, 4]
        }];
      }
      save(LOCAL_DECKS, decks);
      var ratings = [];
      decks.forEach(function (d) {
        (d.avaliacoesExemplo || []).forEach(function (n, i) {
          ratings.push({ deckId: d.id, userEmail: 'exemplo' + i + '@avaliacao.local', nota: +n, criadoEm: d.criadoEm, atualizadoEm: d.criadoEm });
        });
      });
      save(LOCAL_RATINGS, ratings);
    } else if (!Array.isArray(load(LOCAL_RATINGS, null))) {
      save(LOCAL_RATINGS, []);
    }
  }
  function _fallbackCards(total) {
    var pool = CARDS.slice(0, Math.min(CARDS.length, 20)); var out = [], rem = total, i = 0;
    while (rem > 0 && pool.length) {
      var a = pool[i % pool.length].arquivo, lim = Math.min(3, maxCopyForFile(a)), q = Math.min(lim, rem);
      out.push({ arquivo: a, qtd: q }); rem -= q; i += 1;
      if (i > pool.length * 3) break;
    }
    return out;
  }
  function rawLocalDecks() { seedLocalIfNeeded(); var r = load(LOCAL_DECKS, []); return Array.isArray(r) ? r : []; }
  function rawLocalRatings() { seedLocalIfNeeded(); var r = load(LOCAL_RATINGS, []); return Array.isArray(r) ? r : []; }
  function findRawLocal(id) { return rawLocalDecks().filter(function (d) { return String(d.id) === String(id); })[0] || null; }

  var localAdapter = {
    name: 'local',
    listDecks: function (opts) {
      return Promise.resolve().then(function () {
        var cur = currentAuthUser();
        var ratings = rawLocalRatings();
        var decks = rawLocalDecks().map(function (raw) { return enrichDeck(raw, ratings, cur); });
        decks = filterDecks(decks, opts || {});
        return sortDecks(decks, (opts || {}).sort || 'rating');
      });
    },
    getDeck: function (id, opts) {
      return Promise.resolve().then(function () {
        var raw = findRawLocal(id); if (!raw) return null;
        if (!opts || opts.track !== false) {
          var seenKey = 'joano_deck_used_' + raw.id, seen = false;
          try { seen = sessionStorage.getItem(seenKey) === '1'; if (!seen) sessionStorage.setItem(seenKey, '1'); } catch (e) { /* sem sessionStorage */ }
          if (!seen) {
            var all = rawLocalDecks();
            all.forEach(function (d) { if (String(d.id) === String(raw.id)) d.usos = (+d.usos || 0) + 1; });
            save(LOCAL_DECKS, all);
            raw = findRawLocal(id);
          }
        }
        return enrichDeck(raw, rawLocalRatings(), currentAuthUser());
      });
    },
    createDeck: function (data) {
      return Promise.resolve().then(function () {
        var user = currentAuthUser();
        if (!user) throw new Error('Entre na sua conta para publicar seu deck.');
        var contaErr = accountRequirementError(user, 'publicar seu deck');
        if (contaErr) throw new Error(contaErr);
        var v = validateDeckPayload(data);
        if (!v.ok) throw new Error(v.errors[0]);
        var email = normEmail(user.email);
        var display = sanitizeText(user.nome || email.split('@')[0], 60) || 'Treinador';
        var all = rawLocalDecks();
        var today = ymd(new Date());
        var hoje = all.filter(function (d) {
          if (normEmail(d.ownerEmail || (d.autor && d.autor.email)) !== email) return false;
          var dt = new Date(d.criadoEm || d.publicado || 0); return !isNaN(dt) && ymd(dt) === today;
        });
        if (hoje.length >= DAILY_DECK_LIMIT) throw new Error('Limite de ' + DAILY_DECK_LIMIT + ' decks por dia atingido. Tente novamente amanhã.');
        var sig = v.value.cartas.map(function (c) { return c.arquivo + ':' + c.qtd; }).sort().join('|');
        var dup = all.filter(function (d) {
          if (normEmail(d.ownerEmail || (d.autor && d.autor.email)) !== email) return false;
          var dn = sanitizeText(d.nome, 60).toLowerCase();
          var ds = legacyCards({ cartas: d.cartas || [] }).map(function (c) { return c.arquivo + ':' + c.qtd; }).sort().join('|');
          return dn === v.value.nome.toLowerCase() && ds === sig;
        });
        if (dup.length) throw new Error('Você já publicou um deck igual (mesmo nome e mesmas cartas).');
        var now = new Date().toISOString();
        var deck = {
          id: 'local-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
          nome: v.value.nome, estrategia: v.value.estrategia, descricao: v.value.estrategia, resultados: v.value.resultados,
          formatoNum: v.value.formato, notaAutor: v.value.notaAutor,
          ownerEmail: email, autor: { email: email, nome: display }, criador: { nome: display },
          capa: v.value.cartas[0].arquivo, cartas: v.value.cartas,
          criadoEm: now, atualizadoEm: now, publicado: today, atualizado: today, usos: 0, exemplo: false, status: 'publicado', campeao: v.value.campeao
        };
        all.unshift(deck); save(LOCAL_DECKS, all);
        return enrichDeck(deck, rawLocalRatings(), user);
      });
    },
    listComments: function (deckId) {
      return Promise.resolve().then(function () {
        var out = [];
        rawLocalRatings().forEach(function (r) { if (String(r.deckId) === String(deckId) && r.comentario) out.push({ userId: '', nome: String(r.userEmail || '').split('@')[0] || 'Jogador', avatar: '', nota: r.nota, comentario: r.comentario, quando: r.atualizadoEm || r.criadoEm }); });
        return out;
      });
    },
    rateDeck: function (deckId, nota, comentario) {
      return Promise.resolve().then(function () {
        var user = currentAuthUser();
        if (!user) throw new Error('Entre na sua conta para avaliar este deck.');
        var contaErr = accountRequirementError(user, 'avaliar este deck');
        if (contaErr) throw new Error(contaErr);
        var n = +nota;
        if (!(n >= 1 && n <= 5) || Math.round(n) !== n) throw new Error('Escolha uma nota de 1 a 5 estrelas.');
        var raw = findRawLocal(deckId); if (!raw) throw new Error('Deck não encontrado.');
        var email = normEmail(user.email), owner = normEmail(raw.ownerEmail || (raw.autor && raw.autor.email));
        if (email === owner) throw new Error('Você não pode avaliar o seu próprio deck.');
        var ratings = rawLocalRatings(), now = new Date().toISOString(), found = null;
        ratings.forEach(function (r) { if (String(r.deckId) === String(raw.id) && normEmail(r.userEmail) === email) found = r; });
        var com = String(comentario || '').replace(/[<>]/g, '').trim().slice(0, 500);
        if (found) { found.nota = Math.round(n); found.comentario = com; found.atualizadoEm = now; }
        else ratings.push({ deckId: raw.id, userEmail: email, nota: Math.round(n), comentario: com, criadoEm: now, atualizadoEm: now });
        save(LOCAL_RATINGS, ratings);
        return enrichDeck(raw, ratings, user);
      });
    },
    myDecks: function () {
      var user = currentAuthUser();
      if (!user) return Promise.resolve([]);
      return localAdapter.listDecks({ sort: 'recent' }).then(function (decks) { return decks.filter(function (d) { return d.proprio; }); });
    },
    metaStats: function () {
      return Promise.resolve().then(function () {
        var ratings = rawLocalRatings();
        var decks = rawLocalDecks().map(function (raw) { return enrichDeck(raw, ratings, ''); });
        return computeMeta(decks, ratings);
      });
    }
  };

  /* ============================================================
     ADAPTADOR (b): Supabase REST (fetch, sem biblioteca)
     ============================================================ */
  function sbHeaders(token) {
    return {
      'apikey': SUPABASE_KEY,
      'Authorization': 'Bearer ' + (token || SUPABASE_KEY),
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };
  }
  function friendlySbError(text, status) {
    var j = null; try { j = JSON.parse(text); } catch (e) { j = null; }
    var base = String((j && (j.message || j.error_description || j.hint || j.details || j.error)) || text || ('HTTP ' + status)).trim();
    if (/row-level security/i.test(base)) {
      return 'Ação bloqueada pelo servidor: confira se você está logado, com e-mail confirmado e perfil completo (nome e foto).';
    }
    if (/duplicate key/i.test(base) && /ratings/i.test(base)) return 'Você já avaliou este deck.';
    if (/duplicate key/i.test(base) && /deck_cards/i.test(base)) return 'Cartas repetidas no deck.';
    if (/exatamente \d+ cartas/i.test(base)) return base;
    if (/check constraint|violates check/i.test(base)) return 'Dados inválidos: ' + base;
    return 'Supabase: ' + (base || status);
  }
  function sbRequest(path, opts, token) {
    opts = opts || {};
    return fetch(SUPABASE_URL + '/rest/v1' + path, {
      method: opts.method || 'GET',
      headers: Object.assign(sbHeaders(token), opts.headers || {}),
      body: opts.body != null ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (!r.ok) {
        return r.text().then(function (t) { throw new Error(friendlySbError(t, r.status)); });
      }
      if (r.status === 204) return null;
      return r.text().then(function (t) { return t ? JSON.parse(t) : null; });
    });
  }
  function getBackendToken() {
    try {
      if (window.JoanoAuth && typeof JoanoAuth.getAccessToken === 'function') {
        return Promise.resolve(JoanoAuth.getAccessToken()).then(function (t) { return t || ''; }).catch(function () { return ''; });
      }
      return Promise.resolve('');
    } catch (e) { return Promise.resolve(''); }
  }
  function requireBackendToken() {
    return getBackendToken().then(function (t) {
      if (!t) throw new Error('Entre na sua conta para publicar ou avaliar (sessão Supabase ausente ou expirada).');
      return t;
    });
  }
  function sbMapRatings(rows) {
    return (rows || []).filter(function (r) { return !r.exemplo; }).map(function (r) {
      return { deckId: r.deck_id, userId: r.user_id, userEmail: r.user_email || '', nota: r.nota, criadoEm: r.criado_em, atualizadoEm: r.atualizado_em };
    });
  }
  function sbMapDeck(row) {
    if (!row) return null;
    var prof = row.owner || row.profiles || {};
    if (Array.isArray(prof)) prof = prof[0] || {};
    return normalizeDeck({
      id: row.id, owner_id: row.owner_id, nome: row.nome, estrategia: row.estrategia, resultados: row.resultados,
      formato: row.formato, notaAutor: row.nota_autor,
      autor: { id: row.owner_id, nome: prof.display_name || 'Treinador', foto: prof.avatar_url || '', email: '' },
      cartas: (row.deck_cards || []).map(function (c) { return { arquivo: c.arquivo, qtd: c.qtd }; }),
      capa: row.capa, criadoEm: row.criado_em, atualizadoEm: row.atualizado_em, usos: row.usos, exemplo: row.exemplo, campeao: row.campeao
    });
  }
  var campeaoCol = true;
  function sbSel() { var q = 'select=id,owner_id,nome,estrategia,resultados,formato,nota_autor,capa,usos,exemplo,criado_em,atualizado_em,owner:profiles!decks_owner_id_fkey(display_name,avatar_url),deck_cards(arquivo,qtd),ratings(deck_id,user_id,nota,criado_em,atualizado_em)'; return campeaoCol ? q.replace('exemplo,criado_em', 'exemplo,campeao,criado_em') : q; }
  function sbGetDecks(pathFn, tok) {
    return sbRequest(pathFn(), {}, tok || undefined).catch(function (err) {
      if (campeaoCol && /campeao/i.test((err && err.message) || '')) { campeaoCol = false; return sbRequest(pathFn(), {}, tok || undefined); }
      throw err;
    });
  }
  function sbFetchDeckRow(id) {
    return getBackendToken().then(function (tok) {
      return sbGetDecks(function () { return '/decks?id=eq.' + encodeURIComponent(id) + '&' + sbSel() + '&limit=1'; }, tok);
    }).then(function (rows) { return Array.isArray(rows) ? rows[0] || null : null; });
  }
  function sbListEnriched(opts) {
    return getBackendToken().then(function (tok) {
      return sbGetDecks(function () { return '/decks?' + sbSel() + '&order=atualizado_em.desc'; }, tok);
    }).then(function (rows) {
      rows = Array.isArray(rows) ? rows : [];
      var cur = currentAuthUser();
      var decks = rows.map(function (row) {
        var ratings = sbMapRatings(row.ratings);
        return enrichDeck(sbMapDeck(row), ratings, cur);
      });
      decks = filterDecks(decks, opts || {});
      return sortDecks(decks, (opts || {}).sort || 'rating');
    });
  }
  function sbUpsertRating(deckId, userId, n, tok, comentario) {
    var patch = { nota: Math.round(n), atualizado_em: new Date().toISOString() };
    if (comentario != null) patch.comentario = comentario;
    var filterPath = '/ratings?deck_id=eq.' + encodeURIComponent(deckId) + '&user_id=eq.' + encodeURIComponent(userId);
    return sbRequest(filterPath, { method: 'PATCH', headers: { 'Prefer': 'return=representation' }, body: patch }, tok).then(function (rows) {
      if (Array.isArray(rows) && rows.length) return rows[0];
      return sbRequest('/ratings', {
        method: 'POST', headers: { 'Prefer': 'return=representation' },
        body: (function () { var b = { deck_id: deckId, user_id: userId, nota: patch.nota }; if (patch.comentario != null) b.comentario = patch.comentario; return b; })()
      }, tok).catch(function (err) {
        if (/já avaliou|duplicate key/i.test((err && err.message) || '')) {
          return sbRequest(filterPath, { method: 'PATCH', headers: { 'Prefer': 'return=representation' }, body: patch }, tok);
        }
        throw err;
      });
    });
  }
  function sbSummaryItem(s) {
    return {
      id: s.id, nome: s.nome, autor: s.autor || 'Treinador', formato: s.formato,
      formatoLabel: s.formatoLabel || formatoLabel(s.formato), estrategia: s.estrategia || '',
      notaMedia: s.notaMedia != null ? +s.notaMedia : null, notaAutor: +s.notaAutor || 0,
      totalAvaliacoes: +s.totalAvaliacoes || 0, usos: +s.usos || 0, exemplo: !!s.exemplo,
      criadoEm: s.criadoEm, totalCartas: +s.totalCartas || 0
    };
  }
  var supabaseAdapter = {
    name: 'supabase',
    /* Admin: remove só o deck (cartas do deck e avaliações saem junto por cascade; o catálogo de cartas não é tocado) */
    updateDeck: function (id, d) {
      return requireBackendToken().then(function (tok) {
        var body = { nome: sanitizeText(d.nome || '', 60), estrategia: sanitizeText(d.estrategia || '', 180), resultados: sanitizeText(d.resultados || '', 120) };
        if (body.nome.length < 3) throw new Error('Nome do deck: mínimo 3 caracteres.');
        return sbRequest('/decks?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: body, headers: { Prefer: 'return=representation' } }, tok);
      }).then(function (r) { if (!r || !r.length) throw new Error('Sem permissão para editar (só Staff ou o autor).'); return r[0]; });
    },
    deleteDeck: function (id) {
      return requireBackendToken().then(function (tok) {
        return sbRequest('/decks?id=eq.' + encodeURIComponent(id), { method: 'DELETE', headers: { Prefer: 'return=representation' } }, tok);
      }).then(function (r) {
        if (!r || !r.length) throw new Error('Sem permissão para excluir este deck (só administradores ou o autor).');
        return true;
      });
    },
    listDecks: sbListEnriched,
    getDeck: function (id, opts) {
      return sbFetchDeckRow(id).then(function (row) {
        if (!row) return null;
        var out = enrichDeck(sbMapDeck(row), sbMapRatings(row.ratings), currentAuthUser());
        if (!opts || opts.track !== false) {
          return getBackendToken().then(function (tok) {
            return sbRequest('/rpc/increment_deck_use', { method: 'POST', body: { p_deck_id: row.id } }, tok || undefined);
          }).then(function () { out.usos = (+out.usos || 0) + 1; return out; })
            .catch(function () { return out; });
        }
        return out;
      });
    },
    createDeck: function (data) {
      var semSelo = false;
      var user = currentAuthUser();
      if (!user) return Promise.reject(new Error('Entre na sua conta para publicar seu deck.'));
      var contaErr = accountRequirementError(user, 'publicar seu deck');
      if (contaErr) return Promise.reject(new Error(contaErr));
      var v = validateDeckPayload(data);
      if (!v.ok) return Promise.reject(new Error(v.errors[0]));
      return requireBackendToken().then(function (tok) {
        var body = {
          nome: v.value.nome, estrategia: v.value.estrategia, resultados: v.value.resultados,
          formato: v.value.formato, nota_autor: v.value.notaAutor, capa: v.value.cartas[0].arquivo
        };
        var camp = v.value.campeao; if (camp) body.campeao = camp;
        var post = sbRequest('/decks', { method: 'POST', body: body, headers: { 'Prefer': 'return=representation' } }, tok);
        if (camp) post = post.catch(function () { var b2 = Object.assign({}, body); delete b2.campeao; semSelo = true; return sbRequest('/decks', { method: 'POST', body: b2, headers: { 'Prefer': 'return=representation' } }, tok); });
        return post.then(function (created) {
          var row = Array.isArray(created) ? created[0] : created;
          if (!row || !row.id) throw new Error('Supabase não retornou o deck criado.');
          return sbRequest('/deck_cards', {
            method: 'POST', headers: { 'Prefer': 'return=minimal' },
            body: v.value.cartas.map(function (c) { return { deck_id: row.id, arquivo: c.arquivo, qtd: c.qtd }; })
          }, tok).then(function () {
            return supabaseAdapter.getDeck(row.id, { track: false }).then(function (dk) { if (dk && semSelo) dk.semSelo = true; return dk; });
          }).catch(function (err) {
            /* rollback best-effort: não deixa deck sem cartas se o lote falhar */
            return sbRequest('/decks?id=eq.' + encodeURIComponent(row.id), { method: 'DELETE' }, tok)
              .catch(function () { /* ignore */ })
              .then(function () { throw err; });
          });
        });
      });
    },
    listComments: function (deckId) {
      return sbRequest('/ratings?deck_id=eq.' + encodeURIComponent(deckId) + '&comentario=neq.&select=user_id,nota,comentario,atualizado_em,user:profiles(display_name,avatar_url)&order=atualizado_em.desc&limit=50').then(function (rows) {
        return (rows || []).map(function (r) { return { userId: r.user_id, nome: r.user && r.user.display_name, avatar: r.user && r.user.avatar_url, nota: r.nota, comentario: r.comentario, quando: r.atualizado_em }; });
      }).catch(function () { return []; });
    },
    rateDeck: function (deckId, nota, comentario) {
      var user = currentAuthUser();
      if (!user) return Promise.reject(new Error('Entre na sua conta para avaliar este deck.'));
      var contaErr = accountRequirementError(user, 'avaliar este deck');
      if (contaErr) return Promise.reject(new Error(contaErr));
      var n = +nota;
      if (!(n >= 1 && n <= 5) || Math.round(n) !== n) return Promise.reject(new Error('Escolha uma nota de 1 a 5 estrelas.'));
      return sbFetchDeckRow(deckId).then(function (row) {
        if (!row) throw new Error('Deck não encontrado.');
        if (user.id && row.owner_id && String(row.owner_id) === String(user.id)) throw new Error('Você não pode avaliar o seu próprio deck.');
        return requireBackendToken();
      }).then(function (tok) {
        var com = String(comentario || '').replace(/[<>]/g, '').trim().slice(0, 500);
        return sbUpsertRating(deckId, user.id, n, tok, com).then(function () { return false; }, function (err) {
          if (com) return sbUpsertRating(deckId, user.id, n, tok, null).then(function () { return true; });
          throw err;
        });
      }).then(function (semCom) { return supabaseAdapter.getDeck(deckId, { track: false }).then(function (dk) { if (dk && semCom) dk.semComentario = true; return dk; }); });
    },
    myDecks: function () {
      var user = currentAuthUser();
      if (!user) return Promise.resolve([]);
      return sbListEnriched({ sort: 'recent' }).then(function (decks) { return decks.filter(function (d) { return d.proprio; }); });
    },
    metaStats: function () {
      return getBackendToken().then(function (tok) {
        if (!tok) throw new Error('Entre com a conta admin para ver o painel do Meta.');
        return sbRequest('/rpc/meta_stats', { method: 'POST', body: {} }, tok);
      }).then(function (data) {
        data = data || {};
        return {
          totalDecks: +data.totalDecks || 0,
          totalAvaliacoes: +data.totalAvaliacoes || 0,
          mediaGeral: data.mediaGeral != null ? +data.mediaGeral : null,
          exemplos: +data.exemplos || 0,
          maisUsados: (data.maisUsados || []).map(sbSummaryItem),
          maisBemAvaliados: (data.maisBemAvaliados || []).map(sbSummaryItem),
          cartasMaisJogadas: (data.cartasMaisJogadas || []).map(function (c) {
            var info = cardBy[c.arquivo];
            return { arquivo: c.arquivo, nome: (info && info.nome) || c.nome || c.arquivo, decks: +c.decks || 0, copias: +c.copias || 0, percentual: +c.percentual || 0 };
          }),
          porEstrategia: (data.porEstrategia || []).map(function (e) {
            return { estrategia: e.estrategia || 'Sem estratégia', decks: +e.decks || 0, totalAvaliacoes: +e.totalAvaliacoes || 0, media: e.media != null ? +e.media : null };
          }),
          semanas: (data.semanas || []).map(function (w) {
            return { chave: w.chave, rotulo: w.rotulo, inicio: w.inicio, fim: w.fim, decks: +w.decks || 0, avaliacoes: +w.avaliacoes || 0 };
          })
        };
      });
    }
  };

  var adapter = SB_ENABLED ? supabaseAdapter : localAdapter;
  /* Decks de campeão gravados no site (window.TORNEIOS_MULTIDECK em config.js) */
  function fixedDecks() {
    var out = [];
    (window.TORNEIOS_MULTIDECK || []).forEach(function (t) {
      t.decks.forEach(function (d) {
        out.push(enrichDeck({
          id: d.id, nome: d.nome + ' · ' + t.campeao_nome, estrategia: 'Deck campeão do ' + t.nome + '.', formato: 20,
          autor: { nome: t.campeao_nome }, criador: { nome: t.campeao_nome }, criadoEm: t.inicio + 'T12:00:00Z', atualizadoEm: t.inicio + 'T12:00:00Z',
          cartas: d.cartas.split(' ').map(function (p) { var x = p.split(':'); return { arquivo: x[0], qtd: +x[1] }; }),
          campeao: { torneio: t.nome, local: t.local_nome, oficial: true, data: t.inicio, vencedor: t.campeao_nome }
        }, [], currentAuthUser()));
      });
    });
    return out;
  }
  function fixedDeck(id) { return fixedDecks().filter(function (d) { return d.id === String(id); })[0] || null; }
  window.JoanoDecks = {
    adapter: adapter.name,
    isSupabase: SB_ENABLED,
    listDecks: function (opts) {
      opts = opts || {};
      return adapter.listDecks(opts).then(function (l) {
        return opts.mine ? l : sortDecks((l || []).concat(filterDecks(fixedDecks(), opts)), opts.sort || 'rating');
      });
    },
    getDeck: function (id, opts) { var f = fixedDeck(id); return f ? Promise.resolve(f) : adapter.getDeck(id, opts); },
    updateDeck: function (id, d) { return adapter.updateDeck ? adapter.updateDeck(id, d) : Promise.reject(new Error('Edição disponível só com o servidor conectado.')); },
    deleteDeck: function (id) { return adapter.deleteDeck ? adapter.deleteDeck(id) : Promise.reject(new Error('Exclusão disponível só com o servidor conectado.')); },
    createDeck: function (data) { return adapter.createDeck(data); },
    hashEmail: hashEmail,
    rateDeck: function (id, nota, comentario) { return fixedDeck(id) ? Promise.reject(new Error('Este deck de campeão ainda não recebe avaliações.')) : adapter.rateDeck(id, nota, comentario); },
    listComments: function (id) { return fixedDeck(id) ? Promise.resolve([]) : adapter.listComments(id); },
    myDecks: function () { return adapter.myDecks(); },
    metaStats: function () { return adapter.metaStats(); },
    sanitizeText: sanitizeText,
    copyLimit: maxCopyForFile,
    valueLimit: valueLimit,
    formatoLabel: formatoLabel,
    validateDeck: validateDeckPayload,
    adapterName: adapter.name
  };
})();
