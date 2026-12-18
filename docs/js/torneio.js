/* Torneios de Joano TCG — modelo editável inspirado nos passos do Challonge.
   Formatos: eliminação simples, eliminação dupla, todos contra todos e suíço.
   Os dados ficam neste navegador (localStorage). Exporta/copia a lista e as posições. */
(function () {
  'use strict';
  var KEY = 'joano-torneios-v1';
  var root = null, state = { view: 'list', id: null, tab: 'chave', step: 1, draft: null };

  /* ---------- util ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  function uid(p) { return (p || 'id') + Math.random().toString(36).slice(2, 9); }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (e) { return []; } }
  function saveAll(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {} }
  function getT(id) { return load().filter(function (t) { return t.id === id; })[0]; }
  function putT(t) { var l = load(), i = l.map(function (x) { return x.id; }).indexOf(t.id); if (i < 0) l.unshift(t); else l[i] = t; saveAll(l); }
  function delT(id) { saveAll(load().filter(function (t) { return t.id !== id; })); }
  function nextPow2(n) { var p = 2; while (p < n) p *= 2; return p; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function fmtDate(iso) { if (!iso) return 'a definir'; var d = new Date(iso); if (isNaN(d)) return 'a definir'; return d.toLocaleDateString('pt-BR') + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
  function toast(msg) { var t = document.getElementById('dk-toast') || document.querySelector('.toast'); if (t) { t.textContent = msg; t.hidden = false; t.classList.add('on'); setTimeout(function () { t.classList.remove('on'); }, 2600); } else alert(msg); }
  var LOJAS = ['Hey! Hero Geek Store', 'Hit Legends TCG', 'Ver-O-Brick', 'Supra Cards', 'Imperium Card Games'];
  var TIPOS = { single: 'Eliminação simples', double: 'Eliminação dupla', rr: 'Todos contra todos', swiss: 'Suíço' };

  /* ---------- engine: eliminatórias ---------- */
  function seedOrder(size) { var o = [1, 2]; while (o.length < size) { var n = o.length * 2, r = []; o.forEach(function (s) { r.push(s); r.push(n + 1 - s); }); o = r; } return o; }
  function pname(T, id) { if (id === 'BYE') return 'BYE'; var p = T.players.filter(function (x) { return x.id === id; })[0]; return p ? p.nome : '—'; }
  function mk(id, br, round, idx) { return { id: id, br: br, round: round, idx: idx, p1: null, p2: null, w: null, l: null, s1: null, s2: null, auto: false, wTo: null, lTo: null, label: '' }; }

  function buildSingle(T, order) {
    var n = order.length, size = nextPow2(n), R = Math.log2(size), M = [], by = {}, seeds = seedOrder(size), r, i;
    for (r = 1; r <= R; r++) for (i = 0; i < size / Math.pow(2, r); i++) { var m = mk('W' + r + '-' + i, 'W', r, i); M.push(m); by[m.id] = m; }
    for (r = 1; r < R; r++) for (i = 0; i < size / Math.pow(2, r); i++) by['W' + r + '-' + i].wTo = ['W' + (r + 1) + '-' + Math.floor(i / 2), i % 2];
    for (i = 0; i < size / 2; i++) { var a = seeds[2 * i], b = seeds[2 * i + 1], m1 = by['W1-' + i]; m1.p1 = a <= n ? order[a - 1] : 'BYE'; m1.p2 = b <= n ? order[b - 1] : 'BYE'; }
    if (T.terceiro && R >= 2) { var m3 = mk('T3', 'T', R, 0); m3.label = 'Disputa de 3º lugar'; M.push(m3); by.T3 = m3; by['W' + (R - 1) + '-0'].lTo = ['T3', 0]; by['W' + (R - 1) + '-1'].lTo = ['T3', 1]; }
    return { M: M, by: by, size: size, R: R };
  }
  function buildDouble(T, order) {
    var n = order.length, size = nextPow2(n); if (size < 4) return buildSingle(T, order);
    var R = Math.log2(size), M = [], by = {}, seeds = seedOrder(size), r, i, k;
    function add(id, br, round, idx) { var m = mk(id, br, round, idx); M.push(m); by[id] = m; return m; }
    for (r = 1; r <= R; r++) for (i = 0; i < size / Math.pow(2, r); i++) add('W' + r + '-' + i, 'W', r, i);
    for (k = 1; k <= R - 1; k++) { var cnt = size / Math.pow(2, k + 1); for (i = 0; i < cnt; i++) { add('L' + (2 * k - 1) + '-' + i, 'L', 2 * k - 1, i); add('L' + (2 * k) + '-' + i, 'L', 2 * k, i); } }
    var gf1 = add('GF1', 'G', 1, 0); gf1.label = 'Grande final';
    var gf2 = null; if (T.gf === 2) { gf2 = add('GF2', 'G', 2, 0); gf2.label = 'Grande final (reset)'; }
    var LR = 2 * (R - 1);
    for (r = 1; r < R; r++) for (i = 0; i < size / Math.pow(2, r); i++) by['W' + r + '-' + i].wTo = ['W' + (r + 1) + '-' + Math.floor(i / 2), i % 2];
    by['W' + R + '-0'].wTo = ['GF1', 0];
    for (i = 0; i < size / 2; i++) by['W1-' + i].lTo = ['L1-' + Math.floor(i / 2), i % 2];
    for (r = 2; r <= R; r++) for (i = 0; i < size / Math.pow(2, r); i++) by['W' + r + '-' + i].lTo = ['L' + (2 * (r - 1)) + '-' + i, 1];
    for (k = 1; k <= R - 1; k++) {
      var c2 = size / Math.pow(2, k + 1);
      for (i = 0; i < c2; i++) {
        by['L' + (2 * k - 1) + '-' + i].wTo = ['L' + (2 * k) + '-' + i, 0];
        by['L' + (2 * k) + '-' + i].wTo = (2 * k < LR) ? ['L' + (2 * k + 1) + '-' + Math.floor(i / 2), i % 2] : ['GF1', 1];
      }
    }
    for (i = 0; i < size / 2; i++) { var a = seeds[2 * i], b = seeds[2 * i + 1], m1 = by['W1-' + i]; m1.p1 = a <= n ? order[a - 1] : 'BYE'; m1.p2 = b <= n ? order[b - 1] : 'BYE'; }
    return { M: M, by: by, size: size, R: R, double: true, LR: LR };
  }
  function place(B, ref, pid) { if (!ref) return; var m = B.by[ref[0]]; if (!m) return; if (ref[1] === 0) m.p1 = pid; else m.p2 = pid; }
  function settle(B, m, w, l, s1, s2, auto) {
    m.w = w; m.l = l; m.s1 = s1; m.s2 = s2; m.auto = !!auto;
    place(B, m.wTo, w); place(B, m.lTo, l);
    if (m.id === 'GF1' && B.by.GF2) { if (w === m.p2 && w !== 'BYE') { B.by.GF2.p1 = m.p1; B.by.GF2.p2 = m.p2; } else B.by.GF2.skip = true; }
  }
  function autoResolve(B) {
    var changed = true, guard = 0;
    while (changed && guard++ < 60) {
      changed = false;
      B.M.forEach(function (m) {
        if (m.w || m.skip) return;
        if (m.p1 && m.p2) {
          if (m.p1 === 'BYE' && m.p2 === 'BYE') { settle(B, m, 'BYE', 'BYE', null, null, true); changed = true; }
          else if (m.p1 === 'BYE') { settle(B, m, m.p2, 'BYE', null, null, true); changed = true; }
          else if (m.p2 === 'BYE') { settle(B, m, m.p1, 'BYE', null, null, true); changed = true; }
        }
      });
    }
  }
  function applyResults(T, B) {
    var res = T.results || {}, pass = 0, again = true;
    autoResolve(B);
    while (again && pass++ < 40) {
      again = false;
      B.M.forEach(function (m) {
        var r = res[m.id]; if (!r || m.w || m.skip || !m.p1 || !m.p2) return;
        if (r.w !== m.p1 && r.w !== m.p2) return;
        settle(B, m, r.w, r.w === m.p1 ? m.p2 : m.p1, r.s1, r.s2, false); again = true; autoResolve(B);
      });
    }
    /* resultados salvos que deixaram de valer (jogador mudou) são descartados na gravação */
    return B;
  }

  /* ---------- engine: todos contra todos e suíço ---------- */
  function buildRR(T, order) {
    var ids = order.slice(); if (ids.length % 2) ids.push('BYE');
    var n = ids.length, rounds = [], arr = ids.slice(), r, i, iter, M = [], by = {};
    for (r = 0; r < n - 1; r++) { var pairs = []; for (i = 0; i < n / 2; i++) pairs.push([arr[i], arr[n - 1 - i]]); rounds.push(pairs); arr.splice(1, 0, arr.pop()); }
    for (iter = 0; iter < (T.rrIter || 1); iter++) rounds.slice(0, n - 1).forEach(function (pairs, ri) {
      pairs.forEach(function (pr, pi) {
        var m = mk('R' + (iter * (n - 1) + ri + 1) + '-' + pi, 'R', iter * (n - 1) + ri + 1, pi);
        m.p1 = (iter % 2 && pi % 2 === 0) ? pr[1] : pr[0]; m.p2 = (m.p1 === pr[0]) ? pr[1] : pr[0];
        if (m.p1 === 'BYE' || m.p2 === 'BYE') { m.bye = true; }
        M.push(m); by[m.id] = m;
      });
    });
    return { M: M, by: by, rr: true };
  }
  function buildSwiss(T) {
    var M = [], by = {}; (T.swiss || []).forEach(function (rd, ri) { rd.forEach(function (pr, pi) { var m = mk('S' + (ri + 1) + '-' + pi, 'S', ri + 1, pi); m.p1 = pr[0]; m.p2 = pr[1]; if (pr[1] === 'BYE') m.bye = true; M.push(m); by[m.id] = m; }); });
    return { M: M, by: by, swiss: true };
  }
  function applyScoreResults(T, B) {
    var res = T.results || {};
    B.M.forEach(function (m) {
      if (m.bye) { m.w = m.p1 === 'BYE' ? m.p2 : m.p1; m.l = 'BYE'; m.auto = true; return; }
      var r = res[m.id]; if (!r) return; m.s1 = r.s1; m.s2 = r.s2; m.w = r.w; m.l = r.w === 'EMPATE' ? 'EMPATE' : (r.w === m.p1 ? m.p2 : m.p1);
    });
    return B;
  }
  function build(T) {
    var order = T.players.filter(function (p) { return !T.checkin || p.ci; }).map(function (p) { return p.id; });
    if (T.status === 'setup') order = T.players.map(function (p) { return p.id; });
    if (T.order && T.status !== 'setup') order = T.order;
    if (T.tipo === 'single') return applyResults(T, buildSingle(T, order));
    if (T.tipo === 'double') return applyResults(T, buildDouble(T, order));
    if (T.tipo === 'rr') return applyScoreResults(T, buildRR(T, order));
    return applyScoreResults(T, buildSwiss(T));
  }

  /* ---------- classificação ---------- */
  function standingsScore(T, B) {
    var pts = T.pts || { win: 1, tie: 0.5, bye: 1 }, S = {};
    T.players.forEach(function (p) { S[p.id] = { id: p.id, nome: p.nome, pts: 0, v: 0, e: 0, d: 0, pf: 0, pc: 0, opp: [], bye: 0 }; });
    B.M.forEach(function (m) {
      if (m.bye) { var rp = m.p1 === 'BYE' ? m.p2 : m.p1; if (S[rp]) { S[rp].pts += +pts.bye || 0; S[rp].v += 1; S[rp].bye++; } return; }
      if (!m.w) return;
      var a = S[m.p1], b = S[m.p2]; if (!a || !b) return;
      a.opp.push(m.p2); b.opp.push(m.p1);
      a.pf += +m.s1 || 0; a.pc += +m.s2 || 0; b.pf += +m.s2 || 0; b.pc += +m.s1 || 0;
      if (m.w === 'EMPATE') { a.e++; b.e++; a.pts += +pts.tie || 0; b.pts += +pts.tie || 0; }
      else if (m.w === m.p1) { a.v++; b.d++; a.pts += +pts.win || 0; }
      else { b.v++; a.d++; b.pts += +pts.win || 0; }
    });
    var list = Object.keys(S).map(function (k) { return S[k]; });
    list.forEach(function (x) { x.buch = x.opp.reduce(function (n, o) { return n + (S[o] ? S[o].pts : 0); }, 0); x.dif = x.pf - x.pc; });
    var tb = T.desempate || 'buchholz';
    list.sort(function (a, b) {
      if (b.pts !== a.pts) return b.pts - a.pts;
      if (tb === 'buchholz' && b.buch !== a.buch) return b.buch - a.buch;
      if (tb === 'vitorias' && b.v !== a.v) return b.v - a.v;
      if (b.dif !== a.dif) return b.dif - a.dif;
      if (b.v !== a.v) return b.v - a.v;
      return a.nome.localeCompare(b.nome);
    });
    var r = 0, prev = null; list.forEach(function (x, i) { var key = x.pts + '|' + x.dif + '|' + x.buch; if (key !== prev) { r = i + 1; prev = key; } x.rank = r; });
    return list;
  }
  function standingsElim(T, B) {
    var depth = {}, champion = null, finalists = [];
    var final = B.by.GF2 && !B.by.GF2.skip && B.by.GF2.w ? B.by.GF2 : (B.by.GF1 || B.by['W' + B.R + '-0']);
    var all = T.order || T.players.map(function (p) { return p.id; });
    if (final && final.w) { champion = final.w; if (B.by.GF2 && final === B.by.GF1 && !B.by.GF2.skip) champion = null; }
    B.M.forEach(function (m) {
      if (!m.w || !m.l || m.l === 'BYE' || m.skip) return;
      if (m.br === 'T') return;
      var d = m.br === 'G' ? 1000 + m.round : (B.double ? (m.br === 'L' ? m.round : 0) : m.round);
      if (!B.double && m.br === 'W') d = m.round;
      if (d > (depth[m.l] || -1)) depth[m.l] = d;
    });
    var third = B.by.T3 && B.by.T3.w ? B.by.T3 : null;
    var list = all.map(function (id) { return { id: id, nome: pname(T, id), d: id === champion ? 5000 : (depth[id] != null ? depth[id] : -1) }; });
    list.sort(function (a, b) { return b.d - a.d; });
    var out = [], pos = 1;
    for (var i = 0; i < list.length; i++) { if (i > 0 && list[i].d !== list[i - 1].d) pos = i + 1; out.push({ id: list[i].id, nome: list[i].nome, rank: list[i].d === -1 ? '—' : pos, d: list[i].d }); }
    if (third) { out.forEach(function (x) { if (x.id === third.w) x.rank = 3; else if (x.id === third.l) x.rank = 4; }); out.sort(function (a, b) { var ra = a.rank === '—' ? 99 : a.rank, rb = b.rank === '—' ? 99 : b.rank; return ra - rb; }); }
    return out;
  }
  function standings(T, B) { return (B.rr || B.swiss) ? standingsScore(T, B) : standingsElim(T, B); }

  /* ---------- suíço: gerar rodada ---------- */
  function swissTotalRounds(T) { return T.swissRounds || Math.max(1, Math.ceil(Math.log2(Math.max(2, T.order ? T.order.length : T.players.length)))); }
  function swissNext(T) {
    var B = build(T), S = standingsScore(T, B), played = {}, hadBye = {}; B.M.forEach(function (m) { if (m.bye) hadBye[m.p1 === 'BYE' ? m.p2 : m.p1] = 1; else { played[m.p1 + '|' + m.p2] = 1; played[m.p2 + '|' + m.p1] = 1; } });
    var ids = (T.swiss && T.swiss.length) ? S.map(function (x) { return x.id; }) : shuffle(T.order);
    var pairs = [], left = ids.slice(), byeP = null;
    if (left.length % 2) { for (var k = left.length - 1; k >= 0; k--) if (!hadBye[left[k]]) { byeP = left[k]; left.splice(k, 1); break; } if (!byeP) byeP = left.pop(); }
    function solve(arr) { if (!arr.length) return []; var a = arr[0]; for (var i = 1; i < arr.length; i++) { var b = arr[i]; if (played[a + '|' + b]) continue; var rest = arr.slice(1, i).concat(arr.slice(i + 1)), r = solve(rest); if (r) return [[a, b]].concat(r); } return null; }
    var sol = solve(left); if (!sol) { sol = []; for (var j = 0; j < left.length; j += 2) sol.push([left[j], left[j + 1]]); }
    pairs = sol; if (byeP) pairs.push([byeP, 'BYE']);
    T.swiss = (T.swiss || []).concat([pairs]);
  }

  /* ---------- ações ---------- */
  function logAdd(T, txt) { T.log = T.log || []; T.log.unshift({ t: new Date().toISOString(), txt: txt }); }
  function startT(T) {
    var list = T.players.filter(function (p) { return !T.checkin || p.ci; });
    if (list.length < 2) return 'Adicione pelo menos 2 participantes' + (T.checkin ? ' com check-in feito' : '') + ' para iniciar.';
    if (T.tipo === 'double' && list.length < 3) return 'A eliminação dupla precisa de pelo menos 3 participantes.';
    T.order = list.map(function (p) { return p.id; }); T.status = 'andamento'; T.results = {}; T.swiss = [];
    if (T.tipo === 'swiss') { T.swissRounds = swissTotalRounds(T); swissNext(T); }
    logAdd(T, 'Torneio iniciado com ' + list.length + ' participantes.'); return '';
  }
  function report(T, id, s1, s2, w) {
    var B = build(T), m = B.by[id]; if (!m) return;
    if (w == null) { s1 = +s1; s2 = +s2; if (isNaN(s1) || isNaN(s2)) return 'Informe os dois placares.'; if (s1 === s2) { if (B.rr || B.swiss) w = 'EMPATE'; else return 'Em eliminatória não há empate: informe um vencedor.'; } else w = s1 > s2 ? m.p1 : m.p2; }
    else { if (s1 === '' || s1 == null) s1 = w === m.p1 ? 1 : 0; if (s2 === '' || s2 == null) s2 = w === m.p2 ? 1 : 0; }
    T.results = T.results || {}; T.results[id] = { s1: +s1, s2: +s2, w: w };
    logAdd(T, 'Resultado: ' + pname(T, m.p1) + ' ' + s1 + ' × ' + s2 + ' ' + pname(T, m.p2) + (w === 'EMPATE' ? ' (empate)' : ''));
    prune(T); checkDone(T); return '';
  }
  function prune(T) { /* remove resultados que não valem mais após uma edição */
    if (T.tipo !== 'single' && T.tipo !== 'double') return;
    var B = build(T), keep = {};
    B.M.forEach(function (m) { if (m.w && !m.auto && T.results[m.id] && T.results[m.id].w === m.w) keep[m.id] = T.results[m.id]; });
    T.results = keep;
  }
  function checkDone(T) {
    var B = build(T), done = false;
    if (T.tipo === 'single' || T.tipo === 'double') {
      var f = B.by.GF2 && !B.by.GF2.skip ? B.by.GF2 : (B.by.GF1 || B.by['W' + B.R + '-0']);
      if (B.by.GF2 && B.by.GF1.w && B.by.GF2.skip) f = B.by.GF1;
      done = !!(f && f.w) && (!B.by.T3 || !!B.by.T3.w);
    } else if (T.tipo === 'rr') done = B.M.every(function (m) { return m.w || m.bye; });
    else done = (T.swiss || []).length >= swissTotalRounds(T) && B.M.every(function (m) { return m.w || m.bye; });
    if (done && T.status === 'andamento') { T.status = 'finalizado'; logAdd(T, 'Torneio finalizado.'); }
    if (!done && T.status === 'finalizado') T.status = 'andamento';
  }

  /* ---------- UI: lista ---------- */
  function statusBadge(T) { var l = { setup: 'Configuração', andamento: 'Em andamento', finalizado: 'Finalizado' }[T.status]; return '<span class="tr-badge ' + T.status + '">' + l + '</span>'; }
  function viewList() {
    var l = load();
    return '<div class="tr-head"><div><p class="tr-eyebrow">Torneios</p><h2>Seus torneios</h2></div><div class="tr-head-btns"><a class="btn btn-ghost btn-sm" href="#">← Decks</a><button class="btn btn-red" data-tr="new">+ Criar torneio</button></div></div>' +
      (l.length ? '<ul class="tr-cards">' + l.map(function (T) { return '<li class="tr-card"><div><b>' + esc(T.nome) + '</b>' + statusBadge(T) + '<small>' + TIPOS[T.tipo] + ' · ' + T.players.length + ' participantes · ' + fmtDate(T.inicio) + '</small></div><div class="tr-card-btns"><button class="btn btn-red btn-sm" data-tr="open" data-id="' + T.id + '">Abrir</button></div></li>'; }).join('') + '</ul>'
        : '<div class="tr-empty"><h3>Nenhum torneio ainda</h3><p>Crie o primeiro em 4 passos: informações, formato, inscrição e opções. Depois adicione os participantes e gere a chave.</p><button class="btn btn-red" data-tr="new">Criar meu primeiro torneio</button></div>') +
      '<p class="tr-note">Os torneios ficam salvos neste navegador. Use “Copiar resumo” dentro do torneio para guardar ou compartilhar.</p>';
  }

  /* ---------- UI: assistente ---------- */
  function newDraft() {
    return { nome: '', descricao: '', inicio: '', deck: '20', local: 'Presencial', localTxt: '', oficial: true, loja: '', evento: '', organizador: '', tipo: 'single', terceiro: true, gf: 2, rrIter: 1, swissRounds: '', pts: { win: 1, tie: 0.5, bye: 1 }, desempate: 'buchholz', inscricao: 'lista', cap: '', checkin: false, hideSeeds: false, quick: false, publico: true, anuncios: true };
  }
  var STEPS = ['Informações básicas', 'Formato', 'Inscrição', 'Opções'];
  function stepper() { return '<ol class="tr-steps">' + STEPS.map(function (s, i) { return '<li class="' + (i + 1 < state.step ? 'done' : i + 1 === state.step ? 'cur' : '') + '"><button type="button" data-tr="step" data-n="' + (i + 1) + '"><i>' + (i + 1 < state.step ? '✓' : i + 1) + '</i>' + s + '</button></li>'; }).join('') + '</ol>'; }
  function fld(label, inner, help) { return '<label class="tr-f"><span>' + label + '</span>' + inner + (help ? '<small>' + help + '</small>' : '') + '</label>'; }
  function chk(name, label, on, help) { return '<label class="tr-chk"><input type="checkbox" data-k="' + name + '"' + (on ? ' checked' : '') + '><span>' + label + (help ? '<small>' + help + '</small>' : '') + '</span></label>'; }
  function opt(name, val, label, cur, help) { return '<label class="tr-opt' + (cur === val ? ' on' : '') + '"><input type="radio" name="' + name + '" data-k="' + name + '" value="' + val + '"' + (cur === val ? ' checked' : '') + '><span><b>' + label + '</b>' + (help ? '<small>' + help + '</small>' : '') + '</span></label>'; }
  function viewWizard() {
    var d = state.draft, h = '<div class="tr-head"><div><p class="tr-eyebrow">Novo torneio</p><h2>' + STEPS[state.step - 1] + '</h2></div><button class="btn btn-ghost btn-sm" data-tr="list">Cancelar</button></div>' + stepper() + '<div class="tr-form">';
    if (state.step === 1) {
      h += fld('Nome do torneio *', '<input type="text" data-k="nome" maxlength="80" value="' + esc(d.nome) + '" placeholder="Ex.: Copa Joano — Dezembro">') +
        fld('Descrição', '<textarea data-k="descricao" rows="3" maxlength="500" placeholder="Regras da casa, premiação, informações para os jogadores…">' + esc(d.descricao) + '</textarea>') +
        '<div class="tr-two">' + fld('Jogo', '<input type="text" value="Joano TCG" disabled>') + fld('Modo de deck', '<select data-k="deck"><option value="20"' + (d.deck === '20' ? ' selected' : '') + '>Simplificado — 20 cartas</option><option value="50"' + (d.deck === '50' ? ' selected' : '') + '>Longa — 50 cartas</option></select>', 'Siga as regras de valor dos decks.') + '</div>' +
        fld('Data e hora de início *', '<input type="datetime-local" data-k="inicio" value="' + esc(d.inicio) + '">') +
        '<div class="tr-opts">' + opt('oficial', 'sim', 'Torneio oficial (vale para o ranking)', d.oficial ? 'sim' : 'nao', 'Só pode ser realizado em uma loja parceira de Joano.') + opt('oficial', 'nao', 'Torneio amistoso (fora do ranking)', d.oficial ? 'sim' : 'nao', 'Pode ser em qualquer lugar, inclusive online.') + '</div>' +
        (d.oficial ? fld('Loja parceira onde o torneio será realizado *', '<select data-k="loja"><option value="">Escolha a loja ou evento…</option>' + LOJAS.map(function (l) { return '<option' + (d.loja === l ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('') + '<option value="__evento"' + (d.loja === '__evento' ? ' selected' : '') + '>🎪 Evento</option></select>', 'Torneio oficial acontece em loja parceira ou em um evento. Todo resultado passa pela aprovação do Joano antes de entrar no ranking.') + (d.loja === '__evento' ? fld('Nome do evento *', '<input type="text" data-k="evento" maxlength="80" value="' + esc(d.evento) + '" placeholder="Ex.: Corujão Geek — Edição de Natal">') : '')
          : fld('Local ou link da sala', '<input type="text" data-k="localTxt" value="' + esc(d.localTxt) + '" placeholder="Endereço, loja ou link do Joano Online">')) +
        fld('Organizador do torneio *', '<input type="text" data-k="organizador" maxlength="60" value="' + esc(d.organizador) + '" placeholder="Digite o nome completo do organizador">', 'Quem vai conduzir o torneio e responder por ele.');
    } else if (state.step === 2) {
      h += '<div class="tr-opts">' + Object.keys(TIPOS).map(function (k) { return opt('tipo', k, TIPOS[k], d.tipo, { single: 'Perdeu, saiu. Rápido e direto.', double: 'Só sai quem perde duas vezes.', rr: 'Todos jogam contra todos; vence quem somar mais pontos.', swiss: 'Rodadas contra adversários de campanha parecida, sem eliminar.' }[k]); }).join('') + '</div>';
      if (d.tipo === 'single') h += chk('terceiro', 'Disputa de 3º lugar', d.terceiro, 'Os perdedores das semifinais jogam entre si.');
      if (d.tipo === 'double') h += '<div class="tr-opts">' + opt('gf', '2', 'Grande final em 1 ou 2 jogos', String(d.gf), 'Quem vem da chave dos perdedores precisa vencer duas vezes.') + opt('gf', '1', 'Grande final em 1 jogo', String(d.gf)) + '</div>';
      if (d.tipo === 'rr') h += '<div class="tr-two">' + fld('Turnos', '<select data-k="rrIter"><option value="1"' + (d.rrIter == 1 ? ' selected' : '') + '>1 vez</option><option value="2"' + (d.rrIter == 2 ? ' selected' : '') + '>2 vezes</option><option value="3"' + (d.rrIter == 3 ? ' selected' : '') + '>3 vezes</option></select>') + '</div>';
      if (d.tipo === 'swiss') h += '<div class="tr-two">' + fld('Número de rodadas', '<input type="number" min="1" max="12" data-k="swissRounds" value="' + esc(d.swissRounds) + '" placeholder="automático">', 'Em branco: calcula pela quantidade de jogadores.') + '</div>';
      if (d.tipo === 'rr' || d.tipo === 'swiss') h += '<div class="tr-three">' + fld('Pontos por vitória', '<input type="number" step="0.5" data-k="pts.win" value="' + d.pts.win + '">') + fld('Pontos por empate', '<input type="number" step="0.5" data-k="pts.tie" value="' + d.pts.tie + '">') + fld('Pontos por bye', '<input type="number" step="0.5" data-k="pts.bye" value="' + d.pts.bye + '">') + '</div>' +
        fld('Critério de desempate', '<select data-k="desempate"><option value="buchholz"' + (d.desempate === 'buchholz' ? ' selected' : '') + '>Buchholz (força dos adversários)</option><option value="vitorias"' + (d.desempate === 'vitorias' ? ' selected' : '') + '>Vitórias</option><option value="saldo"' + (d.desempate === 'saldo' ? ' selected' : '') + '>Saldo de pontos</option></select>');
    } else if (state.step === 3) {
      h += '<div class="tr-opts">' + opt('inscricao', 'lista', 'Eu informo a lista de participantes', d.inscricao, 'Você adiciona os jogadores um a um ou colando uma lista.') + opt('inscricao', 'aberta', 'Inscrição aberta com limite de vagas', d.inscricao, 'Você controla as vagas e confirma cada jogador na tela de participantes.') + '</div>' +
        '<div class="tr-two">' + fld('Máximo de participantes', '<input type="number" min="2" data-k="cap" value="' + esc(d.cap) + '" placeholder="sem limite">') + '</div>' +
        chk('checkin', 'Exigir check-in antes de começar', d.checkin, 'Só quem fez check-in entra na chave quando você iniciar.');
    } else {
      h += chk('hideSeeds', 'Ocultar o número dos seeds', d.hideSeeds) + chk('quick', 'Avanço rápido: informar só o vencedor, sem placar', d.quick, 'Mais rápido de operar na mesa.') + chk('publico', 'Aparecer na lista de torneios da comunidade', d.publico) + chk('anuncios', 'Mostrar aba de anúncios', d.anuncios);
    }
    h += '</div><div class="tr-foot">' + (state.step > 1 ? '<button class="btn btn-ghost" data-tr="prev">← Voltar</button>' : '<span></span>') +
      (state.step < 4 ? '<button class="btn btn-red" data-tr="next">Continuar →</button>' : '<button class="btn btn-red" data-tr="create">Salvar e continuar</button>') + '</div><p class="tr-msg" id="tr-msg" role="status"></p>';
    return h;
  }
  function setDraft(k, v) { var d = state.draft; if (k === 'oficial') { d.oficial = v === 'sim'; return; } if (k.indexOf('pts.') === 0) { d.pts[k.slice(4)] = +v; return; } if (k === 'gf' || k === 'rrIter') v = +v; d[k] = v; }
  function step1Error(d) {
    if (!d.nome.trim()) return 'Dê um nome ao torneio (passo 1).';
    if (!d.inicio) return 'Informe a data e hora de início (passo 1).';
    if (d.oficial && !d.loja) return 'Torneio oficial: escolha a loja parceira ou Evento (passo 1).';
    if (d.oficial && d.loja === '__evento' && !d.evento.trim()) return 'Escreva o nome do evento (passo 1).';
    if (!d.organizador.trim()) return 'Digite o nome do organizador do torneio (passo 1).';
    return '';
  }
  function createFromDraft() {
    var d = state.draft; var e1 = step1Error(d); if (e1) return e1;
    var T = { id: uid('t'), criado: new Date().toISOString(), status: 'setup', players: [], results: {}, log: [], anuncios: [], nome: d.nome.trim(), descricao: d.descricao, inicio: d.inicio, deck: d.deck, local: d.oficial ? 'Presencial' : d.local, oficial: !!d.oficial, localTipo: d.oficial && d.loja === '__evento' ? 'evento' : 'loja', loja: d.oficial && d.loja !== '__evento' ? d.loja : '', organizador: d.organizador.trim(), localTxt: d.oficial ? (d.loja === '__evento' ? d.evento.trim() : d.loja) : d.localTxt, tipo: d.tipo, terceiro: !!d.terceiro, gf: +d.gf || 2, rrIter: +d.rrIter || 1, swissRounds: +d.swissRounds || 0, pts: d.pts, desempate: d.desempate, inscricao: d.inscricao, cap: +d.cap || 0, checkin: !!d.checkin, hideSeeds: !!d.hideSeeds, quick: !!d.quick, publico: !!d.publico, mostrarAnuncios: !!d.anuncios };
    logAdd(T, 'Torneio criado.'); putT(T); state.view = 'manage'; state.id = T.id; state.tab = 'participantes'; return '';
  }

  /* ---------- campeão: registrar o deck, a foto e o crédito ---------- */
  function champPanel(T, B) {
    if (T.status !== 'finalizado') return '';
    var S = standings(T, B), w = S[0]; if (!w) return '';
    var foto = T.campFoto || '';
    return '<div class="tr-champ"><h3>🏆 Campeão: ' + esc(w.nome) + '</h3><p>Parabéns! Agora registre o deck vencedor no site. Ele aparece em <b>Decks</b> com o selo de campeão, o nome do torneio e a loja.</p>' +
      '<div class="tr-champ-grid"><div class="tr-champ-photo">' + (foto ? '<img src="' + esc(foto) + '" alt="Foto do campeão">' : '') + fld('Foto do campeão', '<input type="file" accept="image/*" id="tr-champ-foto">', 'Uma foto de rosto ou com o troféu. Ela é reduzida automaticamente.') + '</div>' +
      fld('Onde foi o campeonato? (loja ou local) *', '<input type="text" id="tr-champ-local" maxlength="80" value="' + esc(T.campLocal != null ? T.campLocal : (T.localTxt || '')) + '" placeholder="Ex.: Loja Dragão Verde — Recife">') +
      fld('E-mail do campeão (se ele já tem conta no Joano)', '<input type="email" id="tr-champ-email" autocomplete="off" placeholder="nome@email.com">', 'Usado só para creditar o título na conta dele. O e-mail não é guardado nem exibido: salvamos apenas uma assinatura criptografada.') + '</div>' +
      '<p><button class="btn btn-red" data-tr="champ">Registrar o deck do campeão →</button></p>' + compBox(T) + '</div>';
  }
  /* ---------- competitivo: banidas + envio para aprovação ---------- */
  var deckCache = null;
  function cardNames() { var seen = {}, out = []; (window.CARDS || []).forEach(function (c) { if (c.nome && !seen[c.nome]) { seen[c.nome] = 1; out.push(c.nome); } }); return out.sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); }); }
  function compBox(T) {
    if (!T.oficial) return '<div class="tr-comp"><p class="tr-note">Torneio amistoso não entra no ranking do Competitivo.</p></div>';
    var ban = T.banidas || [], names = cardNames();
    var sel = [0, 1, 2].map(function (i) { return '<select id="tr-ban-' + i + '" data-tr-ban="' + i + '"><option value="">Carta banida ' + (i + 1) + '</option>' + names.map(function (n) { return '<option' + (ban[i] === n ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>'; }).join('');
    var env = T.envio ? '<p class="tr-sent">' + (T.envio.status === 'aprovado' ? '✅ Aprovado pelo Joano' : T.envio.status === 'recusado' ? '❌ Recusado pelo Joano' : '⏳ Enviado: aguardando aprovação do Joano') + '</p>' : '<p><button class="btn btn-red" data-tr="envio">Enviar resultado para aprovação</button></p>';
    return '<div class="tr-comp"><h4>🚫 Cartas banidas neste torneio</h4><p class="tr-note">Geralmente 3 cartas são banidas em torneios oficiais.</p><div class="tr-ban">' + sel + '</div>' +
      fld('Deck do campeão (se já estiver registrado em Decks)', '<select id="tr-champ-deck" data-tr-deck="1"><option value="">' + (T.campDeck ? 'Deck selecionado' : 'Selecione (opcional)') + '</option></select>', 'Usado no ranking de decks e no uso de cartas do Competitivo.') +
      '<p class="tr-note">O resultado só entra no ranking depois que o Joano aprovar.</p>' + env + '</div>';
  }
  function fillDeckSelect(T) {
    var el = document.getElementById('tr-champ-deck'); if (!el) return;
    var go = function (list) { var cur = T.campDeck || ''; el.innerHTML = '<option value="">Selecione (opcional)</option>' + list.map(function (d) { return '<option value="' + esc(d.id) + '"' + (d.id === cur ? ' selected' : '') + '>' + esc(d.nome) + '</option>'; }).join(''); };
    if (deckCache) return go(deckCache);
    var J = window.JoanoDecks; if (!J || !J.listDecks) return;
    Promise.resolve(J.listDecks({ sort: 'recent' })).then(function (l) { deckCache = (l || []).map(function (d) { return { id: d.id, nome: d.nome }; }); go(deckCache); }).catch(function () {});
  }
  function resizePhoto(file, cb) {
    var fr = new FileReader();
    fr.onload = function () { var im = new Image(); im.onload = function () { var s = 240, c = document.createElement('canvas'); c.width = c.height = s; var m = Math.min(im.width, im.height), sx = (im.width - m) / 2, sy = (im.height - m) / 2; c.getContext('2d').drawImage(im, sx, sy, m, m, 0, 0, s, s); cb(c.toDataURL('image/jpeg', 0.72)); }; im.onerror = function () { cb(''); }; im.src = fr.result; };
    fr.onerror = function () { cb(''); }; fr.readAsDataURL(file);
  }
  /* ---------- UI: gestão ---------- */
  var TABS = [['chave', 'Chave'], ['participantes', 'Participantes'], ['posicoes', 'Posições'], ['anuncios', 'Anúncios'], ['historico', 'Histórico'], ['config', 'Configurações']];
  function viewManage(T) {
    var B = T.status === 'setup' ? null : build(T), tabs = TABS.filter(function (t) { return t[0] !== 'anuncios' || T.mostrarAnuncios !== false; });
    var next = T.status === 'setup' ? (T.players.length < 2 ? 'Próximo passo: <b>adicionar participantes</b> (mínimo 2).' : 'Tudo pronto: <b>inicie o torneio</b> para gerar a chave.') : T.status === 'andamento' ? 'Torneio em andamento. Registre os resultados na aba <b>Chave</b>.' : 'Torneio finalizado. Veja as <b>Posições</b>.';
    var h = '<div class="tr-head"><div><p class="tr-eyebrow"><a href="#torneio" data-tr="list">Torneios</a> › ' + TIPOS[T.tipo] + '</p><h2>' + esc(T.nome) + ' ' + statusBadge(T) + '</h2></div><div class="tr-head-btns">' +
      (T.status === 'setup' ? '<button class="btn btn-red" data-tr="start">Iniciar torneio</button>' : '') + (T.status === 'andamento' && T.tipo === 'swiss' ? swissBtn(T) : '') + '<button class="btn btn-ghost btn-sm" data-tr="copy">Copiar resumo</button></div></div>' +
      '<div class="tr-info"><span>🎮 Joano TCG · ' + (T.deck === '50' ? 'deck de 50 cartas' : 'deck de 20 cartas') + '</span><span>📅 ' + fmtDate(T.inicio) + '</span><span>' + (T.oficial ? '✅ Oficial · ranking' : 'Amistoso') + '</span><span>📍 ' + esc(T.local) + (T.localTxt ? ' — ' + esc(T.localTxt) : '') + '</span><span>👤 Organizador: ' + esc(T.organizador || '—') + '</span><span>👥 ' + T.players.length + (T.cap ? '/' + T.cap : '') + ' participantes</span></div>' +
      '<p class="tr-next">' + next + '</p>' + (B ? champPanel(T, B) : '') + '<nav class="tr-tabs">' + tabs.map(function (t) { return '<button class="' + (state.tab === t[0] ? 'on' : '') + '" data-tr="tab" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</nav><div class="tr-body">';
    if (state.tab === 'chave') h += tabChave(T, B); else if (state.tab === 'participantes') h += tabPart(T); else if (state.tab === 'posicoes') h += tabPos(T, B);
    else if (state.tab === 'anuncios') h += tabAnun(T); else if (state.tab === 'historico') h += tabLog(T); else h += tabConfig(T);
    return h + '</div><p class="tr-msg" id="tr-msg" role="status"></p>';
  }
  function swissBtn(T) {
    var B = build(T), cur = (T.swiss || []).length, done = B.M.every(function (m) { return m.w || m.bye; });
    if (cur >= swissTotalRounds(T)) return '';
    return '<button class="btn btn-red" data-tr="swiss-next"' + (done ? '' : ' disabled title="Registre todos os resultados da rodada atual"') + '>Gerar rodada ' + (cur + 1) + '</button>';
  }
  function matchCard(T, m, B) {
    function side(pid, score, win) { var nm = pid ? pname(T, pid) : 'a definir'; var seed = (!T.hideSeeds && T.order && pid && pid !== 'BYE') ? '<i>' + (T.order.indexOf(pid) + 1) + '</i>' : ''; return '<div class="tr-side' + (win ? ' win' : '') + (pid === 'BYE' ? ' bye' : '') + '">' + seed + '<span>' + esc(nm) + '</span><b>' + (score == null ? '' : score) + '</b></div>'; }
    var done = m.w, ready = m.p1 && m.p2 && m.p1 !== 'BYE' && m.p2 !== 'BYE', edit = '';
    if (T.status === 'andamento' || T.status === 'finalizado') {
      if (ready && !m.skip) {
        var r = (T.results || {})[m.id] || {};
        edit = '<div class="tr-rep" data-m="' + m.id + '">' + (T.quick ? '' : '<input type="number" min="0" data-s="1" value="' + (r.s1 == null ? '' : r.s1) + '" aria-label="Placar ' + esc(pname(T, m.p1)) + '"><span>×</span><input type="number" min="0" data-s="2" value="' + (r.s2 == null ? '' : r.s2) + '" aria-label="Placar ' + esc(pname(T, m.p2)) + '">' + '<button class="btn btn-red btn-xs" data-tr="rep">Salvar</button>') +
          '<button class="btn btn-ghost btn-xs" data-tr="win" data-w="' + m.p1 + '" title="' + esc(pname(T, m.p1)) + ' venceu">◀ venceu</button><button class="btn btn-ghost btn-xs" data-tr="win" data-w="' + m.p2 + '" title="' + esc(pname(T, m.p2)) + ' venceu">venceu ▶</button>' +
          ((B.rr || B.swiss) ? '<button class="btn btn-ghost btn-xs" data-tr="win" data-w="EMPATE">empate</button>' : '') + (done ? '<button class="btn btn-ghost btn-xs" data-tr="undo">Reabrir</button>' : '') + '</div>';
      }
    }
    return '<div class="tr-m' + (done ? ' done' : '') + (m.skip ? ' skip' : '') + '" id="m-' + m.id + '">' + (m.label ? '<em>' + m.label + '</em>' : '') + side(m.p1, m.s1, m.w === m.p1 && done) + side(m.p2, m.s2, m.w === m.p2 && done) + (m.w === 'EMPATE' ? '<small class="tr-tie">Empate</small>' : '') + (m.skip ? '<small class="tr-tie">Não necessário</small>' : '') + edit + '</div>';
  }
  function colsHtml(T, matches, title, nameFn) {
    var rounds = {}; matches.forEach(function (m) { (rounds[m.round] = rounds[m.round] || []).push(m); });
    return '<h3 class="tr-sub">' + title + '</h3><div class="tr-bracket">' + Object.keys(rounds).map(function (r) { return '<div class="tr-col"><h4>' + nameFn(+r, rounds[r].length) + '</h4><div class="tr-col-in">' + rounds[r].map(function (m) { return matchCard(T, m, T._B); }).join('') + '</div></div>'; }).join('') + '</div>';
  }
  function tabChave(T, B) {
    if (!B) return '<div class="tr-empty"><h3>A chave aparece aqui</h3><p>Adicione os participantes, ajuste a ordem dos seeds e clique em <b>Iniciar torneio</b>.</p>' + (T.players.length >= 2 ? '<button class="btn btn-red" data-tr="start">Iniciar torneio</button>' : '<button class="btn btn-ghost" data-tr="tab" data-t="participantes">Ir para participantes</button>') + '</div>';
    T._B = B; var h = '';
    function rn(R, tot, size) { var left = (size || 0) / Math.pow(2, R); if (left === 1) return 'Final'; if (left === 2) return 'Semifinal'; if (left === 4) return 'Quartas de final'; return 'Rodada ' + R; }
    if (B.rr || B.swiss) {
      var rounds = {}; B.M.forEach(function (m) { (rounds[m.round] = rounds[m.round] || []).push(m); });
      h += Object.keys(rounds).map(function (r) { return '<h3 class="tr-sub">Rodada ' + r + '</h3><div class="tr-round">' + rounds[r].map(function (m) { return m.bye ? '<div class="tr-m done"><div class="tr-side win"><span>' + esc(pname(T, m.p1 === 'BYE' ? m.p2 : m.p1)) + '</span><b></b></div><small class="tr-tie">Folga (bye)</small></div>' : matchCard(T, m, B); }).join('') + '</div>'; }).join('');
      if (B.swiss) h += '<p class="tr-note">Rodadas: ' + (T.swiss || []).length + ' de ' + swissTotalRounds(T) + '. Registre todos os resultados e clique em “Gerar rodada” para o próximo emparelhamento.</p>';
      return h;
    }
    var W = B.M.filter(function (m) { return m.br === 'W'; });
    h += colsHtml(T, W, B.double ? 'Chave dos vencedores' : 'Chave', function (r, c) { return rn(r, c, B.size); });
    if (B.double) {
      h += colsHtml(T, B.M.filter(function (m) { return m.br === 'L'; }), 'Chave dos perdedores', function (r) { return r === B.LR ? 'Final dos perdedores' : 'Rodada ' + r; });
      h += colsHtml(T, B.M.filter(function (m) { return m.br === 'G'; }), 'Grande final', function (r) { return r === 1 ? 'Jogo 1' : 'Jogo 2 (reset)'; });
    }
    if (B.by.T3) h += colsHtml(T, [B.by.T3], 'Disputa de 3º lugar', function () { return '3º lugar'; });
    return h;
  }
  function tabPart(T) {
    var locked = T.status !== 'setup';
    return (locked ? '<p class="tr-note">Torneio iniciado: a lista está travada. Para mudar, use <b>Configurações › Reiniciar chave</b>.</p>' : '<div class="tr-add"><input type="text" id="tr-newp" maxlength="40" placeholder="Nome do participante" aria-label="Nome do participante"><input type="text" id="tr-newdeck" maxlength="40" placeholder="Deck (opcional)" aria-label="Deck"><button class="btn btn-red btn-sm" data-tr="addp">Adicionar</button><button class="btn btn-ghost btn-sm" data-tr="bulk">Adicionar em massa</button><button class="btn btn-ghost btn-sm" data-tr="shuffle">Embaralhar seeds</button></div><div class="tr-bulk" id="tr-bulk" hidden><textarea id="tr-bulktxt" rows="6" placeholder="Um nome por linha. Use “Nome — Deck” para informar o deck."></textarea><button class="btn btn-red btn-sm" data-tr="bulkgo">Adicionar lista</button></div>') +
      (T.players.length ? '<ol class="tr-plist">' + T.players.map(function (p, i) { return '<li><i>' + (i + 1) + '</i><span class="n">' + esc(p.nome) + (p.deck ? '<small>' + esc(p.deck) + '</small>' : '') + '</span>' + (T.checkin ? '<label class="tr-ci"><input type="checkbox" data-tr="ci" data-id="' + p.id + '"' + (p.ci ? ' checked' : '') + (T.status === 'finalizado' ? ' disabled' : '') + '> check-in</label>' : '') + (locked ? '' : '<span class="tr-pbtn"><button data-tr="up" data-id="' + p.id + '" aria-label="Subir">▲</button><button data-tr="down" data-id="' + p.id + '" aria-label="Descer">▼</button><button data-tr="ren" data-id="' + p.id + '" aria-label="Renomear">✎</button><button data-tr="delp" data-id="' + p.id + '" aria-label="Remover">✕</button></span>') + '</li>'; }).join('') + '</ol>' : '<div class="tr-empty"><p>Nenhum participante ainda.</p></div>') +
      (T.cap && T.players.length >= T.cap ? '<p class="tr-note">Limite de ' + T.cap + ' participantes atingido.</p>' : '');
  }
  function tabPos(T, B) {
    if (!B) return '<div class="tr-empty"><p>As posições aparecem depois que o torneio começar.</p></div>';
    var S = standings(T, B), score = B.rr || B.swiss;
    return '<table class="tr-table"><thead><tr><th>#</th><th>Participante</th>' + (score ? '<th>Pts</th><th>V</th><th>E</th><th>D</th><th>Saldo</th>' + (B.swiss ? '<th>Buchholz</th>' : '') : '') + '</tr></thead><tbody>' +
      S.map(function (x) { return '<tr class="' + (x.rank === 1 ? 'first' : '') + '"><td>' + x.rank + (score ? 'º' : (x.rank === '—' ? '' : 'º')) + '</td><td>' + esc(x.nome) + '</td>' + (score ? '<td><b>' + x.pts + '</b></td><td>' + x.v + '</td><td>' + x.e + '</td><td>' + x.d + '</td><td>' + x.dif + '</td>' + (B.swiss ? '<td>' + x.buch + '</td>' : '') : '') + '</tr>'; }).join('') + '</tbody></table>';
  }
  function tabAnun(T) {
    return '<div class="tr-add"><input type="text" id="tr-an" maxlength="200" placeholder="Escreva um aviso para os jogadores" aria-label="Aviso"><button class="btn btn-red btn-sm" data-tr="addan">Publicar aviso</button></div>' +
      ((T.anuncios && T.anuncios.length) ? '<ul class="tr-log">' + T.anuncios.map(function (a, i) { return '<li><time>' + fmtDate(a.t) + '</time> ' + esc(a.txt) + ' <button data-tr="delan" data-i="' + i + '" aria-label="Apagar aviso">✕</button></li>'; }).join('') + '</ul>' : '<div class="tr-empty"><p>Nenhum anúncio. Use para avisar horários, mesas e mudanças.</p></div>');
  }
  function tabLog(T) { return (T.log && T.log.length) ? '<ul class="tr-log">' + T.log.map(function (a) { return '<li><time>' + fmtDate(a.t) + '</time> ' + esc(a.txt) + '</li>'; }).join('') + '</ul>' : '<div class="tr-empty"><p>Sem eventos ainda.</p></div>'; }
  function tabConfig(T) {
    var d = T;
    return '<div class="tr-form">' + fld('Nome do torneio', '<input type="text" data-c="nome" maxlength="80" value="' + esc(d.nome) + '">') + fld('Descrição', '<textarea data-c="descricao" rows="3" maxlength="500">' + esc(d.descricao || '') + '</textarea>') +
      '<div class="tr-two">' + fld('Início', '<input type="datetime-local" data-c="inicio" value="' + esc(d.inicio) + '">') + fld('Máximo de participantes', '<input type="number" min="0" data-c="cap" value="' + (d.cap || '') + '">') + '</div>' +
      fld('Organizador', '<input type="text" data-c="organizador" maxlength="60" value="' + esc(d.organizador || '') + '">') + (d.oficial ? '' : fld('Endereço ou link', '<input type="text" data-c="localTxt" value="' + esc(d.localTxt || '') + '">')) +
      '<label class="tr-chk"><input type="checkbox" data-c="quick"' + (d.quick ? ' checked' : '') + '><span>Avanço rápido (só o vencedor)</span></label><label class="tr-chk"><input type="checkbox" data-c="hideSeeds"' + (d.hideSeeds ? ' checked' : '') + '><span>Ocultar seeds</span></label>' +
      '<p class="tr-foot2"><button class="btn btn-red btn-sm" data-tr="saveconf">Salvar mudanças</button>' + (T.status !== 'setup' ? ' <button class="btn btn-ghost btn-sm" data-tr="reset">Reiniciar chave</button>' : '') + ' <button class="btn btn-ghost btn-sm tr-danger" data-tr="del">Excluir torneio</button></p></div>';
  }
  function summaryText(T) {
    var B = T.status === 'setup' ? null : build(T), o = [T.nome + ' — Joano TCG', TIPOS[T.tipo] + ' · ' + (T.deck === '50' ? '50' : '20') + ' cartas · ' + fmtDate(T.inicio), ''];
    o.push('Participantes:'); T.players.forEach(function (p, i) { o.push((i + 1) + '. ' + p.nome + (p.deck ? ' (' + p.deck + ')' : '')); });
    if (B) { o.push('', 'Posições:'); standings(T, B).forEach(function (x) { o.push(x.rank + 'º ' + x.nome + (x.pts != null ? ' — ' + x.pts + ' pts' : '')); }); }
    return o.join('\n');
  }

  /* ---------- render e eventos ---------- */
  function render() {
    if (!root) return;
    var h;
    if (state.view === 'wizard') h = viewWizard();
    else if (state.view === 'manage') { var T = getT(state.id); if (!T) { state.view = 'list'; h = viewList(); } else h = viewManage(T); }
    else h = viewList();
    root.innerHTML = '<div class="tr-wrap">' + h + '</div>';
    if (state.view === 'manage') { var T9 = getT(state.id); if (T9 && T9.status === 'finalizado') fillDeckSelect(T9); }
  }
  function msg(t, bad) { var m = document.getElementById('tr-msg'); if (m) { m.textContent = t; m.className = 'tr-msg' + (bad ? ' bad' : ''); } }
  function mutate(fn) { var T = getT(state.id); if (!T) return; var r = fn(T); if (typeof r === 'string' && r) { render(); msg(r, true); return; } putT(T); render(); }
  function onClick(e) {
    var b = e.target.closest('[data-tr]'); if (!b || !root.contains(b)) return;
    var a = b.dataset.tr, id = b.dataset.id;
    if (a === 'list') { if (b.tagName === 'A') e.preventDefault(); state.view = 'list'; render(); return; }
    if (a === 'new') { state.view = 'wizard'; state.step = 1; state.draft = newDraft(); render(); return; }
    if (a === 'open') { state.view = 'manage'; state.id = id; state.tab = 'chave'; render(); return; }
    if (a === 'step') { state.step = +b.dataset.n; render(); return; }
    if (a === 'prev') { state.step--; render(); return; }
    if (a === 'next') { if (state.step === 1) { var e1 = step1Error(state.draft); if (e1) { msg(e1, true); return; } } state.step++; render(); return; }
    if (a === 'create') { var er = createFromDraft(); if (er) { msg(er, true); return; } render(); return; }
    if (a === 'tab') { state.tab = b.dataset.t; render(); return; }
    if (a === 'start') { mutate(function (T) { var r = startT(T); if (!r) state.tab = 'chave'; return r; }); return; }
    if (a === 'copy') { var T0 = getT(state.id); (navigator.clipboard ? navigator.clipboard.writeText(summaryText(T0)) : Promise.reject()).then(function () { msg('Resumo copiado!'); }, function () { msg('Não foi possível copiar neste navegador.', true); }); return; }
    if (a === 'addp') { var n = document.getElementById('tr-newp'), dk = document.getElementById('tr-newdeck'); var nome = n.value.trim(); if (!nome) { msg('Informe o nome.', true); return; } mutate(function (T) { if (T.cap && T.players.length >= T.cap) return 'Limite de participantes atingido.'; T.players.push({ id: uid('p'), nome: nome, deck: dk.value.trim(), ci: false }); logAdd(T, 'Participante adicionado: ' + nome); }); return; }
    if (a === 'bulk') { var bx = document.getElementById('tr-bulk'); bx.hidden = !bx.hidden; return; }
    if (a === 'bulkgo') { var txt = document.getElementById('tr-bulktxt').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean); mutate(function (T) { var add = 0; txt.forEach(function (ln) { if (T.cap && T.players.length >= T.cap) return; var pr = ln.split(/\s+[—–-]\s+/); T.players.push({ id: uid('p'), nome: pr[0].slice(0, 40), deck: (pr[1] || '').slice(0, 40), ci: false }); add++; }); logAdd(T, add + ' participantes adicionados em massa.'); }); return; }
    if (a === 'shuffle') { mutate(function (T) { T.players = shuffle(T.players); logAdd(T, 'Seeds embaralhados.'); }); return; }
    if (a === 'up' || a === 'down') { mutate(function (T) { var i = T.players.map(function (p) { return p.id; }).indexOf(id), j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= T.players.length) return; var x = T.players[i]; T.players[i] = T.players[j]; T.players[j] = x; }); return; }
    if (a === 'delp') { mutate(function (T) { T.players = T.players.filter(function (p) { return p.id !== id; }); }); return; }
    if (a === 'ren') { var T1 = getT(state.id), p1 = T1.players.filter(function (p) { return p.id === id; })[0], nn = prompt('Novo nome do participante:', p1.nome); if (nn && nn.trim()) mutate(function (T) { T.players.forEach(function (p) { if (p.id === id) p.nome = nn.trim().slice(0, 40); }); }); return; }
    if (a === 'rep' || a === 'win' || a === 'undo') {
      var box = b.closest('.tr-rep'), mid = box.dataset.m;
      mutate(function (T) {
        if (a === 'undo') { delete T.results[mid]; logAdd(T, 'Resultado reaberto (' + mid + ').'); prune(T); checkDone(T); return; }
        var s1 = (box.querySelector('[data-s="1"]') || {}).value, s2 = (box.querySelector('[data-s="2"]') || {}).value;
        if (a === 'rep') return report(T, mid, s1, s2, null);
        return report(T, mid, s1, s2, b.dataset.w);
      }); return;
    }
    if (a === 'champ') {
      var T2 = getT(state.id), Bc = build(T2), win = standings(T2, Bc)[0], loc = (document.getElementById('tr-champ-local') || {}).value || '', em = (document.getElementById('tr-champ-email') || {}).value || '';
      if (!loc.trim()) { msg('Informe onde foi o campeonato (loja ou local).', true); return; }
      var J = window.JoanoDecks, hp = (J && J.hashEmail && em.trim()) ? J.hashEmail(em.trim()) : Promise.resolve('');
      hp.then(function (h) {
        var pend = { torneio: T2.nome, local: loc.trim().slice(0, 80), organizador: T2.organizador || '', oficial: !!T2.oficial, data: String(T2.inicio || '').slice(0, 10) || new Date().toISOString().slice(0, 10), vencedor: win.nome, foto: T2.campFoto || '', emailHash: h || '', banidas: (T2.banidas || []).filter(Boolean) };
        try { sessionStorage.setItem('joano-campeao-pend', JSON.stringify(pend)); } catch (x) {}
        mutate(function (T) { T.campLocal = loc.trim(); logAdd(T, 'Registro do deck do campeão iniciado (' + win.nome + ').'); });
        if (document.getElementById('dk-list-view')) location.hash = 'registrar'; else location.href = 'decks.html#registrar';
      });
      return;
    }
    if (a === 'envio') {
      var T3 = getT(state.id), B3 = build(T3), w3 = standings(T3, B3)[0], C = window.JoanoComp;
      if (!C || !C.enabled()) { msg('Envio indisponível neste ambiente.', true); return; }
      if (!(T3.banidas || []).filter(Boolean).length) { msg('Escolha as cartas banidas deste torneio (geralmente 3).', true); return; }
      b.disabled = true;
      C.submit({ nome: T3.nome, localTipo: T3.localTipo, localNome: T3.localTxt || T3.loja, organizador: T3.organizador, inicio: T3.inicio, formato: TIPOS[T3.tipo], jogadores: T3.players.length, campeao: w3.nome, deckId: T3.campDeck, banidas: T3.banidas })
        .then(function (r) { mutate(function (T) { T.envio = { id: r && r.id, status: 'pendente' }; logAdd(T, 'Resultado enviado para aprovação do Joano.'); }); msg('Enviado! O Joano vai revisar antes de entrar no ranking.'); })
        .catch(function (e) { b.disabled = false; msg(e.message || String(e), true); });
      return;
    }
    if (a === 'swiss-next') { mutate(function (T) { swissNext(T); logAdd(T, 'Rodada ' + T.swiss.length + ' gerada.'); }); return; }
    if (a === 'addan') { var v = document.getElementById('tr-an').value.trim(); if (v) mutate(function (T) { T.anuncios = T.anuncios || []; T.anuncios.unshift({ t: new Date().toISOString(), txt: v }); }); return; }
    if (a === 'delan') { mutate(function (T) { T.anuncios.splice(+b.dataset.i, 1); }); return; }
    if (a === 'saveconf') { mutate(function (T) { root.querySelectorAll('[data-c]').forEach(function (el) { var k = el.dataset.c; T[k] = el.type === 'checkbox' ? el.checked : (k === 'cap' ? (+el.value || 0) : el.value); }); logAdd(T, 'Configurações atualizadas.'); }); msg('Configurações salvas.'); return; }
    if (a === 'reset') { if (confirm('Reiniciar a chave? Todos os resultados serão apagados e o torneio volta para a configuração.')) mutate(function (T) { T.status = 'setup'; T.results = {}; T.swiss = []; T.order = null; logAdd(T, 'Chave reiniciada.'); }); return; }
    if (a === 'del') { if (confirm('Excluir este torneio? Não é possível desfazer.')) { delT(state.id); state.view = 'list'; render(); } return; }
  }
  function onChange(e) {
    var el = e.target;
    if (el.id === 'tr-champ-foto' && el.files && el.files[0]) { var loc0 = (document.getElementById('tr-champ-local') || {}).value; resizePhoto(el.files[0], function (d) { if (!d) { msg('Não foi possível ler essa imagem.', true); return; } mutate(function (T) { T.campFoto = d; if (loc0 != null) T.campLocal = loc0; }); }); return; }
    if (el.dataset && el.dataset.trBan != null) { var bi = +el.dataset.trBan, bv = el.value; var cur = getT(state.id); var arr = ((cur && cur.banidas) || []).slice(); arr[bi] = bv; var keep = arr.map(function (x) { return x || ''; }); putT(Object.assign(cur, { banidas: keep })); return; }
    if (el.dataset && el.dataset.trDeck) { var c2 = getT(state.id); if (c2) { c2.campDeck = el.value; putT(c2); } return; }
    if (el.dataset && el.dataset.tr === 'ci') { mutate(function (T) { T.players.forEach(function (p) { if (p.id === el.dataset.id) p.ci = el.checked; }); }); return; }
    if (state.view === 'wizard' && el.dataset && el.dataset.k) {
      setDraft(el.dataset.k, el.type === 'checkbox' ? el.checked : el.value);
      if (el.type === 'radio' || el.dataset.k === 'loja') { render(); }
    }
  }
  function onInput(e) { var el = e.target; if (state.view === 'wizard' && el.dataset && el.dataset.k && el.type !== 'radio' && el.type !== 'checkbox' && el.tagName !== 'SELECT') setDraft(el.dataset.k, el.value); }

  var api = {
    show: function (el) { root = el; if (!el.__tr) { el.__tr = 1; el.addEventListener('click', onClick); el.addEventListener('change', onChange); el.addEventListener('input', onInput); } state.view = 'list'; render(); },
    _engine: { build: build, report: report, startT: startT, swissNext: swissNext, standings: standings, newDraft: newDraft }
  };
  window.JoanoTorneio = api;
})();
