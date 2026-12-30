/* ==========================================================================
   Se Vira — Página Catálogo: busca, filtros, ordenação, URL e modal
   ========================================================================== */

(function () {
  'use strict';

  const SV = (window.SV = window.SV || {});
  const catalog = SV.catalog;
  const ui = SV.ui;
  const config = window.SE_VIRA_CONFIG;
  const order = SV.order;
  if (!catalog || !ui) return;

  const VIEW_KEY = 'se-vira:view';
  const SIZES = config && Array.isArray(config.sizes) ? config.sizes : ['P', 'M', 'G', 'GG'];
  const MAX_QTY = config && Number(config.maxQty) ? Number(config.maxQty) : 99;
  const state = {
    category: '',
    query: '',
    order: 'recentes',
    stampId: null,
    view: 'grid',
    color: config ? config.defaultColor : 'branco',
    size: config && config.defaultSize ? config.defaultSize : 'P',
    qty: 1,
    sheetExpanded: false
  };
  const els = {};
  let filtered = [];
  let dialog = null;
  let sizeGuideDialog = null;
  let modalOpen = false;
  let sheetDrag = null;
  let originEl = null;
  let modalOriginStampId = null;
  let gallery = { item: null, index: 0, zoom: false };
  let galleryToken = 0;
  let searchTimer = null;
  let supportsModal = false;
  let touchStartX = null;
  let touchStartY = null;
  let photoSwiped = false;

  function readView() {
    try {
      const stored = window.localStorage.getItem(VIEW_KEY);
      return stored === 'list' ? 'list' : 'grid';
    } catch (err) {
      return 'grid';
    }
  }

  function saveView(view) {
    try {
      window.localStorage.setItem(VIEW_KEY, view);
    } catch (err) {
      /* file:// ou navegador sem localStorage: preferência só em memória */
    }
  }

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  /* ---------- URL ---------- */

  function readParams() {
    const params = new URLSearchParams(window.location.search);
    let category = (params.get('categoria') || '').trim().toLowerCase();
    if (category === 'todas') category = '';
    if (category && !catalog.getCategoryBySlug(category)) category = '';

    let query = (params.get('busca') || '').replace(/\s+/g, ' ').trim().slice(0, 120);

    let order = (params.get('ordem') || '').trim().toLowerCase();
    if (order !== 'az' && order !== 'za') order = 'recentes';

    const stamp = (params.get('estampa') || '').trim();

    return { category: category, query: query, order: order, stamp: stamp };
  }

  function buildUrl() {
    const params = new URLSearchParams();
    if (state.category) params.set('categoria', state.category);
    const query = state.query.trim();
    if (query) params.set('busca', query);
    if (state.order === 'az' || state.order === 'za') params.set('ordem', state.order);
    if (state.stampId) params.set('estampa', state.stampId);
    const queryString = params.toString();
    return window.location.pathname + (queryString ? '?' + queryString : '');
  }

  function writeUrl(mode) {
    const url = buildUrl();
    try {
      if (mode === 'push') {
        window.history.pushState({ svCatalog: true }, '', url);
      } else {
        window.history.replaceState({ svCatalog: true }, '', url);
      }
      return true;
    } catch (err) {
      /* file:// pode bloquear History API; o estado da página continua funcionando */
      return false;
    }
  }

  /* ---------- Filtros, chips e renderização ---------- */

  function buildChips() {
    if (!els.chips) return;
    const chips = [];
    chips.push(
      '<button type="button" class="chip" data-category="" aria-pressed="false">Todas <span class="chip__count">' +
        catalog.stats.items +
        '</span></button>'
    );
    catalog.categoriesWithItems.forEach(function (cat) {
      chips.push(
        '<button type="button" class="chip" data-category="' +
          ui.escapeAttr(cat.slug) +
          '" aria-pressed="false">' +
          ui.escapeHtml(cat.name) +
          ' <span class="chip__count">' +
          cat.count +
          '</span></button>'
      );
    });
    els.chips.innerHTML = chips.join('');
  }

  function syncChips() {
    if (!els.chips) return;
    const buttons = els.chips.querySelectorAll('.chip');
    Array.prototype.forEach.call(buttons, function (btn) {
      const slug = btn.getAttribute('data-category') || '';
      const active = slug === '' ? state.category === '' : state.category === slug;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function applyViewClass() {
    if (!els.grid) return;
    const isList = state.view === 'list';
    els.grid.classList.toggle('stamp-grid--list', isList);
    els.grid.setAttribute('data-view', state.view);
    if (els.viewBtns) {
      Array.prototype.forEach.call(els.viewBtns, function (btn) {
        const view = btn.getAttribute('data-view-btn');
        btn.setAttribute('aria-pressed', view === state.view ? 'true' : 'false');
      });
    }
  }

  function setView(view, options) {
    const next = view === 'list' ? 'list' : 'grid';
    if (next === state.view) return;
    const opts = options || {};
    state.view = next;
    saveView(next);
    applyViewClass();
    if (opts.animate !== false && els.grid) {
      ui.animateCards(els.grid.querySelectorAll('.stamp-card'), {
        step: 14,
        duration: 280,
        maxStagger: 8
      });
    }
  }

  function renderGrid(options) {
    if (!els.grid) return;
    const opts = options || {};
    els.grid.innerHTML = filtered
      .map(function (item) {
        return ui.stampCardHtml(item);
      })
      .join('');
    els.grid.hidden = filtered.length === 0;
    applyViewClass();
    ui.bindImages(els.grid);
    if (opts.animate) {
      ui.animateCards(els.grid.querySelectorAll('.stamp-card'));
    }
  }

  function updateResults() {
    if (!els.results) return;
    els.results.innerHTML =
      'Mostrando <strong>' +
      filtered.length +
      '</strong> de ' +
      catalog.stats.items +
      ' estampas';
  }

  function updateEmptyState() {
    if (!els.empty) return;
    if (filtered.length > 0) {
      els.empty.hidden = true;
      return;
    }

    const cat = state.category ? catalog.getCategoryBySlug(state.category) : null;
    const q = state.query.trim();
    let title = 'Nenhuma estampa encontrada';
    let text = 'Ajuste a busca ou os filtros para explorar outras estampas do catálogo.';

    if (cat && cat.count === 0) {
      title = 'Nenhuma estampa publicada em “' + cat.name + '”';
      if (q) {
        text =
          'A categoria “' +
          cat.name +
          '” ainda não tem estampas publicadas e o termo “' +
          q +
          '” não retornou resultados. Limpe os filtros para ver o catálogo completo.';
      } else {
        text =
          'Essa categoria está cadastrada, mas ainda não tem estampas publicadas. Explore as outras categorias ou limpe os filtros.';
      }
    } else if (q) {
      let where = '';
      if (cat) where = ' na categoria ' + cat.name;
      title = 'Nenhuma estampa encontrada';
      text =
        'Não encontramos estampas para “' +
        q +
        '”' +
        where +
        '. Tente outro termo ou limpe os filtros.';
    } else if (cat) {
      title = 'Nenhuma estampa encontrada em “' + cat.name + '”';
      text = 'Ajuste os filtros para ver outras estampas do catálogo.';
    }

    if (els.emptyTitle) els.emptyTitle.textContent = title;
    if (els.emptyText) els.emptyText.textContent = text;
    els.empty.hidden = false;
  }

  function applyAndSync(urlMode, options) {
    const opts = options || {};
    filtered = catalog.filterItems({
      category: state.category,
      query: state.query,
      order: state.order
    });
    renderGrid({ animate: opts.animate !== false });
    updateResults();
    syncChips();
    updateEmptyState();
    if (urlMode) writeUrl(urlMode);
  }

  function resetFilters() {
    state.category = '';
    state.query = '';
    state.order = 'recentes';
    if (els.search) els.search.value = '';
    if (els.sort) els.sort.value = 'recentes';
    applyAndSync('replace');
    if (els.search) {
      try {
        els.search.focus({ preventScroll: true });
      } catch (err) {
        els.search.focus();
      }
    }
  }

  /* ---------- Modal e galeria ---------- */

  function renderOrderColors() {
    if (!els.orderColors || !ui.colorOptionsHtml) return;
    els.orderColors.innerHTML = ui.colorOptionsHtml('stamp-color', state.color);
  }

  function updateOrderLink() {
    if (!gallery.item || !els.orderWhatsapp) return;
    const extra = { size: state.size, qty: state.qty };
    const url =
      order && typeof order.productUrl === 'function'
        ? order.productUrl(gallery.item, state.color, extra)
        : 'https://wa.me/5519999692598';
    els.orderWhatsapp.setAttribute('href', url);
    if (order && typeof order.productMessage === 'function' && els.orderWhatsapp) {
      els.orderWhatsapp.setAttribute(
        'aria-label',
        'Pedir ' +
          gallery.item.displayName +
          ' no WhatsApp — cor ' +
          config.getColor(state.color).nome +
          ', tamanho ' +
          state.size
      );
    }
  }

  function renderProductInfo(item) {
    const info = SV.productInfo;
    if (!info || !item) return;
    if (els.productTitle) els.productTitle.textContent = info.INFO_TITLE;
    if (els.productDesc) els.productDesc.textContent = info.getDescription(item);
    if (els.productSpecs) {
      const specs = info.getCharacteristics(item);
      els.productSpecs.innerHTML = specs
        .map(function (entry) {
          return (
            '<li><span class="product-specs__label">' +
            ui.escapeHtml(entry.label) +
            '</span><span class="product-specs__value">' +
            ui.escapeHtml(entry.value) +
            '</span></li>'
          );
        })
        .join('');
    }
  }

  function syncBuyControls() {
    if (els.qtyVal) els.qtyVal.textContent = String(state.qty);
    if (els.qtyDec) els.qtyDec.disabled = state.qty <= 1;
    if (els.qtyInc) els.qtyInc.disabled = state.qty >= MAX_QTY;
    if (els.orderSizes) {
      const inputs = els.orderSizes.querySelectorAll('input[name="stamp-size"]');
      Array.prototype.forEach.call(inputs, function (input) {
        input.checked = input.value === state.size;
      });
    }
  }

  function setSheetExpanded(expanded) {
    const next = !!expanded;
    state.sheetExpanded = next;
    if (dialog) dialog.classList.toggle('is-sheet-expanded', next);
    if (els.sheetToggle) {
      els.sheetToggle.setAttribute('aria-expanded', next ? 'true' : 'false');
      els.sheetToggle.setAttribute('aria-label', next ? 'Recolher detalhes' : 'Expandir detalhes');
    }
  }

  function resetBuyControls() {
    state.color = config ? config.defaultColor : 'branco';
    state.size = config && config.defaultSize ? config.defaultSize : SIZES[0];
    state.qty = 1;
    renderOrderColors();
    syncBuyControls();
    updateOrderLink();
    setSheetExpanded(false);
  }

  function populateModal(item) {
    if (!dialog) return;
    if (els.dialogTitle) els.dialogTitle.textContent = item.displayName;
    if (els.dialogCategory) els.dialogCategory.textContent = item.categoryName;
    if (els.dialogCategoryText) els.dialogCategoryText.textContent = item.categoryName;
    if (els.dialogCode) els.dialogCode.textContent = item.code;
    if (els.dialogPhotos) {
      els.dialogPhotos.textContent =
        item.imageCount === 1 ? '1 foto' : item.imageCount + ' fotos';
    }

    renderProductInfo(item);
    resetBuyControls();

    const count = item.images.length;
    if (els.galleryThumbs) {
      if (count > 1) {
        els.galleryThumbs.innerHTML = item.images
          .map(function (src, index) {
            return (
              '<button type="button" class="gallery__thumb" data-thumb-index="' +
              index +
              '" aria-label="Ver foto ' +
              (index + 1) +
              ' de ' +
              count +
              '" aria-current="' +
              (index === 0 ? 'true' : 'false') +
              '">' +
              '<img src="' +
              ui.escapeAttr(src) +
              '" alt="" loading="lazy" decoding="async" width="112" height="140">' +
              '</button>'
            );
          })
          .join('');
        els.galleryThumbs.hidden = false;
      } else {
        els.galleryThumbs.innerHTML = '';
        els.galleryThumbs.hidden = true;
      }
    }

    if (els.galleryPrev) els.galleryPrev.hidden = count <= 1;
    if (els.galleryNext) els.galleryNext.hidden = count <= 1;
    if (els.zoomBtn) els.zoomBtn.hidden = count === 0;

    setPhoto(0, { animate: false });
    updateModalNav(item);
  }

  /* ---------- Navegação entre estampas no modal ---------- */

  function filteredIndexOf(id) {
    for (let i = 0; i < filtered.length; i++) {
      if (filtered[i].id === id) return i;
    }
    return -1;
  }

  function updateModalNav(item) {
    if (!els.dialogNav) return;
    const index = item ? filteredIndexOf(item.id) : -1;
    const canNavigate = index !== -1 && filtered.length > 1;
    els.dialogNav.hidden = !canNavigate;
    if (els.stampPrev) els.stampPrev.disabled = !canNavigate;
    if (els.stampNext) els.stampNext.disabled = !canNavigate;
    if (els.dialogPosition) {
      els.dialogPosition.textContent = canNavigate ? index + 1 + ' de ' + filtered.length : '';
    }
  }

  function navigateStamp(delta) {
    const item = gallery.item;
    if (!item) return;
    const index = filteredIndexOf(item.id);
    if (index === -1 || filtered.length <= 1) return;
    const nextIndex = (((index + delta) % filtered.length) + filtered.length) % filtered.length;
    const nextItem = filtered[nextIndex];
    if (!nextItem || nextItem.id === item.id) return;
    openModal(nextItem, { updateUrl: true, push: false, fromNav: true });
  }

  /* ---------- Zoom da foto ---------- */

  function setZoom(on) {
    const next = !!on;
    gallery.zoom = next;
    if (els.galleryStage) {
      els.galleryStage.classList.toggle('is-zoomed', next);
    }
    if (els.zoomBtn) {
      els.zoomBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
      els.zoomBtn.setAttribute('aria-label', next ? 'Reduzir foto' : 'Ampliar foto');
      els.zoomBtn.title = next ? 'Reduzir foto' : 'Ampliar foto';
    }
  }

  function toggleZoom() {
    if (!gallery.item || !gallery.item.images.length) return;
    setZoom(!gallery.zoom);
  }

  /* ---------- Guia de medidas ---------- */

  function openSizeGuide() {
    if (!sizeGuideDialog) return;
    try {
      if (typeof sizeGuideDialog.showModal === 'function') {
        if (!sizeGuideDialog.open) sizeGuideDialog.showModal();
      } else {
        sizeGuideDialog.setAttribute('open', '');
      }
    } catch (err) {
      sizeGuideDialog.setAttribute('open', '');
    }
  }

  function closeSizeGuide() {
    if (!sizeGuideDialog) return;
    if (typeof sizeGuideDialog.close === 'function') {
      try {
        if (sizeGuideDialog.open) sizeGuideDialog.close();
        else sizeGuideDialog.removeAttribute('open');
      } catch (err) {
        sizeGuideDialog.removeAttribute('open');
      }
    } else {
      sizeGuideDialog.removeAttribute('open');
    }
  }

  function updateMainImage(src, alt, animate) {
    const img = els.galleryMain;
    if (!img) return;
    const token = ++galleryToken;
    const canAnimate = animate && !ui.prefersReduced();

    function load() {
      if (token !== galleryToken) return;
      if (img.getAttribute('src') !== src) {
        img.classList.remove('is-loaded');
      }
      img.onload = function () {
        if (token === galleryToken) img.classList.add('is-loaded');
      };
      img.onerror = img.onload;
      img.src = src;
      img.alt = alt;
      if (img.complete && img.naturalWidth > 0 && token === galleryToken) {
        img.classList.add('is-loaded');
      }
    }

    if (canAnimate) {
      img.classList.remove('is-loaded');
      window.setTimeout(load, 140);
    } else {
      load();
    }
  }

  function updateDownload(item, index) {
    const link = els.download;
    if (!link) return;
    if (!item || !item.images.length) {
      link.hidden = true;
      return;
    }
    link.hidden = false;
    const src = item.images[index] || item.images[0];
    const match = /\.([a-z0-9]+)(?:[?#].*)?$/i.exec(src);
    const ext = match ? match[1].toLowerCase() : 'jpg';
    const fileName =
      item.imageCount > 1
        ? 'se-vira-' + item.code + '-foto-' + (index + 1) + '.' + ext
        : 'se-vira-' + item.code + '.' + ext;
    link.setAttribute('href', src);
    link.setAttribute('download', fileName);
  }

  function setPhoto(index, options) {
    const opts = options || {};
    const item = gallery.item;
    if (!item || !item.images.length) return;
    const count = item.images.length;
    const nextIndex = ((index % count) + count) % count;
    gallery.index = nextIndex;
    setZoom(false);
    photoSwiped = false;

    const baseAlt = catalog.altFor(item);
    const alt =
      count > 1
        ? baseAlt + ' — foto ' + (nextIndex + 1) + ' de ' + count
        : baseAlt;
    updateMainImage(item.images[nextIndex], alt, opts.animate !== false);

    if (els.galleryCounter) {
      els.galleryCounter.textContent = nextIndex + 1 + ' / ' + count;
    }

    if (els.galleryThumbs) {
      const thumbs = els.galleryThumbs.querySelectorAll('.gallery__thumb');
      Array.prototype.forEach.call(thumbs, function (thumb, i) {
        thumb.setAttribute('aria-current', i === nextIndex ? 'true' : 'false');
      });
    }

    updateDownload(item, nextIndex);
  }

  function showNext() {
    if (!gallery.item || gallery.item.images.length <= 1) return;
    setPhoto(gallery.index + 1, { animate: true });
  }

  function showPrev() {
    if (!gallery.item || gallery.item.images.length <= 1) return;
    setPhoto(gallery.index - 1, { animate: true });
  }

  function openModal(item, options) {
    if (!dialog || !item) return;
    const opts = options || {};
    const wasOpen = modalOpen;

    if (!wasOpen) {
      modalOriginStampId = item.id;
      if (opts.origin) {
        originEl = opts.origin;
      } else if (
        document.activeElement &&
        document.activeElement.closest &&
        document.activeElement.closest('[data-stamp-id]')
      ) {
        originEl = document.activeElement.closest('a.stamp-card__link') || document.activeElement.closest('[data-stamp-id]');
      } else {
        originEl = null;
      }
    }

    gallery.item = item;
    gallery.index = 0;
    state.stampId = item.id;
    populateModal(item);

    if (!wasOpen) {
      modalOpen = true;
      document.documentElement.classList.add('modal-open');
      try {
        if (supportsModal) {
          if (!dialog.open) dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      } catch (err) {
        dialog.setAttribute('open', '');
      }
      try {
        if (els.dialogClose) els.dialogClose.focus({ preventScroll: true });
      } catch (err) {
        if (els.dialogClose) els.dialogClose.focus();
      }
    }

    if (opts.updateUrl !== false) {
      writeUrl(opts.push ? 'push' : 'replace');
    }
  }

  function restoreFocus() {
    let target = null;
    if (originEl && (originEl.isConnected || document.contains(originEl)) && typeof originEl.focus === 'function') {
      target = originEl;
    }
    if (!target && modalOriginStampId && els.grid) {
      const links = els.grid.querySelectorAll('a.stamp-card__link');
      for (let i = 0; i < links.length; i++) {
        if (links[i].getAttribute('data-stamp-id') === modalOriginStampId) {
          target = links[i];
          break;
        }
      }
    }
    if (!target) target = els.search || null;
    originEl = null;
    modalOriginStampId = null;
    if (target && typeof target.focus === 'function') {
      try {
        target.focus({ preventScroll: true });
      } catch (err) {
        try {
          target.focus();
        } catch (err2) {
          /* sem alvo focável */
        }
      }
    }
  }

  function closeModal(updateUrl) {
    if (!modalOpen) return;
    modalOpen = false;
    state.stampId = null;
    closeSizeGuide();
    setSheetExpanded(false);
    document.documentElement.classList.remove('modal-open');

    if (dialog && dialog.open) {
      if (typeof dialog.close === 'function') {
        try {
          dialog.close();
        } catch (err) {
          dialog.removeAttribute('open');
        }
      } else {
        dialog.removeAttribute('open');
      }
    }

    galleryToken++;
    if (els.galleryMain) {
      els.galleryMain.onload = null;
      els.galleryMain.onerror = null;
      els.galleryMain.classList.remove('is-loaded');
      els.galleryMain.removeAttribute('src');
      els.galleryMain.alt = '';
    }
    setZoom(false);
    gallery.item = null;
    gallery.index = 0;
    photoSwiped = false;

    if (updateUrl !== false) writeUrl('replace');
    restoreFocus();
  }

  /* ---------- Compartilhar ---------- */

  function shareCurrent() {
    const item = gallery.item;
    if (!item) return;

    let shareUrl;
    try {
      shareUrl = new URL('catalogo.html?estampa=' + encodeURIComponent(item.id), window.location.href).href;
    } catch (err) {
      shareUrl =
        window.location.href.split('#')[0].split('?')[0] +
        '?estampa=' +
        encodeURIComponent(item.id);
    }

    const title = item.displayName + ' — ' + item.categoryName;
    const text = 'Camiseta da Se Vira: ' + title;

    function fallbackPrompt() {
      try {
        window.prompt('Copie o link da estampa:', shareUrl);
      } catch (err) {
        ui.toast(shareUrl);
      }
    }

    function copyLink() {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(shareUrl).then(
          function () {
            ui.toast('Link copiado para a área de transferência');
          },
          function () {
            fallbackPrompt();
          }
        );
      } else {
        fallbackPrompt();
      }
    }

    if (typeof navigator.share === 'function') {
      let promise;
      try {
        promise = navigator.share({ title: title, text: text, url: shareUrl });
      } catch (err) {
        copyLink();
        return;
      }
      if (promise && typeof promise.then === 'function') {
        promise.then(
          function () {
            ui.toast('Estampa compartilhada');
          },
          function (err) {
            if (err && err.name === 'AbortError') return;
            copyLink();
          }
        );
      } else {
        copyLink();
      }
    } else {
      copyLink();
    }
  }

  /* ---------- Eventos ---------- */

  function onPopState() {
    window.clearTimeout(searchTimer);
    const params = readParams();
    state.category = params.category;
    state.query = params.query;
    state.order = params.order;
    state.stampId = null;
    if (els.search) els.search.value = state.query;
    if (els.sort) els.sort.value = state.order;

    applyAndSync(null, { animate: false });

    if (params.stamp) {
      const item = catalog.getItemById(params.stamp);
      if (item) {
        openModal(item, { updateUrl: false, origin: null });
      } else {
        if (modalOpen) closeModal(false);
        ui.toast('Estampa não encontrada');
        writeUrl('replace');
      }
    } else if (modalOpen) {
      closeModal(false);
    }
  }

  function bindEvents() {
    if (els.grid) {
      els.grid.addEventListener('click', function (event) {
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        ) {
          return;
        }
        const link = event.target.closest ? event.target.closest('a.stamp-card__link') : null;
        if (!link) return;
        const id = link.getAttribute('data-stamp-id');
        const item = catalog.getItemById(id);
        if (!item) return;
        event.preventDefault();
        openModal(item, { origin: link, updateUrl: true, push: true });
      });
    }

    if (els.viewBtns) {
      Array.prototype.forEach.call(els.viewBtns, function (btn) {
        btn.addEventListener('click', function () {
          setView(btn.getAttribute('data-view-btn'));
        });
      });
    }

    if (els.search) {
      els.search.addEventListener('input', function () {
        state.query = els.search.value.replace(/\s+/g, ' ');
        window.clearTimeout(searchTimer);
        searchTimer = window.setTimeout(function () {
          applyAndSync('replace');
        }, 110);
      });

      els.search.addEventListener('keydown', function (event) {
        if (event.key !== 'Escape' && event.key !== 'Esc') return;
        if (!els.search.value) return;
        event.preventDefault();
        window.clearTimeout(searchTimer);
        els.search.value = '';
        state.query = '';
        applyAndSync('replace');
      });
    }

    if (els.sort) {
      els.sort.addEventListener('change', function () {
        const value = els.sort.value;
        state.order = value === 'az' || value === 'za' ? value : 'recentes';
        applyAndSync('replace');
      });
    }

    if (els.chips) {
      els.chips.addEventListener('click', function (event) {
        const btn = event.target.closest ? event.target.closest('.chip') : null;
        if (!btn) return;
        const slug = btn.getAttribute('data-category') || '';
        if (slug === state.category) return;
        state.category = slug;
        applyAndSync('replace');
      });
    }

    const clearButtons = document.querySelectorAll('[data-clear], [data-empty-clear]');
    Array.prototype.forEach.call(clearButtons, function (btn) {
      btn.addEventListener('click', resetFilters);
    });

    /* Dialog */
    if (dialog) {
      if (els.dialogClose) {
        els.dialogClose.addEventListener('click', function () {
          closeModal(true);
        });
      }

      dialog.addEventListener('cancel', function (event) {
        event.preventDefault();
        closeModal(true);
      });

      dialog.addEventListener('click', function (event) {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        if (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        ) {
          closeModal(true);
        }
      });

      dialog.addEventListener('close', function () {
        if (modalOpen) closeModal(true);
      });

      if (els.galleryPrev) els.galleryPrev.addEventListener('click', showPrev);
      if (els.galleryNext) els.galleryNext.addEventListener('click', showNext);

      if (els.stampPrev) {
        els.stampPrev.addEventListener('click', function () {
          navigateStamp(-1);
        });
      }
      if (els.stampNext) {
        els.stampNext.addEventListener('click', function () {
          navigateStamp(1);
        });
      }
      if (els.zoomBtn) {
        els.zoomBtn.addEventListener('click', function () {
          toggleZoom();
        });
      }

      if (els.galleryThumbs) {
        els.galleryThumbs.addEventListener('click', function (event) {
          const btn = event.target.closest ? event.target.closest('[data-thumb-index]') : null;
          if (!btn) return;
          const index = parseInt(btn.getAttribute('data-thumb-index'), 10);
          if (!isNaN(index)) setPhoto(index, { animate: true });
        });
      }

      if (els.galleryStage) {
        els.galleryStage.addEventListener('click', function (event) {
          if (photoSwiped) return;
          const button = event.target.closest ? event.target.closest('button') : null;
          if (button) return;
          toggleZoom();
        });
        els.galleryStage.addEventListener(
          'touchstart',
          function (event) {
            if (!gallery.item || gallery.item.images.length <= 1 || event.touches.length !== 1) return;
            touchStartX = event.touches[0].clientX;
            touchStartY = event.touches[0].clientY;
          },
          { passive: true }
        );
        els.galleryStage.addEventListener(
          'touchend',
          function (event) {
            if (touchStartX === null || !gallery.item || gallery.item.images.length <= 1) {
              touchStartX = null;
              touchStartY = null;
              return;
            }
            const touch = event.changedTouches && event.changedTouches[0];
            if (!touch) {
              touchStartX = null;
              touchStartY = null;
              return;
            }
            const dx = touch.clientX - touchStartX;
            const dy = touch.clientY - touchStartY;
            touchStartX = null;
            touchStartY = null;
            if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) {
              photoSwiped = true;
              window.setTimeout(function () {
                photoSwiped = false;
              }, 450);
              if (dx < 0) showNext();
              else showPrev();
            }
          },
          { passive: true }
        );
        els.galleryStage.addEventListener(
          'touchcancel',
          function () {
            touchStartX = null;
            touchStartY = null;
          },
          { passive: true }
        );
      }

      if (els.share) {
        els.share.addEventListener('click', shareCurrent);
      }

      if (els.orderColors) {
        els.orderColors.addEventListener('change', function (event) {
          const input = event.target;
          if (!input || input.name !== 'stamp-color') return;
          state.color = config.getColor(input.value).id;
          updateOrderLink();
        });
      }

      if (els.orderSizes) {
        els.orderSizes.addEventListener('change', function (event) {
          const input = event.target;
          if (!input || input.name !== 'stamp-size') return;
          const value = SIZES.indexOf(input.value) !== -1 ? input.value : SIZES[0];
          state.size = value;
          updateOrderLink();
        });
      }

      if (els.qtyDec) {
        els.qtyDec.addEventListener('click', function () {
          state.qty = Math.max(1, state.qty - 1);
          syncBuyControls();
          updateOrderLink();
        });
      }
      if (els.qtyInc) {
        els.qtyInc.addEventListener('click', function () {
          state.qty = Math.min(MAX_QTY, state.qty + 1);
          syncBuyControls();
          updateOrderLink();
        });
      }

      if (els.addToCart) {
        els.addToCart.addEventListener('click', function () {
          if (!gallery.item) return;
          if (!SV.cart || typeof SV.cart.add !== 'function') {
            ui.toast('Carrinho indisponível neste navegador.');
            return;
          }
          const added = SV.cart.add({
            productId: gallery.item.id,
            colorId: state.color,
            size: state.size,
            qty: state.qty
          });
          if (added) {
            state.qty = 1;
            syncBuyControls();
            updateOrderLink();
          }
        });
      }

      if (els.sizeGuideOpen) {
        els.sizeGuideOpen.addEventListener('click', openSizeGuide);
      }

      if (els.sheetToggle) {
        els.sheetToggle.addEventListener('click', function () {
          setSheetExpanded(!state.sheetExpanded);
        });
        els.sheetToggle.addEventListener('pointerdown', function (event) {
          if (event.pointerType === 'mouse' && event.button !== 0) return;
          sheetDrag = { y: event.clientY, pointerId: event.pointerId };
          try {
            els.sheetToggle.setPointerCapture(event.pointerId);
          } catch (err) {
            /* ignora */
          }
        });
        els.sheetToggle.addEventListener('pointermove', function (event) {
          if (!sheetDrag || event.pointerId !== sheetDrag.pointerId) return;
          const dy = event.clientY - sheetDrag.y;
          if (Math.abs(dy) < 26) return;
          setSheetExpanded(dy < 0);
          sheetDrag = null;
        });
        const endSheetDrag = function () {
          sheetDrag = null;
        };
        els.sheetToggle.addEventListener('pointerup', endSheetDrag);
        els.sheetToggle.addEventListener('pointercancel', endSheetDrag);
      }
    }

    if (sizeGuideDialog) {
      const closeBtn = sizeGuideDialog.querySelector('[data-size-guide-close]');
      if (closeBtn) closeBtn.addEventListener('click', closeSizeGuide);
      sizeGuideDialog.addEventListener('click', function (event) {
        if (event.target === sizeGuideDialog) closeSizeGuide();
      });
      sizeGuideDialog.addEventListener('cancel', function (event) {
        event.preventDefault();
        closeSizeGuide();
      });
    }

    document.addEventListener('keydown', function (event) {
      if (!modalOpen) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const key = event.key;
      if ((key === 'Escape' || key === 'Esc') && !supportsModal) {
        event.preventDefault();
        closeModal(true);
        return;
      }
      if (!dialog || !dialog.open) return;
      if (key === 'ArrowLeft') {
        if (gallery.item && gallery.item.images.length > 1) {
          event.preventDefault();
          showPrev();
        }
      } else if (key === 'ArrowRight') {
        if (gallery.item && gallery.item.images.length > 1) {
          event.preventDefault();
          showNext();
        }
      }
    });

    window.addEventListener('popstate', onPopState);
  }

  /* ---------- Inicialização ---------- */

  function init() {
    els.search = document.querySelector('[data-search]');
    els.sort = document.querySelector('[data-sort]');
    els.chips = document.querySelector('[data-chips]');
    els.grid = document.querySelector('[data-grid]');
    els.results = document.querySelector('[data-results]');
    els.empty = document.querySelector('[data-empty]');
    els.emptyTitle = document.querySelector('[data-empty-title]');
    els.emptyText = document.querySelector('[data-empty-text]');
    els.totalItems = document.querySelector('[data-total-items]');
    els.totalImages = document.querySelector('[data-total-images]');
    els.viewBtns = document.querySelectorAll('[data-view-btn]');
    dialog = document.getElementById('stamp-dialog');
    sizeGuideDialog = document.getElementById('size-guide-dialog');

    if (els.totalItems) els.totalItems.textContent = String(catalog.stats.items);
    if (els.totalImages) els.totalImages.textContent = String(catalog.stats.images);

    if (dialog) {
      supportsModal = typeof dialog.showModal === 'function';
      els.dialogClose = dialog.querySelector('[data-dialog-close]');
      els.galleryStage = dialog.querySelector('[data-gallery-stage]');
      els.galleryMain = dialog.querySelector('[data-gallery-main]');
      els.galleryPrev = dialog.querySelector('[data-gallery-prev]');
      els.galleryNext = dialog.querySelector('[data-gallery-next]');
      els.galleryCounter = dialog.querySelector('[data-gallery-counter]');
      els.galleryThumbs = dialog.querySelector('[data-gallery-thumbs]');
      els.dialogCategory = dialog.querySelector('[data-dialog-category]');
      els.dialogTitle = dialog.querySelector('[data-dialog-title]');
      els.dialogCode = dialog.querySelector('[data-dialog-code]');
      els.dialogPhotos = dialog.querySelector('[data-dialog-photos]');
      els.dialogCategoryText = dialog.querySelector('[data-dialog-category-text]');
      els.share = dialog.querySelector('[data-share]');
      els.download = dialog.querySelector('[data-download]');
      els.dialogNav = dialog.querySelector('[data-dialog-nav]');
      els.stampPrev = dialog.querySelector('[data-stamp-prev]');
      els.stampNext = dialog.querySelector('[data-stamp-next]');
      els.dialogPosition = dialog.querySelector('[data-dialog-position]');
      els.zoomBtn = dialog.querySelector('[data-gallery-zoom]');
      els.orderColors = dialog.querySelector('[data-order-colors]');
      els.orderSizes = dialog.querySelector('[data-order-sizes]');
      els.orderWhatsapp = dialog.querySelector('[data-order-whatsapp]');
      els.orderCustomize = dialog.querySelector('[data-order-customize]');
      els.qtyDec = dialog.querySelector('[data-qty-dec]');
      els.qtyVal = dialog.querySelector('[data-qty-val]');
      els.qtyInc = dialog.querySelector('[data-qty-inc]');
      els.addToCart = dialog.querySelector('[data-add-to-cart]');
      els.sizeGuideOpen = dialog.querySelector('[data-size-guide-open]');
      els.sheetToggle = dialog.querySelector('[data-sheet-toggle]');
      els.productTitle = dialog.querySelector('[data-product-info-title]');
      els.productDesc = dialog.querySelector('[data-product-desc]');
      els.productSpecs = dialog.querySelector('[data-product-specs]');
    }

    state.view = readView();
    buildChips();
    bindEvents();

    const initial = readParams();
    let focusSearchOnLoad = false;
    try {
      const rawParams = new URLSearchParams(window.location.search);
      focusSearchOnLoad = rawParams.get('foco') === 'busca';
    } catch (err) {
      focusSearchOnLoad = false;
    }

    state.category = initial.category;
    state.query = initial.query;
    state.order = initial.order;
    if (els.search) els.search.value = state.query;
    if (els.sort) els.sort.value = state.order;

    applyAndSync(null, { animate: false });

    const gate = SV.client && typeof SV.client.whenReady === 'function' ? SV.client.whenReady() : Promise.resolve();
    gate.then(function () {
      if (initial.stamp) {
        const deepItem = catalog.getItemById(initial.stamp);
        if (deepItem) {
          openModal(deepItem, { updateUrl: false, origin: null });
        } else {
          ui.toast('Estampa não encontrada');
        }
      }
      if (window.location.search) writeUrl('replace');
      if (focusSearchOnLoad && !initial.stamp && els.search) {
        try {
          els.search.focus({ preventScroll: false });
        } catch (err) {
          els.search.focus();
        }
      }
    });
  }

  ready(init);
})();
