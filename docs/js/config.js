/* Configuração da loja Joano. Edite aqui. */
window.JOANO_CONFIG = {
  // Número do WhatsApp que recebe os pedidos, só dígitos com DDI+DDD. Ex.: '5591999999999'
  whatsapp: '',
  // Cupons de desconto. Ex.: { 'NATAL10': { tipo: 'percent', valor: 10 }, 'MENOS5': { tipo: 'valor', valor: 5 } }
  cupons: {},
  // Vídeo tutorial do YouTube (link ou ID). Ex.: 'https://www.youtube.com/watch?v=XXXXXXXXXXX'
  youtube: 'https://www.youtube.com/watch?v=xCCGGQovoKQ',
  // Texto de frete mostrado ao cliente
  frete: 'A combinar',
  // Frete dos Correios. O navegador não chama a API real dos Correios (exige
  // contrato/token), por isso os valores abaixo são ESTIMATIVAS até o contrato
  // dos Correios ser ligado. Quando houver um serviço próprio, preencha
  // "endpoint" que o frete.js passa a usá-lo e só cai na tabela se ele falhar.
  // Zonas por CEP em relação à origem (66000000, Belém/PA): pa (66-68),
  // norteNordeste, centroOeste, sudeste e sul. Faixas de peso em gramas.
  correios: {
    cepOrigem: '66000000',
    endpoint: '',
    freteGratisAcima: 0,
    tabela: {
      pa: {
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
