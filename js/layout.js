/* ==========================================================================
   Se Vira — Layout compartilhado: header, menu mobile e footer
   ========================================================================== */

(function () {
  'use strict';

  const NAV = [
    { id: 'home', label: 'Início', href: 'index.html' },
    { id: 'catalog', label: 'Catálogo', href: 'catalogo.html' },
    { id: 'personalize', label: 'Personalizar', href: 'personalizar.html' },
    { id: 'about', label: 'Sobre', href: 'sobre.html' }
  ];

  const ICON_ARROW =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>';

  const ICON_CART =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8h14l-1.2 12H6.2L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>';

  const ICON_WHATSAPP =
    (window.SV && window.SV.order && window.SV.order.icon) ||
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2a9.9 9.9 0 0 0-8.5 15l-1.3 4.7 4.84-1.27A9.9 9.9 0 1 0 12.04 2Zm5.8 14.1c-.25.7-1.45 1.35-2 1.4-.52.07-1.16.1-1.87-.12a16.5 16.5 0 0 1-1.7-.63c-3-1.3-4.95-4.3-5.1-4.5-.15-.2-1.2-1.62-1.2-3.08 0-1.47.77-2.19 1.04-2.49.27-.3.6-.37.8-.37h.57c.18 0 .43-.07.67.5.25.6.84 2.06.91 2.2.08.15.12.33.02.53-.1.2-.15.32-.3.5-.14.17-.3.38-.44.51-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.13 1.01 2.09 1.32 2.39 1.47.3.15.47.12.64-.07.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.35.07.12.07.72-.17 1.42Z"/></svg>';

  function whatsappUrl() {
    if (window.SV && window.SV.order && typeof window.SV.order.genericUrl === 'function') {
      return window.SV.order.genericUrl();
    }
    return 'https://wa.me/5519999692598';
  }

  function whatsappLink(content, className) {
    return (
      '<a class="' +
      className +
      '" href="' +
      escapeHtml(whatsappUrl()) +
      '" target="_blank" rel="noopener noreferrer">' +
      content +
      '</a>'
    );
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function currentPage() {
    return (document.body && document.body.getAttribute('data-page')) || 'home';
  }

  function navLinksHtml(className, withArrow) {
    const page = currentPage();
    return NAV.map(function (item) {
      const current = item.id === page ? ' aria-current="page"' : '';
      const arrow = withArrow ? ICON_ARROW : '';
      return (
        '<a class="' +
        className +
        '" href="' +
        item.href +
        '" data-nav="' +
        item.id +
        '"' +
        current +
        '>' +
        item.label +
        arrow +
        '</a>'
      );
    }).join('');
  }

  function headerHtml() {
    return (
      '<div class="wrap site-header__inner">' +
      '<a class="brand" href="index.html" aria-label="Se Vira — página inicial">' +
      '<img src="assets/logo-se-vira.webp" alt="Se Vira" width="1571" height="585" decoding="async">' +
      '</a>' +
      '<nav class="site-nav" aria-label="Navegação principal">' +
      navLinksHtml('nav-link', false) +
      '</nav>' +
      '<div class="site-header__actions">' +
      '<button type="button" class="client-chip" data-client-greeting hidden title="Ver ou editar meus dados">' +
      '<span class="client-chip__hello">Olá,</span> <span data-greeting-text></span>' +
      '</button>' +
      '<button type="button" class="header-cart" data-cart-open aria-label="Abrir carrinho">' +
      ICON_CART +
      '<span class="header-cart__badge" data-cart-count hidden>0</span>' +
      '</button>' +
      whatsappLink(
        ICON_WHATSAPP + '<span>Pedir no WhatsApp</span>',
        'btn btn--whatsapp btn--sm site-header__cta'
      ) +
      '<button type="button" class="menu-toggle" aria-expanded="false" aria-controls="mobile-menu" aria-label="Abrir menu" data-menu-toggle>' +
      '<span class="menu-toggle__bar"></span>' +
      '<span class="menu-toggle__bar"></span>' +
      '<span class="menu-toggle__bar"></span>' +
      '</button>' +
      '</div>' +
      '</div>'
    );
  }

  function mobileMenuHtml() {
    return (
      '<button type="button" class="mobile-menu__client" data-client-greeting hidden title="Ver ou editar meus dados">' +
      '<span class="mobile-menu__client-dot" aria-hidden="true"></span>' +
      '<span class="mobile-menu__client-text"><span data-greeting-text></span><small>Ver meus dados</small></span>' +
      '</button>' +
      '<nav class="mobile-menu__nav" aria-label="Menu móvel">' +
      navLinksHtml('mobile-menu__link', true) +
      '</nav>' +
      whatsappLink(
        ICON_WHATSAPP + '<span>Pedir no WhatsApp</span>',
        'btn btn--whatsapp mobile-menu__cta'
      ) +
      '<p class="mobile-menu__note">Monte seu carrinho e finalize o pedido pelo WhatsApp.</p>'
    );
  }

  function footerHtml() {
    const catalog = window.SV && window.SV.catalog;
    const year = new Date().getFullYear();
    const phrase = 'Encontre sua estampa. Faça do seu jeito.';
    const cats = catalog ? catalog.categoriesWithItems : [];

    const pageLinks = NAV.map(function (item) {
      return '<a class="footer__link" href="' + item.href + '">' + item.label + '</a>';
    }).join('');

    const categoryLinks = cats.length
      ? cats
          .map(function (cat) {
            return (
              '<a class="footer__link" href="catalogo.html?categoria=' +
              encodeURIComponent(cat.slug) +
              '">' +
              escapeHtml(cat.name) +
              ' <span class="footer__count">' +
              cat.count +
              '</span></a>'
            );
          })
          .join('')
      : '<a class="footer__link" href="catalogo.html">Ver catálogo</a>';

    return (
      '<div class="wrap footer__grid">' +
      '<div class="footer__brand">' +
      '<a class="brand brand--footer" href="index.html" aria-label="Se Vira — página inicial">' +
      '<img src="assets/logo-se-vira.webp" alt="Se Vira" width="1571" height="585" decoding="async">' +
      '</a>' +
      '<p class="footer__phrase">' +
      escapeHtml(phrase) +
      '</p>' +
      '<p class="footer__note">Pedidos, valores e prazos combinados pelo WhatsApp.</p>' +
      whatsappLink(ICON_WHATSAPP + '<span>Falar no WhatsApp</span>', 'footer__wa') +
      '</div>' +
      '<nav class="footer__col" aria-label="Páginas">' +
      '<h2 class="footer__title">Páginas</h2>' +
      '<div class="footer__list">' +
      pageLinks +
      '</div>' +
      '</nav>' +
      '<nav class="footer__col" aria-label="Categorias com estampas">' +
      '<h2 class="footer__title">Categorias com estampas</h2>' +
      '<div class="footer__list">' +
      categoryLinks +
      '</div>' +
      '</nav>' +
      '</div>' +
      '<div class="wrap footer__bottom">' +
      '<p>© <span data-year>' +
      year +
      '</span> Se Vira · Camisetas e estampas</p>' +
      '<p>Atendimento e pedidos pelo WhatsApp</p>' +
      '</div>'
    );
  }

  function inject(placeholder, tagName, className, html, dataAttr) {
    if (!placeholder) return null;
    const element = document.createElement(tagName);
    element.className = className;
    element.setAttribute(dataAttr, '');
    element.innerHTML = html;
    if (typeof placeholder.replaceWith === 'function') {
      placeholder.replaceWith(element);
    } else {
      placeholder.parentNode.replaceChild(element, placeholder);
    }
    return element;
  }

  function initHeader(header) {
    if (!header) return;

    const root = document.documentElement;
    const toggle = header.querySelector('[data-menu-toggle]');
    const menu = document.querySelector('[data-mobile-menu]');
    let menuOpen = false;

    function syncOffset() {
      const height = header.getBoundingClientRect().height;
      if (height > 0) {
        root.style.setProperty('--header-offset', Math.round(height) + 'px');
      }
    }

    function onScroll() {
      const y = window.pageYOffset || root.scrollTop || 0;
      header.classList.toggle('is-scrolled', y > 14);
      syncOffset();
    }

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener(
      'resize',
      function () {
        onScroll();
        if (menuOpen && window.innerWidth > 900) closeMenu(false);
      },
      { passive: true }
    );

    if (typeof ResizeObserver === 'function') {
      try {
        new ResizeObserver(syncOffset).observe(header);
      } catch (err) {
        /* ignora navegadores sem suporte completo */
      }
    }

    function menuFocusables() {
      if (!menu) return [];
      return Array.prototype.slice.call(menu.querySelectorAll('a[href], button:not([disabled])'));
    }

    function openMenu() {
      if (!menu || !toggle || menuOpen) return;
      menuOpen = true;
      menu.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      toggle.setAttribute('aria-label', 'Fechar menu');
      root.classList.add('menu-open');
      const first = menu.querySelector('a[href]');
      if (first) {
        try {
          first.focus({ preventScroll: true });
        } catch (err) {
          first.focus();
        }
      }
    }

    function closeMenu(returnFocus) {
      if (!menu || !toggle || !menuOpen) return;
      menuOpen = false;
      menu.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Abrir menu');
      root.classList.remove('menu-open');
      if (returnFocus) {
        try {
          toggle.focus({ preventScroll: true });
        } catch (err) {
          toggle.focus();
        }
      }
    }

    if (toggle && menu) {
      toggle.addEventListener('click', function () {
        if (menuOpen) closeMenu(true);
        else openMenu();
      });

      menu.addEventListener('click', function (event) {
        const link = event.target.closest ? event.target.closest('a[href]') : null;
        const greeting = event.target.closest ? event.target.closest('[data-client-greeting]') : null;
        if (link || greeting) closeMenu(false);
      });

      document.addEventListener('click', function (event) {
        if (!menuOpen) return;
        if (header.contains(event.target) || (menu && menu.contains(event.target))) return;
        closeMenu(false);
      });

      document.addEventListener('keydown', function (event) {
        if (!menuOpen) return;
        if (event.key === 'Escape' || event.key === 'Esc') {
          event.preventDefault();
          closeMenu(true);
          return;
        }
        if (event.key === 'Tab') {
          const items = [toggle].concat(menuFocusables());
          if (!items.length) return;
          const first = items[0];
          const last = items[items.length - 1];
          const active = document.activeElement;
          const activeInside = items.indexOf(active) !== -1;
          if (event.shiftKey) {
            if (active === first || !activeInside) {
              event.preventDefault();
              last.focus();
            }
          } else if (active === last || !activeInside) {
            event.preventDefault();
            first.focus();
          }
        }
      });

      window.addEventListener('hashchange', function () {
        if (menuOpen) closeMenu(false);
      });
    }
  }

  function initLayout() {
    const headerPlaceholder = document.querySelector('[data-site-header]');
    const footerPlaceholder = document.querySelector('[data-site-footer]');

    const header = inject(headerPlaceholder, 'header', 'site-header', headerHtml(), 'data-header');
    const footer = inject(footerPlaceholder, 'footer', 'site-footer', footerHtml(), 'data-footer');

    if (header && !document.querySelector('[data-mobile-menu]')) {
      const menu = document.createElement('div');
      menu.className = 'mobile-menu';
      menu.id = 'mobile-menu';
      menu.setAttribute('data-mobile-menu', '');
      menu.hidden = true;
      menu.innerHTML = mobileMenuHtml();
      header.insertAdjacentElement('afterend', menu);
    }

    if (!document.querySelector('[data-whatsapp-float]')) {
      const float = document.createElement('a');
      float.className = 'whatsapp-float';
      float.setAttribute('data-whatsapp-float', '');
      float.href = whatsappUrl();
      float.target = '_blank';
      float.rel = 'noopener noreferrer';
      float.setAttribute('aria-label', 'Falar no WhatsApp');
      float.title = 'Falar no WhatsApp';
      float.innerHTML = ICON_WHATSAPP;
      document.body.appendChild(float);
    }

    Array.prototype.forEach.call(document.querySelectorAll('[data-wa-generic]'), function (link) {
      link.setAttribute('href', whatsappUrl());
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
    });

    initHeader(header);

    if (footer) {
      const yearEl = footer.querySelector('[data-year]');
      if (yearEl) yearEl.textContent = String(new Date().getFullYear());
    }

    document.dispatchEvent(new CustomEvent('sv:layout'));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLayout);
  } else {
    initLayout();
  }
})();
