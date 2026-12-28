/* Configuração da loja Joano. Edite aqui. */
/* CEP único de origem do estoque: Avenida Pedro Miranda, bairro da Pedreira, Belém/PA
   (confirmado no ViaCEP: https://viacep.com.br/ws/66085005/json/). */
window.ORIGEM_CEP = '66085-005';

/* ===== Decks da Comunidade ===== */
/* Painel do Meta (decks-meta.html): somente estes e-mails (comparação em minúsculas). */
window.ADMIN_EMAILS = ['luancostademiranda@gmail.com'];
/* Supabase (opcional): preencha os dois valores para ativar o adaptador REST de decks-store.js.
   Use SOMENTE a chave pública "anon" — nunca coloque service_role no frontend.
   Passo a passo em planejamento/supabase/README.md e schema em planejamento/supabase/schema.sql. */
window.SUPABASE_URL = 'https://jgkylxpuxmaawjxxbzpn.supabase.co';
window.SUPABASE_ANON_KEY = 'sb_publishable_LBigtS5QfZl33JG91EqceA_w21sPamB';

window.JOANO_CONFIG = {
  // Número do WhatsApp que recebe os pedidos, só dígitos com DDI+DDD. Ex.: '5591999999999'
  whatsapp: '',
  // Cupons de desconto. Ex.: { 'NATAL10': { tipo: 'percent', valor: 10 }, 'MENOS5': { tipo: 'valor', valor: 5 } }
  cupons: {},
  // Vídeo tutorial do YouTube (link ou ID). Ex.: 'https://www.youtube.com/watch?v=XXXXXXXXXXX'
  youtube: 'https://www.youtube.com/watch?v=xCCGGQovoKQ',
  // Texto de frete mostrado ao cliente
  frete: 'A combinar',
  // Frete dos Correios — ESTIMATIVA por região de destino e peso dos itens.
  // O navegador não chama a API real dos Correios (exige contrato/token), por isso
  // os valores abaixo são estimativas até o contrato dos Correios ser ligado.
  // Quando houver um serviço próprio, preencha "endpoint" que o frete.js passa a
  // usá-lo e só cai na tabela se ele falhar.
  // Zonas a partir da origem (Pedreira, Belém/PA):
  //   belem: CEPs 66000–66999 (Belém) · regiao: 67000–67299 e 68700–68799
  //   (Ananindeua, Marituba, Benevides e região metropolitana)
  //   para: interior do Pará (66–68) · norteNordeste, centroOeste, sudeste, sul.
  // Faixas de peso em gramas.
  correios: {
    cepOrigem: window.ORIGEM_CEP,
    endpoint: '',
    freteGratisAcima: 0,
    tabela: {
      belem: {
        '300': { PAC: { valor: 9.90, prazoDias: 2 }, SEDEX: { valor: 16.90, prazoDias: 1 } },
        '500': { PAC: { valor: 11.90, prazoDias: 2 }, SEDEX: { valor: 19.90, prazoDias: 1 } },
        '1000': { PAC: { valor: 14.90, prazoDias: 2 }, SEDEX: { valor: 23.90, prazoDias: 1 } },
        '2000': { PAC: { valor: 19.90, prazoDias: 3 }, SEDEX: { valor: 29.90, prazoDias: 2 } },
        '5000': { PAC: { valor: 29.90, prazoDias: 4 }, SEDEX: { valor: 44.90, prazoDias: 2 } }
      },
      regiao: {
        '300': { PAC: { valor: 13.90, prazoDias: 3 }, SEDEX: { valor: 22.90, prazoDias: 1 } },
        '500': { PAC: { valor: 15.90, prazoDias: 3 }, SEDEX: { valor: 25.90, prazoDias: 1 } },
        '1000': { PAC: { valor: 18.90, prazoDias: 3 }, SEDEX: { valor: 29.90, prazoDias: 2 } },
        '2000': { PAC: { valor: 24.90, prazoDias: 4 }, SEDEX: { valor: 37.90, prazoDias: 2 } },
        '5000': { PAC: { valor: 35.90, prazoDias: 5 }, SEDEX: { valor: 54.90, prazoDias: 3 } }
      },
      para: {
        '300': { PAC: { valor: 18, prazoDias: 3 }, SEDEX: { valor: 28, prazoDias: 1 } },
        '500': { PAC: { valor: 19, prazoDias: 3 }, SEDEX: { valor: 30, prazoDias: 1 } },
        '1000': { PAC: { valor: 22, prazoDias: 4 }, SEDEX: { valor: 34, prazoDias: 2 } },
        '2000': { PAC: { valor: 27, prazoDias: 5 }, SEDEX: { valor: 42, prazoDias: 2 } },
        '5000': { PAC: { valor: 38, prazoDias: 6 }, SEDEX: { valor: 58, prazoDias: 3 } }
      },
      norteNordeste: {
        '300': { PAC: { valor: 28, prazoDias: 6 }, SEDEX: { valor: 48, prazoDias: 3 } },
        '500': { PAC: { valor: 30, prazoDias: 7 }, SEDEX: { valor: 52, prazoDias: 3 } },
        '1000': { PAC: { valor: 36, prazoDias: 8 }, SEDEX: { valor: 62, prazoDias: 4 } },
        '2000': { PAC: { valor: 44, prazoDias: 10 }, SEDEX: { valor: 75, prazoDias: 5 } },
        '5000': { PAC: { valor: 60, prazoDias: 12 }, SEDEX: { valor: 95, prazoDias: 6 } }
      },
      centroOeste: {
        '300': { PAC: { valor: 30, prazoDias: 5 }, SEDEX: { valor: 52, prazoDias: 2 } },
        '500': { PAC: { valor: 32, prazoDias: 6 }, SEDEX: { valor: 56, prazoDias: 3 } },
        '1000': { PAC: { valor: 38, prazoDias: 7 }, SEDEX: { valor: 66, prazoDias: 3 } },
        '2000': { PAC: { valor: 47, prazoDias: 9 }, SEDEX: { valor: 80, prazoDias: 4 } },
        '5000': { PAC: { valor: 58, prazoDias: 11 }, SEDEX: { valor: 95, prazoDias: 5 } }
      },
      sudeste: {
        '300': { PAC: { valor: 35, prazoDias: 7 }, SEDEX: { valor: 58, prazoDias: 3 } },
        '500': { PAC: { valor: 38, prazoDias: 8 }, SEDEX: { valor: 62, prazoDias: 3 } },
        '1000': { PAC: { valor: 45, prazoDias: 9 }, SEDEX: { valor: 72, prazoDias: 4 } },
        '2000': { PAC: { valor: 54, prazoDias: 11 }, SEDEX: { valor: 85, prazoDias: 5 } },
        '5000': { PAC: { valor: 60, prazoDias: 13 }, SEDEX: { valor: 95, prazoDias: 6 } }
      },
      sul: {
        '300': { PAC: { valor: 36, prazoDias: 8 }, SEDEX: { valor: 60, prazoDias: 4 } },
        '500': { PAC: { valor: 39, prazoDias: 9 }, SEDEX: { valor: 65, prazoDias: 4 } },
        '1000': { PAC: { valor: 46, prazoDias: 10 }, SEDEX: { valor: 75, prazoDias: 5 } },
        '2000': { PAC: { valor: 55, prazoDias: 12 }, SEDEX: { valor: 88, prazoDias: 6 } },
        '5000': { PAC: { valor: 60, prazoDias: 14 }, SEDEX: { valor: 95, prazoDias: 7 } }
      }
    }
  }
};

