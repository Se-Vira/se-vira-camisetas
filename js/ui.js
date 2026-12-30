/* ==========================================================================
   Se Vira — UI compartilhada: imagens, reveal, contadores, cards e toast
   ========================================================================== */

(function () {
  'use strict';

  const SV = (window.SV = window.SV || {});
  const root = document.documentElement;
  const motionQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  const ICON_ARROW =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>';

  const ICON_PHOTOS =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="3" width="13" height="15" rx="2"/><path d="M4 7v12a2 2 0 0 0 2 2h11"/></svg>';

  function prefersReduced() {
    return !!(motionQuery && motionQuery.matches);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function escapeAttr(value) {
    return escapeHtml(value);
  }

  /* ---------- Toast ---------- */

  let toastEl = null;
  let toastTimer = null;

  function toast(message) {
    if (!document.body) return;
    if (!toastEl) {
      toastEl = document.querySelector('[data-toast]');
    }
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('data-toast', '');
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = String(message == null ? '' : message);
    toastEl.classList.remove('is-visible');
    /* força o reinício da transição */
    void toastEl.offsetWidth;
    toastEl.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastEl.classList.remove('is-visible');
    }, 3200);
  }

  /* ---------- Imagens com fade e fallback ---------- */

  function bindImage(img) {
    if (!img || img.dataset.imgBound === '1') return;
    img.dataset.imgBound = '1';
    const media = img.closest ? img.closest('.media') : null;

    function ok() {
      img.classList.add('is-loaded');
      img.classList.remove('is-error');
      if (media) {
        media.classList.add('is-loaded');
        media.classList.remove('is-error');
      }
    }

    function fail() {
      img.classList.remove('is-loaded');
      img.classList.add('is-error');
      if (media) {
        media.classList.remove('is-loaded');
        media.classList.add('is-error');
      }
    }

    if (img.complete) {
      if (img.naturalWidth > 0) ok();
      else fail();
      return;
    }
    img.addEventListener('load', ok, { once: true });
    img.addEventListener('error', fail, { once: true });
  }

  function bindImages(container) {
    if (!container) return;
    if (container.matches && container.matches('img.media__img')) {
      bindImage(container);
    }
    if (!container.querySelectorAll) return;
    const images = container.querySelectorAll('img.media__img');
    Array.prototype.forEach.call(images, bindImage);
  }

  /* ---------- Reveal no scroll ---------- */

  let revealObserver = null;

  function initReveal() {
    if (prefersReduced() || !('IntersectionObserver' in window)) {
      root.classList.remove('motion-ready');
      return;
    }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver(
        function (entries, observer) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              observer.unobserve(entry.target);
            }
          });
        },
        { rootMargin: '0px 0px -7% 0px', threshold: 0.06 }
      );
    }
    root.classList.add('motion-ready');
  }

  function observeReveals(container) {
    const scope = container || document;
    if (!scope.querySelectorAll) return;
    const nodes = scope.querySelectorAll('.reveal:not(.is-visible)');
    if (prefersReduced() || !revealObserver) {
      Array.prototype.forEach.call(nodes, function (node) {
        node.classList.add('is-visible');
      });
      return;
    }
    Array.prototype.forEach.call(nodes, function (node) {
      if (node.dataset.revealBound === '1') return;
      node.dataset.revealBound = '1';
      revealObserver.observe(node);
    });
  }

  /* ---------- Contadores animados ---------- */

  function animateCount(el, target, prefix, suffix) {
    if (prefersReduced() || typeof window.requestAnimationFrame !== 'function') {
      el.textContent = prefix + target + suffix;
      return;
    }
    const duration = 1200;
    let start = null;

    function step(ts) {
      if (start === null) start = ts;
      const progress = Math.min((ts - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = prefix + Math.round(target * eased) + suffix;
      if (progress < 1) window.requestAnimationFrame(step);
      else el.textContent = prefix + target + suffix;
    }

    window.requestAnimationFrame(step);
  }

  function initCounters(container) {
    const scope = container || document;
    if (!scope.querySelectorAll) return;
    const nodes = scope.querySelectorAll('[data-count]');
    Array.prototype.forEach.call(nodes, function (el) {
      if (el.dataset.countBound === '1') return;
      el.dataset.countBound = '1';
      const target = parseInt(el.getAttribute('data-count'), 10);
      if (isNaN(target)) return;
      const prefix = el.getAttribute('data-prefix') || '';
      const suffix = el.getAttribute('data-suffix') || '';
      const finalText = prefix + target + suffix;

      if (
        prefersReduced() ||
        !('IntersectionObserver' in window) ||
        typeof window.requestAnimationFrame !== 'function'
      ) {
        el.textContent = finalText;
        return;
      }

      el.textContent = prefix + '0' + suffix;
      try {
        const observer = new IntersectionObserver(
          function (entries, obs) {
            entries.forEach(function (entry) {
              if (!entry.isIntersecting) return;
              obs.unobserve(el);
              animateCount(el, target, prefix, suffix);
            });
          },
          { threshold: 0.35 }
        );
        observer.observe(el);
      } catch (err) {
        el.textContent = finalText;
      }
    });
  }

  /* ---------- Card de estampa ---------- */

  function stampCardHtml(item, options) {
    const opts = options || {};
    const catalog = SV.catalog;
    const alt =
      catalog && catalog.altFor
        ? catalog.altFor(item)
        : item.displayName + ' — ' + item.categoryName;
    const href = 'catalogo.html?estampa=' + encodeURIComponent(item.id);
    const classes = 'stamp-card' + (opts.reveal ? ' reveal' : '');
    const style = opts.reveal ? ' style="--i:' + Math.min(opts.index || 0, 10) + '"' : '';
    const photosLabel = item.imageCount === 1 ? '1 foto' : item.imageCount + ' fotos';
    const photos =
      item.imageCount > 1
        ? '<span class="stamp-card__photos">' + ICON_PHOTOS + photosLabel + '</span>'
        : '';
    const ariaLabel = 'Escolher ' + item.displayName + ' — ' + item.categoryName;

    return (
      '<article class="' +
      classes +
      '"' +
      style +
      ' data-stamp-id="' +
      escapeAttr(item.id) +
      '">' +
      '<a class="stamp-card__link" href="' +
      escapeAttr(href) +
      '" data-stamp-id="' +
      escapeAttr(item.id) +
      '" aria-label="' +
      escapeAttr(ariaLabel) +
      '">' +
      '<div class="stamp-card__media media">' +
      '<img class="media__img" src="' +
      escapeAttr(item.image) +
      '" alt="' +
      escapeAttr(alt) +
      '" loading="lazy" decoding="async" width="800" height="1000">' +
      '<span class="stamp-card__badge">' +
      escapeHtml(item.categoryName) +
      '</span>' +
      photos +
      '<span class="stamp-card__overlay"><span>Escolher</span>' +
      ICON_ARROW +
      '</span>' +
      '</div>' +
      '<div class="stamp-card__body">' +
      '<span class="stamp-card__cat">' +
      escapeHtml(item.categoryName) +
      '</span>' +
      '<h3 class="stamp-card__title">' +
      escapeHtml(item.displayName) +
      '</h3>' +
      '<span class="stamp-card__meta">' +
      '<span class="stamp-card__meta-item">Código <strong>' +
      escapeHtml(item.code) +
      '</strong></span>' +
      '<span class="stamp-card__meta-item">' +
      photosLabel +
      '</span>' +
      '</span>' +
      '<span class="stamp-card__cta">Escolher' +
      ICON_ARROW +
      '</span>' +
      '</div>' +
      '</a>' +
      '</article>'
    );
  }

  /* ---------- Seletor de cor da camiseta ---------- */

  function colorOptionsHtml(name, selectedId) {
    const config = window.SE_VIRA_CONFIG;
    if (!config || !config.colors) return '';
    const selected = config.getColor(selectedId || config.defaultColor).id;
    return config.colors
      .map(function (color) {
        const checked = color.id === selected ? ' checked' : '';
        return (
          '<label class="color-option">' +
          '<input class="sr-only" type="radio" name="' +
          escapeAttr(name) +
          '" value="' +
          escapeAttr(color.id) +
          '"' +
          checked +
          '>' +
          '<span class="color-option__swatch" style="--swatch:' +
          escapeAttr(color.hex) +
          '" aria-hidden="true"></span>' +
          '<span class="color-option__name">' +
          escapeHtml(color.nome) +
          '</span>' +
          '</label>'
        );
      })
      .join('');
  }

  /* ---------- Stagger com Web Animations API ---------- */

  function animateCards(nodes, options) {
    if (prefersReduced()) return;
    const opts = options || {};
    const maxStagger = opts.maxStagger != null ? opts.maxStagger : 11;
    const step = opts.step != null ? opts.step : 28;
    const duration = opts.duration != null ? opts.duration : 360;
    Array.prototype.forEach.call(nodes, function (node, index) {
      if (!node || typeof node.animate !== 'function') return;
      try {
        node.animate(
          [
            { opacity: 0, transform: 'translateY(14px)' },
            { opacity: 1, transform: 'translateY(0)' }
          ],
          {
            duration: duration,
            delay: Math.min(index, maxStagger) * step,
            easing: 'cubic-bezier(.22,.61,.36,1)',
            fill: 'backwards'
          }
        );
      } catch (err) {
        /* sem animação: conteúdo permanece visível */
      }
    });
  }

  function refresh(container) {
    const scope = container || document;
    bindImages(scope);
    observeReveals(scope);
    initCounters(scope);
  }

  function init() {
    bindImages(document);
    root.classList.add('media-ready');
    initReveal();
    observeReveals(document);
    initCounters(document);
  }

  SV.ui = {
    icons: { arrow: ICON_ARROW, photos: ICON_PHOTOS },
    prefersReduced: prefersReduced,
    escapeHtml: escapeHtml,
    escapeAttr: escapeAttr,
    toast: toast,
    bindImage: bindImage,
    bindImages: bindImages,
    observeReveals: observeReveals,
    initCounters: initCounters,
    animateCards: animateCards,
    colorOptionsHtml: colorOptionsHtml,
    stampCardHtml: stampCardHtml,
    refresh: refresh
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
