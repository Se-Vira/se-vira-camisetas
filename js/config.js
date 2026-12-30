/* ==========================================================================
   Se Vira — Configuração central da loja
   Altere aqui o número do WhatsApp, as cores e os limites de upload.
   ========================================================================== */

(function () {
  'use strict';

  const SV = (window.SV = window.SV || {});

  const config = {
    brand: 'Se Vira',
    whatsapp: '551999999999999',
    colors: [
      { id: 'branco', nome: 'Branco', hex: '#f4f2ee', dark: false },
      { id: 'preto', nome: 'Preto', hex: '#121212', dark: true }
    ],
    defaultColor: 'branco',
    maxPhotoBytes: 15 * 1024 * 1024,
    acceptedImageTypes: ['image/jpeg', 'image/png', 'image/webp'],
    messages: {
      generic: 'Olá! Quero fazer um pedido no Se Vira.'
    }
  };

  config.getColor = function (id) {
    const key = String(id == null ? '' : id).trim().toLowerCase();
    for (let i = 0; i < config.colors.length; i++) {
      if (config.colors[i].id === key) return config.colors[i];
    }
    return config.colors[0];
  };

  window.SE_VIRA_CONFIG = config;
  SV.config = config;
})();
