/* Minha conta — layout híbrido dos wireframes:
   topo com resumo (C), abas laterais no desktop (B) e acordeões no mobile (D).
   Login com Google Identity Services (client-side), cadastro manual de visitante,
   perfil, endereços com ViaCEP e pedidos salvos no localStorage. */
(function () {
  'use strict';
  var Shop = window.JoanoShop || {};
  var Auth = Shop.Auth || window.JoanoAuth, Orders = Shop.Orders;
  if (!Auth || !Orders) return;

  var PANELS = ['perfil', 'enderecos', 'pedidos'];
  var PLACEHOLDER = 'COLE_SEU_CLIENT_ID.apps.googleusercontent.com';
  var GIS_URL = 'https://accounts.google.com/gsi/client';
  var state = { panel: 'perfil', editingAddr: null, addrOpen: false, started: false, entrarStarted: false, pwPromptDismissed: false };
  var mqMobile = window.matchMedia ? window.matchMedia('(max-width: 820px)') : { matches: false };
  var lastCep = '';
  var cepSeq = 0;
  var toastEl;
  var gisPromise = null;

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function brl(n) { return (+n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' '); }
  function fmtDate(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR'); }
  function onlyDigits(s) { return String(s || '').replace(/\D/g, ''); }
  function maskCPF(v) { v = onlyDigits(v).slice(0, 11); return v.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2'); }
  function maskTel(v) { v = onlyDigits(v).slice(0, 11); if (v.length > 10) return v.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3'); return v.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3').replace(/-$/, ''); }
  function maskCEP(v) { v = onlyDigits(v).slice(0, 8); return v.replace(/(\d{5})(\d)/, '$1-$2'); }
  function validCPF(c) {
    c = onlyDigits(c); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
    for (var t = 9; t < 11; t++) { var s = 0; for (var i = 0; i < t; i++) s += c[i] * (t + 1 - i); var d = ((s * 10) % 11) % 10; if (+c[t] !== d) return false; }
    return true;
  }
  function validTel(v) { var d = onlyDigits(v); return d.length === 10 || d.length === 11; }
  function validEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e); }
  function validCPFOrEmpty(v) { return onlyDigits(v).length === 0 || validCPF(v); }

  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('on');
    clearTimeout(toast.t); toast.t = setTimeout(function () { toastEl.classList.remove('on'); }, 2400);
  }

  function bindMasks(root) {
    $$('[data-mask]', root).forEach(function (i) {
      if (i.dataset.maskBound) return; i.dataset.maskBound = '1';
      var f = { cpf: maskCPF, tel: maskTel, cep: maskCEP }[i.dataset.mask]; if (!f) return;
      i.addEventListener('input', function () { i.value = f(i.value); });
    });
  }
  function setErr(form, name, msg) {
    var el = form.elements[name]; if (!el) return;
    var p = el.closest('label') || el.parentElement;
    var m = p.querySelector('small.err');
    if (!m) { m = document.createElement('small'); m.className = 'err'; p.appendChild(m); }
    m.textContent = msg || ''; el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (!msg) m.remove();
  }
  function clearFormErr(form) {
    $$('small.err', form).forEach(function (m) { if (m.closest('label')) m.remove(); });
    $$('[aria-invalid]', form).forEach(function (el) { el.removeAttribute('aria-invalid'); });
  }
  function focusInvalid(form) { var b = form.querySelector('[aria-invalid="true"]'); if (b) b.focus(); }
  function setFeedback(el, msg, kind) {
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('ok', kind === 'ok');
    el.classList.toggle('bad', kind === 'bad');
  }
  function pageName() { return (document.body && document.body.dataset.page) || ''; }
  function go(url) { window.location.href = url; }
  function nextUrl() {
    var m = (location.search || '').match(/[?&]next=([^&]+)/);
    var n = m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : 'conta.html';
    if (!/^[\w\-.]+\.html(\?[\w=&%\-]*)?$/.test(n)) n = 'conta.html';
    return n;
  }
  function wirePwMeters(root) {
    $$('input[data-pw-strength]', root).forEach(function (inp) {
      if (inp.dataset.pwMeterBound) return; inp.dataset.pwMeterBound = '1';
      var group = inp.closest('.pw-group') || inp.parentElement;
      var bar = group ? group.querySelector('.pw-meter i') : null;
      var txt = group ? group.querySelector('.pw-strength') : null;
      function upd() {
        var r = Auth.passwordStrength(inp.value);
        if (bar) { bar.style.width = Math.round((r.score / 4) * 100) + '%'; bar.setAttribute('data-score', String(r.score)); }
        if (txt) {
          txt.textContent = inp.value ? r.label : 'Mínimo de 8 caracteres. Use letras, números e símbolos para ficar mais forte.';
          txt.setAttribute('data-score', String(r.score));
        }
      }
      inp.addEventListener('input', upd); upd();
    });
  }

  /* ---------- avatar / selo Google ---------- */
  function initials(name) {
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return (parts[0].charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : '')).toUpperCase();
  }
  function googleSelo() { return '<span class="ca-selo-google"><span class="ca-gmark" aria-hidden="true">G</span> do Google</span>'; }
  function avatarInner(u) {
    var img = u && u.foto ? '<img src="' + esc(u.foto) + '" alt="" referrerpolicy="no-referrer" loading="lazy">' : '';
    var g = u && u.google ? '<span class="ca-avatar-g" aria-hidden="true">G</span>' : '';
    return '<span class="ca-avatar-ini" aria-hidden="true">' + esc(initials(u && u.nome)) + '</span>' + img + g;
  }
  function avatarHtml(u, size) {
    var cls = 'ca-avatar' + (size ? ' ca-avatar-' + size : '');
    return '<span class="' + cls + '">' + avatarInner(u) + '</span>';
  }
  function statusKey(o) {
    var e = (o && o.eventos) || {};
    if (e.enviado) return 'enviado';
    if (e.embalado) return 'embalado';
    if (e.pagamento) return 'pagamento';
    return 'realizado';
  }
  function statusLabel(k) { return { enviado: 'Enviado', embalado: 'Embalado', pagamento: 'Pagamento confirmado', realizado: 'Pedido realizado' }[k] || 'Pedido realizado'; }
  function principalIndex(list) {
    list = list || []; if (!list.length) return -1;
    for (var i = 0; i < list.length; i++) if (list[i].principal) return i;
    return 0;
  }
  function enderecoUF(a) { return a ? (a.uf || a.estado || '') : ''; }
  function enderecoDest(a) { return a ? (a.destinatario || a.dest || '') : ''; }
  function addrLines(a) {
    if (!a) return '';
    var l1 = esc([a.rua, a.numero].filter(Boolean).join(', ')) + (a.complemento ? ' — ' + esc(a.complemento) : '');
    var l2 = esc([a.bairro, [a.cidade, enderecoUF(a)].filter(Boolean).join('/')].filter(Boolean).join(' · '));
    return l1 + (l2 ? '<br>' + l2 : '') + (a.cep ? '<br>CEP ' + esc(a.cep) : '');
  }

  /* ---------- topo / resumo ---------- */
  function updateHeader() {
    var u = Auth.current(), l = $('#tool-conta .t-label');
    if (l) l.textContent = u ? String(u.nome || '').split(' ')[0] : 'Entrar';
  }
  function renderSummary(u) {
    var map = { 'ca-first-name': String(u.nome || '').split(' ')[0] || 'bem-vindo(a)' };
    var first = $('#ca-first-name'); if (first) first.textContent = map['ca-first-name'];
    var av = $('#ca-avatar'); if (av) av.innerHTML = avatarInner(u);
    var nameEl = $('#ca-sum-name');
    if (nameEl) nameEl.innerHTML = '<span data-staff-uid="' + esc(u.id || '') + '">' + esc(u.nome || '') + '</span>' + (u.google ? googleSelo() : (u.visitante ? '<span class="ca-selo-visitante">Visitante</span>' : ''));
    var mailEl = $('#ca-sum-email'); if (mailEl) mailEl.textContent = u.email || '';
    var originEl = $('#ca-sum-origin'); if (originEl) originEl.textContent = u.google ? 'Conta Google conectada' : (u.visitante ? 'Cadastro manual salvo neste navegador' : 'Conta local');

    var os = Orders.mine();
    var so = $('#ca-sum-order');
    if (so) {
      if (!os.length) {
        so.innerHTML = '<div class="ca-empty-mini"><b>Você ainda não tem pedidos</b><span class="fine">Quando fizer sua primeira compra, ela aparece aqui.</span><a class="btn btn-red btn-sm" href="loja.html">Ver a loja</a></div>';
      } else {
        var o = os[0], k = statusKey(o), n = o.itens.reduce(function (a, i) { return a + (+i.q || 0); }, 0);
        so.innerHTML = '<div class="ca-last-order"><div class="ca-lo-top"><span class="ca-order-id">#' + esc(o.id) + '</span><span class="ca-status" data-s="' + k + '">' + esc(statusLabel(k)) + '</span></div>' +
          '<div class="ca-lo-meta"><span>' + esc(fmtDate(o.data)) + '</span><span>' + n + (n === 1 ? ' item' : ' itens') + '</span><b class="ca-lo-total">' + brl(o.total) + '</b></div>' +
          '<div class="ca-lo-actions"><a class="btn btn-ghost btn-sm" href="pedido.html?id=' + encodeURIComponent(o.id) + '">Acompanhar</a><button class="link-btn" type="button" data-ca-goto="pedidos">Ver todos</button></div></div>';
      }
    }
    var sa = $('#ca-sum-addr');
    if (sa) {
      var list = u.enderecos || [], idx = principalIndex(list);
      if (idx < 0) {
        sa.innerHTML = '<div class="ca-empty-mini"><b>Nenhum endereço cadastrado</b><span class="fine">Cadastre um endereço para agilizar suas compras.</span><button class="btn btn-red btn-sm" type="button" data-ca-goto="enderecos" data-ca-open-addr="1">Adicionar endereço</button></div>';
      } else {
        var a = list[idx];
        sa.innerHTML = '<div class="ca-last-addr"><div class="ca-lo-top"><b>' + esc(a.apelido || 'Endereço') + '</b><span class="ec-principal-tag">Principal</span></div>' +
          '<div class="ca-addr-text">' + addrLines(a) + '</div><div class="ca-lo-actions"><button class="link-btn" type="button" data-ca-goto="enderecos">Alterar endereço</button></div></div>';
      }
    }
  }
  function renderSideUser(u) {
    var el = $('#ca-side-user'); if (!el) return;
    el.innerHTML = avatarHtml(u, 'sm') + '<div class="ca-side-ident"><b>' + esc(u.nome || '') + '</b><span>' + esc(u.email || '') + '</span>' + (u.google ? googleSelo() : '') + '</div>';
  }

  /* ---------- perfil ---------- */
  function renderPerfilCard(u) {
    var card = $('#ca-perfil-card'); if (!card) return;
    card.className = 'ca-google-card' + (u.google ? ' is-google' : '');
    var origin = u.google
      ? googleSelo() + ' <span class="fine">Foto, nome e e-mail preenchidos automaticamente pelo Google.</span>'
      : (u.visitante ? '<span class="ca-selo-visitante">Cadastro manual</span> <span class="fine">Seus dados ficam salvos apenas neste navegador. Entre com Google usando o mesmo e-mail para usar sua foto.</span>' : '<span class="ca-selo-visitante">Conta local</span>');
    var pwExtra = '';
    if (u.google && !Auth.hasPassword(u)) {
      pwExtra = '<div class="ca-pw-cta"><button type="button" class="btn btn-ghost btn-sm" data-ca-criar-senha>Criar senha para entrar por e-mail</button><span class="fine">Ainda não há senha: hoje esta conta entra só com Google.</span></div>';
    } else if (Auth.hasPassword(u)) {
      pwExtra = '<div class="ca-pw-cta"><span class="fine">Senha do e-mail ativa · login por e-mail: ' + esc(u.email || '') + '</span></div>';
    }
    var upl = '<div class="ca-foto-cta"><label class="btn btn-ghost btn-sm ca-foto-btn">' + ((u.foto || u.avatar_url) ? 'Trocar foto de perfil' : 'Adicionar foto de perfil') + '<input type="file" id="ca-foto-input" accept="image/jpeg,image/png,image/webp" hidden></label><span class="fine" id="ca-foto-msg" role="status">JPEG, PNG ou WebP, até 2 MB.</span></div>';
    pwExtra += upl;
    card.innerHTML = avatarHtml(u, 'xl') + '<div class="ca-google-info"><div class="ca-google-name" data-staff-uid="' + esc(u.id || '') + '">' + esc(u.nome || '') + '</div><div class="ca-google-mail">' + esc(u.email || '') + '</div><div class="ca-google-origin">' + origin + '</div>' + pwExtra + '</div>';
  }
  function fillPerfilForm(u) {
    var form = $('#ca-perfil-form'); if (!form) return;
    form.elements.nome.value = u.nome || '';
    form.elements.email.value = u.email || '';
    form.elements.tel.value = u.tel || '';
    form.elements.cpf.value = u.cpf || '';
    var isG = !!u.google;
    var nomeIn = form.elements.nome, emailIn = form.elements.email;
    nomeIn.readOnly = isG; nomeIn.setAttribute('aria-readonly', isG ? 'true' : 'false');
    emailIn.readOnly = true; emailIn.setAttribute('aria-readonly', 'true');
    $$('[data-selo]', form).forEach(function (el) { el.hidden = !isG; });
    var hNome = form.querySelector('[data-hint="nome"]'); if (hNome) hNome.hidden = !isG;
    var hEmail = form.querySelector('[data-hint="email"]');
    if (hEmail) hEmail.textContent = isG ? 'Preenchido automaticamente pelo Google. O e-mail é o identificador da sua conta.' : 'O e-mail é o identificador da sua conta.';
    clearFormErr(form);
  }

  /* ---------- endereços ---------- */
  function setCepStatus(msg, kind) {
    var el = $('#ca-cep-status'); if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('is-err', kind === 'err');
    el.classList.toggle('is-ok', kind === 'ok');
  }
  function applyAddrFormOpen() {
    var u = Auth.current(), has = !!(u && u.enderecos && u.enderecos.length);
    var form = $('#ca-addr-form'), toggle = $('#ca-addr-toggle'), title = $('#ca-addr-form-title'), cancel = $('#ca-addr-cancel'), submit = $('#ca-addr-submit');
    if (!form || !toggle) return;
    if (!has) state.addrOpen = true;
    form.hidden = !state.addrOpen;
    toggle.hidden = !has;
    toggle.textContent = state.addrOpen ? 'Fechar' : 'Adicionar endereço';
    toggle.setAttribute('aria-expanded', state.addrOpen ? 'true' : 'false');
    if (title) title.textContent = state.editingAddr != null ? 'Editar endereço' : 'Adicionar endereço';
    if (cancel) cancel.hidden = state.editingAddr == null;
    if (submit) submit.textContent = state.editingAddr != null ? 'Salvar alterações' : 'Salvar endereço';
  }
  function resetAddrForm() {
    var form = $('#ca-addr-form'); if (!form) return;
    form.reset(); form.elements.index.value = '';
    clearFormErr(form);
    lastCep = ''; cepSeq++;
    setCepStatus('Digite o CEP para buscar no ViaCEP.', '');
    state.editingAddr = null;
  }
  function setAddrFormOpen(open) {
    state.addrOpen = !!open;
    if (!state.addrOpen) resetAddrForm();
    applyAddrFormOpen();
  }
  function openAddrFormForNew() {
    resetAddrForm(); state.addrOpen = true; applyAddrFormOpen();
    var form = $('#ca-addr-form');
    if (form && mqMobile.matches) setTimeout(function () { form.scrollIntoView({ behavior: 'smooth', block: 'start' }); try { form.elements.apelido.focus({ preventScroll: true }); } catch (e) { form.elements.apelido.focus(); } }, 120);
    else if (form) setTimeout(function () { form.elements.apelido.focus(); }, 60);
  }
  function editAddress(i) {
    var u = Auth.current(); if (!u || !u.enderecos || !u.enderecos[i]) return;
    var a = u.enderecos[i], form = $('#ca-addr-form'); if (!form) return;
    form.elements.index.value = String(i);
    form.elements.apelido.value = a.apelido || '';
    form.elements.cep.value = a.cep || '';
    form.elements.rua.value = a.rua || '';
    form.elements.numero.value = a.numero || '';
    form.elements.complemento.value = a.complemento || '';
    form.elements.bairro.value = a.bairro || '';
    form.elements.cidade.value = a.cidade || '';
    form.elements.uf.value = enderecoUF(a);
    form.elements.destinatario.value = enderecoDest(a);
    form.elements.principal.checked = principalIndex(u.enderecos) === i;
    clearFormErr(form);
    lastCep = onlyDigits(a.cep || '');
    setCepStatus('CEP salvo. Altere o CEP para buscar novamente no ViaCEP.', '');
    state.editingAddr = i; state.addrOpen = true; applyAddrFormOpen();
    if (mqMobile.matches) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(function () { try { form.elements.apelido.focus({ preventScroll: true }); } catch (e) { form.elements.apelido.focus(); } }, 80);
  }
  function renderAddresses(u) {
    var list = $('#ca-end-list'); if (!list) return;
    var arr = u.enderecos || [];
    if (!arr.length) {
      list.innerHTML = '<div class="ca-empty ca-empty-addr"><div class="ca-empty-ic" aria-hidden="true">➤</div><h3>Você ainda não tem endereços</h3><p class="fine">Cadastre um endereço para agilizar suas compras e o cálculo do frete.</p></div>';
      state.addrOpen = true;
    } else {
      var pi = principalIndex(arr);
      list.innerHTML = arr.map(function (a, i) {
        var principal = i === pi;
        return '<article class="ca-addr' + (principal ? ' is-principal' : '') + '">' +
          '<div class="ca-addr-head"><div class="ca-addr-title"><b>' + esc(a.apelido || 'Endereço') + '</b> ' + (principal ? '<span class="ec-principal-tag">Endereço principal</span>' : '') + '</div>' +
          '<div class="ca-addr-actions"><button class="link-btn" type="button" data-addr-edit="' + i + '">Editar</button>' +
          (principal ? '' : '<button class="link-btn" type="button" data-addr-principal="' + i + '">Tornar principal</button>') +
          '<button class="link-btn" type="button" data-addr-del="' + i + '">Excluir</button></div></div>' +
          '<div class="ca-addr-text">' + (enderecoDest(a) ? '<b>' + esc(enderecoDest(a)) + '</b> · ' : '') + addrLines(a) + '</div></article>';
      }).join('');
    }
    applyAddrFormOpen();
  }

  /* ---------- pedidos ---------- */
  function renderOrders(u) {
    var el = $('#ca-orders-list'); if (!el) return;
    var os = Orders.mine();
    var cnt = $('#ca-count-pedidos'); if (cnt) cnt.textContent = os.length;
    if (!os.length) {
      el.innerHTML = '<div class="ca-empty"><div class="ca-empty-ic" aria-hidden="true">▤</div><h3>Você ainda não tem pedidos</h3><p class="fine">Suas compras aparecem aqui com o status da entrega e o link para acompanhar.</p><a class="btn btn-red" href="loja.html">Ver a loja</a></div>';
      return;
    }
    el.innerHTML = os.map(function (o) {
      var k = statusKey(o), n = o.itens.reduce(function (a, i) { return a + (+i.q || 0); }, 0);
      var itens = o.itens.map(function (i) { return esc(i.q + 'x ' + i.nome); }).join(', ');
      var resumo = itens.length > 140 ? itens.slice(0, 137) + '…' : itens;
      return '<article class="ca-order"><div class="ca-order-top"><span class="ca-order-id">Pedido #' + esc(o.id) + '</span><span class="ca-status" data-s="' + k + '">' + esc(statusLabel(k)) + '</span></div>' +
        '<p class="ca-order-meta"><span>' + esc(fmtDate(o.data)) + '</span><span>' + n + (n === 1 ? ' item' : ' itens') + '</span><b>' + brl(o.total) + '</b></p>' +
        '<p class="ca-order-items">' + resumo + '</p>' +
        (o.rastreio ? '<p class="fine">Rastreio: <b>' + esc(o.rastreio) + '</b></p>' : '') +
        '<div class="ca-order-foot"><a class="btn btn-ghost btn-sm" href="pedido.html?id=' + encodeURIComponent(o.id) + '">Acompanhar pedido</a></div></article>';
    }).join('');
  }

  function renderAll() {
    var u = Auth.current();
    if (!u) { showGuest(); return; }
    renderSummary(u); renderSideUser(u); renderPerfilCard(u); fillPerfilForm(u); renderAddresses(u); renderOrders(u); updateHeader();
  }

  /* ---------- abas (desktop) + acordeões (mobile) + hash ---------- */
  function readHash() {
    var h = (location.hash || '').replace(/^#/, '').toLowerCase();
    return PANELS.indexOf(h) >= 0 ? h : 'perfil';
  }
  function setPanel(name, opts) {
    if (PANELS.indexOf(name) < 0) name = 'perfil';
    state.panel = name;
    $$('.ca-tab').forEach(function (btn) {
      var on = btn.dataset.caTab === name;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.tabIndex = on ? 0 : -1;
    });
    PANELS.forEach(function (p) {
      var panel = document.getElementById('ca-panel-' + p); if (!panel) return;
      var head = panel.querySelector('.ca-acc-head');
      var open = p === name;
      panel.classList.toggle('is-active', open);
      panel.classList.toggle('is-open', open);
      if (head) head.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    if (opts && opts.hash) {
      try { history.replaceState(null, '', '#' + name); } catch (e) { /* file:// em alguns navegadores */ }
    }
    if (opts && opts.scroll && mqMobile.matches) {
      var cur = document.getElementById('ca-panel-' + name);
      if (cur) cur.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* ---------- Google Identity Services ---------- */
  function getClientId() {
    try { return typeof GOOGLE_CLIENT_ID !== 'undefined' ? GOOGLE_CLIENT_ID : (window.GOOGLE_CLIENT_ID || ''); }
    catch (e) { return window.GOOGLE_CLIENT_ID || ''; }
  }
  function googleConfigured() {
    var id = String(getClientId() || '').trim();
    return !!id && id !== PLACEHOLDER && id.indexOf('COLE_SEU') !== 0 && /\.apps\.googleusercontent\.com$/.test(id);
  }
  function loadGis() {
    if (window.google && window.google.accounts && window.google.accounts.id) return Promise.resolve();
    if (gisPromise) return gisPromise;
    gisPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = GIS_URL; s.async = true; s.defer = true; s.id = 'gsi-client-script';
      s.onload = function () { resolve(); };
      s.onerror = function () { gisPromise = null; if (s.parentNode) s.parentNode.removeChild(s); reject(new Error('Não foi possível carregar o script do Google.')); };
      document.head.appendChild(s);
    });
    return gisPromise;
  }
  function decodeJwt(token) {
    var parts = String(token || '').split('.');
    if (parts.length < 2) throw new Error('Token do Google inválido.');
    var b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var json = (typeof TextDecoder !== 'undefined') ? new TextDecoder('utf-8').decode(bytes) : decodeURIComponent(escape(bin));
    return JSON.parse(json);
  }
  /* ---------- passo "Crie uma senha para também entrar pelo e-mail" ---------- */
  var pwModal = null, pwEscHandler = null;
  function closePasswordModal() {
    if (pwModal) { pwModal.remove(); pwModal = null; }
    document.body.style.overflow = '';
    if (pwEscHandler) { document.removeEventListener('keydown', pwEscHandler); pwEscHandler = null; }
  }
  function openPasswordModal(opts) {
    opts = opts || {};
    var u = Auth.current(); if (!u) return;
    closePasswordModal();
    var wrap = document.createElement('div');
    wrap.className = 'ca-pw-modal'; wrap.id = 'ca-pw-modal';
    wrap.innerHTML =
      '<div class="ca-pw-bg" data-pw-skip></div>' +
      '<div class="ca-pw-box" role="dialog" aria-modal="true" aria-labelledby="ca-pw-title">' +
        '<button type="button" class="ca-pw-x" data-pw-skip aria-label="Fechar">×</button>' +
        '<p class="ca-eyebrow">Conta Google conectada</p>' +
        '<h2 class="ca-pw-title" id="ca-pw-title">Crie uma senha para também entrar pelo e-mail</h2>' +
        '<p class="ca-pw-sub">Sua conta entra com Google. Crie uma senha de pelo menos 8 caracteres para entrar também com <b>e-mail e senha</b> neste navegador. O e-mail é sempre o login.</p>' +
        '<p class="ca-pw-mail">' + esc(u.email || '') + '</p>' +
        '<form class="form ca-pw-form" id="ca-pw-form" novalidate>' +
          '<div class="pw-group">' +
            '<label>Nova senha<input name="senha" type="password" data-pw-strength autocomplete="new-password" minlength="8" placeholder="Mínimo de 8 caracteres"></label>' +
            '<div class="pw-meter" aria-hidden="true"><i></i></div>' +
            '<small class="pw-strength" id="ca-pw-strength" role="status" aria-live="polite">Mínimo de 8 caracteres. Use letras, números e símbolos para ficar mais forte.</small>' +
          '</div>' +
          '<div class="pw-group"><label>Confirmar senha<input name="senha2" type="password" autocomplete="new-password" minlength="8" placeholder="Repita a senha"></label></div>' +
          '<p class="err" id="ca-pw-msg" role="alert"></p>' +
          '<div class="ca-pw-actions">' +
            '<button type="submit" class="btn btn-red" id="ca-pw-save">Salvar senha</button>' +
            '<button type="button" class="btn btn-ghost" id="ca-pw-skip" data-pw-skip>Agora não</button>' +
          '</div>' +
          '<p class="fine ca-pw-note">' + ((window.JoanoAuth && window.JoanoAuth.backend === 'supabase') ? 'Com a senha criada, você poderá entrar com o seu e-mail em qualquer aparelho.' : 'Sem backend a conta fica salva somente neste navegador/dispositivo. Guardamos apenas um hash PBKDF2 da senha, nunca o texto.') + '</p>' +
        '</form>' +
      '</div>';
    document.body.appendChild(wrap);
    document.body.style.overflow = 'hidden';
    pwModal = wrap;
    var form = $('#ca-pw-form', wrap), msg = $('#ca-pw-msg', wrap), save = $('#ca-pw-save', wrap);
    wirePwMeters(form);
    function dismiss() {
      closePasswordModal();
      state.pwPromptDismissed = true;
      if (opts.onSkip) opts.onSkip();
    }
    $$('[data-pw-skip]', wrap).forEach(function (b) { b.addEventListener('click', dismiss); });
    pwEscHandler = function (e) { if (e.key === 'Escape') dismiss(); };
    document.addEventListener('keydown', pwEscHandler);
    form.addEventListener('input', function (e) {
      if (e.target && e.target.name) setErr(form, e.target.name, '');
      if (msg) msg.textContent = '';
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      clearFormErr(form); if (msg) msg.textContent = '';
      var p1 = form.elements.senha.value, p2 = form.elements.senha2.value, ok = true;
      if (p1.length < 8) { setErr(form, 'senha', 'Use ao menos 8 caracteres.'); ok = false; }
      if (p2 !== p1) { setErr(form, 'senha2', 'As senhas não coincidem.'); ok = false; }
      if (!ok) { focusInvalid(form); return; }
      save.disabled = true; save.textContent = 'Salvando…';
      Auth.setPassword(p1).then(function () {
        closePasswordModal();
        state.pwPromptDismissed = true;
        toast('Senha salva. Você também pode entrar com e-mail e senha.');
        if (pageName() === 'conta') { renderAll(); updateHeader(); }
        if (opts.onSave) opts.onSave();
      }).catch(function (err) {
        save.disabled = false; save.textContent = 'Salvar senha';
        if (msg) msg.textContent = (err && err.message) ? err.message : (typeof err === 'string' ? err : 'Não foi possível salvar a senha.');
      });
    });
    setTimeout(function () { try { form.elements.senha.focus(); } catch (e) { } }, 60);
  }
  function maybePromptPassword() {
    var u = Auth.current();
    if (!u || Auth.hasPassword(u) || state.pwPromptDismissed) return;
    try {
      if (sessionStorage.getItem('joano_pw_skip') === '1') {
        sessionStorage.removeItem('joano_pw_skip');
        state.pwPromptDismissed = true;
        return;
      }
    } catch (e) { /* sessionStorage indisponível */ }
    openPasswordModal({
      onSave: function () { if (pageName() === 'conta') { renderAll(); updateHeader(); } },
      onSkip: function () { state.pwPromptDismissed = true; }
    });
  }
  function completeGoogleLogin(profile) {
    return Auth.loginWithGoogle(profile).then(function (u) {
      var note = $('#google-note'); if (note) { note.hidden = true; note.textContent = ''; }
      if (pageName() === 'entrar') {
        var next = nextUrl();
        function finish(skip) {
          if (skip && next.indexOf('conta.html') === 0) {
            try { sessionStorage.setItem('joano_pw_skip', '1'); } catch (e) { /* ignore */ }
          }
          go(next);
        }
        if (!Auth.hasPassword(u)) {
          openPasswordModal({ onSave: function () { finish(false); }, onSkip: function () { finish(true); } });
        } else finish(false);
        return u;
      }
      showApp();
      toast('Conectado com Google.');
      return u;
    });
  }
  function onGoogleCredential(res) {
    var note = $('#google-note');
    try {
      if (!res || !res.credential) throw new Error('Resposta do Google sem credencial.');
      var p = decodeJwt(res.credential);
      if (!p || !p.email) throw new Error('Token sem e-mail.');
      completeGoogleLogin({ nome: p.name || String(p.email).split('@')[0], email: p.email, foto: p.picture || '', sub: p.sub || '' }).catch(function () {
        if (note) { note.hidden = false; note.textContent = 'Não foi possível entrar com Google. Tente novamente.'; }
      });
    } catch (e) {
      if (note) { note.hidden = false; note.textContent = 'Não foi possível entrar com Google. Tente novamente.'; }
    }
  }
  function setupGoogle() {
    var wrap = $('#google-btn'), dis = $('#google-disabled'), note = $('#google-note');
    if (!wrap || !dis || !note) return;
    if (!googleConfigured()) {
      wrap.hidden = true; wrap.innerHTML = '';
      dis.hidden = false; dis.disabled = true;
      note.hidden = false; note.textContent = 'login Google ainda não configurado';
      return;
    }
    /* Em localhost o Google Identity Services recusa a origem (403 no console).
       Mostramos o botão local com orientação; no domínio publicado o GIS carrega normal. */
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) {
      wrap.hidden = true; wrap.innerHTML = '';
      dis.hidden = false; dis.disabled = false;
      dis.onclick = function () {
        note.hidden = false;
        note.textContent = 'O login Google real funciona no domínio publicado (joano.com.br). Neste ambiente local, use e-mail e senha.';
      };
      return;
    }
    dis.hidden = true; note.hidden = true; note.textContent = '';
    wrap.hidden = false;
    loadGis().then(function () {
      if (!window.google || !google.accounts || !google.accounts.id) throw new Error('Google Identity Services indisponível.');
      window.google.accounts.id.initialize({
        client_id: String(getClientId()).trim(),
        callback: onGoogleCredential,
        auto_select: false,
        cancel_on_tap_outside: true,
        ux_mode: 'popup',
        context: 'signin',
        hl: 'pt-BR'
      });
      wrap.innerHTML = '';
      window.google.accounts.id.renderButton(wrap, { theme: 'outline', size: 'large', type: 'standard', text: 'signin_with', shape: 'pill', logo_alignment: 'left', width: 280 });
    }).catch(function () {
      wrap.hidden = true; wrap.innerHTML = '';
      dis.hidden = false; dis.disabled = true;
      note.hidden = false; note.textContent = 'Não foi possível carregar o login Google agora. Tente recarregar a página.';
    });
  }

  /* ---------- mostrar escondido / visitante ---------- */
  function showGuest() {
    var load = $('#conta-loading'), guest = $('#conta-guest'), app = $('#conta-app');
    if (load) load.hidden = true;
    if (app) app.hidden = true;
    if (guest) guest.hidden = false;
    updateHeader();
    setupGoogle();
  }
  function showApp() {
    var load = $('#conta-loading'), guest = $('#conta-guest'), app = $('#conta-app');
    if (load) load.hidden = true;
    if (guest) guest.hidden = true;
    if (!Auth.current()) { showGuest(); return; }
    if (app) app.hidden = false;
    renderAll();
    setPanel(readHash(), { hash: false });
    maybePromptPassword();
  }

  /* ---------- ações ---------- */
  function doLogout() {
    Auth.logout();
    closePasswordModal();
    state.pwPromptDismissed = false;
    if (window.google && window.google.accounts && window.google.accounts.id) { try { window.google.accounts.id.disableAutoSelect(); } catch (e) { } }
    state.addrOpen = false; state.editingAddr = null;
    resetAddrForm();
    var pf = $('#ca-perfil-form'); if (pf) clearFormErr(pf);
    var gform = $('#conta-visitante-form'); if (gform) { gform.hidden = true; gform.reset(); clearFormErr(gform); }
    var gbtn = $('#conta-visitante'); if (gbtn) gbtn.setAttribute('aria-expanded', 'false');
    var vmsg = $('#conta-visitante-msg'); if (vmsg) vmsg.textContent = '';
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
    showGuest();
    toast('Você saiu da conta.');
  }

  function submitGuest(e) {
    e.preventDefault();
    var f = this, msg = $('#conta-visitante-msg'), ok = true;
    clearFormErr(f); if (msg) msg.textContent = '';
    function chk(n, c, t) { setErr(f, n, c ? '' : t); if (!c) ok = false; }
    var nome = f.elements.nome.value.trim(), email = f.elements.email.value.trim().toLowerCase(), tel = f.elements.tel.value.trim(), cpf = f.elements.cpf.value.trim();
    chk('nome', nome.split(/\s+/).filter(Boolean).length >= 2, 'Informe nome e sobrenome.');
    chk('email', validEmail(email), 'Digite um e-mail válido.');
    chk('tel', validTel(tel), 'Informe o telefone com DDD (10 ou 11 dígitos).');
    chk('cpf', validCPFOrEmpty(cpf), 'CPF inválido. Deixe em branco se não quiser informar.');
    if (ok) {
      var exist = (Auth.users() || []).filter(function (x) { return x.email === email; })[0];
      if (exist && exist.google && !Auth.hasPassword(exist)) { setErr(f, 'email', 'Este e-mail está ligado a uma conta Google. Use “Entrar com Google” ou entre com e-mail e senha.'); ok = false; }
      else if (exist && Auth.hasPassword(exist)) { setErr(f, 'email', 'Este e-mail já tem conta com senha. Entre com e-mail e senha.'); ok = false; }
    }
    if (!ok) { if (msg) msg.textContent = 'Confira os campos destacados.'; focusInvalid(f); return; }
    try {
      var existed = (Auth.users() || []).some(function (x) { return x.email === email; });
      Auth.guest({ nome: nome, email: email, tel: maskTel(tel), cpf: cpf ? maskCPF(cpf) : '' });
      f.hidden = true; f.reset();
      var btn = $('#conta-visitante'); if (btn) btn.setAttribute('aria-expanded', 'false');
      setPanel('perfil', { hash: false });
      showApp();
      toast(existed ? 'Você entrou no cadastro existente.' : 'Cadastro salvo. Bem-vindo(a)!');
    } catch (err) {
      if (msg) msg.textContent = err && err.message ? err.message : 'Não foi possível salvar o cadastro.';
      if (msg) msg.focus && msg.focus();
    }
  }

  function submitPerfil(e) {
    e.preventDefault();
    var f = this, fb = $('#ca-perfil-feedback'), u = Auth.current();
    if (!u) return;
    clearFormErr(f); setFeedback(fb, '', '');
    var nome = f.elements.nome.value.trim(), email = f.elements.email.value.trim().toLowerCase();
    var tel = f.elements.tel.value.trim(), cpf = f.elements.cpf.value.trim(), ok = true;
    if (!u.google && nome.split(/\s+/).filter(Boolean).length < 2) { setErr(f, 'nome', 'Informe nome e sobrenome.'); ok = false; }
    if (!validTel(tel)) { setErr(f, 'tel', 'Informe o telefone com DDD (10 ou 11 dígitos).'); ok = false; }
    if (!validCPFOrEmpty(cpf)) { setErr(f, 'cpf', 'CPF inválido. Deixe em branco se não quiser informar.'); ok = false; }
    if (!ok) { setFeedback(fb, 'Confira os campos destacados.', 'bad'); focusInvalid(f); return; }
    Auth.update(function (x) {
      if (!x.google) x.nome = nome;
      if (email && !x.email) x.email = email;
      x.tel = maskTel(tel);
      x.cpf = cpf ? maskCPF(cpf) : '';
    });
    renderAll();
    setFeedback(fb, 'Salvo ✓', 'ok');
    updateHeader();
    toast('Perfil salvo.');
  }

  function lookupCep(force) {
    var form = $('#ca-addr-form'); if (!form) return;
    var cepIn = form.elements.cep, d = onlyDigits(cepIn.value);
    if (d.length !== 8) { setCepStatus('Digite os 8 dígitos do CEP para buscar no ViaCEP.', ''); return; }
    if (!force && d === lastCep) return;
    lastCep = d; var seq = ++cepSeq;
    setCepStatus('Buscando endereço no ViaCEP…', '');
    setErr(form, 'cep', '');
    fetch('https://viacep.com.br/ws/' + d + '/json/').then(function (r) {
      if (!r.ok) throw new Error('cep');
      return r.json();
    }).then(function (j) {
      if (seq !== cepSeq) return;
      if (!j || j.erro) {
        lastCep = '';
        setErr(form, 'cep', 'CEP não encontrado. Confira ou preencha o endereço manualmente.');
        setCepStatus('CEP não encontrado no ViaCEP. Preencha o endereço manualmente.', 'err');
        return;
      }
      if (j.logradouro) { form.elements.rua.value = j.logradouro; setErr(form, 'rua', ''); }
      if (j.bairro) { form.elements.bairro.value = j.bairro; setErr(form, 'bairro', ''); }
      if (j.localidade) { form.elements.cidade.value = j.localidade; setErr(form, 'cidade', ''); }
      if (j.uf) { form.elements.uf.value = j.uf; setErr(form, 'uf', ''); }
      setErr(form, 'cep', '');
      setCepStatus(j.logradouro ? 'Endereço preenchido pelo ViaCEP. Confira e informe o número.' : 'CEP encontrado, mas sem rua específica. Complete o endereço.', 'ok');
      if (!form.elements.numero.value) { try { form.elements.numero.focus({ preventScroll: true }); } catch (e) { form.elements.numero.focus(); } }
    }).catch(function () {
      if (seq !== cepSeq) return;
      lastCep = '';
      setCepStatus('Não foi possível buscar o CEP agora. Preencha o endereço manualmente.', 'err');
    });
  }

  function submitAddress(e) {
    e.preventDefault();
    var f = this, fb = $('#ca-enderecos-feedback');
    clearFormErr(f); setFeedback(fb, '', '');
    function val(n) { var el = f.elements[n]; return el ? el.value.trim() : ''; }
    var o = {
      apelido: val('apelido'), cep: val('cep'), rua: val('rua'), numero: val('numero'),
      complemento: val('complemento'), bairro: val('bairro'), cidade: val('cidade'),
      uf: (val('uf') || '').toUpperCase(), destinatario: val('destinatario')
    };
    o.estado = o.uf; o.dest = o.destinatario;
    var ok = true;
    function chk(n, c, t) { setErr(f, n, c ? '' : t); if (!c) ok = false; }
    chk('apelido', !!o.apelido, 'Dê um nome, ex.: Casa.');
    chk('cep', onlyDigits(o.cep).length === 8, 'CEP inválido. Use 8 dígitos.');
    chk('rua', !!o.rua, 'Informe a rua.');
    chk('numero', !!o.numero, 'Informe o número.');
    chk('bairro', !!o.bairro, 'Informe o bairro.');
    chk('cidade', !!o.cidade, 'Informe a cidade.');
    chk('uf', /^[A-Z]{2}$/.test(o.uf), 'Use a sigla do estado, ex.: PA.');
    chk('destinatario', !!o.destinatario, 'Informe quem vai receber.');
    if (!ok) { setFeedback(fb, 'Confira os campos destacados.', 'bad'); focusInvalid(f); return; }
    o.cep = maskCEP(o.cep); o.principal = !!f.elements.principal.checked;
    var idx = parseInt(f.elements.index.value, 10);
    Auth.update(function (x) {
      var arr = x.enderecos || (x.enderecos = []);
      var eraPrincipal = idx >= 0 && idx < arr.length && principalIndex(arr) === idx;
      o.principal = !!o.principal || arr.length === 0 || eraPrincipal;
      if (idx >= 0 && arr[idx]) arr[idx] = o; else arr.push(o);
      if (o.principal) arr.forEach(function (end) { end.principal = (end === o); });
      else if (!arr.some(function (end) { return end.principal; })) arr[0].principal = true;
    });
    resetAddrForm(); state.addrOpen = false; applyAddrFormOpen();
    renderAll();
    setFeedback(fb, 'Salvo ✓ Endereço salvo.', 'ok');
    toast('Endereço salvo.');
  }

  /* ---------- eventos fixos ---------- */
  function bindStaticEvents() {
    bindMasks(document);

    document.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-conta="logout"]') : null;
      if (t) { doLogout(); return; }
      var pwBtn = e.target.closest ? e.target.closest('[data-ca-criar-senha]') : null;
      if (pwBtn) {
        openPasswordModal({ onSave: function () { if (pageName() === 'conta') { renderAll(); updateHeader(); } }, onSkip: function () { state.pwPromptDismissed = true; } });
        return;
      }
      var go = e.target.closest ? e.target.closest('[data-ca-goto]') : null;
      if (go) {
        var name = go.dataset.caGoto;
        setPanel(name, { hash: true, scroll: true });
        if (go.dataset.caOpenAddr) openAddrFormForNew();
      }
    });

    /* abas desktop */
    var tabs = $('.ca-tabs');
    if (tabs) {
      tabs.addEventListener('click', function (e) {
        var b = e.target.closest('[data-ca-tab]'); if (!b) return;
        setPanel(b.dataset.caTab, { hash: true });
      });
      tabs.addEventListener('keydown', function (e) {
        var keys = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'];
        if (keys.indexOf(e.key) < 0) return;
        var list = $$('.ca-tab', tabs), cur = list.indexOf(document.activeElement);
        if (cur < 0) return;
        e.preventDefault();
        var next = cur;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (cur + 1) % list.length;
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (cur - 1 + list.length) % list.length;
        else if (e.key === 'Home') next = 0;
        else next = list.length - 1;
        list[next].focus(); setPanel(list[next].dataset.caTab, { hash: true });
      });
    }

    /* acordeões mobile */
    $$('.ca-acc-head').forEach(function (head) {
      head.addEventListener('click', function () {
        var name = head.dataset.caAcc;
        if (mqMobile.matches && state.panel === name) return;
        setPanel(name, { hash: true });
      });
    });

    window.addEventListener('hashchange', function () { setPanel(readHash(), { hash: false }); });
    function onMqChange() { setPanel(state.panel, { hash: false }); }
    if (mqMobile.addEventListener) mqMobile.addEventListener('change', onMqChange);
    else if (mqMobile.addListener) mqMobile.addListener(onMqChange);

    /* login normal por e-mail e senha na tela Minha conta */
    var clf = $('#conta-login-form'), clmsg = $('#conta-login-msg');
    if (clf) {
      clf.addEventListener('input', function (e) {
        if (e.target && e.target.name) setErr(clf, e.target.name, '');
        if (clmsg) clmsg.textContent = '';
      });
      clf.addEventListener('submit', function (e) {
        e.preventDefault();
        clearFormErr(clf); if (clmsg) clmsg.textContent = '';
        var f = clf, em = f.elements.email.value.trim().toLowerCase(), pw = f.elements.senha.value, ok = true;
        if (!Auth.validEmail(em)) { setErr(f, 'email', 'Digite um e-mail válido.'); ok = false; }
        if (!pw) { setErr(f, 'senha', 'Digite sua senha.'); ok = false; }
        if (!ok) { focusInvalid(f); return; }
        var btn = f.querySelector('button[type="submit"]'); if (btn) btn.disabled = true;
        Auth.login(em, pw).then(function () {
          if (btn) btn.disabled = false;
          f.reset(); showApp(); toast('Você entrou com e-mail e senha.');
        }).catch(function (err) {
          if (btn) btn.disabled = false;
          if (clmsg) clmsg.textContent = (err && err.message) ? err.message : (typeof err === 'string' ? err : 'Não foi possível entrar.');
        });
      });
    }

    /* estado deslogado: visitante */
    var vbtn = $('#conta-visitante'), vform = $('#conta-visitante-form'), vcancel = $('#conta-visitante-cancelar'), vmsg = $('#conta-visitante-msg');
    if (vbtn && vform) {
      vbtn.addEventListener('click', function () {
        var open = vform.hidden;
        vform.hidden = !open; vbtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) {
          if (mqMobile.matches) vform.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          setTimeout(function () { vform.elements.nome.focus(); }, 50);
        }
      });
      if (vcancel) vcancel.addEventListener('click', function () {
        vform.hidden = true; vbtn.setAttribute('aria-expanded', 'false'); clearFormErr(vform); if (vmsg) vmsg.textContent = ''; vbtn.focus();
      });
      vform.addEventListener('submit', submitGuest);
      vform.addEventListener('input', function (e) {
        if (e.target && e.target.name) setErr(vform, e.target.name, '');
        if (vmsg) vmsg.textContent = '';
      });
    }

    /* perfil */
    var pf = $('#ca-perfil-form');
    if (pf) {
      pf.addEventListener('submit', submitPerfil);
      pf.addEventListener('input', function (e) {
        if (e.target && e.target.name) setErr(pf, e.target.name, '');
        setFeedback($('#ca-perfil-feedback'), '', '');
      });
    }

    /* endereços */
    var af = $('#ca-addr-form'), atog = $('#ca-addr-toggle'), acancel = $('#ca-addr-cancel'), alist = $('#ca-end-list'), afb = $('#ca-enderecos-feedback');
    if (atog) atog.addEventListener('click', function () { setAddrFormOpen(!state.addrOpen); if (state.addrOpen) setTimeout(function () { var f = $('#ca-addr-form'); if (f) f.elements.apelido.focus(); }, 40); });
    if (acancel) acancel.addEventListener('click', function () {
      var u = Auth.current(), has = !!(u && u.enderecos && u.enderecos.length);
      resetAddrForm(); state.addrOpen = !has; applyAddrFormOpen();
    });
    if (af) {
      af.addEventListener('submit', submitAddress);
      af.addEventListener('input', function (e) {
        if (e.target && e.target.name && e.target.name !== 'index') setErr(af, e.target.name, '');
        if (e.target && e.target.name !== 'cep') setCepStatusSilent();
        setFeedback(afb, '', '');
      });
      var cepIn = af.elements.cep;
      cepIn.addEventListener('input', function () {
        if (onlyDigits(cepIn.value).length === 8) lookupCep(false);
        else { lastCep = ''; cepSeq++; setCepStatus('Digite os 8 dígitos do CEP para buscar no ViaCEP.', ''); }
      });
      cepIn.addEventListener('blur', function () { lookupCep(false); });
    }
    if (alist) {
      alist.addEventListener('click', function (e) {
        var ed = e.target.closest('[data-addr-edit]'), pr = e.target.closest('[data-addr-principal]'), dl = e.target.closest('[data-addr-del]');
        if (ed) { editAddress(+ed.dataset.addrEdit); return; }
        if (pr) {
          var ip = +pr.dataset.addrPrincipal;
          Auth.update(function (x) { (x.enderecos || []).forEach(function (end, j) { end.principal = j === ip; }); });
          if (state.editingAddr != null) { var cur = $('#ca-addr-form').elements.index.value; if (cur !== '') $('#ca-addr-form').elements.principal.checked = (+cur === ip); }
          state.addrOpen = false; resetAddrForm(); applyAddrFormOpen(); renderAll();
          setFeedback(afb, 'Salvo ✓ Endereço principal atualizado.', 'ok');
          toast('Endereço principal atualizado.');
          return;
        }
        if (dl) {
          var id = +dl.dataset.addrDel;
          var alvo = (Auth.current().enderecos || [])[id]; if (!alvo) return;
          if (!confirm('Excluir o endereço “' + (alvo.apelido || '') + '”?')) return;
          Auth.update(function (x) {
            var arr = x.enderecos || [];
            var eraPrincipal = principalIndex(arr) === id;
            arr.splice(id, 1);
            if (eraPrincipal && arr.length) arr.forEach(function (end, j) { end.principal = j === 0; });
          });
          if (state.editingAddr != null) { resetAddrForm(); state.addrOpen = false; }
          renderAll();
          setFeedback(afb, 'Salvo ✓ Endereço excluído.', 'ok');
          toast('Endereço excluído.');
        }
      });
    }

    document.addEventListener('change', function (e) {
      var inp = e.target; if (!inp || inp.id !== 'ca-foto-input') return;
      var f = inp.files && inp.files[0]; if (!f) return;
      var msg = $('#ca-foto-msg'), er = Auth.validateAvatarFile && Auth.validateAvatarFile(f);
      if (er) { if (msg) { msg.textContent = er; msg.className = 'fine ca-foto-err'; } inp.value = ''; return; }
      if (msg) { msg.textContent = 'Enviando…'; msg.className = 'fine'; }
      Auth.uploadAvatar(f).then(function () {
        var u = Auth.current(); if (u) { renderSummary(u); renderSideUser(u); renderPerfilCard(u); }
        var m2 = $('#ca-foto-msg'); if (m2) { m2.textContent = 'Foto atualizada.'; m2.className = 'fine ca-foto-ok'; }
      }).catch(function (err) { if (msg) { msg.textContent = (err && err.message) || 'Não foi possível enviar a foto.'; msg.className = 'fine ca-foto-err'; } });
    });
    /* imagem do Google que falhar: cai nas iniciais */
    document.addEventListener('error', function (e) {
      var t = e.target;
      if (t && t.tagName === 'IMG' && t.closest && t.closest('.ca-avatar')) t.remove();
    }, true);
  }
  function setCepStatusSilent() {
    var el = $('#ca-cep-status'); if (el) { el.classList.remove('is-err', 'is-ok'); }
  }

  function init() {
    if (state.started) return; state.started = true;
    bindStaticEvents();
    var u = Auth.current();
    if (u) showApp(); else showGuest();
  }

  /* ---------- página Entrar: login normal (e-mail + senha), criar conta, esqueci a senha e Google ---------- */
  function setupEntrar() {
    var loginPanel = $('#panel-login'), createPanel = $('#panel-criar'), forgotPanel = $('#panel-esqueci');
    if (!loginPanel || !createPanel) return;
    bindMasks(document);
    if (Auth.current()) { go(nextUrl()); return; }
    function panelFromHash() {
      var h = (location.hash || '').replace('#', '').toLowerCase();
      return (h === 'criar' || h === 'esqueci') ? h : 'login';
    }
    function showPanel(w) {
      loginPanel.hidden = w !== 'login';
      createPanel.hidden = w !== 'criar';
      if (forgotPanel) forgotPanel.hidden = w !== 'esqueci';
      var h = w === 'login' ? '' : '#' + w;
      if ((location.hash || '') !== h) { try { history.replaceState(null, '', location.pathname + location.search + h); } catch (e) { /* file:// */ } }
    }
    showPanel(panelFromHash());
    $$('[data-show]').forEach(function (b) { b.addEventListener('click', function () { showPanel(b.dataset.show); }); });
    window.addEventListener('hashchange', function () { showPanel(panelFromHash()); });
    setupGoogle();

    var lf = $('#form-login'), lm = $('#login-msg');
    if (lf) {
      lf.addEventListener('input', function (e) {
        if (e.target && e.target.name) setErr(lf, e.target.name, '');
        if (lm) lm.textContent = '';
      });
      lf.addEventListener('submit', function (e) {
        e.preventDefault();
        clearFormErr(lf); if (lm) lm.textContent = '';
        var f = lf, em = f.elements.email.value.trim().toLowerCase(), pw = f.elements.senha.value, ok = true;
        if (!Auth.validEmail(em)) { setErr(f, 'email', 'Digite um e-mail válido.'); ok = false; }
        if (!pw) { setErr(f, 'senha', 'Digite sua senha.'); ok = false; }
        if (!ok) { focusInvalid(f); return; }
        var btn = f.querySelector('button[type="submit"]'); if (btn) btn.disabled = true;
        Auth.login(em, pw).then(function () { go(nextUrl()); }).catch(function (err) {
          if (btn) btn.disabled = false;
          if (lm) lm.textContent = (err && err.message) ? err.message : (typeof err === 'string' ? err : 'Não foi possível entrar.');
        });
      });
    }

    var cf = $('#form-criar');
    if (cf) {
      wirePwMeters(cf);
      cf.addEventListener('input', function (e) {
        if (e.target && e.target.name) setErr(cf, e.target.name, '');
        if (e.target && e.target.name === 'senha' && cf.elements.senha2.value) {
          setErr(cf, 'senha2', cf.elements.senha2.value === e.target.value ? '' : 'As senhas não coincidem.');
        }
      });
      cf.addEventListener('submit', function (e) {
        e.preventDefault();
        var f = cf, ok = true;
        function chk(n, cond, m) { setErr(f, n, cond ? '' : m); if (!cond) ok = false; }
        var em = f.elements.email.value.trim().toLowerCase(), pw = f.elements.senha.value, pw2 = f.elements.senha2.value;
        chk('email', Auth.validEmail(em), 'Digite um e-mail válido.');
        chk('senha', pw.length >= 8, 'Use ao menos 8 caracteres.');
        chk('senha2', pw2 === pw, 'As senhas não coincidem.');
        chk('nome', f.elements.nome.value.trim().split(/\s+/).filter(Boolean).length >= 2, 'Informe nome e sobrenome.');
        chk('tel', onlyDigits(f.elements.tel.value).length >= 10, 'Informe o telefone com DDD.');
        var cpfVal = f.elements.cpf ? f.elements.cpf.value.trim() : '';
        chk('cpf', validCPFOrEmpty(cpfVal), 'CPF inválido. Deixe em branco se não quiser informar.');
        if (!ok) { focusInvalid(f); return; }
        var btn = f.querySelector('button[type="submit"]');
        if (btn) { btn.disabled = true; btn.textContent = 'Criando conta…'; }
        Auth.register({ email: em, senha: pw, nome: f.elements.nome.value.trim(), tel: f.elements.tel.value, cpf: cpfVal }).then(function () {
          go(nextUrl());
        }).catch(function (err) {
          if (btn) { btn.disabled = false; btn.textContent = 'Criar conta'; }
          var m = (err && err.message) ? err.message : (typeof err === 'string' ? err : 'Erro ao criar a conta.');
          if (/e-mail/i.test(m)) setErr(f, 'email', m); else setErr(f, 'senha', m);
          focusInvalid(f);
        });
      });
    }
  }
  function entrarInit() {
    if (state.entrarStarted) return; state.entrarStarted = true;
    setupEntrar();
  }

  window.JoanoAccount = {
    init: init,
    entrar: entrarInit,
    completeGoogleLogin: completeGoogleLogin,
    simulateGoogleLogin: completeGoogleLogin,
    openPasswordModal: openPasswordModal
  };
  if (pageName() === 'entrar') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', entrarInit);
    else entrarInit();
  }
})();