window.TURNSTILE_SITEKEY = '0x4AAAAAAG2iNmDXNsoMWqRh';

/* Fotos de jogadores (campeões/organizadores) por nome, em minúsculas. */
window.JOGADOR_FOTOS = { 'joão gabriel': 'assets/jogadores/joao-gabriel.jpg', 'joao gabriel': 'assets/jogadores/joao-gabriel.jpg', 'arthur sergio': 'assets/jogadores/arthur-sergio.jpg', 'pedro': 'assets/jogadores/pedro.jpg', 'rafael oliveira': 'assets/jogadores/rafael-oliveira.jpg' };
window.fotoJogador = function (nome) { return window.JOGADOR_FOTOS[String(nome || '').trim().toLowerCase()] || ''; };
window.avatarJogador = function (nome) { var f = window.fotoJogador(nome); return f ? '<img class="cp-av" src="' + f + '" alt="" width="24" height="24" loading="lazy"> ' : ''; };

/* Cartas banidas: bolinhas redondas com o rosto da carta e um ✕ vermelho (igual às bolinhas dos decks). */
window.bansHtml = function (names, faceOf) {
  var by = {}; (window.CARDS || []).forEach(function (x) { if (x.nome && !by[x.nome]) by[x.nome] = x; });
  function e(t) { return String(t).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  var AF = {'arena-torre-de-ophitar':[32,62],'arena-subterraneo':[30,70],'arena-caravana-vermelha':[42,76],'arena-tunel-de-vendas':[22,72],'arena-noite-em-rilem':[68,78],'arena-cemiterio-de-pedra':[22,68]};
  var ALIAS = {'Torre de Alfitar': 'Torre de Ophitar'};
  return '<ul class="bn-l" aria-label="Cartas banidas">' + (names || []).map(function (n) {
    n = ALIAS[n] || n;
    var k = by[n], f = k && faceOf ? faceOf(k.arquivo) : [50, 20];
    return '<li class="bn" title="' + e(n) + ' (banida)"><span class="bn-c">' +
      (k ? '<i class="bn-f' + (/^arena-/.test(k.arquivo) ? ' bn-arena' : '') + '" style="--fx:' + (AF[k.arquivo] || f)[0] + ';--fy:' + (AF[k.arquivo] || f)[1] + '"><img src="assets/cards/' + e(k.arquivo) + (/^arena-/.test(k.arquivo) ? '.jpg' : '-256.webp') + '" alt="' + e(n) + '" loading="lazy" width="256" height="456"></i>' : '<i class="bn-f bn-ph">' + e(String(n).charAt(0)) + '</i>') +
      '<em class="bn-x" aria-label="banida">✕</em></span><small>' + e(n) + '</small></li>';
  }).join('') + '</ul>';
};

/* Campeões cadastrados direto no site (um ou mais decks). Aparecem no Competitivo junto dos torneios aprovados. */
window.TORNEIOS_MULTIDECK = [
  { id: 'pokeroom-2026-12-27', nome: 'Torneio Joano na Pokéroom', local_tipo: 'evento', local_nome: 'Pokéroom', inicio: '2026-12-27', campeao_nome: 'Rafael Oliveira', foto: 'assets/jogadores/rafael-oliveira.jpg',
    decks: [
      { id: 'rafael-esquadrao-valor-2', nome: 'Esquadrão Valor 2', cartas: 'arena-torre-de-ophitar:1 besta-de-feno:1 furao-da-meia-noite:2 mirian-carta-v2:1 carta-varez-v2:1 toon-varez:1 mauricio-carta-v2:2 dih-carta-v2:1 carta-ryzu-v2:2 esquilograma-carta-v2:1 carta-faella-v2:1 seu-ferreira:1 ultimo-suspiro-do-heroi:3 escudo-etheri-v2:2' }
    ] },
  { id: 'multi-hit-2026-12-21', nome: 'Desafio Final de Joano', local_tipo: 'loja', local_nome: 'Hit Legends', inicio: '2026-12-21', campeao_nome: 'Pedro', foto: 'assets/jogadores/pedro.jpg',
    decks: [
      { id: 'pedro-etheris', nome: 'Étheris', cartas: 'arena-subterraneo:1 arena-torre-de-ophitar:1 alquimista:3 coletor:3 artesao:3 carta-zele-v2:2 carta-grande-cristal-v2:2 carta-confusomelos-v2:1 escudo-etheri-v2:1 carta-geovo-v2:3' },
      { id: 'pedro-bichos', nome: 'Bichos', cartas: 'carta-faella-v2:2 mauricio-carta-v2:3 floriano-carta-v2:3 formiga-lume-carta-v2:2 caranga-gigante-carta-v2:1 furao-da-meia-noite:1 carta-preguica-v2:2 esquilograma-full-cassio:3 corre-moleque:1 runa-floresta-negra-v2:1 fofura-extrema-v2:1' },
      { id: 'pedro-caravana', nome: 'Caravana', cartas: 'arena-caravana-vermelha:2 carta-varez-v2:1 seu-ferreira:2 carta-matilda-v2:2 carta-astolfo-v2:3 carta-cici-v2:3 joseney:3 ultimo-suspiro-do-heroi:2 a-maldita-caixa-v2:2' }
    ] }
];
