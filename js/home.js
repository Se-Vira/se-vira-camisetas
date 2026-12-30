/* ==========================================================================
   Se Vira — Página Início: destaques e categorias
   ========================================================================== */

(function () {
  'use strict';

  const SV = (window.SV = window.SV || {});
  const catalog = SV.catalog;
  const ui = SV.ui;
  if (!catalog || !ui) return;

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  function countLabel(count) {
    return count + (count === 1 ? ' estampa' : ' estampas');
  }

  function renderFeatured() {
    const container = document.querySelector('[data-featured]');
    if (!container) return;
    const items = catalog.getFeatured(8);
    if (!items.length) return;
    container.innerHTML = items
      .map(function (item, index) {
        return ui.stampCardHtml(item, { index: index, reveal: true });
      })
      .join('');
    ui.refresh(container);
  }

  function renderCategories() {
    const container = document.querySelector('[data-categories]');
    if (!container) return;

    const html = catalog.categories
      .map(function (cat, index) {
        const stagger = ' style="--i:' + Math.min(index, 10) + '"';

        if (cat.count > 0 && cat.items.length) {
          const cover = cat.items[0];
          const alt = catalog.altFor(cover);
          return (
            '<a class="category-card reveal"' +
            stagger +
            ' href="catalogo.html?categoria=' +
            encodeURIComponent(cat.slug) +
            '" aria-label="' +
            ui.escapeAttr(cat.name + ' — ' + countLabel(cat.count)) +
            '">' +
            '<div class="category-card__media media">' +
            '<img class="media__img" src="' +
            ui.escapeAttr(cover.image) +
            '" alt="' +
            ui.escapeAttr(alt) +
            '" loading="lazy" decoding="async" width="800" height="1000">' +
            '</div>' +
            '<div class="category-card__body">' +
            '<span class="category-card__count">' +
            countLabel(cat.count) +
            '</span>' +
            '<h3 class="category-card__name">' +
            ui.escapeHtml(cat.name) +
            '</h3>' +
            '<span class="category-card__link">Ver categoria ' +
            ui.icons.arrow +
            '</span>' +
            '</div>' +
            '</a>'
          );
        }

        return (
          '<article class="category-card category-card--empty reveal"' +
          stagger +
          ' aria-label="' +
          ui.escapeAttr(cat.name + ' — nenhuma estampa publicada') +
          '">' +
          '<div class="category-card__body">' +
          '<span class="category-card__empty-icon" aria-hidden="true">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16v13H4z"/><path d="M8 7V4h8v3"/><path d="M9 12h6"/></svg>' +
          '</span>' +
          '<div class="category-card__empty-text">' +
          '<h3 class="category-card__name">' +
          ui.escapeHtml(cat.name) +
          '</h3>' +
          '<p class="category-card__count">0 estampas</p>' +
          '<p class="category-card__empty">Nenhuma estampa publicada</p>' +
          '</div>' +
          '</div>' +
          '</article>'
        );
      })
      .join('');

    container.innerHTML = html;
    ui.refresh(container);
  }

  function init() {
    renderFeatured();
    renderCategories();
  }

  ready(init);
})();
