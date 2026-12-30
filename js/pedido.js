/* ==========================================================================
   Se Vira — Visualização de pedido personalizado (pedido.html?p=token)
   ========================================================================== */

(function () {
  'use strict';

  const SV = (window.SV = window.SV || {});
  const config = window.SE_VIRA_CONFIG || {};
  const els = {};

  function byId(selector) {
    return document.querySelector(selector);
  }

  function tokenFromUrl() {
    try {
      return (new URLSearchParams(window.location.search).get('p') || '').trim();
    } catch (err) {
      return '';
    }
  }

  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    try {
      return new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }).format(date);
    } catch (err) {
      return date.toLocaleString('pt-BR');
    }
  }

  function colorLabel(value) {
    if (config.getColor) return config.getColor(value).nome;
    const raw = String(value || '');
    return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : '—';
  }

  function showState(state) {
    if (els.loading) els.loading.hidden = state !== 'loading';
    if (els.error) els.error.hidden = state !== 'error';
    if (els.content) els.content.hidden = state !== 'success';
  }

  function showError(title, message, canRetry) {
    if (els.errorTitle) els.errorTitle.textContent = title;
    if (els.errorText) els.errorText.textContent = message;
    if (els.retry) els.retry.hidden = !canRetry;
    showState('error');
  }

  function renderOrder(order) {
    if (!order) {
      showError('Pedido não encontrado', 'O link pode estar incompleto ou incorreto.', false);
      return;
    }
    if (els.code) els.code.textContent = order.code || '—';
    if (els.color) els.color.textContent = colorLabel(order.cor);
    if (els.fileName) {
      els.fileName.textContent = order.fotoNome || '—';
      els.fileName.title = order.fotoNome || '';
    }
    if (els.date) els.date.textContent = formatDate(order.createdAt);

    if (els.layoutImg) {
      els.layoutImg.src = order.layoutUrl;
      els.layoutImg.alt = 'Layout da camiseta personalizada — pedido ' + (order.code || '');
    }
    if (els.photoImg) {
      els.photoImg.src = order.fotoUrl;
      els.photoImg.alt = 'Foto original enviada' + (order.fotoNome ? ': ' + order.fotoNome : '');
    }

    if (els.layoutDownload) {
      els.layoutDownload.href = order.layoutUrl;
      els.layoutDownload.setAttribute('download', order.layoutFileName || 'se-vira-layout.png');
      const label = els.layoutDownload.querySelector('span');
      if (label) label.textContent = 'Baixar layout';
    }
    if (els.photoDownload) {
      els.photoDownload.href = order.fotoUrl;
      els.photoDownload.setAttribute('download', order.fotoFileName || 'se-vira-foto.jpg');
      const label = els.photoDownload.querySelector('span');
      if (label) label.textContent = 'Baixar foto original';
    }

    showState('success');
    document.title = 'Pedido ' + (order.code || '') + ' — Se Vira';
  }

  async function load() {
    const token = tokenFromUrl();
    if (!token) {
      showError(
        'Link incompleto',
        'O endereço não contém o código do pedido. Peça um novo link para a Se Vira.',
        false
      );
      return;
    }
    if (!SV.supabaseApi || !SV.supabaseApi.isEnabled()) {
      showError(
        'Integração indisponível',
        'A visualização de pedidos ainda não está configurada neste site. Fale com a Se Vira pelo WhatsApp.',
        false
      );
      return;
    }

    showState('loading');
    try {
      const response = await SV.supabaseApi.callFunction('pedido', {
        action: 'consultar',
        token: token
      });
      renderOrder(response && response.pedido ? response.pedido : null);
    } catch (err) {
      const code = err && err.code;
      const status = err && err.status;
      if (status === 410 || code === 'EXPIRED') {
        showError(
          'Este link expirou',
          'Os pedidos personalizados ficam disponíveis por 30 dias. Solicite um novo envio pelo WhatsApp.',
          false
        );
      } else if (code === 'FUNCTION_NOT_FOUND' || code === 'NOT_CONFIGURED') {
        showError(
          'Visualização ainda não ativada',
          'O serviço de pedidos personalizados ainda não foi ativado neste site. Fale com a Se Vira pelo WhatsApp.',
          false
        );
      } else if (status === 404 || code === 'NOT_FOUND') {
        showError(
          'Pedido não encontrado',
          'Confira se o link foi copiado por completo ou solicite um novo envio.',
          false
        );
      } else if (status === 409 || code === 'NOT_READY') {
        showError(
          'Pedido ainda sendo processado',
          'Aguarde alguns instantes e tente novamente.',
          true
        );
      } else {
        showError(
          'Não foi possível carregar o pedido',
          (err && err.message) || 'Verifique sua conexão e tente novamente.',
          true
        );
      }
    }
  }

  function init() {
    els.loading = byId('[data-pedido-loading]');
    els.error = byId('[data-pedido-error]');
    els.errorTitle = byId('[data-pedido-error-title]');
    els.errorText = byId('[data-pedido-error-text]');
    els.retry = byId('[data-pedido-retry]');
    els.content = byId('[data-pedido-content]');
    els.code = byId('[data-pedido-code]');
    els.color = byId('[data-pedido-color]');
    els.fileName = byId('[data-pedido-filename]');
    els.date = byId('[data-pedido-date]');
    els.layoutImg = byId('[data-pedido-layout-img]');
    els.photoImg = byId('[data-pedido-photo-img]');
    els.layoutDownload = byId('[data-pedido-layout-download]');
    els.photoDownload = byId('[data-pedido-photo-download]');
    if (els.retry) els.retry.addEventListener('click', load);
    load();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
