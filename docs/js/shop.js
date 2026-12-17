/* Loja Joano — carrinho, conta, pedidos.
   IMPORTANTE: site estático, sem servidor. Contas, carrinho e pedidos ficam no
   navegador do cliente (localStorage). O pedido é confirmado pelo WhatsApp. */
(function () {
  'use strict';
  var CFG = window.JOANO_CONFIG || {};
  var PRODUCTS = window.PRODUCTS || [];

  /* ---------- utilidades ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function brl(n) { return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/ /g, ' '); }
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  function prod(id) { return PRODUCTS.filter(function (p) { return p.id === id; })[0]; }
  function fmtDate(iso) { var d = new Date(iso); return d.toLocaleDateString('pt-BR'); }
  function fmtDT(iso) { var d = new Date(iso); return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }) + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
  function params() { var o = {}; location.search.replace(/^\?/, '').split('&').forEach(function (p) { if (p) { var a = p.split('='); o[decodeURIComponent(a[0])] = decodeURIComponent(a[1] || ''); } }); return o; }
  function go(url) { location.href = url; }

  var toastEl;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('on');
    clearTimeout(toast.t); toast.t = setTimeout(function () { toastEl.classList.remove('on'); }, 2200);
  }

  /* ---------- máscaras e validações ---------- */
  function onlyDigits(s) { return String(s || '').replace(/\D/g, ''); }
  function maskCPF(v) { v = onlyDigits(v).slice(0, 11); return v.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2'); }
  function maskTel(v) { v = onlyDigits(v).slice(0, 11); if (v.length > 10) return v.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3'); return v.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3').replace(/-$/, ''); }
  function maskCEP(v) { v = onlyDigits(v).slice(0, 8); return v.replace(/(\d{5})(\d)/, '$1-$2'); }
  function validCPF(c) {
    c = onlyDigits(c); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
    for (var t = 9; t < 11; t++) { var s = 0; for (var i = 0; i < t; i++) s += c[i] * (t + 1 - i); var d = ((s * 10) % 11) % 10; if (+c[t] !== d) return false; }
    return true;
  }
  function validEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e); }
  function bindMasks(root) {
    $$('[data-mask]', root).forEach(function (i) {
      var f = { cpf: maskCPF, tel: maskTel, cep: maskCEP }[i.dataset.mask];
      i.addEventListener('input', function () { i.value = f(i.value); });
    });
  }
  function setErr(form, name, msg) {
    var el = form.elements[name]; if (!el) return;
    var p = el.closest('label') || el.parentNode; var m = $('.err', p);
    if (!m) { m = document.createElement('small'); m.className = 'err'; p.appendChild(m); }
    m.textContent = msg || ''; el.setAttribute('aria-invalid', msg ? 'true' : 'false');
  }

  /* ---------- carrinho ---------- */
  var Cart = {
    items: function () { return load('joano_cart', []).filter(function (i) { return prod(i.id); }); },
    add: function (id, q) {
      var it = this.items(), f = it.filter(function (x) { return x.id === id; })[0];
      if (f) f.q = Math.min(99, f.q + (q || 1)); else it.push({ id: id, q: q || 1 });
      save('joano_cart', it); ui();
    },
    set: function (id, q) {
      var it = this.items().map(function (x) { if (x.id === id) x.q = Math.min(99, q); return x; }).filter(function (x) { return x.q > 0; });
      save('joano_cart', it); ui();
    },
    clear: function () { save('joano_cart', []); localStorage.removeItem('joano_coupon'); ui(); },
    count: function () { return this.items().reduce(function (a, i) { return a + i.q; }, 0); },
    subtotal: function () { return this.items().reduce(function (a, i) { return a + i.q * prod(i.id).preco; }, 0); },
    coupon: function () { var c = load('joano_coupon', null); return c && (CFG.cupons || {})[c] ? c : null; },
    discount: function () {
      var c = this.coupon(); if (!c) return 0; var d = CFG.cupons[c], s = this.subtotal();
      var v = d.tipo === 'percent' ? s * d.valor / 100 : d.valor; return Math.min(s, Math.round(v * 100) / 100);
    },
    total: function () { return this.subtotal() - this.discount(); }
  };

  /* ---------- contas (locais) ---------- */
  function sha(txt) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    });
  }
  function rnd() { var a = new Uint8Array(16); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  var Auth = {
    users: function () { return load('joano_users', []); },
    saveUsers: function (u) { save('joano_users', u); },
    current: function () { var e = load('joano_session', null); return e ? this.users().filter(function (u) { return u.email === e; })[0] || null : null; },
    update: function (fn) { var us = this.users(), e = load('joano_session', null); us.forEach(function (u) { if (u.email === e) fn(u); }); this.saveUsers(us); },
    register: function (d) {
      var us = this.users(); if (us.some(function (u) { return u.email === d.email; })) return Promise.reject('Já existe uma conta com este e-mail.');
      var salt = rnd();
      return sha(salt + d.senha).then(function (h) {
        us.push({ email: d.email, nome: d.nome, tel: d.tel, cpf: d.cpf, salt: salt, hash: h, enderecos: [] });
        Auth.saveUsers(us); save('joano_session', d.email);
      });
    },
    login: function (email, senha) {
      var u = this.users().filter(function (x) { return x.email === email; })[0];
      if (!u) return Promise.reject('E-mail ou senha incorretos.');
      return sha(u.salt + senha).then(function (h) { if (h !== u.hash) throw 'E-mail ou senha incorretos.'; save('joano_session', email); });
    },
    logout: function () { localStorage.removeItem('joano_session'); }
  };

  /* ---------- pedidos ---------- */
  var Orders = {
    all: function () { return load('joano_orders', []); },
    mine: function () { var u = Auth.current(); return u ? this.all().filter(function (o) { return o.email === u.email; }).reverse() : []; },
    get: function (id) { var u = Auth.current(); return this.all().filter(function (o) { return o.id === id && u && o.email === u.email; })[0]; },
    create: function (u, endereco) {
      var seq = load('joano_seq', 1000) + 1; save('joano_seq', seq);
      var o = {
        id: String(seq), email: u.email, data: new Date().toISOString(),
        itens: Cart.items().map(function (i) { var p = prod(i.id); return { id: p.id, nome: p.nome, preco: p.preco, q: i.q, img: p.img }; }),
        subtotal: Cart.subtotal(), desconto: Cart.discount(), cupom: Cart.coupon(), total: Cart.total(),
        endereco: endereco, nome: u.nome, tel: u.tel,
        eventos: { realizado: new Date().toISOString(), pagamento: null, embalado: null, enviado: null }, rastreio: null
      };
      var all = this.all(); all.push(o); save('joano_orders', all); return o;
    },
    text: function (o) {
      var l = ['Olá! Quero confirmar o pedido #' + o.id + ' do site Joano TCG:', ''];
      o.itens.forEach(function (i) { l.push('• ' + i.q + 'x ' + i.nome + ' — ' + brl(i.q * i.preco)); });
      l.push(''); l.push('Subtotal: ' + brl(o.subtotal));
      if (o.desconto) l.push('Desconto' + (o.cupom ? ' (' + o.cupom + ')' : '') + ': -' + brl(o.desconto));
      l.push('Frete: ' + (CFG.frete || 'A combinar')); l.push('Total: ' + brl(o.total)); l.push('');
      l.push('Nome: ' + o.nome); l.push('Telefone: ' + o.tel);
      l.push('Entrega: ' + addrLine(o.endereco));
      return l.join('\n');
    },
    wa: function (o) { return CFG.whatsapp ? 'https://wa.me/' + onlyDigits(CFG.whatsapp) + '?text=' + encodeURIComponent(this.text(o)) : ''; }
  };
  function addrLine(a) { return a ? [a.rua, a.complemento, a.bairro, a.cidade + '/' + a.estado, 'CEP ' + a.cep].filter(Boolean).join(', ') : ''; }

  /* ---------- diálogo ---------- */
  function dialog(html, onOpen) {
    var m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = '<div class="modal-box"><button class="modal-x" aria-label="Fechar">×</button><div class="dlg">' + html + '</div></div>';
    document.body.appendChild(m); document.body.style.overflow = 'hidden';
    function close() { m.remove(); document.body.style.overflow = ''; }
    m.addEventListener('click', function (e) { if (e.target === m || e.target.closest('.modal-x')) close(); });
    m.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    bindMasks(m); if (onOpen) onOpen(m, close);
    var f = $('input,select,button:not(.modal-x)', m); if (f) f.focus();
  }

  /* ---------- cabeçalho ---------- */
  function ui() {
    var n = Cart.count();
    $$('.cart-count').forEach(function (b) { b.textContent = n; b.hidden = !n; });
    var ob = $('#order-bar'); if (ob) { ob.hidden = !n; var t = ob.querySelector('[data-n]'); if (t) t.textContent = n + (n === 1 ? ' item' : ' itens'); var v = ob.querySelector('[data-total]'); if (v) v.textContent = brl(Cart.total()); }
    var u = Auth.current(), l = $('#tool-conta .t-label');
    if (l) l.textContent = u ? u.nome.split(' ')[0] : 'Entrar';
  }

  /* ---------- páginas ---------- */
  var pages = {};

  pages.loja = function () {
    var ls = $('#loja-start'); if (ls) ls.addEventListener('click', function (e) { var b = e.target.closest('[data-add]'); if (b) { Cart.add(b.dataset.add); toast('Adicionado ao pedido'); } });
    var g = $('#shop-grid'); if (!g) return;
    var cats = ['Todos'], names = { Todos: 'Todos', Booster: 'Boosters', Caixa: 'Caixas', Jogo: 'Jogos' };
    PRODUCTS.forEach(function (p) { if (cats.indexOf(p.cat) < 0) cats.push(p.cat); });
    var chips = $('#shop-chips'), cur = 'Todos';
    function draw() {
      if (chips) chips.innerHTML = cats.map(function (c) { return '<button type="button" class="pill-tab' + (c === cur ? ' on' : '') + '" data-c="' + esc(c) + '">' + esc(names[c] || c) + '</button>'; }).join('');
      g.innerHTML = PRODUCTS.filter(function (p) { return cur === 'Todos' || p.cat === cur; }).map(function (p) {
        return '<li class="product tx"><a class="p-img" href="#"><img src="' + p.img + '" alt="' + esc(p.nome) + '" loading="lazy" width="1000" height="1000"></a>' +
          '<div class="tx-body"><span class="tx-cat">' + esc(p.cat) + '</span><h3>' + esc(p.nome) + '</h3><p>' + esc(p.desc) + '</p>' +
          '<div class="tx-foot"><b>' + brl(p.preco) + '</b><button class="tx-bag" data-add="' + p.id + '" aria-label="Adicionar ' + esc(p.nome) + ' ao pedido"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg></button></div></div></li>';
      }).join('');
    }
    draw();
    if (chips) chips.addEventListener('click', function (e) { var b = e.target.closest('[data-c]'); if (b) { cur = b.dataset.c; draw(); } });
    g.addEventListener('click', function (e) {
      var b = e.target.closest('[data-add]'); if (b) { Cart.add(b.dataset.add); toast('Adicionado ao pedido'); }
      if (e.target.closest('.p-img')) e.preventDefault();
    });
  };

  pages.carrinho = function () {
    var list = $('#cart-items'), sub = $('#cart-sub'), tot = $('#cart-total'), next = $('#cart-next'), box = $('#coupon-box');
    function draw() {
      var it = Cart.items();
      sub.textContent = it.length ? Cart.count() + (Cart.count() === 1 ? ' item' : ' itens') : 'Seu pedido está vazio';
      list.innerHTML = it.map(function (i) {
        var p = prod(i.id);
        return '<li class="cart-line"><img src="' + p.img + '" alt="" width="72" height="72"><div class="cl-main"><h3>' + esc(p.nome) + '</h3><span class="meta">' + brl(p.preco) + ' cada</span></div>' +
          '<div class="qty"><button data-q="' + p.id + '" data-d="-1" aria-label="Diminuir">' + (i.q === 1 ? '🗑' : '−') + '</button><span>' + i.q + '</span><button data-q="' + p.id + '" data-d="1" aria-label="Aumentar">+</button></div>' +
          '<b class="cl-price">' + brl(p.preco * i.q) + '</b></li>';
      }).join('') || '<li class="empty">Nada por aqui ainda. <a href="loja.html">Ver a loja</a></li>';
      var d = Cart.discount();
      $('#cart-lines').innerHTML = '<div><span>Subtotal</span><b>' + brl(Cart.subtotal()) + '</b></div>' +
        (d ? '<div><span>Desconto (' + esc(Cart.coupon()) + ')</span><b>-' + brl(d) + '</b></div>' : '') +
        '<div><span>Frete</span><b>' + esc(CFG.frete || 'A combinar') + '</b></div>';
      tot.textContent = brl(Cart.total());
      next.classList.toggle('disabled', !it.length); next.setAttribute('aria-disabled', !it.length);
      var inCart = it.map(function (i) { return i.id; });
      $('#upsell').innerHTML = PRODUCTS.filter(function (p) { return inCart.indexOf(p.id) < 0; }).map(function (p) {
        return '<li><img src="' + p.img + '" alt="" width="160" height="160"><h4>' + esc(p.nome) + '</h4><b>' + brl(p.preco) + '</b><button class="add-sq" data-add="' + p.id + '" aria-label="Adicionar ' + esc(p.nome) + '">+</button></li>';
      }).join('') || '<li class="empty">Você já adicionou tudo 😄</li>';
    }
    list.addEventListener('click', function (e) {
      var b = e.target.closest('[data-q]'); if (!b) return;
      var cur = Cart.items().filter(function (x) { return x.id === b.dataset.q; })[0];
      Cart.set(b.dataset.q, cur.q + (+b.dataset.d)); draw();
    });
    $('#upsell').addEventListener('click', function (e) { var b = e.target.closest('[data-add]'); if (b) { Cart.add(b.dataset.add); draw(); } });
    $('#coupon-toggle').addEventListener('click', function () { box.hidden = !box.hidden; this.setAttribute('aria-expanded', !box.hidden); });
    $('#coupon-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var c = this.elements.cupom.value.trim().toUpperCase(), msg = $('#coupon-msg');
      if ((CFG.cupons || {})[c]) { save('joano_coupon', c); msg.textContent = 'Cupom aplicado.'; draw(); }
      else { msg.textContent = 'Cupom inválido.'; }
    });
    next.addEventListener('click', function (e) { if (next.classList.contains('disabled')) e.preventDefault(); });
    draw();
  };

  function requireLogin() {
    var u = Auth.current();
    if (!u) { go('entrar.html?next=' + encodeURIComponent(location.pathname.split('/').pop() + location.search)); return null; }
    return u;
  }

  pages.entrar = function () {
    var p = params(), next = p.next || 'conta.html';
    if (!/^[\w\-.]+\.html(\?[\w=&%\-]*)?$/.test(next)) next = 'conta.html';
    if (Auth.current()) return go(next);
    var login = $('#panel-login'), reg = $('#panel-criar');
    function show(w) { login.hidden = w !== 'login'; reg.hidden = w !== 'criar'; location.hash = w === 'criar' ? 'criar' : ''; }
    show(location.hash === '#criar' ? 'criar' : 'login');
    $$('[data-show]').forEach(function (b) { b.addEventListener('click', function () { show(b.dataset.show); }); });
    bindMasks(document);
    $('#form-login').addEventListener('submit', function (e) {
      e.preventDefault(); var f = this;
      Auth.login(f.elements.email.value.trim().toLowerCase(), f.elements.senha.value).then(function () { go(next); })
        .catch(function (m) { $('#login-msg').textContent = typeof m === 'string' ? m : 'Não foi possível entrar.'; });
    });
    $('#form-criar').addEventListener('submit', function (e) {
      e.preventDefault(); var f = this, ok = true;
      function chk(n, cond, msg) { setErr(f, n, cond ? '' : msg); if (!cond) ok = false; }
      var em = f.elements.email.value.trim().toLowerCase();
      chk('email', validEmail(em), 'Digite um e-mail válido.');
      chk('senha', f.elements.senha.value.length >= 8, 'Use ao menos 8 caracteres.');
      chk('senha2', f.elements.senha2.value === f.elements.senha.value, 'As senhas não coincidem.');
      chk('nome', f.elements.nome.value.trim().split(/\s+/).length >= 2, 'Informe nome e sobrenome.');
      chk('tel', onlyDigits(f.elements.tel.value).length >= 10, 'Informe o telefone com DDD.');
      chk('cpf', validCPF(f.elements.cpf.value), 'CPF inválido.');
      if (!ok) return;
      Auth.register({ email: em, senha: f.elements.senha.value, nome: f.elements.nome.value.trim(), tel: f.elements.tel.value, cpf: f.elements.cpf.value })
        .then(function () { go(next); }).catch(function (m) { setErr(f, 'email', typeof m === 'string' ? m : 'Erro ao criar a conta.'); });
    });
  };

  function addressForm(a) {
    a = a || {};
    function v(k) { return esc(a[k] || ''); }
    return '<h3>' + (a.rua ? 'Editar endereço' : 'Novo endereço') + '</h3><form class="form" id="addr-form" novalidate>' +
      '<label>Apelido<input name="apelido" value="' + (v('apelido') || 'Principal') + '" required></label>' +
      '<label>Destinatário<input name="dest" value="' + v('dest') + '" required autocomplete="name"></label>' +
      '<label>CEP<input name="cep" data-mask="cep" inputmode="numeric" value="' + v('cep') + '" required autocomplete="postal-code"></label>' +
      '<label>Rua e número<input name="rua" value="' + v('rua') + '" required autocomplete="street-address"></label>' +
      '<label>Complemento<input name="complemento" value="' + v('complemento') + '"></label>' +
      '<label>Bairro<input name="bairro" value="' + v('bairro') + '" required></label>' +
      '<label>Cidade<input name="cidade" value="' + v('cidade') + '" required autocomplete="address-level2"></label>' +
      '<label>Estado (UF)<input name="estado" maxlength="2" value="' + v('estado') + '" required autocomplete="address-level1"></label>' +
      '<button class="btn btn-red" type="submit">Salvar endereço</button></form>';
  }
  function readAddress(f) {
    var ok = true, o = {};
    ['apelido', 'dest', 'cep', 'rua', 'complemento', 'bairro', 'cidade', 'estado'].forEach(function (n) { o[n] = f.elements[n].value.trim(); });
    o.estado = o.estado.toUpperCase();
    ['apelido', 'dest', 'rua', 'bairro', 'cidade'].forEach(function (n) { var bad = !o[n]; setErr(f, n, bad ? 'Obrigatório.' : ''); if (bad) ok = false; });
    var badc = onlyDigits(o.cep).length !== 8; setErr(f, 'cep', badc ? 'CEP inválido.' : ''); if (badc) ok = false;
    var bade = !/^[A-Z]{2}$/.test(o.estado); setErr(f, 'estado', bade ? 'Use a sigla, ex.: PA.' : ''); if (bade) ok = false;
    return ok ? o : null;
  }
  function openAddressDialog(index, done) {
    var u = Auth.current(), a = index != null ? u.enderecos[index] : null;
    dialog(addressForm(a), function (m, close) {
      var cepIn = $('#addr-form', m).elements.cep, last = '';
      function lookup() {
        var d = onlyDigits(cepIn.value); if (d.length !== 8 || d === last) return; last = d;
        var f = cepIn.form; setErr(f, 'cep', ''); cepIn.classList.add('loading');
        fetch('https://viacep.com.br/ws/' + d + '/json/').then(function (r) { return r.json(); }).then(function (j) {
          cepIn.classList.remove('loading');
          if (j.erro) { setErr(f, 'cep', 'CEP não encontrado. Preencha o endereço manualmente.'); return; }
          if (j.logradouro) f.elements.rua.value = j.logradouro + (/\d/.test(f.elements.rua.value) ? '' : ', ');
          f.elements.bairro.value = j.bairro || f.elements.bairro.value;
          f.elements.cidade.value = j.localidade || ''; f.elements.estado.value = j.uf || '';
          f.elements.rua.focus();
        }).catch(function () { cepIn.classList.remove('loading'); last = ''; setErr(f, 'cep', 'Não foi possível buscar o CEP agora. Preencha manualmente.'); });
      }
      cepIn.addEventListener('input', lookup); cepIn.addEventListener('blur', lookup); lookup();
      $('#addr-form', m).addEventListener('submit', function (e) {
        e.preventDefault(); var o = readAddress(this); if (!o) return;
        Auth.update(function (x) { if (index != null) x.enderecos[index] = o; else x.enderecos.push(o); });
        close(); done();
      });
    });
  }

  function statusOf(o) {
    var e = o.eventos;
    return { pagamento: e.pagamento ? 'Confirmado' : 'Aguardando', frete: e.enviado ? 'Enviado' : (e.embalado ? 'Embalado' : 'Aguardando') };
  }

  pages.conta = function () {
    var u = requireLogin(); if (!u) return;
    function draw() {
      u = Auth.current();
      $('#acc-dados').innerHTML = '<li><i class="ic">👤</i>' + esc(u.nome) + '</li><li><i class="ic">✉</i>' + esc(u.email) + '</li><li><i class="ic">🪪</i>CPF: ' + esc(u.cpf) + '</li><li><i class="ic">📞</i>' + esc(u.tel) + '</li>';
      $('#acc-end').innerHTML = u.enderecos.map(function (a, i) {
        return '<li><i class="ic">➤</i><div><b>' + esc(a.apelido) + '</b> ' + esc(a.dest) + ' - ' + esc(a.rua) + (a.complemento ? ', ' + esc(a.complemento) : '') + '<br>' + esc(a.bairro) + ', ' + esc(a.cep) + '<br>' + esc(a.cidade) + ' / ' + esc(a.estado) + '<br>Brasil <button class="link" data-edit="' + i + '">Editar</button> <button class="link" data-del="' + i + '">Remover</button></div></li>';
      }).join('') || '<li class="meta">Nenhum endereço salvo.</li>';
      var os = Orders.mine();
      $('#acc-orders').innerHTML = os.map(function (o) {
        var s = statusOf(o), th = o.itens[0] ? o.itens[0].img : '';
        return '<li class="order-card"><button class="oc-head" aria-expanded="false"><span><b>PEDIDO: #' + o.id + '</b><small>' + fmtDate(o.data) + '</small></span><span class="oc-total">' + brl(o.total) + '</span><i class="chev">‹</i></button>' +
          '<div class="oc-body" hidden><div class="oc-rows"><p>Pagamento: <b>' + s.pagamento + '</b></p><p>Frete: <b>' + s.frete + '</b></p><p>Total <b>' + brl(o.total) + '</b></p><a href="pedido.html?id=' + o.id + '">VER DETALHE</a></div>' +
          (th ? '<img src="' + th + '" alt="" width="110" height="110">' : '') + '</div>' +
          '<a class="oc-track" href="pedido.html?id=' + o.id + '">ACOMPANHAR O PEDIDO</a></li>';
      }).join('') || '<li class="meta">Você ainda não fez compras. <a href="loja.html">Ver a loja</a></li>';
    }
    draw();
    $('#acc-orders').addEventListener('click', function (e) {
      var h = e.target.closest('.oc-head'); if (!h) return;
      var body = h.nextElementSibling, open = body.hidden; body.hidden = !open; h.setAttribute('aria-expanded', open); h.closest('.order-card').classList.toggle('open', open);
    });
    $('#acc-end').addEventListener('click', function (e) {
      var ed = e.target.closest('[data-edit]'), dl = e.target.closest('[data-del]');
      if (ed) openAddressDialog(+ed.dataset.edit, draw);
      if (dl && confirm('Remover este endereço?')) { Auth.update(function (x) { x.enderecos.splice(+dl.dataset.del, 1); }); draw(); }
    });
    $('#add-addr').addEventListener('click', function () { openAddressDialog(null, draw); });
    $('#edit-dados').addEventListener('click', function () {
      dialog('<h3>Editar meus dados</h3><form class="form" id="dados-form" novalidate>' +
        '<label>Nome e sobrenome<input name="nome" value="' + esc(u.nome) + '" required></label>' +
        '<label>Telefone com DDD<input name="tel" data-mask="tel" value="' + esc(u.tel) + '" required></label>' +
        '<label>CPF<input name="cpf" data-mask="cpf" value="' + esc(u.cpf) + '" required></label>' +
        '<button class="btn btn-red" type="submit">Salvar</button></form>', function (m, close) {
        $('#dados-form', m).addEventListener('submit', function (e) {
          e.preventDefault(); var f = this, ok = true;
          function chk(n, c, t) { setErr(f, n, c ? '' : t); if (!c) ok = false; }
          chk('nome', f.elements.nome.value.trim().split(/\s+/).length >= 2, 'Informe nome e sobrenome.');
          chk('tel', onlyDigits(f.elements.tel.value).length >= 10, 'Informe o telefone com DDD.');
          chk('cpf', validCPF(f.elements.cpf.value), 'CPF inválido.');
          if (!ok) return;
          Auth.update(function (x) { x.nome = f.elements.nome.value.trim(); x.tel = f.elements.tel.value; x.cpf = f.elements.cpf.value; });
          close(); draw(); ui();
        });
      });
    });
    $('#logout').addEventListener('click', function () { Auth.logout(); go('index.html'); });
  };

  pages.checkout = function () {
    var u = requireLogin(); if (!u) return;
    if (!Cart.count()) return go('carrinho.html');
    var sel = 0;
    function draw() {
      u = Auth.current();
      $('#co-addr').innerHTML = u.enderecos.map(function (a, i) {
        return '<li><label class="radio"><input type="radio" name="addr" value="' + i + '"' + (i === sel ? ' checked' : '') + '><span><b>' + esc(a.apelido) + '</b> ' + esc(a.dest) + '<br>' + esc(addrLine(a)) + '</span></label></li>';
      }).join('') || '<li class="meta">Cadastre um endereço de entrega para continuar.</li>';
      $('#co-items').innerHTML = Cart.items().map(function (i) { var p = prod(i.id); return '<li><img src="' + p.img + '" alt="" width="56" height="56"><span>' + esc(p.nome) + ' × ' + i.q + '</span><b>' + brl(p.preco * i.q) + '</b></li>'; }).join('');
      var d = Cart.discount();
      $('#co-sum').innerHTML = '<div><span>Subtotal</span><b>' + brl(Cart.subtotal()) + '</b></div>' + (d ? '<div><span>Desconto</span><b>-' + brl(d) + '</b></div>' : '') + '<div><span>Frete</span><b>' + esc(CFG.frete || 'A combinar') + '</b></div><div class="grand"><span>Total</span><b>' + brl(Cart.total()) + '</b></div>';
    }
    draw();
    $('#co-addr').addEventListener('change', function (e) { sel = +e.target.value; });
    $('#co-new').addEventListener('click', function () { openAddressDialog(null, function () { sel = Auth.current().enderecos.length - 1; draw(); }); });
    $('#co-go').addEventListener('click', function () {
      var a = Auth.current().enderecos[sel]; if (!a) { toast('Escolha ou cadastre um endereço.'); return; }
      var o = Orders.create(Auth.current(), a); Cart.clear(); go('pedido.html?id=' + o.id + '&novo=1');
    });
  };

  pages.pedido = function () {
    var u = requireLogin(); if (!u) return;
    var p = params(), o = Orders.get(p.id);
    var root = $('#ped-root');
    if (!o) { root.innerHTML = '<p class="lead">Pedido não encontrado. <a href="conta.html">Voltar à minha conta</a></p>'; return; }
    var e = o.eventos, wa = Orders.wa(o);
    var steps = [['realizado', 'Pedido realizado'], ['pagamento', 'Pagamento confirmado'], ['embalado', 'Pedido embalado'], ['enviado', 'Pedido enviado']];
    var headline = e.enviado ? 'Seu pedido já está a caminho!' : (e.embalado ? 'Seu pedido está sendo preparado para envio.' : (e.pagamento ? 'Pagamento confirmado!' : 'Pedido recebido! Falta confirmar pelo WhatsApp.'));
    var banner = p.novo ? '<div class="ped-banner" id="ped-banner"><button class="x" aria-label="Fechar">×</button><p><b>Obrigada pela compra!</b> Para confirmar o pedido, combinar pagamento e frete, envie-o pelo WhatsApp. A compra fica reservada por 24 horas enquanto se fecha na conversa.</p>' +
      (wa ? '<a class="btn btn-red" target="_blank" rel="noopener" href="' + wa + '">Enviar pedido pelo WhatsApp</a>' : '<p class="meta">O WhatsApp da loja ainda não foi configurado. Copie o pedido e envie para o contato da loja.</p>') + '</div>' : '';
    root.innerHTML = banner +
      '<div class="ped-grid"><div>' +
      '<div class="ped-box"><i class="ck on"></i><span>' + headline + '</span></div>' +
      '<div class="ped-box"><i class="ic">🚚</i><span>Destino: ' + esc(addrLine(o.endereco)) + '</span></div>' +
      '<ol class="timeline">' + steps.map(function (s) {
        var done = !!e[s[0]];
        return '<li class="' + (done ? 'done' : '') + '"><i class="ck ' + (done ? 'on' : '') + '"></i><div><b>' + s[1] + '</b>' + (done ? '<small>' + fmtDT(e[s[0]]) + '</small>' : '<small>Aguardando</small>') +
          (s[0] === 'enviado' && o.rastreio ? '<small>Código de rastreamento:<br><b>' + esc(o.rastreio) + '</b></small>' : '') + '</div></li>';
      }).join('') + '</ol>' +
      '<p class="fine help">Precisa de ajuda? ' + (CFG.whatsapp ? '<a target="_blank" rel="noopener" href="https://wa.me/' + onlyDigits(CFG.whatsapp) + '"><b>Fale conosco</b></a>' : '<a href="representante.html"><b>Fale conosco</b></a>') + '</p></div>' +
      '<aside class="ped-side"><ul class="ped-items">' + o.itens.map(function (i) { return '<li><img src="' + i.img + '" alt="" width="56" height="56"><span>' + esc(i.nome) + ' × ' + i.q + '</span><b>' + brl(i.q * i.preco) + '</b></li>'; }).join('') + '</ul>' +
      '<div class="co-sum"><div><span>Subtotal</span><b>' + brl(o.subtotal) + '</b></div>' + (o.desconto ? '<div><span>Desconto</span><b>-' + brl(o.desconto) + '</b></div>' : '') + '<div><span>Custo de frete</span><b>' + esc(CFG.frete || 'A combinar') + '</b></div><div class="grand"><span>Total</span><b>' + brl(o.total) + '</b></div></div>' +
      '<div class="ped-info"><h3>Como acompanhar a entrega</h3><p>Quando o pedido for enviado, o código de rastreio aparece nesta página.</p>' +
      '<h3>Informações do pedido</h3><p>Pedido #' + o.id + ' · ' + fmtDate(o.data) + '</p><button class="btn btn-ghost" id="copy-order">Copiar pedido</button>' + (wa ? ' <a class="btn btn-red" target="_blank" rel="noopener" href="' + wa + '">WhatsApp</a>' : '') + '</div></aside></div>';
    var bx = $('#ped-banner .x'); if (bx) bx.addEventListener('click', function () { $('#ped-banner').remove(); });
    $('#copy-order').addEventListener('click', function () {
      var t = Orders.text(o);
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('Pedido copiado'); }, function () { prompt('Copie o pedido:', t); });
    });
  };

  document.addEventListener('DOMContentLoaded', function () {
    ui();
    var pg = document.body.dataset.page;
    if (pages[pg]) pages[pg]();
  });
  window.JoanoShop = { Cart: Cart, Auth: Auth, Orders: Orders };
})();
