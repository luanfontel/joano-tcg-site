/* Camada de autenticação do Joano TCG.
   - MODO SUPABASE (quando window.SUPABASE_URL e window.SUPABASE_ANON_KEY estão preenchidos em config.js):
     login/cadastro/sessão via Supabase Auth REST (/auth/v1, fetch, sem biblioteca),
     refresh de sessão, logout, reenvio de confirmação, login Google por
     /auth/v1/authorize?provider=google, perfil (profiles) e upload de avatar no
     bucket Storage 'avatars' (<uid>/avatar.webp, 256x256, <=2 MB, jpeg/png/webp).
     NUNCA use a chave service_role no frontend: apenas a anon.
   - MODO LOCAL (fallback quando as chaves estão vazias): conta salva somente neste
     navegador/dispositivo. A senha NUNCA fica em texto: apenas hash PBKDF2-SHA256
     (WebCrypto) com salt aleatório por conta e 150.000 iterações. Após 5 erros
     seguidos, novas tentativas ficam bloqueadas por 30 s.
     Neste modo o "e-mail verificado" é SIMULADO por um código de 6 dígitos
     mostrado na tela e marcado como SIMULAÇÃO (não há envio real de e-mail).

   Regras para POSTAR/AVALIAR deck: (a) logado, (b) e-mail verificado,
   (c) perfil completo (nome de exibição + foto) e (d) campos do deck.
   Use JoanoAuth.accountStatus(user) para o checklist; o servidor reforça via RLS. */
