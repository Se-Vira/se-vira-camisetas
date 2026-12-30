/* ==========================================================================
   Se Vira — Configuração central da loja
   Altere aqui o número do WhatsApp, as cores e os limites de upload.
   ========================================================================== */

(function () {
  'use strict';

  const SV = (window.SV = window.SV || {});

  const config = {
    brand: 'Se Vira',
    whatsapp: '5519999692598',
    colors: [
      { id: 'branco', nome: 'Branco', hex: '#f4f2ee', dark: false },
      { id: 'preto', nome: 'Preto', hex: '#121212', dark: true }
    ],
    defaultColor: 'branco',
    sizes: ['P', 'M', 'G', 'GG'],
    defaultSize: 'P',
    maxQty: 99,
    maxPhotoBytes: 15 * 1024 * 1024,
    acceptedImageTypes: ['image/jpeg', 'image/png', 'image/webp'],
    messages: {
      generic: 'Olá! Quero fazer um pedido no Se Vira.'
    },
    supabase: {
      enabled: true,
      url: 'https://tgtersyncqwmpkkdblkj.supabase.co',
      publishableKey: 'sb_publishable_wgScB9kJ1uwpvTzGFmL25g_2g6fP--J',
      functions: {
        pedido: 'pedido',
        cliente: 'cliente'
      }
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
