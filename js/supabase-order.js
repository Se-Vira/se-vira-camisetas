/* ==========================================================================
   Se Vira — Pedido personalizado via Supabase (Storage + Edge Function)
   Fluxo: iniciar → upload assinado (layout + foto) → finalizar → link
   ========================================================================== */

(function () {
  'use strict';

  const SV = (window.SV = window.SV || {});
  const config = window.SE_VIRA_CONFIG || {};

  function api() {
    return SV.supabaseApi || null;
  }

  function isEnabled() {
    return !!(api() && api().isEnabled());
  }

  function colorName(colorId) {
    return config.getColor ? config.getColor(colorId).nome : colorId;
  }

  function clean(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }

  function inferPhotoMime(file) {
    if (file && file.type) return file.type.toLowerCase();
    const name = String((file && file.name) || '').toLowerCase();
    if (/\.png$/.test(name)) return 'image/png';
    if (/\.webp$/.test(name)) return 'image/webp';
    return 'image/jpeg';
  }

  function buildMessage(colorId, photoName, code, pedidoUrl) {
    const m = SV.whatsappMessages;
    if (m && typeof m.customWithLink === 'function') {
      return m.customWithLink({
        color: colorName(colorId),
        photoName: photoName || 'minha foto',
        code: code || '',
        link: pedidoUrl || ''
      });
    }
    const lines = [
      'Olá! Quero uma camiseta personalizada.',
      '• Cor: ' + colorName(colorId),
      '• Foto: ' + (clean(photoName) || 'minha foto')
    ];
    if (code) lines.push('• Pedido: ' + code);
    lines.push('Veja o layout e a foto original aqui:');
    lines.push(pedidoUrl);
    return lines.join('\n');
  }

  async function createOrder(payload) {
    const apiRef = api();
    if (!apiRef || !apiRef.isEnabled()) {
      const err = new Error('O envio por link ainda não está configurado.');
      err.code = 'NOT_CONFIGURED';
      throw err;
    }
    const data = payload || {};
    if (!data.layoutBlob) throw new Error('Layout não gerado.');
    if (!data.photoFile) throw new Error('Envie uma foto primeiro.');

    const progress =
      typeof data.onProgress === 'function'
        ? data.onProgress
        : function () {};

    progress({ stage: 'iniciando', percent: 0 });
    const photoMime = inferPhotoMime(data.photoFile);
    const started = await apiRef.callFunction('pedido', {
      action: 'iniciar',
      cor: config.getColor ? config.getColor(data.colorId).id : 'branco',
      fotoNome: data.photoFile.name || 'minha-foto',
      fotoMime: photoMime,
      fotoTamanho: data.photoFile.size,
      layoutMime: 'image/png',
      layoutTamanho: data.layoutBlob.size
    });
    if (!started || !started.pedidoId || !started.accessToken || !started.uploads) {
      throw new Error('O servidor não retornou os dados do pedido.');
    }

    progress({ stage: 'enviando', percent: 0.05 });
    let layoutPct = 0;
    let photoPct = 0;
    function reportUpload() {
      const combined = 0.05 + 0.85 * (layoutPct * 0.45 + photoPct * 0.55);
      progress({ stage: 'enviando', percent: combined });
    }

    await Promise.all([
      apiRef.uploadSigned(started.uploads.layout, data.layoutBlob, function (p) {
        layoutPct = Math.max(0, Math.min(1, p));
        reportUpload();
      }),
      apiRef.uploadSigned(started.uploads.photo, data.photoFile, function (p) {
        photoPct = Math.max(0, Math.min(1, p));
        reportUpload();
      })
    ]);

    progress({ stage: 'finalizando', percent: 0.92 });
    const finished = await apiRef.callFunction('pedido', {
      action: 'finalizar',
      pedidoId: started.pedidoId,
      accessToken: started.accessToken
    });
    if (!finished || !finished.pedidoUrl) {
      throw new Error('Não foi possível finalizar o pedido.');
    }

    progress({ stage: 'pronto', percent: 1 });
    const message = buildMessage(
      data.colorId,
      data.photoFile.name || data.photoName || 'minha-foto',
      finished.code,
      finished.pedidoUrl
    );
    const waUrl = SV.order && typeof SV.order.waUrl === 'function' ? SV.order.waUrl(message) : '';

    return {
      pedidoId: started.pedidoId,
      pedidoUrl: finished.pedidoUrl,
      code: finished.code || '',
      message: message,
      waUrl: waUrl
    };
  }

  SV.supabaseOrder = {
    isEnabled: isEnabled,
    createOrder: createOrder,
    buildMessage: buildMessage
  };
})();