(function () {
  'use strict';

  var USERS_KEY = 'joano_users';
  var SESSION_KEY = 'joano_session';
  var ATTEMPTS_KEY = 'joano_auth_attempts';
  var SB_SESSION_KEY = 'joano_sb_session';
  var SB_PROFILE_KEY = 'joano_sb_profile';
  var SB_PENDING_KEY = 'joano_sb_pending';
  var SB_AUTH_ERROR_KEY = 'joano_sb_auth_error';
  var PBKDF2_ITER = 150000;
  var PBKDF2_HASH = 'SHA-256';
  var LOCK_AFTER = 5;
  var LOCK_MS = 30000;
  var MIN_PASSWORD = 8;
  var AVATAR_MAX = 2 * 1024 * 1024; /* 2 MB (mesmo limite do bucket avatars) */
  var AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  var AVATAR_SIZE = 256;

  var SUPABASE_URL = String(window.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  var SUPABASE_KEY = String(window.SUPABASE_ANON_KEY || '').trim();
  var SB_ENABLED = !!(SUPABASE_URL && SUPABASE_KEY && !/SEU_|sua_|xxxx|placeholder/i.test(SUPABASE_URL + SUPABASE_KEY));

  function normalizeEmail(email) {
    return String(email == null ? '' : email).trim().toLowerCase();
  }
  function validEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(email));
  }
  function load(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function save(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* modo privado/cota */ }
  }
  function removeKey(key) { try { localStorage.removeItem(key); } catch (e) { /* ignore */ } }
  function hex(buf) {
    var b = new Uint8Array(buf), out = new Array(b.length);
    for (var i = 0; i < b.length; i++) out[i] = ('0' + b[i].toString(16)).slice(-2);
    return out.join('');
  }
  function randomSaltHex() {
    if (!window.crypto || !window.crypto.getRandomValues) throw new Error('WebCrypto indisponível neste navegador.');
    var a = new Uint8Array(16);
    window.crypto.getRandomValues(a);
    return hex(a.buffer);
  }
  function fromHex(h) {
    var s = String(h || ''), out = new Uint8Array(s.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16);
    return out;
  }
  function subtle() {
    if (!window.crypto || !window.crypto.subtle) return null;
    return window.crypto.subtle;
  }
  function pbkdf2(password, saltHex, iterations) {
    var c = subtle();
    if (!c) return Promise.reject(new Error('WebCrypto indisponível. Use HTTPS ou localhost para entrar com senha.'));
    var enc = new TextEncoder();
    return c.importKey('raw', enc.encode(String(password)), { name: 'PBKDF2' }, false, ['deriveBits']).then(function (key) {
      return c.deriveBits({ name: 'PBKDF2', salt: fromHex(saltHex), iterations: iterations || PBKDF2_ITER, hash: PBKDF2_HASH }, key, 256);
    }).then(hex);
  }
  /* Compatibilidade com contas antigas (hash SHA-256 simples); migra para PBKDF2 no primeiro login. */
  function legacySha(txt) {
    var c = subtle();
    if (!c) return Promise.reject(new Error('WebCrypto indisponível neste navegador.'));
    return c.digest('SHA-256', new TextEncoder().encode(txt)).then(hex);
  }
  function hasPassword(u) {
    if (SB_ENABLED) return !!(u && (u.supabase || u.email));
    return !!(u && ((u.password && u.password.hash && u.password.salt) || (u.hash && u.salt)));
  }
  function passwordStrength(pw) {
    pw = String(pw || '');
    if (!pw) return { score: 0, label: 'Digite uma senha', ok: false };
    var score = 0;
    if (pw.length >= MIN_PASSWORD) score++;
    if (pw.length >= 12) score++;
    if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
    if (/\d/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    score = Math.min(4, score);
    var labels = ['Muito fraca', 'Fraca', 'Razoável', 'Boa', 'Forte'];
    return { score: score, label: pw.length < MIN_PASSWORD ? 'Curta — use ao menos 8 caracteres' : labels[score], ok: pw.length >= MIN_PASSWORD };
  }
  function notifyAuthChange() {
    try { window.dispatchEvent(new CustomEvent('joano-auth-change')); } catch (e) { /* navegador antigo */ }
  }
  function randomCode() {
    var n = 0;
    if (window.crypto && window.crypto.getRandomValues) {
      var a = new Uint32Array(1); window.crypto.getRandomValues(a); n = a[0];
    } else n = Math.floor(Math.random() * 0xffffffff);
    return ('000000' + (n % 1000000)).slice(-6);
  }

  /* ============================================================
     MODO LOCAL (fallback)
     ============================================================ */
  function users() {
    var list = load(USERS_KEY, []);
    return Array.isArray(list) ? list : [];
  }
  function saveUsers(list) { save(USERS_KEY, list); }
  function findUser(email, list) {
    var em = normalizeEmail(email);
    list = list || users();
    for (var i = 0; i < list.length; i++) if (normalizeEmail(list[i].email) === em) return list[i];
    return null;
  }
  function localCurrentUser() {
    if (SB_ENABLED) return null;
    var em = normalizeEmail(load(SESSION_KEY, ''));
    if (!em) return null;
    return findUser(em);
  }
  function setSession(email) { save(SESSION_KEY, normalizeEmail(email)); }
  function update(fn) {
    if (SB_ENABLED) {
      var su = currentUser(); if (!su) return null;
      var ex = load('joano_user_extras_' + su.id, {}) || {};
      var copy = Object.assign({}, su, { tel: ex.tel || '', cpf: ex.cpf || '', enderecos: Array.isArray(ex.enderecos) ? ex.enderecos : [] });
      fn(copy);
      save('joano_user_extras_' + su.id, { tel: copy.tel || '', cpf: copy.cpf || '', enderecos: copy.enderecos || [] });
      var novoNome = String(copy.nome || '').replace(/\s+/g, ' ').trim();
      if (novoNome && novoNome !== String(su.nome || '').trim() && novoNome.length <= 60) {
        sbSaveProfileRow({ display_name: novoNome, avatar_url: su.avatar_url || su.foto || '' }).catch(function () { /* mantém só no cache local */ });
      }
      return copy;
    }
    var em = normalizeEmail(load(SESSION_KEY, ''));
    if (!em) return null;
    var list = users(), u = findUser(em, list);
    if (!u) return null;
    fn(u);
    saveUsers(list);
    return u;
  }

  /* ---------- bloqueio de tentativas (5 erros → atraso de 30 s) ---------- */
  function allAttempts() {
    var a = load(ATTEMPTS_KEY, {});
    return a && typeof a === 'object' ? a : {};
  }
  function waitSeconds(email) {
    var a = allAttempts()[email];
    if (!a || !a.until) return 0;
    var ms = (+a.until) - Date.now();
    return ms > 0 ? Math.ceil(ms / 1000) : 0;
  }
  function registerFailure(email) {
    var all = allAttempts();
    var a = all[email] || { count: 0, until: 0 };
    if (a.until && a.until <= Date.now()) a.until = 0;
    a.count = (+a.count || 0) + 1;
    if (a.count >= LOCK_AFTER) a.until = Date.now() + LOCK_MS;
    all[email] = a;
    save(ATTEMPTS_KEY, all);
    return a;
  }
  function clearFailures(email) {
    var all = allAttempts();
    if (all[email]) { delete all[email]; save(ATTEMPTS_KEY, all); }
  }

  function makePasswordRecord(saltHex, hashHex, iter) {
    return { algo: 'PBKDF2-SHA256', kdfHash: PBKDF2_HASH, iter: iter || PBKDF2_ITER, salt: saltHex, hash: hashHex };
  }
  function hashNewPassword(password) {
    if (String(password == null ? '' : password).length < MIN_PASSWORD) return Promise.reject('Use ao menos ' + MIN_PASSWORD + ' caracteres na senha.');
    var salt = randomSaltHex();
    return pbkdf2(password, salt, PBKDF2_ITER).then(function (h) { return makePasswordRecord(salt, h, PBKDF2_ITER); });
  }
  function verifyUserPassword(user, password) {
    if (!user) return Promise.resolve(false);
    if (user.password && user.password.hash && user.password.salt) {
      var p = user.password;
      return pbkdf2(password, p.salt, +p.iter || PBKDF2_ITER).then(function (h) { return h === p.hash; });
    }
    if (user.hash && user.salt) {
      return legacySha(user.salt + password).then(function (h) { return h === user.hash; });
    }
    return Promise.resolve(false);
  }

  function localRegister(d) {
    d = d || {};
    var em = normalizeEmail(d.email);
    var senha = String(d.senha == null ? '' : d.senha);
    if (!validEmail(em)) return Promise.reject('Digite um e-mail válido.');
    if (senha.length < MIN_PASSWORD) return Promise.reject('Use ao menos ' + MIN_PASSWORD + ' caracteres na senha.');
    var list = users(), exist = findUser(em, list);
    if (exist && hasPassword(exist)) return Promise.reject('Já existe uma conta com este e-mail. Entre com sua senha ou use “Esqueci minha senha”.');
    if (exist && exist.google) return Promise.reject('Este e-mail já tem conta Google. Entre com Google para definir sua senha.');
    return hashNewPassword(senha).then(function (rec) {
      var u = exist || { email: em, nome: '', tel: '', cpf: '', enderecos: [], google: false };
      u.email = em;
      u.nome = String(d.nome || u.nome || '').trim();
      if (d.tel != null) u.tel = String(d.tel || '');
      if (d.cpf != null) u.cpf = String(d.cpf || '');
      if (!Array.isArray(u.enderecos)) u.enderecos = [];
      u.google = false;
      u.visitante = false;
      u.password = rec;
      delete u.salt; delete u.hash; /* remove formato antigo, se existia */
      /* SIMULAÇÃO local de e-mail verificado: começa não verificado e mostra um código na tela. */
      u.emailVerificado = false;
      u.codigoVerificacao = randomCode();
      if (!exist) list.push(u);
      saveUsers(list); setSession(em); clearFailures(em);
      return u;
    });
  }

  function localLogin(email, senha) {
    var em = normalizeEmail(email);
    var wait = waitSeconds(em);
    if (wait > 0) return Promise.reject('Muitas tentativas de login. Aguarde ' + wait + ' s e tente novamente.');
    var list = users(), u = findUser(em, list);
    if (!u || !hasPassword(u)) {
      registerFailure(em);
      return Promise.reject('E-mail ou senha incorretos.');
    }
    return verifyUserPassword(u, String(senha == null ? '' : senha)).then(function (ok) {
      if (!ok) {
        registerFailure(em);
        throw 'E-mail ou senha incorretos.';
      }
      /* migra hash legado para PBKDF2, se necessário */
      if (!u.password && u.hash && u.salt) {
        return hashNewPassword(senha).then(function (rec) {
          u.password = rec; delete u.salt; delete u.hash;
          saveUsers(list);
          clearFailures(em); setSession(em); return u;
        });
      }
      clearFailures(em); setSession(em); return u;
    });
  }

  function localLoginWithGoogle(profile) {
    profile = profile || {};
    var em = normalizeEmail(profile.email);
    if (!validEmail(em)) return Promise.reject('O Google não retornou um e-mail válido.');
    var list = users(), u = findUser(em, list);
    if (!u) {
      u = { email: em, nome: String(profile.nome || profile.name || em.split('@')[0]).trim(), tel: '', cpf: '', enderecos: [], google: true };
      list.push(u);
    }
    u.email = em;
    u.google = true;
    u.visitante = false;
    if (profile.nome || profile.name) u.nome = String(profile.nome || profile.name).trim();
    if (profile.foto || profile.picture) { u.foto = String(profile.foto || profile.picture); u.avatar_url = u.foto; }
    if (profile.sub) u.googleSub = String(profile.sub);
    u.emailVerificado = true; /* Google já confirma o e-mail */
    delete u.codigoVerificacao;
    if (!Array.isArray(u.enderecos)) u.enderecos = [];
    saveUsers(list); setSession(em); clearFailures(em);
    return Promise.resolve(u);
  }

  function localSetPassword(novaSenha, senhaAtual) {
    var u = localCurrentUser();
    if (!u) return Promise.reject('Entre na sua conta para definir uma senha.');
    var nova = String(novaSenha == null ? '' : novaSenha);
    if (nova.length < MIN_PASSWORD) return Promise.reject('Use ao menos ' + MIN_PASSWORD + ' caracteres na senha.');
    function apply() {
      return hashNewPassword(nova).then(function (rec) {
        var list = users(), alvo = findUser(u.email, list);
        if (!alvo) throw 'Conta não encontrada.';
        alvo.password = rec;
        delete alvo.salt; delete alvo.hash;
        alvo.visitante = false;
        saveUsers(list);
        return alvo;
      });
    }
    if (hasPassword(u)) {
      if (!senhaAtual) return Promise.reject('Informe a senha atual para trocar a senha.');
      return verifyUserPassword(u, String(senhaAtual)).then(function (ok) {
        if (!ok) throw 'Senha atual incorreta.';
        return apply();
      });
    }
    return apply();
  }

  /* ============================================================
     MODO SUPABASE (REST /auth/v1 + /rest/v1/profiles + /storage/v1)
     ============================================================ */
  var refreshPromise = null;
  var refreshTimer = null;

  function sbFetch(path, opts) {
    opts = opts || {};
    var headers = { 'apikey': SUPABASE_KEY, 'Accept': 'application/json' };
    if (opts.token) headers['Authorization'] = 'Bearer ' + opts.token;
    else if (opts.anon !== false) headers['Authorization'] = 'Bearer ' + SUPABASE_KEY;
    if (opts.rawBody == null && opts.body != null) headers['Content-Type'] = 'application/json';
    if (opts.headers) Object.keys(opts.headers).forEach(function (k) { headers[k] = opts.headers[k]; });
    var init = { method: opts.method || 'GET', headers: headers };
    if (opts.rawBody != null) init.body = opts.rawBody;
    else if (opts.body != null) init.body = JSON.stringify(opts.body);
    return fetch(SUPABASE_URL + path, init);
  }
  function sbFriendlyError(j, status, raw) {
    var code = String((j && (j.error_code || j.code || j.error)) || '').toLowerCase();
    var msg = String((j && (j.msg || j.message || j.error_description || j.error)) || raw || ('HTTP ' + status)).trim();
    if (code === 'invalid_credentials' || code === 'invalid_grant' || /invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
    if (code === 'email_not_confirmed' || /email not confirmed/i.test(msg)) return 'Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada e o spam.';
    if (code === 'user_already_exists' || code === 'email_exists' || /already registered|already been registered/i.test(msg)) return 'Já existe uma conta com este e-mail. Entre com sua senha ou use “Esqueci minha senha”.';
    if (code === 'weak_password' || /password should be at least|weak password/i.test(msg)) return 'Use ao menos ' + MIN_PASSWORD + ' caracteres na senha.';
    if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || status === 429) return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
    if (code === 'signup_disabled') return 'O cadastro por e-mail está desativado no momento.';
    if (code === 'email_address_invalid' || code === 'validation_failed') return 'Confira os dados informados: ' + msg;
    return msg || ('Não foi possível concluir a operação (HTTP ' + status + ').');
  }
  function sbJson(path, opts) {
    return sbFetch(path, opts).then(function (r) {
      return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
        if (!r.ok) {
          var err = new Error(sbFriendlyError(j, r.status, t));
          err.status = r.status; err.code = j && (j.error_code || j.code || j.error);
          throw err;
        }
        return j;
      });
    });
  }

  function b64urlDecode(str) {
    var b = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    var bin = atob(b), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return (typeof TextDecoder !== 'undefined') ? new TextDecoder('utf-8').decode(bytes) : decodeURIComponent(escape(bin));
  }
  function jwtPayload(token) {
    try { var p = String(token || '').split('.')[1]; return p ? JSON.parse(b64urlDecode(p)) : null; } catch (e) { return null; }
  }
  function userFromJwt(token) {
    var p = jwtPayload(token) || {};
    return {
      id: p.sub || '', email: p.email || '',
      user_metadata: p.user_metadata || {}, app_metadata: p.app_metadata || {},
      email_confirmed_at: p.email_confirmed_at || null, _fromJwt: true
    };
  }
  function readSbSession() {
    var s = load(SB_SESSION_KEY, null);
    return (s && s.access_token) ? s : null;
  }
  function writeSbSession(s) { save(SB_SESSION_KEY, s); }
  function clearSbSession() { removeKey(SB_SESSION_KEY); }
  function sessionFromTokenResponse(j) {
    if (!j || !j.access_token) return null;
    var expIn = +j.expires_in || 3600;
    var expMs = j.expires_at ? (+j.expires_at * 1000) : (Date.now() + expIn * 1000);
    return {
      access_token: j.access_token, refresh_token: j.refresh_token || '', token_type: j.token_type || 'bearer',
      expires_in: expIn, expires_at: expMs, user: j.user || userFromJwt(j.access_token)
    };
  }
  function readProfileCache() {
    var c = load(SB_PROFILE_KEY, null);
    return (c && typeof c === 'object' && !Array.isArray(c)) ? c : {};
  }
  /* avatar_url: só URLs do Storage do projeto, Google (login) ou imagens locais geradas no upload */
  function safeAvatar(u) {
    u = String(u || '').trim();
    if (!u) return '';
    var okStorage = SUPABASE_URL && u.indexOf(SUPABASE_URL + '/storage/') === 0;
    var okGoogle = /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\//i.test(u);
    var okLocal = /^blob:/.test(u) || /^data:image\/(png|jpe?g|webp);base64,/i.test(u);
    return (okStorage || okGoogle || okLocal) ? u : '';
  }
  /* Turnstile (CAPTCHA): token invisível para cadastro/login; sem chave configurada, segue sem token */
  var tsLoad = null;
  function getCaptchaToken() {
    var key = window.TURNSTILE_SITEKEY;
    if (!key) return Promise.resolve('');
    if (!tsLoad) tsLoad = new Promise(function (res) {
      if (window.turnstile) return res();
      var sc = document.createElement('script');
      sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      sc.async = true; sc.onload = function () { res(); }; sc.onerror = function () { res(); };
      document.head.appendChild(sc);
    });
    return tsLoad.then(function () {
      if (!window.turnstile) return '';
      return new Promise(function (res) {
        var box = document.createElement('div');
        box.style.cssText = 'position:fixed;bottom:12px;left:12px;z-index:2147483000';
        document.body.appendChild(box);
        var done = false;
        function fin(t) { if (done) return; done = true; try { window.turnstile.remove(id); } catch (e) {} box.remove(); res(t || ''); }
        var id = window.turnstile.render(box, { sitekey: key, appearance: 'interaction-only',
          callback: fin, 'error-callback': function () { fin(''); }, 'timeout-callback': function () { fin(''); } });
        setTimeout(function () { fin(''); }, 15000);
      });
    });
  }
  function cacheProfile(uid, display_name, avatar_url) {
    var c = readProfileCache();
    c[uid] = { display_name: String(display_name || ''), avatar_url: safeAvatar(avatar_url) };
    save(SB_PROFILE_KEY, c);
  }
  function mapSupaUser(raw) {
    if (!raw) return null;
    var uid = raw.id || '';
    var meta = raw.user_metadata || {};
    var cached = readProfileCache()[uid];
    var dn = cached ? cached.display_name : String(meta.display_name || meta.full_name || meta.name || '');
    var av = safeAvatar(cached ? cached.avatar_url : String(meta.avatar_url || meta.picture || ''));
    var extras = load('joano_user_extras_' + uid, {}) || {};
    var google = !!(raw.app_metadata && (raw.app_metadata.provider === 'google' || (raw.app_metadata.providers || []).indexOf('google') >= 0));
    return {
      id: uid, email: normalizeEmail(raw.email), nome: dn, display_name: dn,
      foto: av, avatar_url: av,
      emailVerificado: !!raw.email_confirmed_at,
      google: google, supabase: true, visitante: false,
      tel: extras.tel || '', cpf: extras.cpf || '', enderecos: Array.isArray(extras.enderecos) ? extras.enderecos : []
    };
  }
  function scheduleRefresh() {
    if (refreshTimer) { clearTimeout(refreshTimer); refreshTimer = null; }
    if (!SB_ENABLED) return;
    var s = readSbSession();
    if (!s || !s.refresh_token) return;
    var ms = Math.max(5000, (+s.expires_at || 0) - Date.now() - 60000);
    if (ms > 2147000000) ms = 2147000000;
    refreshTimer = setTimeout(function () {
      if (!readSbSession()) return;
      sbRefresh().then(function () { notifyAuthChange(); }).catch(function () { /* sessão expirada */ });
    }, ms);
  }
  function sbRefresh() {
    var s = readSbSession();
    if (!s || !s.refresh_token) return Promise.reject(new Error('Sessão expirada. Entre novamente.'));
    if (refreshPromise) return refreshPromise;
    refreshPromise = sbJson('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } }).then(function (j) {
      var ns = sessionFromTokenResponse(j);
      if (!ns) throw new Error('Não foi possível renovar a sessão.');
      writeSbSession(ns); refreshPromise = null; scheduleRefresh();
      if (ns.user && ns.user.id) { fetchProfile(ns.user.id, ns.access_token).catch(function () { /* mantém cache */ }); }
      return ns;
    }).catch(function (err) {
      refreshPromise = null; clearSbSession(); notifyAuthChange();
      throw err;
    });
    return refreshPromise;
  }
  function getAccessToken() {
    if (!SB_ENABLED) return Promise.resolve('');
    var s = readSbSession();
    if (!s) return Promise.resolve('');
    if (!s.expires_at || Date.now() < (+s.expires_at - 60000)) return Promise.resolve(s.access_token);
    if (!s.refresh_token) return Promise.resolve('');
    return sbRefresh().then(function (ns) { return ns.access_token; }).catch(function () { return ''; });
  }
  function fetchProfile(uid, token) {
    if (!uid) return Promise.resolve(null);
    return sbJson('/rest/v1/profiles?id=eq.' + encodeURIComponent(uid) + '&select=id,display_name,avatar_url', { token: token || undefined }).then(function (rows) {
      var row = Array.isArray(rows) ? rows[0] : null;
      if (row) cacheProfile(uid, row.display_name, row.avatar_url);
      return row;
    }).catch(function () { return null; });
  }
  function fetchUserAndProfile(token) {
    return sbJson('/auth/v1/user', { token: token }).then(function (raw) {
      var s = readSbSession();
      if (s && s.access_token === token) { s.user = raw; writeSbSession(s); }
      return fetchProfile(raw.id, token).then(function () {
        scheduleRefresh(); notifyAuthChange();
        return mapSupaUser(raw);
      });
    }).catch(function () { return null; });
  }
  function setPending(email) {
    save(SB_PENDING_KEY, { email: normalizeEmail(email), at: Date.now() });
  }
  function clearPending() { removeKey(SB_PENDING_KEY); }
  function pendingConfirmation() {
    if (!SB_ENABLED) return null;
    var p = load(SB_PENDING_KEY, null);
    if (!p || !p.email) return null;
    if (Date.now() - (+p.at || 0) > 7 * 86400000) { clearPending(); return null; }
    return { email: normalizeEmail(p.email), simulated: false };
  }
  function consumeAuthError() {
    var msg = load(SB_AUTH_ERROR_KEY, '');
    removeKey(SB_AUTH_ERROR_KEY);
    return String(msg || '');
  }
  function saveAuthError(msg) { save(SB_AUTH_ERROR_KEY, String(msg || '')); }

  /* Lê tokens/erros que o Supabase devolve no hash/query depois do OAuth ou
     do link de confirmação, guarda a sessão e limpa a URL. */
  function parseParams(str) {
    var out = {};
    String(str || '').replace(/^[?#]/, '').split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('='), k = i < 0 ? kv : kv.slice(0, i), v = i < 0 ? '' : kv.slice(i + 1);
      try { out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { out[k] = v; }
    });
    return out;
  }
  function consumeSessionFromUrl() {
    if (!SB_ENABLED) return false;
    var hp = parseParams(location.hash || ''), sp = parseParams(location.search || '');
    var tokenKeys = ['access_token', 'refresh_token', 'expires_in', 'expires_at', 'token_type', 'provider_token', 'provider_refresh_token', 'code', 'error', 'error_code', 'error_description', 'type'];
    var hasAnything = tokenKeys.some(function (k) { return hp[k] != null || sp[k] != null; });
    if (!hasAnything) return false;

    var errDesc = hp.error_description || sp.error_description || hp.error || sp.error || '';
    var at = hp.access_token || sp.access_token || '';
    var rt = hp.refresh_token || sp.refresh_token || '';
    var code = hp.code || sp.code || '';
    /* Limpa a URL preservando outros parâmetros */
    var cleanSearch = '';
    if (location.search && location.search.length > 1) {
      var kept = [];
      location.search.slice(1).split('&').forEach(function (kv) {
        if (!kv) return;
        var k = kv.split('=')[0];
        try { k = decodeURIComponent(k); } catch (e) { /* mantém */ }
        if (tokenKeys.indexOf(k) < 0) kept.push(kv);
      });
      cleanSearch = kept.length ? '?' + kept.join('&') : '';
    }
    var cleanHash = '';
    if (location.hash && location.hash.length > 1) {
      var keptH = [];
      location.hash.slice(1).split('&').forEach(function (kv) {
        if (!kv) return;
        var k = kv.split('=')[0];
        try { k = decodeURIComponent(k); } catch (e) { /* mantém */ }
        if (tokenKeys.indexOf(k) < 0) keptH.push(kv);
      });
      cleanHash = keptH.length ? '#' + keptH.join('&') : '';
    }
    try { history.replaceState(null, '', location.pathname + cleanSearch + cleanHash); } catch (e) { /* file:// */ }

    if (errDesc) { saveAuthError('Não foi possível entrar com Google: ' + errDesc); notifyAuthChange(); return true; }
    if (code && !at) {
      saveAuthError('O Supabase retornou um código PKCE. Em Authentication → URL Configuration, use Flow Type = Implicit para o login sem biblioteca.');
      notifyAuthChange(); return true;
    }
    if (at) {
      var expIn = +(hp.expires_in || sp.expires_in || 3600);
      var expAt = +(hp.expires_at || sp.expires_at || 0);
      var sess = {
        access_token: at, refresh_token: rt || '', token_type: hp.token_type || 'bearer',
        expires_in: expIn, expires_at: expAt ? expAt * 1000 : Date.now() + expIn * 1000, user: userFromJwt(at)
      };
      writeSbSession(sess);
      clearPending();
      scheduleRefresh();
      fetchUserAndProfile(at).then(function (u) { if (u) notifyAuthChange(); });
      notifyAuthChange();
      return true;
    }
    return true;
  }

  function sbRegister(d) {
    d = d || {};
    var em = normalizeEmail(d.email), senha = String(d.senha == null ? '' : d.senha), nome = String(d.nome || '').trim();
    if (!validEmail(em)) return Promise.reject('Digite um e-mail válido.');
    if (senha.length < MIN_PASSWORD) return Promise.reject('Use ao menos ' + MIN_PASSWORD + ' caracteres na senha.');
    var redirectTo = '';
    try { if (/^https?:/.test(location.protocol)) redirectTo = location.origin + '/conta.html'; } catch (e) { redirectTo = ''; }
    var url = '/auth/v1/signup' + (redirectTo ? '?redirect_to=' + encodeURIComponent(redirectTo) : '');
    return getCaptchaToken().then(function (cap) {
      var body = { email: em, password: senha, data: { display_name: nome, full_name: nome } };
      if (cap) body.gotrue_meta_security = { captcha_token: cap };
      return sbJson(url, { method: 'POST', body: body });
    }).then(function (j) {
      if (j && j.access_token) {
        var sess = sessionFromTokenResponse(j);
        writeSbSession(sess); scheduleRefresh(); clearPending();
        return fetchProfile(sess.user && sess.user.id, sess.access_token).then(function () {
          notifyAuthChange(); return mapSupaUser(readSbSession().user);
        });
      }
      var u = j && j.user;
      if (u && Array.isArray(u.identities) && u.identities.length === 0) {
        throw new Error('Já existe uma conta com este e-mail. Entre com sua senha ou use “Esqueci minha senha”.');
      }
      setPending(em);
      notifyAuthChange();
      return { email: em, nome: nome, emailVerificado: false, pendente: true, supabase: true };
    });
  }
  function sbLogin(email, senha) {
    var em = normalizeEmail(email);
    if (!validEmail(em)) return Promise.reject('Digite um e-mail válido.');
    var wait = waitSeconds(em);
    if (wait > 0) return Promise.reject('Muitas tentativas de login. Aguarde ' + wait + ' s e tente novamente.');
    return getCaptchaToken().then(function (cap) {
      var body = { email: em, password: String(senha == null ? '' : senha) };
      if (cap) body.gotrue_meta_security = { captcha_token: cap };
      return sbJson('/auth/v1/token?grant_type=password', { method: 'POST', body: body });
    }).then(function (j) {
      var sess = sessionFromTokenResponse(j);
      if (!sess) throw new Error('Não foi possível entrar.');
      writeSbSession(sess); clearFailures(em); clearPending(); scheduleRefresh();
      return fetchProfile(sess.user && sess.user.id, sess.access_token).then(function () {
        var u = mapSupaUser(readSbSession().user);
        notifyAuthChange(); return u;
      });
    }).catch(function (err) {
      if (/incorretos/i.test((err && err.message) || '')) registerFailure(em);
      if (/Confirme seu e-mail/i.test((err && err.message) || '')) setPending(em);
      throw err;
    });
  }
  function sbLogout() {
    var s = readSbSession();
    clearSbSession();
    if (refreshTimer) { clearTimeout(refreshTimer); refreshTimer = null; }
    refreshPromise = null;
    notifyAuthChange();
    if (s && s.access_token) {
      sbFetch('/auth/v1/logout', { method: 'POST', token: s.access_token }).catch(function () { /* sessão local já limpa */ });
    }
    return Promise.resolve();
  }
  function sbSignInWithGoogle(redirectPage) {
    var page = safeRedirectPage(redirectPage);
    var target;
    try { target = /^https?:\/\//.test(page) ? page : new URL(page.replace(/^\/+/, ''), location.href).href; }
    catch (e) { target = location.href; }
    window.location.assign(SUPABASE_URL + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(target));
    return Promise.resolve(null);
  }
  function safeRedirectPage(p) {
    if (!p) return /entrar\.html$/.test(location.pathname) ? 'entrar.html' : 'conta.html';
    p = String(p).trim();
    if (/^https?:\/\//.test(p)) {
      try {
        var u = new URL(p);
        if (/(^|\.)joano\.com\.br$/i.test(u.hostname) || /^(localhost|127\.0\.0\.1)$/i.test(u.hostname)) return u.href;
      } catch (e) { /* cai no padrão */ }
      return 'conta.html';
    }
    if (!/^[\w\-]+\.html(\?[\w=&%\-]*)?$/.test(p)) return 'conta.html';
    return p;
  }
  function sbRefreshUser() {
    return getAccessToken().then(function (tok) {
      if (!tok) return null;
      return fetchUserAndProfile(tok);
    });
  }
  function sbResendConfirmation(email) {
    var em = normalizeEmail(email);
    if (!validEmail(em)) return Promise.reject('Digite um e-mail válido.');
    return sbJson('/auth/v1/resend', { method: 'POST', body: { type: 'signup', email: em } }).then(function () {
      setPending(em);
      return { simulated: false, email: em };
    });
  }
  function sbSaveProfileRow(patch) {
    var s = readSbSession(), uid = s && s.user && s.user.id;
    if (!uid) return Promise.reject(new Error('Entre na sua conta.'));
    return getAccessToken().then(function (tok) {
      if (!tok) throw new Error('Sessão expirada. Entre novamente.');
      return sbFetch('/rest/v1/profiles?id=eq.' + encodeURIComponent(uid), {
        method: 'PATCH', token: tok, body: patch, headers: { 'Prefer': 'return=representation' }
      }).then(function (r) {
        return r.text().then(function (t) {
          var rows = null; try { rows = t ? JSON.parse(t) : null; } catch (e) { rows = null; }
          if (!r.ok) {
            var j = rows || {};
            throw new Error('Não foi possível salvar o perfil: ' + (j.message || j.hint || t || r.status));
          }
          if (Array.isArray(rows) && rows.length) return rows[0];
          /* Sem linha atualizada (profile ainda não existe): tenta upsert. */
          return sbJson('/rest/v1/profiles?on_conflict=id', {
            method: 'POST', token: tok, body: Object.assign({ id: uid }, patch),
            headers: { 'Prefer': 'resolution=merge-duplicates,return=representation' }
          }).then(function (c) { return Array.isArray(c) ? c[0] : c; });
        });
      });
    }).then(function (row) {
      cacheProfile(uid, (row && row.display_name) || patch.display_name || '', (row && row.avatar_url) || patch.avatar_url || '');
      notifyAuthChange();
      var sd = readSbSession();
      return mapSupaUser(sd && sd.user);
    });
  }
  function sbSetPassword(novaSenha) {
    var nova = String(novaSenha == null ? '' : novaSenha);
    if (nova.length < MIN_PASSWORD) return Promise.reject('Use ao menos ' + MIN_PASSWORD + ' caracteres na senha.');
    if (!currentUser()) return Promise.reject('Entre na sua conta para definir uma senha.');
    return getAccessToken().then(function (tok) {
      if (!tok) throw new Error('Sessão expirada. Entre novamente.');
      return sbJson('/auth/v1/user', { method: 'PUT', token: tok, body: { password: nova } }).then(function (raw) {
        var s = readSbSession(); if (s) { s.user = raw; writeSbSession(s); }
        notifyAuthChange(); return currentUser();
      });
    });
  }
  function sbRequestPasswordReset(email) {
    var em = normalizeEmail(email);
    if (!validEmail(em)) return Promise.reject('Digite um e-mail válido.');
    var redirectTo = '';
    try { if (/^https?:/.test(location.protocol)) redirectTo = location.origin + '/conta.html'; } catch (e) { redirectTo = ''; }
    var url = '/auth/v1/recover' + (redirectTo ? '?redirect_to=' + encodeURIComponent(redirectTo) : '');
    return sbJson(url, { method: 'POST', body: { email: em } }).then(function () { return true; });
  }

  /* ---------- avatar: validação + redimensionamento 256x256 no canvas ---------- */
  function validateAvatarFile(file) {
    if (!file) return 'Escolha uma foto de perfil (obrigatória).';
    var type = String(file.type || '').toLowerCase();
    if (AVATAR_TYPES.indexOf(type) < 0) return 'Use uma foto JPEG, PNG ou WebP.';
    if (+file.size > AVATAR_MAX) return 'A foto deve ter no máximo 2 MB.';
    return '';
  }
  function loadImageFile(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('Não foi possível ler a imagem.')); };
      reader.onload = function () {
        var img = new Image();
        img.onload = function () { resolve(img); };
        img.onerror = function () { reject(new Error('Arquivo de imagem inválido.')); };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  function drawAvatar(img) {
    var c = document.createElement('canvas');
    c.width = AVATAR_SIZE; c.height = AVATAR_SIZE;
    var ctx = c.getContext('2d');
    if (!ctx) throw new Error('Canvas indisponível neste navegador.');
    ctx.fillStyle = '#101014'; ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    var sw = img.naturalWidth || img.width || AVATAR_SIZE, sh = img.naturalHeight || img.height || AVATAR_SIZE;
    var side = Math.min(sw, sh), sx = (sw - side) / 2, sy = (sh - side) / 2;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
    return c;
  }
  function resizeAvatarBlob(file) {
    var err = validateAvatarFile(file);
    if (err) return Promise.reject(new Error(err));
    return loadImageFile(file).then(function (img) {
      var c = drawAvatar(img);
      return new Promise(function (resolve) {
        if (!c.toBlob) { resolve(null); return; }
        c.toBlob(function (blob) {
          if (blob && blob.type === 'image/webp') return resolve(blob);
          c.toBlob(function (jb) { resolve(jb || blob || null); }, 'image/jpeg', 0.9);
        }, 'image/webp', 0.92);
      });
    }).then(function (blob) {
      if (!blob) throw new Error('Não foi possível redimensionar a foto.');
      return blob;
    });
  }
  function resizeAvatarDataUrl(file) {
    var err = validateAvatarFile(file);
    if (err) return Promise.reject(new Error(err));
    return loadImageFile(file).then(function (img) {
      var c = drawAvatar(img), out = '';
      try { out = c.toDataURL('image/webp', 0.92); } catch (e) { out = ''; }
      if (!out || out.indexOf('data:image/webp') !== 0) {
        try { out = c.toDataURL('image/jpeg', 0.9); } catch (e2) { out = ''; }
      }
      if (!out) throw new Error('Não foi possível redimensionar a foto.');
      return out;
    });
  }

  /* ============================================================
     API PÚBLICA (despacha para Supabase ou local)
     ============================================================ */
  function register(d) {
    return SB_ENABLED ? sbRegister(d) : Promise.reject('Cadastro temporariamente indisponível. Tente novamente em instantes.');
  }
  function login(email, senha) {
    return SB_ENABLED ? sbLogin(email, senha) : Promise.reject('Login temporariamente indisponível. Tente novamente em instantes.');
  }
  function loginWithGoogle(profile) {
    if (SB_ENABLED) return sbSignInWithGoogle(profile && profile.redirectPage);
    return localLoginWithGoogle(profile);
  }
  function setPassword(novaSenha, senhaAtual) {
    return SB_ENABLED ? sbSetPassword(novaSenha) : localSetPassword(novaSenha, senhaAtual);
  }
  function logout() {
    if (SB_ENABLED) return sbLogout();
    removeKey(SESSION_KEY);
    notifyAuthChange();
  }
  function currentUser() {
    if (SB_ENABLED) {
      var s = readSbSession();
      return (s && s.user) ? mapSupaUser(s.user) : null;
    }
    return localCurrentUser();
  }
  function isEmailVerified(u) {
    if (!u) return false;
    if (SB_ENABLED) return !!u.emailVerificado;
    /* No modo local, contas antigas sem o campo são tratadas como verificadas;
       cadastros novos começam com emailVerificado=false e código de SIMULAÇÃO. */
    return u.emailVerificado !== false;
  }
  function accountStatus(u) {
    if (u === undefined) u = currentUser();
    var itensBase = [
      { key: 'email', ok: false, label: 'E-mail verificado' },
      { key: 'foto', ok: false, label: 'Foto de perfil' },
      { key: 'nome', ok: false, label: 'Nome de exibição' }
    ];
    if (!u) {
      return { logado: false, emailVerificado: false, nomeOk: false, fotoOk: false, perfilCompleto: false, completo: false, itens: itensBase, faltas: ['Entre na sua conta'] };
    }
    var emailOk = isEmailVerified(u);
    var nome = String(u.nome || u.display_name || '').replace(/\s+/g, ' ').trim();
    var nomeOk = nome.length >= 2 && nome.length <= 60;
    var foto = String(u.foto || u.avatar_url || '').trim();
    var fotoOk = /^(https?:\/\/|data:image\/|assets\/)/.test(foto);
    var itens = [
      { key: 'email', ok: emailOk, label: 'E-mail verificado' },
      { key: 'foto', ok: fotoOk, label: 'Foto de perfil' },
      { key: 'nome', ok: nomeOk, label: 'Nome de exibição' }
    ];
    var faltas = itens.filter(function (i) { return !i.ok; }).map(function (i) { return i.label; });
    return {
      logado: true, emailVerificado: emailOk, nomeOk: nomeOk, fotoOk: fotoOk,
      perfilCompleto: !!(nomeOk && fotoOk), completo: !!(emailOk && nomeOk && fotoOk),
      itens: itens, faltas: faltas
    };
  }
  function resendConfirmation(email) {
    if (SB_ENABLED) return sbResendConfirmation(email);
    var u = localCurrentUser();
    var em = normalizeEmail(email || (u && u.email));
    if (!em) return Promise.reject('Entre na sua conta para reenviar o código.');
    var list = users(), alvo = findUser(em, list);
    if (!alvo) return Promise.reject('Conta não encontrada. Entre novamente.');
    if (alvo.emailVerificado !== false) return Promise.resolve({ simulated: true, already: true, email: em });
    alvo.codigoVerificacao = randomCode();
    saveUsers(list);
    return Promise.resolve({ simulated: true, code: alvo.codigoVerificacao, email: em });
  }
  function verifyLocalEmail(code) {
    if (SB_ENABLED) return Promise.reject('No modo Supabase a confirmação é feita pelo link enviado por e-mail.');
    var u = localCurrentUser();
    if (!u) return Promise.reject('Entre na sua conta para confirmar o e-mail.');
    if (u.emailVerificado !== false) return Promise.resolve(u);
    var list = users(), x = findUser(u.email, list);
    if (!x || !x.codigoVerificacao) return Promise.reject('Não há código pendente. Peça para reenviar.');
    if (String(code == null ? '' : code).trim() !== String(x.codigoVerificacao)) return Promise.reject('Código de verificação incorreto.');
    x.emailVerificado = true; delete x.codigoVerificacao;
    saveUsers(list);
    notifyAuthChange();
    return Promise.resolve(x);
  }
  function verificationCode() {
    if (SB_ENABLED) return '';
    var u = localCurrentUser();
    return (u && u.emailVerificado === false && u.codigoVerificacao) ? String(u.codigoVerificacao) : '';
  }
  function refreshUser() {
    return SB_ENABLED ? sbRefreshUser() : Promise.resolve(localCurrentUser());
  }
  function completeProfile(d) {
    d = d || {};
    var nome = String(d.display_name != null ? d.display_name : (d.nome || ''))
      .replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
    if (nome.length < 2) return Promise.reject(new Error('Informe um nome de exibição (mínimo 2 caracteres).'));
    if (nome.length > 60) return Promise.reject(new Error('O nome de exibição deve ter até 60 caracteres.'));
    var file = d.file || null;
    if (file) {
      var ve = validateAvatarFile(file);
      if (ve) return Promise.reject(new Error(ve));
    }
    if (!SB_ENABLED) {
      var u0 = localCurrentUser();
      if (!u0) return Promise.reject(new Error('Entre na sua conta.'));
      if (!file && !(u0.foto || u0.avatar_url)) return Promise.reject(new Error('Escolha uma foto de perfil (obrigatória).'));
      var p = file ? resizeAvatarDataUrl(file) : Promise.resolve(u0.avatar_url || u0.foto || '');
      return p.then(function (dataUrl) {
        var list = users(), u = findUser(u0.email, list);
        if (!u) throw new Error('Conta não encontrada.');
        u.nome = nome; u.display_name = nome; u.foto = dataUrl; u.avatar_url = dataUrl;
        saveUsers(list);
        notifyAuthChange();
        return findUser(u0.email, users());
      });
    }
    var s = readSbSession(), uid = s && s.user && s.user.id;
    if (!uid) return Promise.reject(new Error('Entre na sua conta.'));
    return getAccessToken().then(function (tok) {
      if (!tok) throw new Error('Sessão expirada. Entre novamente.');
      var cur = mapSupaUser(s.user);
      var hasAvatar = !!(cur.avatar_url || cur.foto);
      if (!file && !hasAvatar) throw new Error('Escolha uma foto de perfil (obrigatória).');
      var uploadP = file ? resizeAvatarBlob(file).then(function (blob) {
        var ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
        var path = uid + '/avatar.' + ext;
        return sbFetch('/storage/v1/object/avatars/' + path, {
          method: 'POST', token: tok, rawBody: blob,
          headers: { 'Content-Type': blob.type || 'image/webp', 'x-upsert': 'true', 'cache-control': '3600' }
        }).then(function (r) {
          if (!r.ok) {
            return r.text().then(function (t) {
              var j = null; try { j = JSON.parse(t); } catch (e) { j = null; }
              throw new Error('Não foi possível enviar a foto: ' + ((j && (j.message || j.error_description || j.error)) || t || r.status));
            });
          }
          return SUPABASE_URL + '/storage/v1/object/public/avatars/' + path + '?v=' + Date.now();
        });
      }) : Promise.resolve(cur.avatar_url || cur.foto);
      return uploadP.then(function (avatarUrl) {
        return sbSaveProfileRow({ display_name: nome, avatar_url: avatarUrl });
      });
    });
  }
  /* Troca só a foto de perfil (mantém o nome atual) */
  function uploadAvatar(file) {
    var u = currentUser();
    if (!u) return Promise.reject(new Error('Entre na sua conta.'));
    var nome = String(u.display_name || u.nome || '').trim();
    if (nome.length < 2) nome = String(u.email || 'Jogador').split('@')[0];
    return completeProfile({ display_name: nome, file: file });
  }
  function saveProfile(patch) {
    patch = patch || {};
    var out = {};
    if (patch.display_name != null) {
      var nome = String(patch.display_name).replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
      if (nome.length < 2) return Promise.reject(new Error('Informe um nome de exibição (mínimo 2 caracteres).'));
      if (nome.length > 60) return Promise.reject(new Error('O nome de exibição deve ter até 60 caracteres.'));
      out.display_name = nome;
    }
    if (patch.avatar_url != null) out.avatar_url = safeAvatar(patch.avatar_url);
    if (!SB_ENABLED) {
      var u0 = localCurrentUser(); if (!u0) return Promise.reject(new Error('Entre na sua conta.'));
      return Promise.resolve(update(function (u) {
        if (out.display_name != null) { u.nome = out.display_name; u.display_name = out.display_name; }
        if (out.avatar_url != null) { u.foto = out.avatar_url; u.avatar_url = out.avatar_url; }
      }));
    }
    if (!Object.keys(out).length) return Promise.resolve(currentUser());
    return sbSaveProfileRow(out);
  }
  function requestPasswordReset(email) {
    if (SB_ENABLED) return sbRequestPasswordReset(email);
    return Promise.reject('A recuperação de senha por e-mail não existe no modo local (sem backend).');
  }

  /* Recupera sessão do Supabase deixada no hash/query (OAuth ou confirmação). */
  if (SB_ENABLED) {
    consumeSessionFromUrl();
    scheduleRefresh();
  }

  /* Staff: pergunta ao servidor (is_admin) se a conta logada é Staff e libera os botões de admin */
  var staffChecked = '';
  function checkStaff() {
    if (!SB_ENABLED) return;
    var u = currentUser(); if (!u || !u.email || staffChecked === u.email) return;
    staffChecked = u.email;
    getAccessToken().then(function (tok) {
      if (!tok) { staffChecked = ''; return; }
      return fetch(SUPABASE_URL + '/rest/v1/rpc/is_admin', { method: 'POST', headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: '{}' })
        .then(function (r) { return r.ok ? r.json() : false; })
        .then(function (ok) {
          if (ok === true) {
            var raw = window.ADMIN_EMAILS || []; var arr = Array.isArray(raw) ? raw.slice() : String(raw).split(',');
            arr.push(u.email); window.ADMIN_EMAILS = arr; window.JOANO_STAFF = true;
            notifyAuthChange();
            staffBell(tok);
          }
        });
    }).catch(function () { staffChecked = ''; });
  }
  /* Sininho da equipe: torneios aguardando aprovação, com aprovar/recusar no próprio painel */
  function staffBell(tok) {
    if (document.getElementById('staff-bell')) return;
    var tools = document.querySelector('.hdr-tools'); if (!tools) return;
    var H = { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' };
    function E(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    var btn = document.createElement('button'); btn.type = 'button'; btn.id = 'staff-bell'; btn.className = 'tool staff-bell'; btn.setAttribute('aria-label', 'Notificações da equipe'); btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17V11a6 6 0 0112 0v6l1.5 2h-15z"/><path d="M10 21a2 2 0 004 0"/></svg><b class="sb-n" hidden>0</b>';
    tools.insertBefore(btn, tools.firstChild);
    var panel = document.createElement('div'); panel.className = 'staff-panel'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Notificações da equipe');
    document.body.appendChild(panel);
    var list = [];
    function fmt(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
    function render(msg) {
      var n = btn.querySelector('.sb-n'); n.textContent = list.length; n.hidden = !list.length;
      panel.innerHTML = '<h3>Torneios para aprovar</h3>' + (msg ? '<p class="sp-msg">' + E(msg) + '</p>' : '') + (list.length ? list.map(function (t) {
        return '<div class="sp-it" data-id="' + E(t.id) + '"><b>' + E(t.nome) + '</b><small>' + E(t.local_nome) + ' · ' + E(t.organizador) + (t.inicio ? ' · ' + fmt(t.inicio) : '') + '</small>' + (t.campeao_nome ? '<small>🏆 ' + E(t.campeao_nome) + '</small>' : '') +
          '<div class="sp-bt"><button type="button" data-act="ok">Aprovar</button><button type="button" data-act="no">Recusar</button></div></div>';
      }).join('') : '<p class="sp-empty">Nenhum torneio aguardando aprovação.</p>') + '<a class="sp-all" href="staff.html">Abrir Painel Staff →</a>';
    }
    function load() {
      return fetch(SUPABASE_URL + '/rest/v1/torneios?select=id,nome,local_nome,organizador,inicio,campeao_nome&status=eq.pendente&order=criado_em.asc', { headers: H })
        .then(function (r) { return r.ok ? r.json() : []; }).then(function (l) { list = Array.isArray(l) ? l : []; render(); }).catch(function () {});
    }
    btn.addEventListener('click', function (e) { e.stopPropagation(); var open = panel.hidden; panel.hidden = !open; btn.setAttribute('aria-expanded', String(open)); if (open) load(); });
    document.addEventListener('click', function (e) { if (!panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); } });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); btn.focus(); } });
    panel.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'); if (!b) return;
      var id = b.closest('.sp-it').getAttribute('data-id'), ok = b.getAttribute('data-act') === 'ok';
      var body = ok ? { status: 'aprovado', aprovado_em: new Date().toISOString() } : { status: 'recusado' };
      b.disabled = true;
      fetch(SUPABASE_URL + '/rest/v1/torneios?id=eq.' + encodeURIComponent(id), { method: 'PATCH', headers: Object.assign({ Prefer: 'return=representation' }, H), body: JSON.stringify(body) })
        .then(function (r) { return r.ok ? r.json() : []; })
        .then(function (r) { if (!r || !r.length) { render('Não foi possível salvar (só Staff).'); return; } list = list.filter(function (t) { return t.id !== id; }); render(ok ? 'Torneio aprovado e publicado no ranking.' : 'Torneio recusado.'); })
        .catch(function () { render('Erro de rede. Tente de novo.'); });
    });
    load(); setInterval(function () { if (panel.hidden) load(); }, 90000);
  }
  /* Etiqueta STAFF: marca qualquer elemento [data-staff-uid] cujo id seja de uma conta Staff */
  var staffSet = null, staffLoading = false;
  function paintStaff() {
    if (!staffSet) return;
    var els = document.querySelectorAll('[data-staff-uid]:not([data-staff-done])');
    for (var i = 0; i < els.length; i++) {
      var el = els[i]; el.setAttribute('data-staff-done', '1');
      if (staffSet.indexOf(el.getAttribute('data-staff-uid')) >= 0) { var b = document.createElement('span'); b.className = 'staff-tag'; b.title = 'Equipe Joano TCG'; b.textContent = 'STAFF'; el.appendChild(b); }
    }
  }
  function loadStaffIds() {
    if (!SB_ENABLED || staffLoading || staffSet) return; staffLoading = true;
    fetch(SUPABASE_URL + '/rest/v1/rpc/staff_ids', { method: 'POST', headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY, 'Content-Type': 'application/json' }, body: '{}' })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (ids) {
        staffSet = (ids || []).map(String); paintStaff();
        var t = null; new MutationObserver(function () { clearTimeout(t); t = setTimeout(paintStaff, 60); }).observe(document.body, { childList: true, subtree: true });
      }).catch(function () { staffLoading = false; });
  }
  if (SB_ENABLED) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', loadStaffIds); else loadStaffIds(); }
  if (SB_ENABLED) { setTimeout(checkStaff, 400); window.addEventListener('joano-auth-change', function () { setTimeout(checkStaff, 0); }); }

  window.JoanoAuth = {
    /* API original */
    register: register,
    login: login,
    loginWithGoogle: loginWithGoogle,
    upsertGoogle: loginWithGoogle, /* compatibilidade */
    setPassword: setPassword,
    logout: logout,
    currentUser: currentUser,
    current: currentUser, /* compatibilidade */
    hasPassword: hasPassword,
    passwordStrength: passwordStrength,
    normalizeEmail: normalizeEmail,
    validEmail: validEmail,
    users: function () { return SB_ENABLED ? [] : users(); },
    saveUsers: saveUsers,
    update: update,
    guest: function (d) {
      if (SB_ENABLED) throw new Error('No modo Supabase, crie sua conta com e-mail e senha ou Google.');
      d = d || {};
      var em = normalizeEmail(d.email);
      if (!validEmail(em)) throw new Error('Digite um e-mail válido.');
      var list = users(), u = findUser(em, list);
      if (u) {
        if (u.google && !hasPassword(u)) throw new Error('Este e-mail está ligado a uma conta Google. Use “Entrar com Google”.');
        if (hasPassword(u)) throw new Error('Este e-mail já tem conta com senha. Entre com e-mail e senha.');
        setSession(em); return u;
      }
      u = { email: em, nome: String(d.nome || '').trim(), tel: d.tel || '', cpf: d.cpf || '', enderecos: [], visitante: true, google: false, emailVerificado: false, codigoVerificacao: randomCode() };
      list.push(u); saveUsers(list); setSession(em); return u;
    },
    waitSeconds: waitSeconds,
    MIN_PASSWORD: MIN_PASSWORD,
    PBKDF2_ITER: PBKDF2_ITER,
    LOCK_AFTER: LOCK_AFTER,
    LOCK_MS: LOCK_MS,

    /* Supabase Auth / perfil / avatar */
    isSupabase: SB_ENABLED,
    backend: SB_ENABLED ? 'supabase' : 'local',
    signInWithGoogle: function (redirectPage) { return sbSignInWithGoogle(redirectPage); },
    getAccessToken: getAccessToken,
    refreshSession: sbRefresh,
    refreshUser: refreshUser,
    resendConfirmation: resendConfirmation,
    verifyLocalEmail: verifyLocalEmail,
    verificationCode: verificationCode,
    pendingConfirmation: pendingConfirmation,
    consumeAuthError: consumeAuthError,
    requestPasswordReset: requestPasswordReset,
    completeProfile: completeProfile,
    saveProfile: saveProfile,
    uploadAvatar: uploadAvatar,
    validateAvatarFile: validateAvatarFile,
    resizeAvatarBlob: resizeAvatarBlob,
    accountStatus: accountStatus,
    isEmailVerified: isEmailVerified,
    notifyAuthChange: notifyAuthChange
  };
})();
