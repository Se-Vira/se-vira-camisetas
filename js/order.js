/* ==========================================================================
   Se Vira — Pedidos e WhatsApp
   Ponto único de envio. Hoje usa compartilhamento nativo/fallback wa.me;
   no futuro um backend ou a API oficial do WhatsApp pode substituir
   sendCustomization mantendo o mesmo contrato de entrada e saída.
   ========================================================================== */

(function () {
  'use strict';

  const SV = (window.SV = window.SV || {});
  const config = window.SE_VIRA_CONFIG;
  if (!config) return;

  const ICON_WHATSAPP =
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>';

  function phone() {
    return String(config.whatsapp || '').replace(/\D/g, '');
  }

  function waUrl(message) {
    return 'https://wa.me/' + phone() + '?text=' + encodeURIComponent(String(message || ''));
  }

  function messages() {
    return SV.whatsappMessages || null;
  }

  function genericUrl() {
    const m = messages();
    return waUrl(m && typeof m.generic === 'function' ? m.generic() : config.messages.generic);
  }

  function colorName(colorId) {
    return config.getColor(colorId).nome;
  }

  function clean(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }

  function publicLink(fileName, params) {
    try {
      const url = new URL(fileName, window.location.href);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
      url.hash = '';
      if (params) {
        Object.keys(params).forEach(function (key) {
          if (params[key] != null && params[key] !== '') url.searchParams.set(key, params[key]);
        });
      }
      return url.href;
    } catch (err) {
      return '';
    }
  }

  function productMessage(item, colorId, extra) {
    const opts = extra || {};
    const cor = colorName(colorId || config.defaultColor);
    const link = publicLink('catalogo.html', { estampa: item.id });
    const m = messages();
    if (m && typeof m.product === 'function') {
      return m.product({
        name: item.displayName,
        category: item.categoryName,
        code: item.code,
        color: cor,
        size: opts.size || '',
        qty: opts.qty || 1,
        link: link
      });
    }
    const lines = [
      'Olá! Quero pedir esta camiseta:',
      '• Estampa: ' + clean(item.displayName),
      '• Código: ' + clean(item.code),
      '• Categoria: ' + clean(item.categoryName),
      '• Cor: ' + cor
    ];
    if (opts.size) lines.push('• Tamanho: ' + clean(opts.size));
    if (opts.qty && Number(opts.qty) > 1) lines.push('• Quantidade: ' + Number(opts.qty));
    if (link) lines.push('Link: ' + link);
    return lines.join('\n');
  }

  function customMessage(colorId, photoName) {
    const cor = colorName(colorId || config.defaultColor);
    const m = messages();
    if (m && typeof m.custom === 'function') {
      return m.custom({ color: cor, photoName: photoName || 'minha foto' });
    }
    const link = publicLink('personalizar.html');
    const lines = [
      'Olá! Quero uma camiseta personalizada.',
      '• Cor: ' + cor,
      '• Foto: ' + (clean(photoName) || 'minha foto'),
      'Vou enviar o layout e a foto original por aqui.'
    ];
    if (link) lines.push('Link: ' + link);
    return lines.join('\n');
  }

  function productUrl(item, colorId, extra) {
    return waUrl(productMessage(item, colorId, extra));
  }

  function customUrl(colorId, photoName) {
    return waUrl(customMessage(colorId, photoName));
  }

  function downloadBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    window.setTimeout(function () {
      try {
        link.remove();
      } catch (err) {
        /* ignora */
      }
      URL.revokeObjectURL(url);
    }, 1200);
  }

  function copyMessage(message) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(message).then(
        function () {
          return true;
        },
        function () {
          return false;
        }
      );
    }
    return Promise.resolve(false);
  }

  /**
   * Envia a personalização.
   * Contrato: { layoutBlob, layoutFileName, photoFile, colorId, message, title }
   * Retorno: { mode: 'share' | 'fallback', status: 'shared' | 'cancelled' | 'fallback', url, message }
   */
  async function sendCustomization(payload) {
    const data = payload || {};
    const colorId = data.colorId || config.defaultColor;
    const photoName = data.photoFile ? data.photoFile.name : '';
    const message = data.message || customMessage(colorId, photoName);
    const url = waUrl(message);
    const files = [];

    if (data.layoutBlob) {
      const layoutName = data.layoutFileName || 'se-vira-camisa-' + config.getColor(colorId).id + '.png';
      files.push(
        new File([data.layoutBlob], layoutName, {
          type: data.layoutBlob.type || 'image/png',
          lastModified: Date.now()
        })
      );
    }
    if (data.photoFile) files.push(data.photoFile);

    if (files.length && typeof navigator.share === 'function') {
      let canShareFiles = false;
      try {
        canShareFiles =
          typeof navigator.canShare === 'function' ? navigator.canShare({ files: files }) : false;
      } catch (err) {
        canShareFiles = false;
      }
      if (canShareFiles) {
        try {
          await navigator.share({
            files: files,
            text: message,
            title: data.title || 'Personalização Se Vira'
          });
          return { mode: 'share', status: 'shared', url: url, message: message };
        } catch (err) {
          if (err && (err.name === 'AbortError' || err.name === 'NotAllowedError')) {
            if (err.name === 'AbortError') {
              return { mode: 'share', status: 'cancelled', url: url, message: message };
            }
          }
          /* qualquer outra falha cai no fallback abaixo */
        }
      }
    }

    return { mode: 'fallback', status: 'fallback', url: url, message: message };
  }

  SV.order = {
    icon: ICON_WHATSAPP,
    phone: phone,
    waUrl: waUrl,
    genericUrl: genericUrl,
    productMessage: productMessage,
    customMessage: customMessage,
    productUrl: productUrl,
    customUrl: customUrl,
    downloadBlob: downloadBlob,
    copyMessage: copyMessage,
    sendCustomization: sendCustomization
  };
})();
