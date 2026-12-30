/* ==========================================================================
   Se Vira — Informações padrão do produto, guia de medidas e políticas
   ========================================================================== */

(function () {
  'use strict';

  const SV = (window.SV = window.SV || {});

  const DEFAULT_DESCRIPTION =
    'Confeccionada em tecido 100% algodão, com fio penteado de alta qualidade, proporcionando maciez, conforto e durabilidade.';

  const DEFAULT_CHARACTERISTICS = [
    { label: 'Composição', value: '100% algodão' },
    { label: 'Tecido', value: 'Fio penteado' },
    { label: 'Gola', value: 'Ribana canelada reforçada' },
    { label: 'Modelagem', value: 'Unissex, com ótimo caimento' },
    { label: 'Estampa', value: 'Alta qualidade e resistência' }
  ];

  const INFO_TITLE = 'Camiseta Premium – 100% Algodão';

  const POLICIES = {
    shipping: {
      title: 'Frete e prazo de entrega',
      text: 'Enviamos para todo o Brasil. Valor e prazo são calculados no atendimento pelo WhatsApp a partir do seu CEP. Frete grátis em compras acima de R$ 299.'
    },
    exchange: {
      title: 'Trocas e devoluções',
      text: 'Consulte as condições e orientações sobre trocas e devoluções no atendimento pelo WhatsApp.'
    },
    payment: {
      title: 'Pagamento',
      text: 'Pix com desconto ou parcelamento com juros no cartão. Consulte as condições no atendimento pelo WhatsApp.'
    }
  };

  const SIZE_GUIDE = {
    title: 'Guia de medidas',
    regular: [
      { size: 'P', width: '50', length: '70' },
      { size: 'M', width: '53', length: '72' },
      { size: 'G', width: '56', length: '74' },
      { size: 'GG', width: '59', length: '76' }
    ],
    babyLook: [
      { size: 'P', width: '42', length: '60' },
      { size: 'M', width: '45', length: '62' },
      { size: 'G', width: '48', length: '64' },
      { size: 'GG', width: '51', length: '66' }
    ],
    howTo:
      'Como medir: estenda uma camiseta sua sobre uma superfície plana e meça a largura de axila a axila e o comprimento do ombro até a barra. Compare com a tabela. Variação de até 2 cm é normal.'
  };

  function clean(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }

  function getDescription(item) {
    const custom = item && typeof item.description === 'string' ? item.description.trim() : '';
    return custom || DEFAULT_DESCRIPTION;
  }

  function getCharacteristics(item) {
    const list = item && Array.isArray(item.characteristics) ? item.characteristics : null;
    if (list && list.length) {
      const cleaned = list
        .map(function (entry) {
          return {
            label: clean(entry && entry.label),
            value: clean(entry && entry.value)
          };
        })
        .filter(function (entry) {
          return entry.label && entry.value;
        });
      if (cleaned.length) return cleaned;
    }
    return DEFAULT_CHARACTERISTICS.map(function (entry) {
      return { label: entry.label, value: entry.value };
    });
  }

  SV.productInfo = {
    INFO_TITLE: INFO_TITLE,
    DEFAULT_DESCRIPTION: DEFAULT_DESCRIPTION,
    DEFAULT_CHARACTERISTICS: DEFAULT_CHARACTERISTICS,
    POLICIES: POLICIES,
    SIZE_GUIDE: SIZE_GUIDE,
    getDescription: getDescription,
    getCharacteristics: getCharacteristics
  };
})();
