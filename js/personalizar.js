/* ==========================================================================
   Se Vira — Página Personalizar: cor, upload local, prévia em SVG,
   ajustes de layout e envio para o WhatsApp
   ========================================================================== */

(function () {
  'use strict';

  const SV = (window.SV = window.SV || {});
  const config = window.SE_VIRA_CONFIG;
  const order = SV.order;
  const ui = SV.ui;
  const mockup = SV.mockup;
  if (!config || !order || !ui || !mockup) return;

  const state = {
    colorId: config.defaultColor,
    photoFile: null,
    photoName: '',
    photoHref: '',
    photoWidth: 0,
    photoHeight: 0,
    view: { offsetX: 0, offsetY: 0, scale: 1, rotation: 0 },
    dragging: false,
    dragPointerId: null,
    dragStart: null,
    busy: false,
    resultMessage: ''
  };

  const els = {};

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = function () {
        resolve(img);
      };
      img.onerror = function () {
        reject(new Error('Não foi possível carregar a imagem.'));
      };
      img.src = src;
    });
  }

  function acceptedType(file) {
    if (!file) return false;
    if (config.acceptedImageTypes.indexOf(file.type) !== -1) return true;
    if (file.type) return false;
    return /\.(jpe?g|png|webp)$/i.test(file.name || '');
  }

  async function normalizeImage(file) {
    const maxDim = 2000;
    let drawable = null;
    let objectUrl = null;
    let width = 0;
    let height = 0;

    try {
      if (typeof createImageBitmap === 'function') {
        try {
          drawable = await createImageBitmap(file, { imageOrientation: 'from-image' });
          width = drawable.width;
          height = drawable.height;
        } catch (err) {
          drawable = null;
        }
      }
      if (!drawable) {
        objectUrl = URL.createObjectURL(file);
        const img = await loadImage(objectUrl);
        drawable = img;
        width = img.naturalWidth || img.width;
        height = img.naturalHeight || img.height;
      }
      if (!width || !height) throw new Error('Imagem inválida.');

      const ratio = Math.min(1, maxDim / Math.max(width, height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas indisponível.');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(drawable, 0, 0, canvas.width, canvas.height);

      let mime = 'image/jpeg';
      if (file.type === 'image/png') mime = 'image/png';
      else if (file.type === 'image/webp') mime = 'image/webp';
      let dataUrl;
      try {
        dataUrl = canvas.toDataURL(mime, mime === 'image/png' ? undefined : 0.92);
      } catch (err) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      }
      if (!dataUrl || dataUrl.indexOf('data:image/') !== 0) throw new Error('Falha ao converter imagem.');

      return { dataUrl: dataUrl, width: canvas.width, height: canvas.height };
    } finally {
      if (drawable && typeof drawable.close === 'function') {
        try {
          drawable.close();
        } catch (err) {
          /* ignora */
        }
      }
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  }

  function showError(message) {
    if (!els.error) return;
    els.error.textContent = message || '';
    els.error.hidden = !message;
  }

  function invalidateResult() {
    if (els.result) els.result.hidden = true;
    if (els.sbResult) els.sbResult.hidden = true;
    state.sbResult = null;
  }

  function photoDescriptor() {
    if (!state.photoHref) return null;
    return {
      href: state.photoHref,
      width: state.photoWidth,
      height: state.photoHeight
    };
  }

  function clampView() {
    if (!state.photoHref) return;
    const calc = mockup.calculatePhoto(
      { width: state.photoWidth, height: state.photoHeight },
      { offsetX: 0, offsetY: 0, scale: state.view.scale, rotation: 0 }
    );
    const print = mockup.PRINT;
    const visible = 70;
    const maxDx = Math.max(0, (calc.width + print.width) / 2 - visible);
    const maxDy = Math.max(0, (calc.height + print.height) / 2 - visible);
    state.view.offsetX = Math.max(-maxDx, Math.min(maxDx, state.view.offsetX));
    state.view.offsetY = Math.max(-maxDy, Math.min(maxDy, state.view.offsetY));
  }

  function renderPreviewFull() {
    if (!els.preview) return;
    const color = config.getColor(state.colorId);
    els.preview.innerHTML = mockup.buildShirtSvg({
      color: color,
      photo: photoDescriptor(),
      view: state.view,
      guides: true
    });
    els.preview.classList.toggle('has-photo', !!state.photoHref);
    els.preview.setAttribute(
      'aria-label',
      state.photoHref
        ? 'Prévia da camiseta ' + color.nome.toLowerCase() + ' com sua foto. Arraste para mover ou use as setas do teclado.'
        : 'Prévia da camiseta ' + color.nome.toLowerCase() + '. Envie uma foto para começar.'
    );
  }

  function syncPhotoTransform() {
    if (!els.preview || !state.photoHref) return;
    const image = els.preview.querySelector('svg image');
    if (!image) {
      renderPreviewFull();
      return;
    }
    const calc = mockup.calculatePhoto(
      { width: state.photoWidth, height: state.photoHeight },
      state.view
    );
    image.setAttribute('x', String(calc.x));
    image.setAttribute('y', String(calc.y));
    image.setAttribute('width', String(calc.width));
    image.setAttribute('height', String(calc.height));
    image.setAttribute(
      'transform',
      'rotate(' + calc.rotation + ' ' + calc.cx + ' ' + calc.cy + ')'
    );
  }

  function updateUI() {
    const color = config.getColor(state.colorId);
    const hasPhoto = !!state.photoHref;

    if (els.previewColor) els.previewColor.textContent = color.nome;
    if (els.colorText) els.colorText.textContent = color.nome + ' selecionado.';
    if (els.adjust) els.adjust.hidden = !hasPhoto;
    if (els.downloadBtn) els.downloadBtn.disabled = !hasPhoto || state.busy;
    if (els.sendBtn) els.sendBtn.disabled = !hasPhoto || state.busy;
    if (els.uploadLabel) els.uploadLabel.textContent = hasPhoto ? 'Trocar foto' : 'Enviar foto';
    if (els.fileRow) els.fileRow.hidden = !hasPhoto;
    if (els.fileName) els.fileName.textContent = state.photoName;
    if (els.sendHint) {
      els.sendHint.textContent = hasPhoto
        ? SV.supabaseOrder && SV.supabaseOrder.isEnabled()
          ? 'O layout e a foto são salvos com segurança; você só confirma o envio no WhatsApp.'
          : 'O layout é gerado na hora e enviado junto com sua foto.'
        : 'Envie uma foto para liberar o envio.';
    }
    if (els.scale && els.scaleOutput) {
      els.scale.value = String(Math.round(state.view.scale * 100));
      els.scaleOutput.textContent = Math.round(state.view.scale * 100) + '%';
    }
    if (els.rotate && els.rotateOutput) {
      els.rotate.value = String(Math.round(state.view.rotation));
      els.rotateOutput.textContent = Math.round(state.view.rotation) + '°';
    }
  }

  function setBusy(busy, label) {
    state.busy = !!busy;
    if (els.sendLabel) {
      els.sendLabel.textContent = state.busy
        ? label || 'Preparando layout...'
        : 'Enviar pedido no WhatsApp';
    }
    updateUI();
  }

  function setSendLabel(label) {
    if (els.sendLabel && state.busy) els.sendLabel.textContent = label;
  }

  function resetView() {
    state.view.offsetX = 0;
    state.view.offsetY = 0;
    state.view.scale = 1;
    state.view.rotation = 0;
  }

  function setColor(colorId) {
    const next = config.getColor(colorId).id;
    if (next === state.colorId) return;
    state.colorId = next;
    invalidateResult();
    renderPreviewFull();
    updateUI();
  }

  async function handleFile(file) {
    if (!file) return;
    showError('');

    if (!acceptedType(file)) {
      showError('Formato não aceito. Envie uma imagem JPG, PNG ou WebP.');
      return;
    }
    if (file.size > config.maxPhotoBytes) {
      showError('Essa foto tem ' + (file.size / 1024 / 1024).toFixed(1) + ' MB. O limite é 15 MB.');
      return;
    }

    if (els.uploadLabel) els.uploadLabel.textContent = 'Processando...';

    try {
      const normalized = await normalizeImage(file);
      state.photoFile = file;
      state.photoName = file.name || 'minha-foto';
      state.photoHref = normalized.dataUrl;
      state.photoWidth = normalized.width;
      state.photoHeight = normalized.height;
      resetView();
      invalidateResult();
      renderPreviewFull();
      updateUI();
    } catch (err) {
      showError('Não foi possível ler essa imagem. Tente outro arquivo JPG, PNG ou WebP.');
      updateUI();
    }
  }

  function removePhoto() {
    state.photoFile = null;
    state.photoName = '';
    state.photoHref = '';
    state.photoWidth = 0;
    state.photoHeight = 0;
    resetView();
    showError('');
    invalidateResult();
    renderPreviewFull();
    updateUI();
    if (els.photoInput) els.photoInput.value = '';
  }

  async function exportLayout() {
    if (!state.photoHref) throw new Error('Envie uma foto primeiro.');
    const color = config.getColor(state.colorId);
    const svg = mockup.buildShirtSvg({
      color: color,
      photo: photoDescriptor(),
      view: state.view,
      guides: false
    });
    const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);

    try {
      const img = await loadImage(svgUrl);
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 1500;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas indisponível.');
      ctx.fillStyle = '#ece9e3';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise(function (resolve, reject) {
        canvas.toBlob(
          function (result) {
            if (result) resolve(result);
            else reject(new Error('Falha ao gerar PNG.'));
          },
          'image/png'
        );
      });

      return {
        blob: blob,
        fileName: 'se-vira-camisa-' + color.id + '.png'
      };
    } finally {
      URL.revokeObjectURL(svgUrl);
    }
  }

  async function handleDownload() {
    if (!state.photoHref || state.busy) return;
    setBusy(true);
    try {
      const layout = await exportLayout();
      order.downloadBlob(layout.blob, layout.fileName);
      ui.toast('Layout baixado: ' + layout.fileName);
    } catch (err) {
      showError('Não foi possível gerar o layout. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  function showFallback(url, message, fileName) {
    if (!els.result) return;
    state.resultMessage = message;
    if (els.sbResult) els.sbResult.hidden = true;
    if (els.sendManual) els.sendManual.hidden = true;
    if (els.resultWa) els.resultWa.setAttribute('href', url);
    if (els.resultFile) els.resultFile.textContent = fileName;
    els.result.hidden = false;
    try {
      els.result.scrollIntoView({
        behavior: ui.prefersReduced() ? 'auto' : 'smooth',
        block: 'nearest'
      });
    } catch (err) {
      /* ignora */
    }
  }

  function showSupabaseResult(result) {
    if (!els.sbResult) return;
    if (els.sbWa) els.sbWa.setAttribute('href', result.waUrl || '#');
    if (els.sbLink) els.sbLink.setAttribute('href', result.pedidoUrl || '#');
    if (els.result) els.result.hidden = true;
    els.sbResult.hidden = false;
    if (els.sendManual) els.sendManual.hidden = true;
    try {
      els.sbResult.scrollIntoView({
        behavior: ui.prefersReduced() ? 'auto' : 'smooth',
        block: 'nearest'
      });
    } catch (err) {
      /* ignora */
    }
  }

  function copySupabaseMessage() {
    const message =
      state.sbResult && state.sbResult.message
        ? state.sbResult.message
        : order.customMessage(state.colorId, state.photoName);
    order.copyMessage(message).then(function (ok) {
      if (ok) {
        ui.toast('Mensagem copiada.');
      } else {
        try {
          window.prompt('Copie a mensagem para o WhatsApp:', message);
        } catch (err) {
          ui.toast(message);
        }
      }
    });
  }

  async function handleSupabaseSend() {
    if (!state.photoHref || state.busy) return;
    showError('');
    invalidateResult();
    setBusy(true, 'Gerando layout...');
    try {
      const layout = await exportLayout();
      const color = config.getColor(state.colorId);
      setSendLabel('Preparando envio...');
      const result = await SV.supabaseOrder.createOrder({
        layoutBlob: layout.blob,
        layoutFileName: layout.fileName,
        photoFile: state.photoFile,
        colorId: color.id,
        photoName: state.photoName,
        onProgress: function (ev) {
          if (!ev) return;
          if (ev.stage === 'iniciando') setSendLabel('Preparando envio...');
          else if (ev.stage === 'enviando') {
            const pct = Math.round(Math.max(0, Math.min(1, ev.percent || 0)) * 100);
            setSendLabel('Enviando arquivos... ' + pct + '%');
          } else if (ev.stage === 'finalizando') setSendLabel('Preparando link...');
          else setSendLabel('Quase pronto...');
        }
      });
      state.sbResult = result;
      state.resultMessage = result.message;
      showSupabaseResult(result);
      ui.toast('Pedido pronto. Abra o WhatsApp para enviar.');
    } catch (err) {
      const message =
        err && err.message
          ? err.message
          : 'Não foi possível enviar os arquivos para o servidor.';
      showError(message + ' Tente novamente ou use o envio manual.');
      if (els.sendManual) els.sendManual.hidden = false;
    } finally {
      setBusy(false);
    }
  }

  async function handleLegacySend() {
    if (!state.photoHref || state.busy) return;
    showError('');
    if (els.sbResult) els.sbResult.hidden = true;
    setBusy(true, 'Preparando layout...');
    try {
      const layout = await exportLayout();
      const color = config.getColor(state.colorId);
      const message = order.customMessage(color.id, state.photoName);
      const result = await order.sendCustomization({
        layoutBlob: layout.blob,
        layoutFileName: layout.fileName,
        photoFile: state.photoFile,
        colorId: color.id,
        message: message,
        title: 'Personalização Se Vira'
      });

      if (result.status === 'shared') {
        if (els.result) els.result.hidden = true;
        ui.toast('Layout e foto enviados para o compartilhamento.');
        return;
      }
      if (result.status === 'cancelled') return;

      try {
        order.downloadBlob(layout.blob, layout.fileName);
      } catch (err) {
        /* o botão “Baixar layout novamente” continua disponível */
      }
      showFallback(result.url, message, layout.fileName);
      ui.toast('Layout baixado. Abra o WhatsApp para enviar.');
    } catch (err) {
      showError('Não foi possível preparar o layout. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  function handleSend() {
    if (SV.supabaseOrder && SV.supabaseOrder.isEnabled()) return handleSupabaseSend();
    return handleLegacySend();
  }

  function handleManualSend() {
    if (state.busy || !state.photoHref) return;
    return handleLegacySend();
  }

  async function handleDownloadAgain() {
    if (state.busy || !state.photoHref) return;
    setBusy(true);
    try {
      const layout = await exportLayout();
      order.downloadBlob(layout.blob, layout.fileName);
      ui.toast('Layout baixado novamente.');
    } catch (err) {
      showError('Não foi possível gerar o layout. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  function copyResultMessage() {
    const message = state.resultMessage || order.customMessage(state.colorId, state.photoName);
    order.copyMessage(message).then(function (ok) {
      if (ok) {
        ui.toast('Mensagem copiada.');
      } else {
        try {
          window.prompt('Copie a mensagem para o WhatsApp:', message);
        } catch (err) {
          ui.toast(message);
        }
      }
    });
  }

  function onPointerDown(event) {
    if (!state.photoHref) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    state.dragging = true;
    state.dragPointerId = event.pointerId;
    state.dragStart = {
      x: event.clientX,
      y: event.clientY,
      offsetX: state.view.offsetX,
      offsetY: state.view.offsetY
    };
    els.preview.classList.add('is-dragging');
    try {
      els.preview.setPointerCapture(event.pointerId);
    } catch (err) {
      /* ignora */
    }
    try {
      els.preview.focus({ preventScroll: true });
    } catch (err) {
      /* ignora */
    }
    event.preventDefault();
  }

  function onPointerMove(event) {
    if (!state.dragging || event.pointerId !== state.dragPointerId || !state.dragStart) return;
    const rect = els.preview.getBoundingClientRect();
    if (!rect.width) return;
    const unit = 1000 / rect.width;
    state.view.offsetX = state.dragStart.offsetX + (event.clientX - state.dragStart.x) * unit;
    state.view.offsetY = state.dragStart.offsetY + (event.clientY - state.dragStart.y) * unit;
    clampView();
    syncPhotoTransform();
    invalidateResult();
    event.preventDefault();
  }

  function endDrag(event) {
    if (!state.dragging) return;
    if (event && state.dragPointerId != null && event.pointerId !== state.dragPointerId) return;
    state.dragging = false;
    state.dragStart = null;
    els.preview.classList.remove('is-dragging');
    if (state.dragPointerId != null) {
      try {
        els.preview.releasePointerCapture(state.dragPointerId);
      } catch (err) {
        /* ignora */
      }
    }
    state.dragPointerId = null;
    clampView();
    syncPhotoTransform();
  }

  function init() {
    els.preview = document.querySelector('[data-preview]');
    els.previewColor = document.querySelector('[data-preview-color]');
    els.colorOptions = document.querySelector('[data-color-options]');
    els.colorText = document.querySelector('[data-color-text]');
    els.photoInput = document.querySelector('[data-photo-input]');
    els.dropzone = document.querySelector('[data-dropzone]');
    els.uploadLabel = document.querySelector('[data-upload-label]');
    els.fileRow = document.querySelector('[data-file-row]');
    els.fileName = document.querySelector('[data-file-name]');
    els.removePhoto = document.querySelector('[data-remove-photo]');
    els.error = document.querySelector('[data-photo-error]');
    els.adjust = document.querySelector('[data-adjust-card]');
    els.scale = document.querySelector('[data-scale]');
    els.scaleOutput = document.querySelector('[data-scale-output]');
    els.rotate = document.querySelector('[data-rotate]');
    els.rotateOutput = document.querySelector('[data-rotate-output]');
    els.center = document.querySelector('[data-center]');
    els.downloadBtn = document.querySelector('[data-download-layout]');
    els.sendBtn = document.querySelector('[data-send]');
    els.sendLabel = document.querySelector('[data-send-label]');
    els.sendHint = document.querySelector('[data-send-hint]');
    els.waDirect = document.querySelector('[data-wa-direct]');
    els.result = document.querySelector('[data-result]');
    els.resultWa = document.querySelector('[data-result-wa]');
    els.resultFile = document.querySelector('[data-result-file]');
    els.resultDownload = document.querySelector('[data-result-download]');
    els.copyMessage = document.querySelector('[data-copy-message]');
    els.sbResult = document.querySelector('[data-sb-result]');
    els.sbWa = document.querySelector('[data-sb-wa]');
    els.sbLink = document.querySelector('[data-sb-link]');
    els.sbCopy = document.querySelector('[data-sb-copy]');
    els.sbManual = document.querySelector('[data-sb-manual]');
    els.sendManual = document.querySelector('[data-send-manual]');

    if (!els.preview || !els.colorOptions || !els.photoInput) return;

    els.colorOptions.innerHTML = ui.colorOptionsHtml('custom-color', state.colorId);
    els.colorOptions.addEventListener('change', function (event) {
      if (event.target && event.target.name === 'custom-color') setColor(event.target.value);
    });

    if (els.waDirect) {
      const helpMsg = SV.whatsappMessages;
      els.waDirect.setAttribute(
        'href',
        order.waUrl(
          helpMsg && typeof helpMsg.customHelp === 'function'
            ? helpMsg.customHelp()
            : 'Olá! Quero personalizar uma camiseta. Pode me ajudar?'
        )
      );
    }
    if (els.resultWa) {
      els.resultWa.setAttribute('href', order.customUrl(state.colorId, ''));
    }

    els.photoInput.addEventListener('change', function () {
      const file = els.photoInput.files && els.photoInput.files[0];
      els.photoInput.value = '';
      handleFile(file);
    });

    if (els.dropzone) {
      ['dragenter', 'dragover'].forEach(function (type) {
        els.dropzone.addEventListener(type, function (event) {
          event.preventDefault();
          els.dropzone.classList.add('is-dragover');
        });
      });
      els.dropzone.addEventListener('dragleave', function (event) {
        if (event.relatedTarget && els.dropzone.contains(event.relatedTarget)) return;
        els.dropzone.classList.remove('is-dragover');
      });
      els.dropzone.addEventListener('drop', function (event) {
        event.preventDefault();
        els.dropzone.classList.remove('is-dragover');
        const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
        handleFile(file);
      });
    }

    if (els.removePhoto) els.removePhoto.addEventListener('click', removePhoto);

    if (els.scale) {
      els.scale.addEventListener('input', function () {
        state.view.scale = Math.max(0.3, Math.min(2.2, Number(els.scale.value) / 100 || 1));
        if (els.scaleOutput) els.scaleOutput.textContent = Math.round(state.view.scale * 100) + '%';
        clampView();
        syncPhotoTransform();
        invalidateResult();
      });
    }

    if (els.rotate) {
      els.rotate.addEventListener('input', function () {
        state.view.rotation = Math.max(-180, Math.min(180, Number(els.rotate.value) || 0));
        if (els.rotateOutput) els.rotateOutput.textContent = Math.round(state.view.rotation) + '°';
        syncPhotoTransform();
        invalidateResult();
      });
    }

    if (els.center) {
      els.center.addEventListener('click', function () {
        if (!state.photoHref) return;
        state.view.offsetX = 0;
        state.view.offsetY = 0;
        syncPhotoTransform();
        invalidateResult();
      });
    }

    if (els.downloadBtn) els.downloadBtn.addEventListener('click', handleDownload);
    if (els.sendBtn) els.sendBtn.addEventListener('click', handleSend);
    if (els.resultDownload) els.resultDownload.addEventListener('click', handleDownloadAgain);
    if (els.copyMessage) els.copyMessage.addEventListener('click', copyResultMessage);
    if (els.sendManual) els.sendManual.addEventListener('click', handleManualSend);
    if (els.sbCopy) els.sbCopy.addEventListener('click', copySupabaseMessage);
    if (els.sbManual) els.sbManual.addEventListener('click', handleManualSend);

    els.preview.addEventListener('pointerdown', onPointerDown);
    els.preview.addEventListener('pointermove', onPointerMove);
    els.preview.addEventListener('pointerup', endDrag);
    els.preview.addEventListener('pointercancel', endDrag);
    els.preview.addEventListener('lostpointercapture', endDrag);

    els.preview.addEventListener('keydown', function (event) {
      if (!state.photoHref) return;
      const step = event.shiftKey ? 25 : 10;
      let handled = true;
      if (event.key === 'ArrowLeft') state.view.offsetX -= step;
      else if (event.key === 'ArrowRight') state.view.offsetX += step;
      else if (event.key === 'ArrowUp') state.view.offsetY -= step;
      else if (event.key === 'ArrowDown') state.view.offsetY += step;
      else handled = false;
      if (!handled) return;
      event.preventDefault();
      clampView();
      syncPhotoTransform();
      invalidateResult();
    });

    renderPreviewFull();
    updateUI();
  }

  ready(init);
})();
