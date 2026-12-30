/* ==========================================================================
   Se Vira — Sobre: texto em palavras, manifesto no scroll, jornada e parallax
   ========================================================================== */

(function () {
  'use strict';

  const root = document.documentElement;
  const motionQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  function prefersReduced() {
    return !!(motionQuery && motionQuery.matches);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  /* ---------- Títulos que se revelam palavra por palavra ---------- */

  function splitHeadings() {
    const nodes = document.querySelectorAll('[data-split]');
    Array.prototype.forEach.call(nodes, function (node) {
      if (node.getAttribute('data-split-ready') === '1') return;
      const full = (node.textContent || '').replace(/\s+/g, ' ').trim();
      if (!full) return;
      node.setAttribute('data-split-ready', '1');
      node.setAttribute('aria-label', full);
      node.innerHTML = full
        .split(' ')
        .map(function (word, index) {
          return (
            '<span class="s-word" aria-hidden="true" style="--w:' +
            index +
            '">' +
            escapeHtml(word) +
            '</span>'
          );
        })
        .join(' ');
    });
  }

  function initSplitObserver() {
    const nodes = document.querySelectorAll('[data-split]');
    if (!nodes.length) return;

    if (prefersReduced() || !('IntersectionObserver' in window)) {
      Array.prototype.forEach.call(nodes, function (node) {
        node.classList.add('is-lit');
      });
      return;
    }

    const observer = new IntersectionObserver(
      function (entries, obs) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-lit');
          obs.unobserve(entry.target);
        });
      },
      { threshold: 0.28, rootMargin: '0px 0px -6% 0px' }
    );
    Array.prototype.forEach.call(nodes, function (node) {
      observer.observe(node);
    });
  }

  /* ---------- Manifesto que acende conforme o scroll ---------- */

  function initManifesto() {
    const el = document.querySelector('[data-manifesto-scroll]');
    if (!el) return;

    const full = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!full) return;
    const words = full.split(' ');
    el.setAttribute('aria-label', full);
    el.innerHTML = words
      .map(function (word, index) {
        return (
          '<span class="m-word" aria-hidden="true" style="--w:' +
          index +
          '">' +
          escapeHtml(word) +
          '</span>'
        );
      })
      .join(' ');

    const nodes = el.querySelectorAll('.m-word');
    if (!nodes.length) return;

    function lightAll() {
      Array.prototype.forEach.call(nodes, function (node) {
        node.classList.add('is-lit');
      });
    }

    if (prefersReduced() || typeof window.requestAnimationFrame !== 'function') {
      lightAll();
      return;
    }

    let frame = 0;
    let lastCount = -1;

    function update() {
      frame = 0;
      if (prefersReduced()) {
        lightAll();
        return;
      }
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || root.clientHeight || 0;
      if (!vh) return;
      const start = vh * 0.84;
      const end = vh * 0.45;
      const distance = rect.height + (start - end);
      let progress = distance > 0 ? (start - rect.top) / distance : 1;
      progress = Math.max(0, Math.min(1, progress));
      const count = Math.round(progress * nodes.length);
      if (count === lastCount) return;
      lastCount = count;
      Array.prototype.forEach.call(nodes, function (node, index) {
        node.classList.toggle('is-lit', index < count);
      });
    }

    function schedule() {
      if (frame || typeof window.requestAnimationFrame !== 'function') return;
      frame = window.requestAnimationFrame(update);
    }

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    update();

    if (motionQuery && typeof motionQuery.addEventListener === 'function') {
      motionQuery.addEventListener('change', function () {
        if (prefersReduced()) lightAll();
        else schedule();
      });
    }
  }

  /* ---------- Jornada: destaca o passo conforme entra na tela ---------- */

  function initJourney() {
    const items = document.querySelectorAll('[data-journey-item]');
    if (!items.length) return;

    if (prefersReduced() || !('IntersectionObserver' in window)) {
      Array.prototype.forEach.call(items, function (item) {
        item.classList.add('is-active');
      });
      return;
    }

    const observer = new IntersectionObserver(
      function (entries, obs) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-active');
          obs.unobserve(entry.target);
        });
      },
      { threshold: 0.5, rootMargin: '0px 0px -8% 0px' }
    );
    Array.prototype.forEach.call(items, function (item) {
      observer.observe(item);
    });

    if (motionQuery && typeof motionQuery.addEventListener === 'function') {
      motionQuery.addEventListener('change', function () {
        if (!prefersReduced()) return;
        Array.prototype.forEach.call(items, function (item) {
          item.classList.add('is-active');
        });
      });
    }
  }

  /* ---------- Parallax suave da colagem do hero ---------- */

  function hasFinePointer() {
    if (prefersReduced() || !window.matchMedia) return false;
    try {
      return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    } catch (err) {
      return false;
    }
  }

  function initStage() {
    const stage = document.querySelector('[data-about-stage]');
    if (!stage || !hasFinePointer()) return;

    let frame = 0;
    let lastX = 0;
    let lastY = 0;
    let active = false;

    function update() {
      frame = 0;
      if (!active || prefersReduced()) return;
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((lastX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((lastY - rect.top) / rect.height - 0.5) * 2;
      stage.style.setProperty('--px', Math.max(-1, Math.min(1, nx)).toFixed(3));
      stage.style.setProperty('--py', Math.max(-1, Math.min(1, ny)).toFixed(3));
    }

    stage.addEventListener(
      'pointermove',
      function (event) {
        if (event.pointerType === 'touch' || prefersReduced()) return;
        lastX = event.clientX;
        lastY = event.clientY;
        active = true;
        if (!frame && typeof window.requestAnimationFrame === 'function') {
          frame = window.requestAnimationFrame(update);
        } else if (typeof window.requestAnimationFrame !== 'function') {
          update();
        }
      },
      { passive: true }
    );

    stage.addEventListener(
      'pointerleave',
      function () {
        active = false;
        stage.style.setProperty('--px', '0');
        stage.style.setProperty('--py', '0');
      },
      { passive: true }
    );
  }

  function init() {
    const reduce = prefersReduced();
    if (!reduce) root.classList.add('about-motion');
    splitHeadings();
    initSplitObserver();
    initManifesto();
    initJourney();
    initStage();

    if (motionQuery && typeof motionQuery.addEventListener === 'function') {
      motionQuery.addEventListener('change', function () {
        if (prefersReduced()) {
          root.classList.remove('about-motion');
        } else {
          root.classList.add('about-motion');
        }
      });
    }
  }

  ready(init);
})();
