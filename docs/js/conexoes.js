/* Conexões entre cartas: lê o texto dos efeitos (window.CARDS) e mostra quem ajuda / prejudica quem. */
(function () {
  'use strict';
  if (!window.CARDS) return;
  var root = document.getElementById('cx-root');
  var CARDS = window.CARDS;
  var STATS = { FOR: 'Força', RES: 'Resistência', AGI: 'Agilidade', CAR: 'Carisma', INT: 'Inteligência', ALM: 'Alma' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/s$/, '').trim(); }
  var RACAS = { humano: 'Humano', etheri: 'Étheri', animal: 'Animal', 'corpo-vazio': 'Corpo-Vazio' };

  /* grupos citados no colchete -> lista de {k:'raca'|'cat', v} */
  function groupsFrom(txt) {
    var out = [], t = norm(txt.replace(/adversario/i, ''));
    String(txt).replace(/adversário/i, '').split(/[\/,]| e /).forEach(function (raw) {
      var n = norm(raw.replace(/adversário/i, '')); if (!n) return;
      if (n === 'hum') { out.push({ k: 'raca', v: 'Humano' }); return; }
      if (n === 'eth') { out.push({ k: 'raca', v: 'Étheri' }); return; }
      if (n === 'somente usuario' || n === 'usuario' || n === 'todo') return;
      if (RACAS[n]) { out.push({ k: 'raca', v: RACAS[n] }); if (n === 'animal') out.push({ k: 'cat', v: 'animal' }); return; }
      out.push({ k: 'cat', v: n });
    });
    return out;
  }
  function parseEffect(c) {
    var txt = String(c.efeito || ''), segs = [];
    txt.split(';').forEach(function (part) {
      part = part.trim(); var m = /^\[([^\]]+)\]\s*(.*)$/.exec(part);
      var tgt = m ? m[1] : '', rest = m ? m[2] : part, mods = [];
      var re = /(FOR|RES|AGI|CAR|INT|ALM)\s*([+\-−])\s*(\d+)/gi, x;
      while ((x = re.exec(rest))) mods.push({ stat: x[1].toUpperCase(), n: (x[2] === '+' ? 1 : -1) * +x[3] });
      var all = /TODOS OS STATUS\s*([+\-−])\s*(\d+)/i.exec(rest);
      if (all) mods.push({ stat: 'TODOS', n: (all[1] === '+' ? 1 : -1) * +all[2] });
      if (!mods.length) return;
      var adv = /advers/i.test(tgt), self = /somente usu/i.test(tgt);
      var g = tgt ? groupsFrom(tgt) : [];
      var label = tgt ? tgt.replace(/[\[\]]/g, '') : 'Todas as cartas em campo';
      if (/Somente contra Humanos/i.test(rest)) label += ' (somente contra Humanos)';
      segs.push({ label: label, groups: g, self: self, adv: adv, all: !tgt, mods: mods });
    });
    return segs;
  }
  function matches(ch, g) {
    if (ch.tipo !== 'Personagem') return false;
    if (g.k === 'raca') return ch.raca === g.v;
    if (g.k === 'cat' && /^animai?s?$/.test(g.v) && ch.raca === 'Animal') return true;
    return String(ch.categoria || '').split('/').some(function (cat) { return norm(cat) === g.v; });
  }
  function affected(seg) {
    if (seg.self) return [];
    return CARDS.filter(function (ch) {
      if (ch.tipo !== 'Personagem') return false;
      if (seg.all) return true;
      return seg.groups.some(function (g) { return matches(ch, g); });
    });
  }
  var effects = CARDS.filter(function (c) { return c.tipo === 'Efeito'; }).map(function (c) { return { c: c, segs: parseEffect(c) }; });
  var statEffects = effects.filter(function (e) { return e.segs.length; });
  var other = effects.filter(function (e) { return !e.segs.length; });
  var chars = CARDS.filter(function (c) { return c.tipo === 'Personagem'; });
  function modTxt(mods) { return mods.map(function (m) { return (m.stat === 'TODOS' ? 'Todos os status' : (STATS[m.stat] || m.stat)) + ' ' + (m.n > 0 ? '+' : '−') + Math.abs(m.n); }).join(' · '); }
  function net(mods) { return mods.reduce(function (a, m) { return a + m.n; }, 0); }
  window.JoanoConexoes = { effects: statEffects, matches: matches, net: net, modTxt: modTxt };
  if (!root) return;
  function thumb(c) { return '<span class="cx-ch"><img src="assets/cards/' + esc(c.arquivo) + '-256.webp" alt="" loading="lazy" width="36" height="64"><b>' + esc(c.nome) + '</b><small>' + esc([c.raca, c.categoria, c.valor != null ? 'valor ' + c.valor : ''].filter(Boolean).join(' · ')) + '</small></span>'; }

  function effectPanel(e) {
    var c = e.c;
    var h = '<div class="cx-card"><img src="assets/cards/' + esc(c.arquivo) + '-256.webp" alt="" width="90" height="160"><div><h3>' + esc(c.nome) + '</h3><p class="cx-txt">' + esc(c.efeito) + '</p></div></div>';
    e.segs.forEach(function (s) {
      var good = net(s.mods) >= 0, list = affected(s);
      h += '<div class="cx-seg ' + (good ? 'good' : 'bad') + '"><div class="cx-seg-h"><span class="cx-tag">' + (good ? '▲ AJUDA' : '▼ PREJUDICA') + '</span> <b>' + esc(s.label) + (s.adv ? ' (do adversário)' : '') + '</b><span class="cx-mods">' + esc(modTxt(s.mods)) + '</span></div>' +
        (s.self ? '<p class="cx-note">Vale só para quem usa a carta.</p>' : (list.length ? '<div class="cx-chs">' + list.map(thumb).join('') + '</div>' : '<p class="cx-note">Nenhuma carta do jogo se encaixa neste alvo ainda.</p>')) + '</div>';
    });
    return h;
  }
  function charPanel(ch) {
    var buff = [], debuff = [];
    statEffects.forEach(function (e) { e.segs.forEach(function (s) {
      if (s.self) return; var hit = s.all || s.groups.some(function (g) { return matches(ch, g); }); if (!hit) return;
      (net(s.mods) >= 0 ? buff : debuff).push({ e: e, s: s });
    }); });
    function col(title, cls, arr) {
      return '<div class="cx-col ' + cls + '"><h4>' + title + ' (' + arr.length + ')</h4>' + (arr.length ? arr.map(function (x) { return '<div class="cx-row"><img src="assets/cards/' + esc(x.e.c.arquivo) + '-256.webp" alt="" loading="lazy" width="30" height="53"><span><b>' + esc(x.e.c.nome) + '</b><small>' + esc(modTxt(x.s.mods)) + (x.s.adv ? ' · efeito sobre o adversário' : '') + '</small></span></div>'; }).join('') : '<p class="cx-note">Nenhuma.</p>') + '</div>';
    }
    return '<div class="cx-card">' + '<img src="assets/cards/' + esc(ch.arquivo) + '-256.webp" alt="" width="90" height="160"><div><h3>' + esc(ch.nome) + '</h3><p class="cx-txt">' + esc([ch.raca, ch.categoria, ch.valor != null ? 'valor ' + ch.valor : ''].filter(Boolean).join(' · ')) + '</p></div></div>' +
      '<div class="cx-cols">' + col('▲ Cartas que ajudam', 'good', buff) + col('▼ Cartas que prejudicam', 'bad', debuff) + '</div>';
  }
  function matrix() {
    var cols = ['Humano', 'Étheri', 'Animal', 'Corpo-Vazio'];
    var h = '<div class="cx-scroll"><table class="cx-tab"><thead><tr><th>Carta de efeito</th>' + cols.map(function (c) { return '<th>' + c + '</th>'; }).join('') + '<th>Classes</th></tr></thead><tbody>';
    statEffects.forEach(function (e) {
      var cells = cols.map(function (r) {
        var sum = 0, hit = false;
        e.segs.forEach(function (s) { if (s.self) return; var g = s.all || s.groups.some(function (x) { return x.k === 'raca' && x.v === r; }); if (g) { hit = true; sum += net(s.mods); } });
        return '<td class="' + (!hit ? 'nil' : sum >= 0 ? 'good' : 'bad') + '">' + (!hit ? '·' : (sum >= 0 ? '▲' : '▼')) + '</td>';
      }).join('');
      var cls = []; e.segs.forEach(function (s) { s.groups.forEach(function (g) { if (g.k === 'cat' && g.v !== 'animal') cls.push((net(s.mods) >= 0 ? '▲ ' : '▼ ') + g.v); }); });
      h += '<tr><th scope="row">' + esc(e.c.nome) + '</th>' + cells + '<td class="cls">' + esc(cls.join(', ')) + '</td></tr>';
    });
    return h + '</tbody></table></div>';
  }
  function uniq(a) { return a.filter(function (v, i) { return v && a.indexOf(v) === i; }).sort(); }
  var racas = uniq(chars.map(function (c) { return c.raca; }));
  var classes = uniq([].concat.apply([], chars.map(function (c) { return String(c.categoria || '').split('/').map(function (x) { return x.trim(); }); })));
  var vals = uniq(chars.map(function (c) { return c.valor == null ? '' : String(c.valor); })).sort(function (a, b) { return a - b; });
  function explorer() {
    return '<div class="cx-filters"><input class="input" id="cx-q" type="search" placeholder="Buscar por nome ou texto da habilidade…" aria-label="Buscar">' +
      '<select class="input" id="cx-f-raca" aria-label="Raça"><option value="">Raça: todas</option>' + opts(racas, function (r) { return '<option>' + esc(r) + '</option>'; }) + '</select>' +
      '<select class="input" id="cx-f-classe" aria-label="Classe"><option value="">Classe: todas</option>' + opts(classes, function (r) { return '<option>' + esc(r) + '</option>'; }) + '</select>' +
      '<select class="input" id="cx-f-valor" aria-label="Valor"><option value="">Valor: todos</option>' + opts(vals, function (r) { return '<option value="' + r + '">Valor ' + r + '</option>'; }) + '</select>' +
      '<select class="input" id="cx-f-hab" aria-label="Habilidade"><option value="">Habilidade: todas</option><option value="com">Com habilidade</option><option value="sem">Sem habilidade</option></select>' +
      '<select class="input" id="cx-f-req" aria-label="Condição"><option value="">Condição: todas</option><option value="com">Com condição de uso</option><option value="sem">Sem condição</option></select></div>' +
      '<p class="cx-note" id="cx-count"></p><div id="cx-list" class="cx-list"></div>';
  }
  function renderExplorer() {
    var q = norm(document.getElementById('cx-q').value), ra = document.getElementById('cx-f-raca').value, cl = document.getElementById('cx-f-classe').value,
      va = document.getElementById('cx-f-valor').value, hb = document.getElementById('cx-f-hab').value, rq = document.getElementById('cx-f-req').value;
    var list = chars.filter(function (c) {
      if (ra && c.raca !== ra) return false;
      if (cl && !String(c.categoria || '').split('/').some(function (x) { return x.trim() === cl; })) return false;
      if (va !== '' && String(c.valor) !== va) return false;
      if (hb === 'com' && !c.habilidade) return false; if (hb === 'sem' && c.habilidade) return false;
      if (rq === 'com' && !c.requisito) return false; if (rq === 'sem' && c.requisito) return false;
      if (q && (norm(c.nome) + ' ' + norm(c.habilidade) + ' ' + norm(c.requisito)).indexOf(q) < 0) return false;
      return true;
    });
    document.getElementById('cx-count').textContent = list.length + (list.length === 1 ? ' carta' : ' cartas');
    document.getElementById('cx-list').innerHTML = list.map(function (c) {
      return '<div class="cx-item"><img src="assets/cards/' + esc(c.arquivo) + '-256.webp" alt="" loading="lazy" width="45" height="80"><div><b>' + esc(c.nome) + '</b><small>' + esc([c.valor != null ? 'valor ' + c.valor : '', c.raca, c.categoria].filter(Boolean).join(' · ')) + '</small>' +
        (c.habilidade ? '<p><span class="cx-lab">Habilidade</span> ' + esc(c.habilidade) + '</p>' : '') + (c.requisito ? '<p><span class="cx-lab req">Condição</span> ' + esc(c.requisito) + '</p>' : '') + '</div></div>';
    }).join('');
  }
  function opts(arr, fn) { return arr.map(fn).join(''); }
  root.innerHTML =
    '<div class="cx-intro"><span class="cx-leg good">▲ ajuda (soma status)</span><span class="cx-leg bad">▼ prejudica (tira status)</span><span class="cx-leg">· não afeta</span></div>' +
    '<section class="cx-box"><h2>Escolha uma carta de efeito</h2><label class="sr-only" for="cx-eff">Carta de efeito</label><select class="input" id="cx-eff">' + opts(statEffects, function (e, i) { return '<option value="' + i + '">' + esc(e.c.nome) + '</option>'; }) + '</select><div id="cx-eff-out"></div></section>' +
    '<section class="cx-box"><h2>Explorar cartas com filtros</h2>' + explorer() + '</section>' +
    '<section class="cx-box"><h2>Ou escolha um personagem</h2><label class="sr-only" for="cx-char">Personagem</label><select class="input" id="cx-char"><option value="">Selecione…</option>' + opts(chars, function (c, i) { return '<option value="' + i + '">' + esc(c.nome) + '</option>'; }) + '</select><div id="cx-char-out"></div></section>' +
    '<section class="cx-box"><h2>Visão geral: quem afeta quem</h2>' + matrix() + '</section>' +
    (other.length ? '<section class="cx-box"><h2>Outros efeitos (não mexem em status)</h2><ul class="cx-other">' + other.map(function (e) { return '<li><b>' + esc(e.c.nome) + '</b>: ' + esc(e.c.efeito) + '</li>'; }).join('') + '</ul></section>' : '');
  ['cx-q', 'cx-f-raca', 'cx-f-classe', 'cx-f-valor', 'cx-f-hab', 'cx-f-req'].forEach(function (id) { var e = document.getElementById(id); e.addEventListener('input', renderExplorer); e.addEventListener('change', renderExplorer); });
  renderExplorer();
  var se = document.getElementById('cx-eff'), sc = document.getElementById('cx-char');
  function showE() { document.getElementById('cx-eff-out').innerHTML = effectPanel(statEffects[+se.value]); }
  se.addEventListener('change', showE); showE();
  sc.addEventListener('change', function () { document.getElementById('cx-char-out').innerHTML = sc.value === '' ? '' : charPanel(chars[+sc.value]); });
})();
