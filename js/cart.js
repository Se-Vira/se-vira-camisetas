/* ==========================================================================
   Se Vira — Carrinho de compras (pedido finalizado pelo WhatsApp)
   ========================================================================== */

(function () {
  'use strict';

  const SV = (window.SV = window.SV || {});
  const config = window.SE_VIRA_CONFIG || {};
  const CART_KEY = 'se-vira:carrinho:v1';
  const SIZES = Array.isArray(config.sizes) ? config.sizes : ['P', 'M', 'G', 'GG'];
  const DEFAULT_SIZE = config.defaultSize || 'P';
  const MAX_QTY = Number(config.maxQty) || 99;

  let items = [];
  let dialog = null;
  let bound = false;
  let cepValue = '';
  let notesValue = '';

  function catalog() {
    return SV.catalog || null;
  }

  function order() {
    return SV.order || null;
  }

  function product(id) {
    const c = catalog();
    return c && typeof c.getItemById === 'function' ? c.getItemById(id) : null;
  }

  function readStorage() {
    try {
      const raw = window.localStorage.getItem(CART_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return [];
    }
  }

  function writeStorage() {
    try {
      window.localStorage.setItem(CART_KEY, JSON.stringify(items));
    } catch (err) {
      /* armazenamento indisponível */
    }
  }

  function colorId(value) {
    return config.getColor ? config.getColor(value).id : 'branco';
  }

  function normalizeSize(value) {
    const s = String(value || '').trim().toUpperCase();
    return SIZES.indexOf(s) !== -1 ? s : DEFAULT_SIZE;
  }

  function normalizeQty(value) {
    const n = Math.floor(Number(value) || 0);
    if (!n || n < 1) return 1;
    return Math.min(MAX_QTY, n);
  }

  function sanitizeItems(list) {
    const out = [];
    const map = {};
    (Array.isArray(list) ? list : []).forEach(function (entry) {
      if (!entry || !entry.productId) return;
      const item = {
        productId: String(entry.productId),
        colorId: colorId(entry.colorId),
        size: normalizeSize(entry.size),
        qty: normalizeQty(entry.qty)
      };
      const key = item.productId + '|' + item.colorId + '|' + item.size;
      if (map[key]) {
        map[key].qty = Math.min(MAX_QTY, map[key].qty + item.qty);
      } else {
        map[key] = item;
        out.push(item);
      }
    });
    return out;
  }

  function totalQty() {
    return items.reduce(function (sum, item) {
      return product(item.productId) ? sum + item.qty : sum;
    }, 0);
  }

  function escapeHtml(value) {
    if (SV.ui && typeof SV.ui.escapeHtml === 'function') return SV.ui.escapeHtml(value);
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function formatPhone(value) {
    return SV.client && typeof SV.client.formatPhone === 'function'
      ? SV.client.formatPhone(value)
      : String(value || '');
  }

  function toast(message) {
    if (SV.ui && typeof SV.ui.toast === 'function') SV.ui.toast(message);
  }

  function productUrl(item) {
    try {
      const url = new URL('catalogo.html', window.location.href);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
      url.searchParams.set('estampa', item.id);
      return url.href;
    } catch (err) {
      return '';
    }
  }

  function buildMessage() {
    const client = SV.client ? SV.client.get() : null;
    const itemLines = [];
    items.forEach(function (entry) {
      const item = product(entry.productId);
      if (!item) return;
      itemLines.push({
        name: item.displayName,
        category: item.categoryName,
        code: item.code,
        color: config.getColor ? config.getColor(entry.colorId).nome : entry.colorId,
        size: entry.size,
        qty: entry.qty,
        link: productUrl(item)
      });
    });
    if (!itemLines.length) return '';

    const payload = {
      clientName: client ? client.nome : '',
      phone: client ? formatPhone(client.telefone) : '',
      cep: String(cepValue || '').trim(),
      notes: String(notesValue || '').trim(),
      items: itemLines,
      totalPieces: totalQty()
    };
    const m = SV.whatsappMessages;
    if (m && typeof m.cart === 'function') return m.cart(payload);

    const lines = ['*Olá, Se Vira! Quero finalizar meu pedido:*', ''];
    if (payload.clientName) lines.push('*Cliente:* ' + payload.clientName);
    if (payload.phone) lines.push('*Telefone:* ' + payload.phone);
    if (payload.clientName || payload.phone) lines.push('');
    lines.push('*Itens:*');
    itemLines.forEach(function (it, index) {
      lines.push(index + 1 + '. *' + it.name + '* — ' + it.category);
      lines.push('   Código: ' + it.code);
      lines.push('   Cor: ' + it.color + ' | Tamanho: ' + it.size + ' | Qtd: ' + it.qty);
      if (it.link) lines.push('   Link: ' + it.link);
      lines.push('');
    });
    lines.push('*Total de peças:* ' + payload.totalPieces);
    if (payload.cep) lines.push('*CEP para frete:* ' + payload.cep);
    if (payload.notes) lines.push('*Observações:* ' + payload.notes);
    lines.push('', 'Pode confirmar valores, frete e prazo?');
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function checkoutUrl() {
    const message = buildMessage();
    if (!message || !order() || typeof order().waUrl !== 'function') return '#';
    return order().waUrl(message);
  }

  function ensureDialog() {
    if (dialog) return dialog;
    const d = document.createElement('dialog');
    d.className = 'cart-dialog';
    d.id = 'cart-dialog';
    d.setAttribute('aria-labelledby', 'cart-title');
    d.innerHTML =
      '<div class="cart-dialog__panel">' +
      '<header class="cart-dialog__head">' +
      '<div><p class="eyebrow"><span class="eyebrow__dot" aria-hidden="true"></span>Seu pedido</p>' +
      '<h2 class="cart-dialog__title" id="cart-title">Carrinho <span class="cart-dialog__count" data-cart-title-count></span></h2></div>' +
      '<button type="button" class="cart-dialog__close" data-cart-close aria-label="Fechar carrinho">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12"/><path d="M18 6 6 18"/></svg>' +
      '</button></header>' +
      '<div class="cart-dialog__body" data-cart-body></div>' +
      '<footer class="cart-dialog__foot" data-cart-foot>' +
      '<div class="cart-dialog__client" data-cart-client></div>' +
      '<div class="cart-dialog__extras">' +
      '<div class="field field--compact"><label for="cart-cep">CEP (opcional, para o frete)</label><input id="cart-cep" type="text" inputmode="numeric" autocomplete="postal-code" maxlength="9" placeholder="00000-000" data-cart-cep></div>' +
      '<div class="field field--compact"><label for="cart-notes">Observações (opcional)</label><input id="cart-notes" type="text" maxlength="200" placeholder="Ex.: embalagem para presente" data-cart-notes></div>' +
      '</div>' +
      '<div class="cart-dialog__summary"><span class="cart-dialog__total" data-cart-total></span><span class="cart-dialog__note">Valores, frete e prazo pelo WhatsApp.</span></div>' +
      '<a class="btn btn--whatsapp btn--lg btn--block cart-dialog__checkout" data-cart-checkout href="#" target="_blank" rel="noopener noreferrer">' +
      '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>' +
      '<span>Finalizar pedido no WhatsApp</span></a>' +
      '<div class="cart-dialog__foot-actions">' +
      '<button type="button" class="text-link cart-dialog__clear" data-cart-clear>Limpar carrinho</button>' +
      '<a class="text-link cart-dialog__continue" href="catalogo.html" data-cart-continue>Continuar comprando</a>' +
      '</div>' +
      '</footer></div>';
    document.body.appendChild(d);
    dialog = d;

    d.querySelector('[data-cart-close]').addEventListener('click', close);
    d.querySelector('[data-cart-continue]').addEventListener('click', function () {
      close();
    });
    d.querySelector('[data-cart-clear]').addEventListener('click', function () {
      clear();
      toast('Carrinho limpo.');
    });
    d.addEventListener('click', function (event) {
      if (event.target === d) close();
    });

    const body = d.querySelector('[data-cart-body]');
    body.addEventListener('click', function (event) {
      const btn = event.target && event.target.closest ? event.target.closest('[data-cart-action]') : null;
      if (!btn) return;
      const key = btn.getAttribute('data-key');
      const action = btn.getAttribute('data-cart-action');
      const item = items.find(function (entry) {
        return keyOf(entry) === key;
      });
      if (!item) return;
      if (action === 'inc') changeQty(key, 1);
      else if (action === 'dec') changeQty(key, -1);
      else if (action === 'remove') removeItem(key);
    });

    const cep = d.querySelector('[data-cart-cep]');
    cep.addEventListener('input', function () {
      const dgt = String(cep.value || '').replace(/\D/g, '').slice(0, 8);
      cep.value = dgt.length > 5 ? dgt.slice(0, 5) + '-' + dgt.slice(5) : dgt;
      cepValue = cep.value;
      updateCheckout();
    });
    const notes = d.querySelector('[data-cart-notes]');
    notes.addEventListener('input', function () {
      notesValue = String(notes.value || '').slice(0, 200);
      updateCheckout();
    });

    const checkout = d.querySelector('[data-cart-checkout]');
    checkout.addEventListener('click', async function (event) {
      if (!items.length) {
        event.preventDefault();
        return;
      }
      const client = SV.client ? SV.client.get() : null;
      if (!client) {
        event.preventDefault();
        const saved = await SV.client.requireClient();
        render();
        if (saved) toast('Cadastro concluído. Toque em “Finalizar pedido no WhatsApp”.');
        return;
      }
      if (!checkout.getAttribute('href') || checkout.getAttribute('href') === '#') {
        event.preventDefault();
        return;
      }
      window.setTimeout(function () {
        clear({ silent: true });
      }, 500);
      window.setTimeout(function () {
        toast('Pedido aberto no WhatsApp. Envie a mensagem para confirmar.');
      }, 120);
    });

    return d;
  }

  function keyOf(entry) {
    return entry.productId + '|' + entry.colorId + '|' + entry.size;
  }

  function renderItems() {
    const body = dialog.querySelector('[data-cart-body]');
    if (!items.length) {
      body.innerHTML =
        '<div class="cart-empty">' +
        '<div class="cart-empty__icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12l-1 12H7L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg></div>' +
        '<h3>Seu carrinho está vazio</h3>' +
        '<p>Escolha uma estampa, defina cor, tamanho e quantidade para montar seu pedido.</p>' +
        '<a class="btn btn--primary" href="catalogo.html" data-cart-empty-link>Explorar catálogo</a>' +
        '</div>';
      const link = body.querySelector('[data-cart-empty-link]');
      if (link) link.addEventListener('click', close);
      return;
    }

    const html = items
      .map(function (entry) {
        const item = product(entry.productId);
        const key = escapeHtml(keyOf(entry));
        if (!item) {
          return (
            '<article class="cart-item cart-item--missing" data-cart-item="' + key + '">' +
            '<div class="cart-item__info"><h3>Produto indisponível</h3><p>Esta estampa não está mais no catálogo.</p></div>' +
            '<button type="button" class="cart-item__remove" data-cart-action="remove" data-key="' + key + '" aria-label="Remover produto indisponível">Remover</button>' +
            '</article>'
          );
        }
        const cor = config.getColor ? config.getColor(entry.colorId).nome : entry.colorId;
        const cover = item.image || '';
        const alt = catalog() && catalog().altFor ? catalog().altFor(item) : item.displayName;
        return (
          '<article class="cart-item" data-cart-item="' + key + '">' +
          '<a class="cart-item__media" href="catalogo.html?estampa=' + encodeURIComponent(item.id) + '" aria-label="Ver ' + escapeHtml(item.displayName) + '">' +
          '<img src="' + escapeHtml(cover) + '" alt="' + escapeHtml(alt) + '" loading="lazy" decoding="async" width="160" height="200">' +
          '</a>' +
          '<div class="cart-item__info">' +
          '<span class="cart-item__meta">' + escapeHtml(item.categoryName) + ' · ' + escapeHtml(item.code) + '</span>' +
          '<h3><a href="catalogo.html?estampa=' + encodeURIComponent(item.id) + '">' + escapeHtml(item.displayName) + '</a></h3>' +
          '<p class="cart-item__variant">Cor: <strong>' + escapeHtml(cor) + '</strong> · Tamanho: <strong>' + escapeHtml(entry.size) + '</strong></p>' +
          '<div class="cart-item__controls">' +
          '<div class="qty-stepper qty-stepper--sm" role="group" aria-label="Quantidade de ' + escapeHtml(item.displayName) + '">' +
          '<button type="button" data-cart-action="dec" data-key="' + key + '" aria-label="Diminuir quantidade"' + (entry.qty <= 1 ? ' disabled' : '') + '>−</button>' +
          '<span aria-live="polite">' + entry.qty + '</span>' +
          '<button type="button" data-cart-action="inc" data-key="' + key + '" aria-label="Aumentar quantidade"' + (entry.qty >= MAX_QTY ? ' disabled' : '') + '>+</button>' +
          '</div>' +
          '<button type="button" class="cart-item__remove" data-cart-action="remove" data-key="' + key + '">Remover</button>' +
          '</div></div></article>'
        );
      })
      .join('');
    body.innerHTML = html;
  }

  function updateCheckout() {
    if (!dialog) return;
    const body = dialog.querySelector('[data-cart-body]');
    const foot = dialog.querySelector('[data-cart-foot]');
    const count = totalQty();
    const hasItems = items.length > 0;
    if (foot) foot.hidden = !hasItems;
    const countEls = dialog.querySelectorAll('[data-cart-title-count]');
    Array.prototype.forEach.call(countEls, function (el) {
      el.textContent = hasItems ? '(' + count + ')' : '';
    });
    const totalEl = dialog.querySelector('[data-cart-total]');
    if (totalEl) totalEl.textContent = count + (count === 1 ? ' peça' : ' peças') + ' no pedido';
    const checkout = dialog.querySelector('[data-cart-checkout]');
    if (checkout) {
      const url = hasItems ? checkoutUrl() : '#';
      checkout.setAttribute('href', url);
      if (!hasItems) checkout.setAttribute('aria-disabled', 'true');
      else checkout.removeAttribute('aria-disabled');
    }
    const clientEl = dialog.querySelector('[data-cart-client]');
    if (clientEl) {
      const client = SV.client ? SV.client.get() : null;
      if (client) {
        const first = SV.client.firstName(client.nome);
        clientEl.innerHTML =
          '<span class="cart-client__eyebrow">Cliente</span>' +
          '<strong>' + escapeHtml(client.nome) + '</strong>' +
          '<span>' + escapeHtml(formatPhone(client.telefone)) + '</span>' +
          '<button type="button" class="text-link" data-cart-edit-client>Alterar</button>';
        const edit = clientEl.querySelector('[data-cart-edit-client]');
        if (edit) {
          edit.addEventListener('click', async function () {
            await SV.client.requireClient({ force: true });
            updateCheckout();
          });
        }
      } else {
        clientEl.innerHTML =
          '<span class="cart-client__eyebrow">Seus dados</span>' +
          '<span>Você informa nome e telefone ao finalizar.</span>';
      }
    }
  }

  function updateBadges() {
    const count = totalQty();
    const badges = document.querySelectorAll('[data-cart-count]');
    Array.prototype.forEach.call(badges, function (badge) {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = count <= 0;
    });
    const openButtons = document.querySelectorAll('[data-cart-open]');
    Array.prototype.forEach.call(openButtons, function (btn) {
      btn.setAttribute('aria-label', 'Abrir carrinho — ' + count + (count === 1 ? ' peça' : ' peças'));
    });
  }

  function render() {
    if (!dialog) return;
    renderItems();
    updateCheckout();
    updateBadges();
  }

  function persist() {
    writeStorage();
    updateBadges();
  }

  function changeQty(key, delta) {
    const item = items.find(function (entry) {
      return keyOf(entry) === key;
    });
    if (!item) return;
    item.qty = Math.min(MAX_QTY, Math.max(1, item.qty + delta));
    persist();
    render();
  }

  function removeItem(key) {
    items = items.filter(function (entry) {
      return keyOf(entry) !== key;
    });
    persist();
    render();
    toast('Item removido do carrinho.');
  }

  function clear(options) {
    const opts = options || {};
    items = [];
    persist();
    if (dialog) render();
    if (!opts.silent) close();
  }

  function add(entry) {
    const productId = String((entry && entry.productId) || '');
    if (!productId || !product(productId)) {
      toast('Não foi possível adicionar este produto.');
      return false;
    }
    const next = {
      productId: productId,
      colorId: colorId(entry.colorId),
      size: normalizeSize(entry.size),
      qty: normalizeQty(entry.qty)
    };
    const key = keyOf(next);
    const existing = items.find(function (item) {
      return keyOf(item) === key;
    });
    if (existing) existing.qty = Math.min(MAX_QTY, existing.qty + next.qty);
    else items.push(next);
    persist();
    if (dialog) render();
    open();
    return true;
  }

  function open() {
    const d = ensureDialog();
    cepValue = cepValue || '';
    if (!d.open) {
      render();
      d.showModal();
    } else {
      render();
    }
  }

  function close() {
    if (dialog && dialog.open) dialog.close();
  }

  function onLayout() {
    const buttons = document.querySelectorAll('[data-cart-open]');
    Array.prototype.forEach.call(buttons, function (btn) {
      if (btn.getAttribute('data-cart-bound') === '1') return;
      btn.setAttribute('data-cart-bound', '1');
      btn.addEventListener('click', function (event) {
        event.preventDefault();
        open();
      });
    });
    updateBadges();
  }

  function init() {
    ensureDialog();
    items = sanitizeItems(readStorage());
    writeStorage();
    document.addEventListener('sv:layout', onLayout);
    window.addEventListener('storage', function (event) {
      if (event.key !== CART_KEY) return;
      items = sanitizeItems(readStorage());
      if (dialog) render();
      updateBadges();
    });
    if (document.querySelector('.site-header')) onLayout();
    updateBadges();
    window.setTimeout(function () {
      if (document.querySelector('.site-header')) onLayout();
    }, 0);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  SV.cart = {
    add: add,
    open: open,
    close: close,
    clear: clear,
    count: totalQty,
    items: function () {
      return items.map(function (item) {
        return { ...item };
      });
    },
    message: buildMessage,
    checkoutUrl: checkoutUrl,
    onLayout: onLayout
  };
})();
