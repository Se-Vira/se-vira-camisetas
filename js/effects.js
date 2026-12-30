/* ==========================================================================
   Se Vira — Efeitos globais (fase 2): progresso, voltar ao topo, prefetch,
   spotlight, parallax e atalho de teclado
   ========================================================================== */

(function () {
  'use strict';

  const root = document.documentElement;
  const motionQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  const finePointerQuery = window.matchMedia
    ? window.matchMedia('(hover: hover) and (pointer: fine)')
    : null;

  function prefersReduced() {
    return !!(motionQuery && motionQuery.matches);
  }

  function hasFinePointer() {
    return !!(finePointerQuery && finePointerQuery.matches);
  }

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  /* ---------- Entrada de página ---------- */

  function initPageEnter() {
    const main = document.getElementById('conteudo') || document.querySelector('main');
    if (main) main.classList.add('page-enter');
  }

  /* ---------- Barra de progresso + voltar ao topo ---------- */

  function initScrollUi() {
    if (!document.body) return;

    const progress = document.createElement('div');
    progress.className = 'scroll-progress';
    progress.setAttribute('data-scroll-progress', '');
    progress.setAttribute('aria-hidden', 'true');
    progress.innerHTML = '<span></span>';
    document.body.appendChild(progress);
    const progressBar = progress.querySelector('span');

    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'back-to-top';
    back.setAttribute('data-back-to-top', '');
    back.setAttribute('aria-label', 'Voltar ao topo');
    back.title = 'Voltar ao topo';
    back.innerHTML =
      '<svg class="back-to-top__ring" viewBox="0 0 52 52" aria-hidden="true">' +
      '<circle class="back-to-top__track" cx="26" cy="26" r="23"/>' +
      '<circle class="back-to-top__progress" cx="26" cy="26" r="23"/>' +
      '</svg>' +
      '<svg class="back-to-top__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>';
    document.body.appendChild(back);
    const ring = back.querySelector('.back-to-top__progress');
    const circumference = 2 * Math.PI * 23;
    if (ring) {
      ring.style.strokeDasharray = circumference.toFixed(2);
      ring.style.strokeDashoffset = circumference.toFixed(2);
    }

    let ticking = false;
    let lastVisible = null;

    function update() {
      ticking = false;
      const doc = document.documentElement;
      const scrollTop = window.pageYOffset || doc.scrollTop || 0;
      const maxScroll = Math.max(0, (doc.scrollHeight || 0) - window.innerHeight);
      const ratio = maxScroll > 0 ? Math.min(Math.max(scrollTop / maxScroll, 0), 1) : 0;
      if (progressBar) progressBar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
      if (ring) ring.style.strokeDashoffset = String(circumference * (1 - ratio));
      const show = scrollTop > 600;
      if (show !== lastVisible) {
        lastVisible = show;
        back.classList.toggle('is-visible', show);
        back.setAttribute('tabindex', show ? '0' : '-1');
        back.setAttribute('aria-hidden', show ? 'false' : 'true');
      }
    }

    function schedule() {
      if (ticking) return;
      ticking = true;
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(update);
      } else {
        update();
      }
    }

    back.setAttribute('tabindex', '-1');
    back.setAttribute('aria-hidden', 'true');
    update();

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('load', schedule);

    back.addEventListener('click', function () {
      const behavior = prefersReduced() ? 'auto' : 'smooth';

      function snapTop() {
        const doc = document.documentElement;
        const y = window.pageYOffset || doc.scrollTop || 0;
        if (y <= 0 || y >= 48) return;
        const previous = doc.style.scrollBehavior;
        doc.style.scrollBehavior = 'auto';
        window.scrollTo(0, 0);
        doc.style.scrollBehavior = previous;
        schedule();
      }

      try {
        window.scrollTo({ top: 0, left: 0, behavior: behavior });
      } catch (err) {
        window.scrollTo(0, 0);
      }

      if (behavior === 'smooth') {
        window.addEventListener('scrollend', snapTop, { once: true });
        window.setTimeout(snapTop, 800);
        window.setTimeout(snapTop, 1600);
      } else {
        snapTop();
      }

      const main = document.getElementById('conteudo') || document.querySelector('main');
      if (main && typeof main.focus === 'function') {
        try {
          main.focus({ preventScroll: true });
        } catch (err) {
          /* ignora */
        }
      }
    });
  }

  /* ---------- Pré-carregamento inteligente de links internos ---------- */

  function initPrefetch() {
    if (window.location.protocol === 'file:') return;
    const seen = Object.create(null);

    function prefetch(anchor) {
      if (!anchor || typeof anchor.getAttribute !== 'function') return;
      const rawHref = anchor.getAttribute('href');
      if (!rawHref || rawHref.charAt(0) === '#') return;
      let url;
      try {
        url = new URL(anchor.href || rawHref, window.location.href);
      } catch (err) {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
      if (!/\.html$/i.test(url.pathname)) return;
      if (url.pathname === window.location.pathname) return;
      const key = url.pathname + url.search;
      if (seen[key]) return;
      seen[key] = true;
      try {
        const link = document.createElement('link');
        link.rel = 'prefetch';
        link.href = url.href;
        link.setAttribute('data-sv-prefetch', '');
        document.head.appendChild(link);
      } catch (err) {
        /* ignora falhas de prefetch */
      }
    }

    function onEvent(event) {
      const target = event.target;
      if (!target || !target.closest) return;
      const anchor = target.closest('a[href]');
      if (anchor) prefetch(anchor);
    }

    document.addEventListener('pointerover', onEvent, { passive: true });
    document.addEventListener('focusin', onEvent, { passive: true });
    document.addEventListener('touchstart', onEvent, { passive: true });
  }

  /* ---------- Atalho global "/" para a busca do catálogo ---------- */

  function initKeyboardShortcut() {
    document.addEventListener('keydown', function (event) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== '/') return;
      const target = event.target;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (root.classList.contains('modal-open') || root.classList.contains('menu-open')) return;

      const search = document.querySelector('[data-search]');
      if (search) {
        event.preventDefault();
        try {
          search.focus({ preventScroll: false });
          if (typeof search.select === 'function') search.select();
        } catch (err) {
          search.focus();
        }
      } else {
        event.preventDefault();
        window.location.href = 'catalogo.html?foco=busca';
      }
    });
  }

  /* ---------- Spotlight de ponteiro ---------- */

  function initSpotlight() {
    if (!hasFinePointer()) return;
    const hosts = document.querySelectorAll('[data-spotlight]');
    Array.prototype.forEach.call(hosts, function (host) {
      const glow = document.createElement('div');
      glow.className = 'spotlight';
      glow.setAttribute('aria-hidden', 'true');
      host.appendChild(glow);

      let frame = 0;

      function move(event) {
        if (event.pointerType === 'touch' || prefersReduced()) return;
        if (frame) return;
        const clientX = event.clientX;
        const clientY = event.clientY;
        frame = window.requestAnimationFrame(function () {
          frame = 0;
          const rect = host.getBoundingClientRect();
          const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
          const y = Math.max(0, Math.min(rect.height, clientY - rect.top));
          glow.style.setProperty('--mx', Math.round(x) + 'px');
          glow.style.setProperty('--my', Math.round(y) + 'px');
          glow.classList.add('is-active');
        });
      }

      host.addEventListener('pointermove', move, { passive: true });
      host.addEventListener('pointerdown', move, { passive: true });
      host.addEventListener(
        'pointerleave',
        function () {
          glow.classList.remove('is-active');
        },
        { passive: true }
      );

      if (motionQuery && typeof motionQuery.addEventListener === 'function') {
        motionQuery.addEventListener('change', function () {
          if (prefersReduced()) glow.classList.remove('is-active');
        });
      }
    });
  }

  /* ---------- Parallax sutil do hero ---------- */

  function initParallax() {
    if (!hasFinePointer()) return;
    const hero = document.querySelector('.hero');
    const visual = hero ? hero.querySelector('.hero__visual') : null;
    if (!hero || !visual) return;

    let frame = 0;
    let lastX = 0;
    let lastY = 0;
    let hasLast = false;

    function update() {
      frame = 0;
      if (!hasLast || prefersReduced()) return;
      const rect = hero.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((lastX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((lastY - rect.top) / rect.height - 0.5) * 2;
      const cx = Math.max(-1, Math.min(1, nx));
      const cy = Math.max(-1, Math.min(1, ny));
      visual.style.setProperty('--par-x', cx.toFixed(3));
      visual.style.setProperty('--par-y', cy.toFixed(3));
    }

    hero.addEventListener(
      'pointermove',
      function (event) {
        if (event.pointerType === 'touch' || prefersReduced()) return;
        lastX = event.clientX;
        lastY = event.clientY;
        hasLast = true;
        if (!frame && typeof window.requestAnimationFrame === 'function') {
          frame = window.requestAnimationFrame(update);
        } else if (typeof window.requestAnimationFrame !== 'function') {
          update();
        }
      },
      { passive: true }
    );

    hero.addEventListener(
      'pointerleave',
      function () {
        hasLast = false;
        visual.style.setProperty('--par-x', '0');
        visual.style.setProperty('--par-y', '0');
      },
      { passive: true }
    );

    if (motionQuery && typeof motionQuery.addEventListener === 'function') {
      motionQuery.addEventListener('change', function () {
        if (prefersReduced()) {
          hasLast = false;
          visual.style.setProperty('--par-x', '0');
          visual.style.setProperty('--par-y', '0');
        }
      });
    }
  }

  function init() {
    initPageEnter();
    initScrollUi();
    initPrefetch();
    initKeyboardShortcut();
    initSpotlight();
    initParallax();
  }

  ready(init);
})();
