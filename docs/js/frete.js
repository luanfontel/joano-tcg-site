/* Frete Correios — estimativa por tabela.
   O navegador não consegue chamar a API real dos Correios (exige contrato/token
   e CORS), entao Frete.calcular devolve PAC/SEDEX estimados a partir do CEP de
   origem (config.correios.cepOrigem), do CEP de destino e do peso total.
   Se config.correios.endpoint estiver preenchido, tenta esse servico primeiro
   (esperando o mesmo formato [{servico,valor,prazoDias}]) e cai na tabela se falhar. */
(function () {
  'use strict';

  function cfg() { return (window.JOANO_CONFIG || {}).correios || {}; }
  function onlyDigits(s) { return String(s == null ? '' : s).replace(/\D/g, ''); }
  function maskCEP(v) { v = onlyDigits(v).slice(0, 8); return v.replace(/(\d{5})(\d)/, '$1-$2'); }
  function valido(cep) { return onlyDigits(cep).length === 8; }
  function round2(n) { return Math.round((+n || 0) * 100) / 100; }

  function produto(id) {
    var ps = window.PRODUCTS || [];
    for (var i = 0; i < ps.length; i++) if (ps[i].id === id) return ps[i];
    return null;
  }
  function qtdDe(item) {
    if (item.q != null) return +item.q || 0;
    if (item.quantidade != null) return +item.quantidade || 0;
    if (item.qtd != null) return +item.qtd || 0;
    return 1;
  }
  function pesoDeItem(item) {
    if (item == null) return 0;
    if (typeof item === 'number') return +item || 0;
    var peso = item.peso;
    if (peso == null && item.id) { var p = produto(item.id); if (p) peso = p.peso; }
    if (peso == null) peso = 300;
    return (+peso || 0) * qtdDe(item);
  }
  function pesoTotal(itens) {
    if (typeof itens === 'number') return itens;
    if (!itens) return 0;
    var total = 0;
    for (var i = 0; i < itens.length; i++) total += pesoDeItem(itens[i]);
    return total;
  }
  function subtotalDe(itens) {
    if (!itens || typeof itens === 'number') return 0;
    var total = 0;
    for (var i = 0; i < itens.length; i++) {
      var item = itens[i], preco = item.preco;
      if (preco == null && item.id) { var p = produto(item.id); if (p) preco = p.preco; }
      total += (+preco || 0) * qtdDe(item);
    }
    return total;
  }

  /* Zona pelo CEP de destino em relação à origem (padrão: Belém/PA, 66-68). */
  function zona(cepDestino) {
    var d = onlyDigits(cepDestino), o = onlyDigits(cfg().cepOrigem || '66000000');
    var pre2 = d.slice(0, 2), preO = o.slice(0, 2), d1 = d.charAt(0);
    var ehPA = function (p) { return p === '66' || p === '67' || p === '68'; };
    if (ehPA(preO) && ehPA(pre2)) return 'pa';
    if (ehPA(pre2) && (!preO || ehPA(preO))) return 'pa';
    if (pre2 === preO && preO) return 'pa';
    if (d1 === '8' || d1 === '9') return 'sul';
    if (d1 === '7') return 'centroOeste';
    if (d1 === '4' || d1 === '5' || d1 === '6') return 'norteNordeste';
    return 'sudeste';
  }

  var FAIXAS = [300, 500, 1000, 2000, 5000];
  function faixaDe(peso) {
    for (var i = 0; i < FAIXAS.length; i++) if (peso <= FAIXAS[i]) return FAIXAS[i];
    return 5000;
  }
  function aplicarGratis(opcoes, itens) {
    var limite = +cfg().freteGratisAcima || 0;
    if (limite > 0 && subtotalDe(itens) >= limite && opcoes.length) opcoes[0].valor = 0;
    return opcoes;
  }
  function pelaTabela(cepDestino, peso) {
    var tabela = cfg().tabela || {};
    var z = tabela[zona(cepDestino)] ? zona(cepDestino) : 'sudeste';
    var zonaTab = tabela[z] || tabela.sudeste || {};
    var faixa = faixaDe(peso), cel = zonaTab[String(faixa)] || zonaTab['5000'] || {};
    function preco(servico) {
      var base = cel[servico] || { valor: 0, prazoDias: 0 };
      var valor = +base.valor || 0, prazo = +base.prazoDias || 0;
      if (peso > 5000) {
        var topo = (zonaTab['5000'] || {})[servico] || base;
        var anterior = (zonaTab['2000'] || {})[servico] || topo;
        var porKg = Math.max(0, ((+topo.valor || 0) - (+anterior.valor || 0)) / 3);
        var extra = Math.ceil((peso - 5000) / 1000);
        valor += porKg * extra; prazo += extra;
      }
      return { servico: servico, valor: round2(valor), prazoDias: prazo };
    }
    return aplicarGratis([preco('PAC'), preco('SEDEX')], null);
  }
  function gratisSeAplicavel(opcoes, itens) { return aplicarGratis(opcoes, itens); }

  function normalizar(dados) {
    var lista = null;
    if (Array.isArray(dados)) lista = dados;
    else if (dados && Array.isArray(dados.opcoes)) lista = dados.opcoes;
    else if (dados && Array.isArray(dados.servicos)) lista = dados.servicos;
    else if (dados && (dados.PAC || dados.SEDEX)) {
      lista = [];
      if (dados.PAC) lista.push({ servico: 'PAC', valor: dados.PAC.valor, prazoDias: dados.PAC.prazoDias != null ? dados.PAC.prazoDias : dados.PAC.prazo });
      if (dados.SEDEX) lista.push({ servico: 'SEDEX', valor: dados.SEDEX.valor, prazoDias: dados.SEDEX.prazoDias != null ? dados.SEDEX.prazoDias : dados.SEDEX.prazo });
    }
    if (!lista) return null;
    var out = [];
    lista.forEach(function (o) {
      if (!o || o.servico == null) return;
      out.push({
        servico: String(o.servico).toUpperCase(),
        valor: round2(o.valor),
        prazoDias: o.prazoDias != null ? +o.prazoDias : (+o.prazo || 0)
      });
    });
    return out.length ? out : null;
  }

  function calcular(cepDestino, itens) {
    var cep = onlyDigits(cepDestino);
    if (cep.length !== 8) return Promise.reject('Digite um CEP válido com 8 dígitos.');
    var peso = pesoTotal(itens) || 300;
    var tabela = function () { return gratisSeAplicavel(pelaTabela(cep, peso), itens); };
    var endpoint = cfg().endpoint;
    if (endpoint) {
      return fetch(endpoint + '?cep=' + cep + '&peso=' + peso).then(function (r) {
        if (!r.ok) throw new Error('Frete indisponível no serviço');
        return r.json();
      }).then(function (dados) {
        var opcoes = normalizar(dados);
        if (!opcoes) throw new Error('Resposta de frete inválida');
        return gratisSeAplicavel(opcoes, itens);
      }).catch(function () { return tabela(); });
    }
    return Promise.resolve(tabela());
  }

  window.Frete = {
    calcular: calcular,
    pesoTotal: pesoTotal,
    zona: zona,
    validarCEP: valido,
    mascaraCEP: maskCEP,
    formatarCEP: maskCEP
  };
})();
