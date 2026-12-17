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
    clear: function () { save('joano_cart', []); localStorage.removeItem('joano_coupon'); localStorage.removeItem('joano_frete'); ui(); },
    count: function () { return this.items().reduce(function (a, i) { return a + i.q; }, 0); },
    subtotal: function () { return this.items().reduce(function (a, i) { return a + i.q * prod(i.id).preco; }, 0); },
    coupon: function () { var c = load('joano_coupon', null); return c && (CFG.cupons || {})[c] ? c : null; },
    discount: function () {
      var c = this.coupon(); if (!c) return 0; var d = CFG.cupons[c], s = this.subtotal();
      var v = d.tipo === 'percent' ? s * d.valor / 100 : d.valor; return Math.min(s, Math.round(v * 100) / 100);
    },
    frete: function () {
      if (!this.items().length) return 0;
      var f = load('joano_frete', null);
      return f && typeof f.valor === 'number' ? f.valor : 0;
    },
    total: function () { return Math.round((this.subtotal() - this.discount() + this.frete()) * 100) / 100; }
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
    upsertGoogle: function (p) {
      var us = this.users(), em = String(p.email || '').trim().toLowerCase();
      var u = us.filter(function (x) { return x.email === em; })[0];
      if (!u) {
        u = { email: em, nome: p.nome || em.split('@')[0], tel: '', cpf: '', enderecos: [], google: true, foto: p.foto || '', googleSub: p.sub || '' };
        us.push(u);
      } else {
        u.google = true; u.visitante = false;
        if (p.foto) u.foto = p.foto;
        if (p.sub) u.googleSub = p.sub;
        if (p.nome) u.nome = p.nome;
      }
      this.saveUsers(us); save('joano_session', em); return u;
    },
    guest: function (d) {
      var us = this.users(), em = String(d.email || '').trim().toLowerCase();
      var u = us.filter(function (x) { return x.email === em; })[0];
      if (u) {
        if (u.google) throw new Error('Este e-mail está ligado a uma conta Google. Use “Entrar com Google”.');
        if (u.hash) throw new Error('Este e-mail já tem conta com senha. Entre pela página Entrar.');
        save('joano_session', em); return u;
      }
      u = { email: em, nome: d.nome, tel: d.tel || '', cpf: d.cpf || '', enderecos: [], visitante: true };
      us.push(u); this.saveUsers(us); save('joano_session', em); return u;
    },
    logout: function () { localStorage.removeItem('joano_session'); }
  };

  /* ---------- pedidos ---------- */
  var Orders = {
    all: function () { return load('joano_orders', []); },
    mine: function () { var u = Auth.current(); return u ? this.all().filter(function (o) { return o.email === u.email; }).reverse() : []; },
    get: function (id) { var u = Auth.current(); return this.all().filter(function (o) { return o.id === id && u && o.email === u.email; })[0]; },
    create: function (u, endereco, frete) {
      var seq = load('joano_seq', 1000) + 1; save('joano_seq', seq);
      var f = normalizaFrete(frete) || normalizaFrete(load('joano_frete', null)) ||
        { servico: '', valor: 0, prazoDias: null, cep: endereco ? endereco.cep || '' : '' };
      if (!f.cep && endereco) f.cep = endereco.cep || '';
      var sub = Math.round(Cart.subtotal() * 100) / 100, desc = Math.round(Cart.discount() * 100) / 100;
      var o = {
        id: String(seq), email: u.email, data: new Date().toISOString(),
        itens: Cart.items().map(function (i) { var p = prod(i.id); return { id: p.id, nome: p.nome, preco: p.preco, q: i.q, img: p.img }; }),
        subtotal: sub, desconto: desc, cupom: Cart.coupon(), frete: f,
        total: Math.round((sub - desc + f.valor) * 100) / 100,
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
      if (o.frete && o.frete.servico) {
        l.push('Frete: ' + o.frete.servico + ' — ' + brl(o.frete.valor || 0) + ' (' + textoPrazo(o.frete.prazoDias) + (o.frete.cep ? ', CEP ' + o.frete.cep : '') + ')');
      } else {
        l.push('Frete: ' + (CFG.frete || 'A combinar'));
      }
      l.push('Total: ' + brl(o.total)); l.push('');
      l.push('Nome: ' + o.nome); l.push('Telefone: ' + o.tel);
      l.push('Entrega: ' + addrLine(o.endereco));
      return l.join('\n');
    },
    wa: function (o) { return CFG.whatsapp ? 'https://wa.me/' + onlyDigits(CFG.whatsapp) + '?text=' + encodeURIComponent(this.text(o)) : ''; }
  };
  function enderecoUF(a) { return a ? (a.uf || a.estado || '') : ''; }
  function enderecoDest(a) { return a ? (a.destinatario || a.dest || '') : ''; }
  function addrLine(a) {
    if (!a) return '';
    var rua = a.rua || '', numero = a.numero || '';
    var logradouro = rua + (numero && rua.indexOf(numero) < 0 ? ', ' + numero : (numero && !/,/.test(rua) ? ', ' + numero : ''));
    if (numero && /,/.test(rua) && rua.indexOf(numero) >= 0) logradouro = rua;
    var cidadeUF = [a.cidade || '', enderecoUF(a)].filter(Boolean).join('/');
    return [logradouro, a.complemento, a.bairro, cidadeUF, a.cep ? 'CEP ' + a.cep : ''].filter(Boolean).join(', ');
  }
  function normalizaFrete(f) {
    if (!f || !f.servico) return null;
    return {
      servico: String(f.servico).toUpperCase(),
      valor: Math.round((+f.valor || 0) * 100) / 100,
      prazoDias: f.prazoDias != null ? +f.prazoDias : null,
      cep: f.cep || ''
    };
  }
  function textoPrazo(dias) {
    if (dias == null || dias === '') return 'prazo a confirmar';
    return +dias === 1 ? '1 dia útil' : (+dias) + ' dias úteis';
  }
  function textoFrete(f) {
    if (!f || !f.servico) return CFG.frete || 'A combinar';
    return f.servico + ' — ' + brl(f.valor || 0) + ' · ' + textoPrazo(f.prazoDias);
  }
  function ehPrincipal(lista, i) {
    if (!lista || !lista.length) return false;
    var algum = lista.some(function (a) { return a.principal; });
    return algum ? !!lista[i].principal : i === 0;
  }
  function indicePrincipal(lista) {
    if (!lista || !lista.length) return -1;
    for (var i = 0; i < lista.length; i++) if (lista[i].principal) return i;
    return 0;
  }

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
    function drawChips() {
      if (chips) chips.innerHTML = cats.map(function (c) { return '<button type="button" class="pill-tab' + (c === cur ? ' on' : '') + '" data-c="' + esc(c) + '">' + esc(names[c] || c) + '</button>'; }).join('');
    }
    function drawCards() {
      g.innerHTML = PRODUCTS.filter(function (p) { return cur === 'Todos' || p.cat === cur; }).map(function (p) {
        return '<li class="product tx" id="' + esc(p.id) + '"><a class="p-img" href="#"><img src="' + p.img + '" alt="' + esc(p.nome) + '" loading="lazy" width="1000" height="1000"></a>' +
          '<div class="tx-body"><span class="badge static tx-cat">' + esc(p.cat) + '</span><h3>' + esc(p.nome) + '</h3><p>' + esc(p.desc) + '</p>' +
          '<div class="tx-foot"><b>' + brl(p.preco) + '</b><button class="btn btn-red tx-add" data-add="' + p.id + '" aria-label="Adicionar ' + esc(p.nome) + ' ao pedido">Adicionar</button></div></div></li>';
      }).join('');
    }
    drawChips();
    if (!g.children.length) drawCards(); /* cards já vêm renderizados no HTML do build (T7) */
    if (chips) chips.addEventListener('click', function (e) { var b = e.target.closest('[data-c]'); if (b) { cur = b.dataset.c; drawChips(); drawCards(); } });
    g.addEventListener('click', function (e) {
      var b = e.target.closest('[data-add]'); if (b) { Cart.add(b.dataset.add); toast('Adicionado ao pedido'); }
      if (e.target.closest('.p-img')) e.preventDefault();
    });
  };

  pages.carrinho = function () {
    var list = $('#cart-items'), sub = $('#cart-sub'), tot = $('#cart-total'), next = $('#cart-next'), box = $('#coupon-box');
    var freteForm = $('#frete-form'), freteMsg = $('#frete-msg'), freteOps = $('#frete-opcoes');
    bindMasks(document);
    function freteSalvo() { return normalizaFrete(load('joano_frete', null)); }
    function desenhaFrete() {
      var salvo = load('joano_frete', null), f = freteSalvo();
      var cepIn = $('#frete-cep');
      if (cepIn && salvo && salvo.cep && !cepIn.value) cepIn.value = maskCEP(salvo.cep);
      if (!freteOps) return;
      var ops = salvo && Array.isArray(salvo.opcoes) ? salvo.opcoes : [];
      freteOps.innerHTML = ops.map(function (o) {
        var marcada = f && f.servico === o.servico ? ' checked' : '';
        return '<li><label class="radio"><input type="radio" name="frete" value="' + esc(o.servico) + '"' + marcada + '><span><b>' + esc(o.servico) + '</b> — ' + brl(o.valor || 0) + ' · ' + textoPrazo(o.prazoDias) + '</span></label></li>';
      }).join('');
    }
    function salvarEscolha(opcao, cep, ops) {
      var f = normalizaFrete(opcao); if (!f) return;
      f.cep = cep || '';
      f.opcoes = ops || (load('joano_frete', null) || {}).opcoes || [f];
      save('joano_frete', f);
    }
    function draw() {
      var it = Cart.items();
      sub.textContent = it.length ? Cart.count() + (Cart.count() === 1 ? ' item' : ' itens') : 'Seu pedido está vazio';
      list.innerHTML = it.map(function (i) {
        var p = prod(i.id);
        return '<li class="cart-line"><img src="' + p.img + '" alt="" width="72" height="72"><div class="cl-main"><h3>' + esc(p.nome) + '</h3><span class="meta">' + brl(p.preco) + ' cada</span></div>' +
          '<div class="qty"><button data-q="' + p.id + '" data-d="-1" aria-label="Diminuir">' + (i.q === 1 ? '🗑' : '−') + '</button><span>' + i.q + '</span><button data-q="' + p.id + '" data-d="1" aria-label="Aumentar">+</button></div>' +
          '<b class="cl-price">' + brl(p.preco * i.q) + '</b></li>';
      }).join('') || '<li class="empty">Nada por aqui ainda. <a href="loja.html">Ver a loja</a></li>';
      var d = Cart.discount(), f = it.length ? freteSalvo() : null;
      $('#cart-lines').innerHTML = '<div><span>Subtotal</span><b>' + brl(Cart.subtotal()) + '</b></div>' +
        (d ? '<div><span>Desconto (' + esc(Cart.coupon()) + ')</span><b>-' + brl(d) + '</b></div>' : '') +
        '<div><span>Frete</span><b>' + (f ? esc(textoFrete(f)) : 'Informe o CEP') + '</b></div>';
      tot.textContent = brl(Cart.total());
      next.classList.toggle('disabled', !it.length); next.setAttribute('aria-disabled', !it.length);
      desenhaFrete();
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
    if (freteForm) freteForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var cep = onlyDigits(this.elements.cep.value);
      if (!Cart.count()) { freteMsg.textContent = 'Seu pedido está vazio. Adicione itens para calcular o frete.'; return; }
      if (cep.length !== 8) { freteMsg.textContent = 'Digite um CEP válido com 8 dígitos.'; this.elements.cep.focus(); return; }
      if (!window.Frete) { freteMsg.textContent = 'Não foi possível calcular o frete agora.'; return; }
      freteMsg.textContent = 'Calculando o frete…';
      var btn = $('#frete-btn'); if (btn) btn.disabled = true;
      window.Frete.calcular(cep, Cart.items()).then(function (ops) {
        if (btn) btn.disabled = false;
        if (!ops || !ops.length) { freteMsg.textContent = 'Não foi possível calcular o frete para este CEP.'; return; }
        var primeira = ops[0];
        salvarEscolha({ servico: primeira.servico, valor: primeira.valor, prazoDias: primeira.prazoDias, cep: maskCEP(cep) }, maskCEP(cep), ops);
        freteMsg.textContent = '';
        draw();
      }).catch(function (m) {
        if (btn) btn.disabled = false;
        freteMsg.textContent = typeof m === 'string' ? m : 'Não foi possível calcular o frete para este CEP.';
      });
    });
    if (freteOps) freteOps.addEventListener('change', function (e) {
      if (e.target.name !== 'frete') return;
      var salvo = load('joano_frete', null), ops = salvo && Array.isArray(salvo.opcoes) ? salvo.opcoes : [];
      var escolhida = ops.filter(function (o) { return o.servico === e.target.value; })[0];
      if (escolhida) { salvarEscolha(escolhida, salvo.cep || '', ops); draw(); }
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
    var rua = a.rua || '', numero = a.numero || '';
    if (!numero && rua) { var m = rua.match(/^(.*),\s*([0-9][0-9A-Za-z\-]*)\s*$/); if (m) { rua = m[1]; numero = m[2]; } }
    return '<h3>' + (a.rua ? 'Editar endereço' : 'Novo endereço') + '</h3><form class="form" id="addr-form" novalidate>' +
      '<label>Apelido<input name="apelido" placeholder="Casa ou Trabalho" value="' + v('apelido') + '" required></label>' +
      '<label>CEP<input name="cep" data-mask="cep" inputmode="numeric" value="' + v('cep') + '" required autocomplete="postal-code"></label>' +
      '<label>Rua<input name="rua" value="' + esc(rua) + '" required autocomplete="street-address"></label>' +
      '<label>Número<input name="numero" inputmode="numeric" value="' + esc(numero) + '"></label>' +
      '<label>Complemento<input name="complemento" value="' + v('complemento') + '"></label>' +
      '<label>Bairro<input name="bairro" value="' + v('bairro') + '" required></label>' +
      '<label>Cidade<input name="cidade" value="' + v('cidade') + '" required autocomplete="address-level2"></label>' +
      '<label>UF<input name="uf" maxlength="2" value="' + esc(enderecoUF(a)) + '" required autocomplete="address-level1"></label>' +
      '<label>Destinatário<input name="destinatario" value="' + esc(enderecoDest(a)) + '" required autocomplete="name"></label>' +
      '<button class="btn btn-red" type="submit">Salvar endereço</button></form>';
  }
  function readAddress(f) {
    var ok = true, o = {};
    function val(n) { var el = f.elements[n]; return el ? el.value.trim() : ''; }
    o.apelido = val('apelido');
    o.cep = val('cep');
    o.rua = val('rua');
    o.numero = val('numero');
    o.complemento = val('complemento');
    o.bairro = val('bairro');
    o.cidade = val('cidade');
    o.uf = (val('uf') || val('estado')).toUpperCase();
    o.estado = o.uf;
    o.destinatario = val('destinatario') || val('dest');
    o.dest = o.destinatario;
    ['apelido', 'rua', 'bairro', 'cidade'].forEach(function (n) { var bad = !o[n]; setErr(f, n, bad ? 'Obrigatório.' : ''); if (bad) ok = false; });
    var badd = !o.destinatario; setErr(f, 'destinatario', badd ? 'Obrigatório.' : ''); if (badd) ok = false;
    var badc = onlyDigits(o.cep).length !== 8; setErr(f, 'cep', badc ? 'CEP inválido.' : ''); if (badc) ok = false;
    var bade = !/^[A-Z]{2}$/.test(o.uf); setErr(f, 'uf', bade ? 'Use a sigla, ex.: PA.' : ''); if (bade) ok = false;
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
          if (j.logradouro) f.elements.rua.value = j.logradouro;
          f.elements.bairro.value = j.bairro || f.elements.bairro.value;
          f.elements.cidade.value = j.localidade || '';
          if (f.elements.uf) f.elements.uf.value = j.uf || '';
          if (f.elements.estado) f.elements.estado.value = j.uf || '';
          if (f.elements.numero && !f.elements.numero.value) f.elements.numero.focus(); else f.elements.rua.focus();
        }).catch(function () { cepIn.classList.remove('loading'); last = ''; setErr(f, 'cep', 'Não foi possível buscar o CEP agora. Preencha manualmente.'); });
      }
      cepIn.addEventListener('input', lookup); cepIn.addEventListener('blur', lookup); lookup();
      $('#addr-form', m).addEventListener('submit', function (e) {
        e.preventDefault(); var o = readAddress(this); if (!o) return;
        Auth.update(function (x) {
          if (index != null) {
            o.principal = ehPrincipal(x.enderecos, index);
            x.enderecos[index] = o;
          } else {
            o.principal = x.enderecos.length === 0;
            x.enderecos.push(o);
          }
          if (o.principal) x.enderecos.forEach(function (end) { end.principal = end === o; });
        });
        close(); done();
      });
    });
  }

  function statusLabel(o) {
    var e = (o && o.eventos) || {};
    if (e.enviado) return 'Enviado';
    if (e.embalado) return 'Embalado';
    if (e.pagamento) return 'Pagamento confirmado';
    return 'Pedido realizado';
  }

  pages.conta = function () {
    if (window.JoanoAccount) { window.JoanoAccount.init(); return; }
    var u = requireLogin(); if (!u) return;
    bindMasks(document);
    function showTab(nome) {
      $$('[data-ec-tab]').forEach(function (b) {
        var ativo = b.dataset.ecTab === nome;
        b.classList.toggle('on', ativo); b.setAttribute('aria-selected', ativo ? 'true' : 'false');
        var painel = document.getElementById('ec-panel-' + b.dataset.ecTab);
        if (painel) painel.hidden = !ativo;
      });
    }
    $$('[data-ec-tab]').forEach(function (b) {
      b.addEventListener('click', function () { showTab(b.dataset.ecTab); });
    });
    function draw() {
      u = Auth.current();
      $('#acc-dados').innerHTML = '<li><i class="ic">👤</i>' + esc(u.nome) + '</li><li><i class="ic">✉</i>' + esc(u.email) + '</li><li><i class="ic">🪪</i>CPF: ' + esc(u.cpf) + '</li><li><i class="ic">📞</i>' + esc(u.tel) + '</li>';
      var pf = $('#ec-perfil-form');
      if (pf) {
        pf.elements.nome.value = u.nome || '';
        pf.elements.tel.value = u.tel || '';
        pf.elements.cpf.value = u.cpf || '';
        pf.elements.email.value = u.email || '';
      }
      $('#acc-end').innerHTML = u.enderecos.map(function (a, i) {
        var principal = ehPrincipal(u.enderecos, i);
        var logradouro = esc(a.rua || '') + (a.numero ? ', ' + esc(a.numero) : '') + (a.complemento ? ' — ' + esc(a.complemento) : '');
        return '<li class="ec-end-item"><i class="ic">➤</i><div><b>' + esc(a.apelido) + '</b>' +
          (principal ? ' <span class="ec-principal-tag">Principal</span>' : '') +
          '<br>' + esc(enderecoDest(a)) + '<br>' + logradouro +
          '<br>' + esc(a.bairro || '') + (a.bairro ? ' · ' : '') + esc(a.cidade || '') + (a.cidade || enderecoUF(a) ? ' / ' + esc(enderecoUF(a)) : '') +
          '<br>CEP ' + esc(a.cep || '') + ' · Brasil' +
          '<div class="ec-end-actions"><button class="link" type="button" data-edit="' + i + '">Editar</button> <button class="link" type="button" data-del="' + i + '">Excluir</button>' +
          (principal ? '' : ' <button class="link" type="button" data-principal="' + i + '">Marcar como principal</button>') +
          '</div></div></li>';
      }).join('') || '<li class="meta">Nenhum endereço salvo.</li>';
      var os = Orders.mine();
      $('#acc-orders').innerHTML = os.map(function (o) {
        var s = statusLabel(o), th = o.itens[0] ? o.itens[0].img : '';
        var itensTxt = o.itens.map(function (i) { return i.q + 'x ' + esc(i.nome); }).join(', ');
        var resumoItens = itensTxt.length > 60 ? itensTxt.slice(0, 57) + '…' : itensTxt;
        return '<li class="order-card ec-order"><button class="oc-head" aria-expanded="false"><span><b>PEDIDO: #' + o.id + '</b><small>' + fmtDate(o.data) + ' · ' + esc(s) + '</small><small>' + resumoItens + '</small></span><span class="oc-total">' + brl(o.total) + '</span><i class="chev">‹</i></button>' +
          '<div class="oc-body" hidden><div class="oc-rows"><p>Status: <b>' + esc(s) + '</b></p>' +
          '<p>Itens: ' + o.itens.map(function (i) { return esc(i.q + 'x ' + i.nome + ' — ' + brl(i.q * i.preco)); }).join('<br>') + '</p>' +
          (o.frete && o.frete.servico ? '<p>Frete: <b>' + esc(textoFrete(o.frete)) + '</b></p>' : '') +
          '<p>Total: <b>' + brl(o.total) + '</b></p><a href="pedido.html?id=' + o.id + '">VER DETALHE</a></div>' +
          (th ? '<img src="' + th + '" alt="" width="110" height="110">' : '') + '</div>' +
          '<a class="oc-track" href="pedido.html?id=' + o.id + '">ACOMPANHAR O PEDIDO</a></li>';
      }).join('') || '<li class="meta">Você ainda não fez compras. <a href="loja.html">Ver a loja</a></li>';
    }
    draw();
    var abaInicial = (location.hash || '').replace('#', '');
    showTab(['enderecos', 'pedidos', 'perfil'].indexOf(abaInicial) >= 0 ? abaInicial : 'perfil');
    $('#acc-orders').addEventListener('click', function (e) {
      var h = e.target.closest('.oc-head'); if (!h) return;
      var body = h.nextElementSibling, open = body.hidden; body.hidden = !open; h.setAttribute('aria-expanded', open); h.closest('.order-card').classList.toggle('open', open);
    });
    $('#acc-end').addEventListener('click', function (e) {
      var ed = e.target.closest('[data-edit]'), dl = e.target.closest('[data-del]'), pr = e.target.closest('[data-principal]');
      if (ed) openAddressDialog(+ed.dataset.edit, draw);
      if (pr) {
        var idxPr = +pr.dataset.principal;
        Auth.update(function (x) { x.enderecos.forEach(function (end, j) { end.principal = j === idxPr; }); });
        draw(); toast('Endereço principal atualizado.');
      }
      if (dl && confirm('Excluir este endereço?')) {
        var idxDl = +dl.dataset.del;
        Auth.update(function (x) {
          var eraPrincipal = ehPrincipal(x.enderecos, idxDl);
          x.enderecos.splice(idxDl, 1);
          if (eraPrincipal && x.enderecos.length) x.enderecos.forEach(function (end, j) { end.principal = j === 0; });
        });
        draw();
      }
    });
    $('#add-addr').addEventListener('click', function () { openAddressDialog(null, draw); });
    $('#ec-perfil-form').addEventListener('submit', function (e) {
      e.preventDefault(); var f = this, ok = true;
      function chk(n, c, t) { setErr(f, n, c ? '' : t); if (!c) ok = false; }
      chk('nome', f.elements.nome.value.trim().split(/\s+/).length >= 2, 'Informe nome e sobrenome.');
      chk('tel', onlyDigits(f.elements.tel.value).length >= 10, 'Informe o telefone com DDD.');
      chk('cpf', validCPF(f.elements.cpf.value), 'CPF inválido.');
      var msg = $('#ec-perfil-msg');
      if (!ok) { if (msg) msg.textContent = 'Confira os dados destacados.'; return; }
      Auth.update(function (x) { x.nome = f.elements.nome.value.trim(); x.tel = f.elements.tel.value; x.cpf = f.elements.cpf.value; });
      if (msg) msg.textContent = 'Perfil atualizado.';
      draw(); ui(); toast('Perfil atualizado.');
    });
    $('#ec-senha-form').addEventListener('submit', function (e) {
      e.preventDefault(); var f = this, msg = $('#ec-senha-msg');
      function falhar(n, t) { setErr(f, n, t); if (msg) msg.textContent = t; }
      setErr(f, 'senhaAtual', ''); setErr(f, 'senhaNova', '');
      if (f.elements.senhaNova.value.length < 8) { falhar('senhaNova', 'A nova senha precisa de ao menos 8 caracteres.'); return; }
      var atual = Auth.current();
      if (!atual) return;
      sha(atual.salt + f.elements.senhaAtual.value).then(function (h) {
        if (h !== atual.hash) { falhar('senhaAtual', 'Senha atual incorreta.'); return; }
        return sha(atual.salt + f.elements.senhaNova.value).then(function (novoHash) {
          Auth.update(function (x) { x.hash = novoHash; });
          f.elements.senhaAtual.value = ''; f.elements.senhaNova.value = '';
          if (msg) msg.textContent = 'Senha alterada.';
          toast('Senha alterada.');
        });
      }).catch(function () { falhar('senhaAtual', 'Não foi possível trocar a senha agora.'); });
    });
    $('#logout').addEventListener('click', function () { Auth.logout(); go('index.html'); });
  };

  pages.checkout = function () {
    var u = requireLogin(); if (!u) return;
    if (!Cart.count()) return go('carrinho.html');
    var sel = indicePrincipal(u.enderecos);
    var freteOps = [], freteSel = null, freteToken = 0;
    function enderecoAtual() { var atual = Auth.current(); return atual ? atual.enderecos[sel] : null; }
    function totalCheckout() {
      return Math.round((Cart.subtotal() - Cart.discount() + (freteSel ? freteSel.valor : 0)) * 100) / 100;
    }
    function drawSum() {
      var d = Cart.discount();
      var freteTxt = freteSel ? esc(textoFrete(freteSel)) : (freteOps.length ? 'A calcular' : 'Informe o CEP');
      $('#co-sum').innerHTML = '<div><span>Subtotal</span><b>' + brl(Cart.subtotal()) + '</b></div>' +
        (d ? '<div><span>Desconto</span><b>-' + brl(d) + '</b></div>' : '') +
        '<div><span>Frete</span><b>' + freteTxt + '</b></div>' +
        '<div class="grand"><span>Total</span><b>' + brl(totalCheckout()) + '</b></div>';
    }
    function drawFrete() {
      var opsEl = $('#co-frete-opcoes'), msgEl = $('#co-frete-msg');
      if (opsEl) opsEl.innerHTML = freteOps.map(function (o) {
        var marcada = freteSel && freteSel.servico === o.servico ? ' checked' : '';
        return '<li><label class="radio"><input type="radio" name="frete" value="' + esc(o.servico) + '"' + marcada + '><span><b>' + esc(o.servico) + '</b> — ' + brl(o.valor || 0) + ' · ' + textoPrazo(o.prazoDias) + '</span></label></li>';
      }).join('');
      drawSum();
    }
    function calcularFrete() {
      var a = enderecoAtual(), token = ++freteToken;
      freteOps = []; freteSel = null;
      var msgEl = $('#co-frete-msg');
      if (!a) { if (msgEl) msgEl.textContent = 'Cadastre um endereço de entrega para calcular o frete.'; drawFrete(); return; }
      var cep = onlyDigits(a.cep || '');
      if (cep.length !== 8) { if (msgEl) msgEl.textContent = 'O CEP do endereço selecionado é inválido. Edite o endereço na sua conta.'; drawFrete(); return; }
      if (!window.Frete) { if (msgEl) msgEl.textContent = 'Não foi possível calcular o frete agora.'; drawFrete(); return; }
      if (msgEl) msgEl.textContent = 'Calculando o frete…';
      drawFrete();
      window.Frete.calcular(cep, Cart.items()).then(function (ops) {
        if (token !== freteToken) return;
        freteOps = ops || [];
        var salvo = normalizaFrete(load('joano_frete', null));
        if (salvo && onlyDigits(salvo.cep) === cep) {
          var ja = freteOps.filter(function (o) { return o.servico === salvo.servico; })[0];
          if (ja) freteSel = { servico: ja.servico, valor: ja.valor, prazoDias: ja.prazoDias, cep: a.cep || maskCEP(cep) };
        }
        if (msgEl) msgEl.textContent = freteOps.length ? 'Escolha PAC ou SEDEX para continuar.' : 'Não foi possível calcular o frete para este CEP.';
        drawFrete();
      }).catch(function (m) {
        if (token !== freteToken) return;
        freteOps = []; freteSel = null;
        if (msgEl) msgEl.textContent = typeof m === 'string' ? m : 'Não foi possível calcular o frete para este CEP.';
        drawFrete();
      });
    }
    function draw() {
      u = Auth.current();
      if (sel < 0 || sel >= u.enderecos.length) sel = u.enderecos.length ? indicePrincipal(u.enderecos) : 0;
      $('#co-addr').innerHTML = u.enderecos.map(function (a, i) {
        var principal = ehPrincipal(u.enderecos, i);
        return '<li><label class="radio"><input type="radio" name="addr" value="' + i + '"' + (i === sel ? ' checked' : '') + '><span><b>' + esc(a.apelido) + '</b> ' + (principal ? '<span class="ec-principal-tag">Principal</span> ' : '') + esc(enderecoDest(a)) + '<br>' + esc(addrLine(a)) + '</span></label></li>';
      }).join('') || '<li class="meta">Cadastre um endereço de entrega para continuar.</li>';
      $('#co-items').innerHTML = Cart.items().map(function (i) { var p = prod(i.id); return '<li><img src="' + p.img + '" alt="" width="56" height="56"><span>' + esc(p.nome) + ' × ' + i.q + '</span><b>' + brl(p.preco * i.q) + '</b></li>'; }).join('');
      drawSum();
    }
    draw();
    calcularFrete();
    $('#co-addr').addEventListener('change', function (e) { sel = +e.target.value; calcularFrete(); });
    $('#co-frete-opcoes').addEventListener('change', function (e) {
      if (e.target.name !== 'frete') return;
      var a = enderecoAtual();
      var escolhida = freteOps.filter(function (o) { return o.servico === e.target.value; })[0];
      if (!escolhida) return;
      freteSel = { servico: escolhida.servico, valor: escolhida.valor, prazoDias: escolhida.prazoDias, cep: a ? a.cep || '' : '' };
      var salvo = { servico: freteSel.servico, valor: freteSel.valor, prazoDias: freteSel.prazoDias, cep: freteSel.cep, opcoes: freteOps };
      save('joano_frete', salvo);
      var msgEl = $('#co-frete-msg');
      if (msgEl) msgEl.textContent = 'Frete ' + freteSel.servico + ' selecionado.';
      drawFrete();
    });
    $('#co-new').addEventListener('click', function () { openAddressDialog(null, function () { sel = Auth.current().enderecos.length - 1; draw(); calcularFrete(); }); });
    $('#co-go').addEventListener('click', function () {
      var a = Auth.current().enderecos[sel]; if (!a) { toast('Escolha ou cadastre um endereço.'); return; }
      if (!freteSel) { toast('Escolha o frete (PAC ou SEDEX) para finalizar.'); var m = $('#co-frete-msg'); if (m) m.textContent = 'Escolha PAC ou SEDEX para finalizar o pedido.'; return; }
      var fretePedido = { servico: freteSel.servico, valor: freteSel.valor, prazoDias: freteSel.prazoDias, cep: freteSel.cep || a.cep || '' };
      var o = Orders.create(Auth.current(), a, fretePedido); Cart.clear(); go('pedido.html?id=' + o.id + '&novo=1');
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
    var banner = p.novo ? '<div class="ped-banner" id="ped-banner"><button class="x" aria-label="Fechar">×</button><p><b>Obrigada pela compra!</b> Para confirmar o pedido e combinar o pagamento, envie-o pelo WhatsApp. A compra fica reservada por 24 horas enquanto se fecha na conversa.</p>' +
      (wa ? '<a class="btn btn-red" target="_blank" rel="noopener" href="' + wa + '">Enviar pedido pelo WhatsApp</a>' : '<p class="meta">O WhatsApp da loja ainda não foi configurado. Copie o pedido e envie para o contato da loja.</p>') + '</div>' : '';
    root.innerHTML = banner +
      '<div class="ped-grid"><div>' +
      '<div class="ped-box"><i class="ck on"></i><span>' + headline + '</span></div>' +
      '<div class="ped-box"><i class="ic">🚚</i><span>Destino: ' + esc(addrLine(o.endereco)) + '</span></div>' +
      '<ol class="timeline">' + steps.map(function (s) {
        var done = !!e[s[0]];
        return '<li class="' + (done ? 'done' : '') + '"><i class="ck ' + (done ? 'on' : '') + '"></i><div><b>' + s[1] + '</b>' + (done ? '<small>' + fmtDT(e[s[0]]) + '</small>' : '<small>Aguardando</small>') +
          (s[0] === 'enviado' && o.rastreio ? '<small>Código de rastreio:<br><a class="ec-rastreio-link" target="_blank" rel="noopener" href="https://rastreamento.correios.com.br/app/index.php">' + esc(o.rastreio) + '</a></small>' : (o.rastreio && s[0] === 'embalado' ? '<small>Código de rastreio:<br><a class="ec-rastreio-link" target="_blank" rel="noopener" href="https://rastreamento.correios.com.br/app/index.php">' + esc(o.rastreio) + '</a></small>' : '')) + '</div></li>';
      }).join('') + '</ol>' +
      '<p class="fine help">Precisa de ajuda? ' + (CFG.whatsapp ? '<a target="_blank" rel="noopener" href="https://wa.me/' + onlyDigits(CFG.whatsapp) + '"><b>Fale conosco</b></a>' : '<a href="representante.html"><b>Fale conosco</b></a>') + '</p></div>' +
      '<aside class="ped-side"><ul class="ped-items">' + o.itens.map(function (i) { return '<li><img src="' + i.img + '" alt="" width="56" height="56"><span>' + esc(i.nome) + ' × ' + i.q + '</span><b>' + brl(i.q * i.preco) + '</b></li>'; }).join('') + '</ul>' +
      '<div class="co-sum"><div><span>Subtotal</span><b>' + brl(o.subtotal) + '</b></div>' + (o.desconto ? '<div><span>Desconto</span><b>-' + brl(o.desconto) + '</b></div>' : '') +
      (o.frete && o.frete.servico ? '<div><span>Frete (' + esc(o.frete.servico) + ')</span><b>' + brl(o.frete.valor || 0) + '</b></div>' + (o.frete.prazoDias != null ? '<div><span>Prazo do frete</span><b>' + esc(textoPrazo(o.frete.prazoDias)) + '</b></div>' : '') : '<div><span>Frete</span><b>' + esc(CFG.frete || 'A combinar') + '</b></div>') +
      '<div class="grand"><span>Total</span><b>' + brl(o.total) + '</b></div></div>' +
      '<div class="ped-info"><h3>Como acompanhar a entrega</h3>' + (o.rastreio ? '<p>Código de rastreio: <a class="ec-rastreio-link" target="_blank" rel="noopener" href="https://rastreamento.correios.com.br/app/index.php">' + esc(o.rastreio) + '</a></p>' : '<p>Quando o pedido for enviado, o código de rastreio aparece nesta página.</p>') +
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
  window.JoanoShop = { Cart: Cart, Auth: Auth, Orders: Orders, Frete: window.Frete || null };
})();
