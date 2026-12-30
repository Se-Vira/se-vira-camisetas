/* ==========================================================================
   Se Vira — Cliente: cadastro antes do catálogo, visitas e saudação
   ========================================================================== */

(function () {
  'use strict';

  const SV = (window.SV = window.SV || {});
  const CLIENT_KEY = 'se-vira:cliente:v1';
  const VISITOR_KEY = 'se-vira:visitante:v1';
  const PENDING_KEY = 'se-vira:cadastro-pendente:v1';

  let client = null;
  let visitorId = '';
  let gateDialog = null;
  let gateResolve = null;
  let gateMode = 'register';
  let gateLoading = false;
  let readyPromise = null;
  let layoutBound = false;

  function readJson(key) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  function writeJson(key, value) {
    try {
      if (value == null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      /* armazenamento indisponível */
    }
  }

  function makeId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    } catch (err) {
      /* ignora */
    }
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function ensureVisitorId() {
    let id = '';
    try {
      id = window.localStorage.getItem(VISITOR_KEY) || '';
    } catch (err) {
      id = '';
    }
    if (!/^[A-Za-z0-9_-]{8,90}$/.test(id)) {
      id = 'v-' + makeId();
      try {
        window.localStorage.setItem(VISITOR_KEY, id);
      } catch (err) {
        /* ignora */
      }
    }
    visitorId = id;
    return id;
  }

  function firstName(name) {
    return String(name || '').trim().split(/\s+/)[0] || '';
  }

  function onlyDigits(value) {
    return String(value == null ? '' : value).replace(/\D/g, '');
  }

  function formatPhoneInput(value) {
    let d = onlyDigits(value).slice(0, 11);
    if (!d) return '';
    if (d.length <= 2) return '(' + d;
    if (d.length <= 6) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    if (d.length <= 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
  }

  function formatPhoneCanonical(canonical) {
    let d = onlyDigits(canonical);
    if (d.indexOf('55') === 0 && d.length >= 12) d = d.slice(2);
    return formatPhoneInput(d);
  }

  function formatPhoneDisplay(value) {
    let d = onlyDigits(value);
    if (d.indexOf('55') === 0 && d.length >= 12) d = d.slice(2);
    return formatPhoneInput(d);
  }

  function canonicalPhone(value) {
    const d = onlyDigits(value);
    if (d.length === 10 || d.length === 11) return '55' + d;
    if (d.length === 12 || d.length === 13) return d;
    return '';
  }

  function validBirthDate(value) {
    const raw = String(value || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
    const date = new Date(raw + 'T00:00:00Z');
    if (Number.isNaN(date.getTime())) return false;
    if (date.toISOString().slice(0, 10) !== raw) return false;
    if (date.getTime() > Date.now()) return false;
    return date.getUTCFullYear() >= 1900;
  }

  function normalizeClient(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const nome = String(raw.nome || raw.name || '').replace(/\s+/g, ' ').trim();
    const telefone = canonicalPhone(raw.telefone || raw.phone || '');
    const dataNascimento = String(raw.dataNascimento || raw.birthDate || '').trim();
    if (!nome || !telefone) return null;
    return {
      id: String(raw.id || 'local-' + makeId()),
      nome: nome,
      telefone: telefone,
      dataNascimento: validBirthDate(dataNascimento) ? dataNascimento : ''
    };
  }

  function loadClient() {
    client = normalizeClient(readJson(CLIENT_KEY));
    if (client) writeJson(CLIENT_KEY, client);
    return client;
  }

  function saveClient(next) {
    const normalized = normalizeClient(next);
    if (!normalized) return null;
    client = normalized;
    writeJson(CLIENT_KEY, client);
    updateGreeting();
    return client;
  }

  function getClient() {
    return client ? { ...client } : null;
  }

  function svgClose() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12"/><path d="M18 6 6 18"/></svg>';
  }

  function ensureGate() {
    if (gateDialog) return gateDialog;
    const dialog = document.createElement('dialog');
    dialog.className = 'client-gate';
    dialog.id = 'client-gate';
    dialog.setAttribute('aria-labelledby', 'client-gate-title');
    dialog.innerHTML =
      '<div class="client-gate__panel">' +
      '<button type="button" class="client-gate__close" data-gate-close aria-label="Fechar cadastro">' +
      svgClose() +
      '</button>' +
      '<div class="client-gate__brand">' +
      '<img src="assets/logo-se-vira.webp" alt="Se Vira · Camisetas" width="1571" height="585">' +
      '<span>Cadastro rápido</span>' +
      '</div>' +
      '<p class="eyebrow"><span class="eyebrow__dot" aria-hidden="true"></span>Bem-vindo à Se Vira</p>' +
      '<h2 class="client-gate__title" id="client-gate-title">Antes de ver as estampas, conta pra gente quem é você.</h2>' +
      '<p class="client-gate__sub" data-gate-sub>Preencha seus dados uma vez. Nas próximas visitas, chamamos você pelo nome e agilizamos seu atendimento.</p>' +
      '<form class="client-gate__form" data-gate-form novalidate>' +
      '<div class="field">' +
      '<label for="client-gate-name">Nome completo</label>' +
      '<input id="client-gate-name" name="nome" type="text" autocomplete="name" maxlength="100" placeholder="Seu nome" required>' +
      '</div>' +
      '<div class="field-row">' +
      '<div class="field">' +
      '<label for="client-gate-phone">Telefone / WhatsApp</label>' +
      '<input id="client-gate-phone" name="telefone" type="tel" inputmode="tel" autocomplete="tel" maxlength="16" placeholder="(19) 99969-2598" required>' +
      '</div>' +
      '<div class="field">' +
      '<label for="client-gate-birth">Data de nascimento</label>' +
      '<input id="client-gate-birth" name="dataNascimento" type="date" autocomplete="bday" min="1900-01-01" required>' +
      '</div>' +
      '</div>' +
      '<label class="client-gate__consent" data-gate-consent-wrap>' +
      '<input type="checkbox" name="consent" required>' +
      '<span>Concordo em salvar meus dados para atendimento e histórico de visitas, conforme o <a href="sobre.html#privacidade" target="_blank" rel="noopener">aviso de privacidade</a>.</span>' +
      '</label>' +
      '<p class="form-error" data-gate-error role="alert" hidden></p>' +
      '<button type="submit" class="btn btn--primary btn--lg btn--block" data-gate-submit>Entrar no catálogo</button>' +
      '<button type="button" class="btn btn--outline btn--block" data-gate-offline hidden>Continuar sem conexão</button>' +
      '</form>' +
      '<p class="client-gate__privacy">Sua data de nascimento não vai na mensagem do WhatsApp. Os dados ficam no Supabase e são usados para atendimento e histórico de visitas; neste dispositivo, guardamos sua identificação para lembrar seu nome.</p>' +
      '</div>';
    document.body.appendChild(dialog);
    gateDialog = dialog;

    const form = dialog.querySelector('[data-gate-form]');
    const phone = dialog.querySelector('#client-gate-phone');
    const birth = dialog.querySelector('#client-gate-birth');
    const closeBtn = dialog.querySelector('[data-gate-close]');
    const offlineBtn = dialog.querySelector('[data-gate-offline]');

    const today = new Date();
    const max = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    birth.setAttribute('max', max);

    phone.addEventListener('input', function () {
      phone.value = formatPhoneInput(phone.value);
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      submitGate();
    });

    closeBtn.addEventListener('click', closeGateIfAllowed);
    offlineBtn.addEventListener('click', useOffline);

    dialog.addEventListener('cancel', function (event) {
      if (gateMode !== 'edit' && !client) event.preventDefault();
    });
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) closeGateIfAllowed();
    });

    return dialog;
  }

  function setGateError(message) {
    if (!gateDialog) return;
    const error = gateDialog.querySelector('[data-gate-error]');
    if (!error) return;
    error.textContent = message || '';
    error.hidden = !message;
  }

  function setGateLoading(loading) {
    gateLoading = loading;
    if (!gateDialog) return;
    const submit = gateDialog.querySelector('[data-gate-submit]');
    const offline = gateDialog.querySelector('[data-gate-offline]');
    if (submit) {
      submit.disabled = loading;
      submit.textContent = loading ? 'Entrando...' : gateMode === 'edit' ? 'Salvar alterações' : 'Entrar no catálogo';
    }
    if (offline) offline.disabled = loading;
    if (gateDialog.querySelector('[data-gate-close]')) {
      gateDialog.querySelector('[data-gate-close]').hidden = gateMode !== 'edit';
    }
  }

  function prepopulateGate() {
    if (!gateDialog) return;
    const form = gateDialog.querySelector('[data-gate-form]');
    form.reset();
    setGateError('');
    const consentWrap = gateDialog.querySelector('[data-gate-consent-wrap]');
    const title = gateDialog.querySelector('#client-gate-title');
    const sub = gateDialog.querySelector('[data-gate-sub]');
    const offline = gateDialog.querySelector('[data-gate-offline]');
    offline.hidden = true;
    if (gateMode === 'edit' && client) {
      form.elements.nome.value = client.nome;
      form.elements.telefone.value = formatPhoneCanonical(client.telefone);
      form.elements.dataNascimento.value = client.dataNascimento || '';
      form.elements.consent.checked = true;
      consentWrap.hidden = true;
      title.textContent = 'Seus dados';
      sub.textContent = 'Atualize seu nome, telefone ou data de nascimento. As próximas visitas usarão essas informações.';
    } else {
      consentWrap.hidden = false;
      title.textContent = 'Antes de ver as estampas, conta pra gente quem é você.';
      sub.textContent = 'Preencha seus dados uma vez. Nas próximas visitas, chamamos você pelo nome e agilizamos seu atendimento.';
    }
    if (!client && gateMode !== 'edit' && window.SV && SV.supabaseApi && !SV.supabaseApi.isEnabled()) {
      offline.hidden = false;
    }
    setGateLoading(false);
  }

  function validateGateForm() {
    const form = gateDialog.querySelector('[data-gate-form]');
    const nome = String(form.elements.nome.value || '').replace(/\s+/g, ' ').trim();
    const telDigits = onlyDigits(form.elements.telefone.value);
    const dataNascimento = String(form.elements.dataNascimento.value || '');
    const consent = !!form.elements.consent.checked;

    if (nome.length < 2 || !/[A-Za-zÀ-ÿ]/.test(nome)) {
      return { error: 'Informe seu nome completo.', focus: form.elements.nome };
    }
    if (telDigits.length < 10 || telDigits.length > 11) {
      return { error: 'Informe um telefone válido com DDD, por exemplo (19) 99969-2598.', focus: form.elements.telefone };
    }
    if (!validBirthDate(dataNascimento)) {
      return { error: 'Informe uma data de nascimento válida.', focus: form.elements.dataNascimento };
    }
    if (gateMode !== 'edit' && !consent) {
      return { error: 'É necessário concordar com o uso dos dados para continuar.', focus: form.elements.consent };
    }
    return {
      data: {
        nome: nome,
        telefone: canonicalPhone(telDigits),
        dataNascimento: dataNascimento
      }
    };
  }

  function closeGateIfAllowed() {
    if (!gateDialog) return;
    if (gateMode !== 'edit' && !client) return;
    gateDialog.close();
    const resolve = gateResolve;
    gateResolve = null;
    if (resolve) resolve(client ? getClient() : null);
  }

  function openGate(mode, options) {
    const dialog = ensureGate();
    gateMode = mode || 'register';
    prepopulateGate();
    if (!dialog.open) {
      dialog.showModal();
      window.setTimeout(function () {
        const first = dialog.querySelector('#client-gate-name');
        if (first) {
          try {
            first.focus({ preventScroll: true });
          } catch (err) {
            first.focus();
          }
        }
      }, 40);
    }
    return new Promise(function (resolve) {
      gateResolve = resolve;
    });
  }

  function requireClient(options) {
    const opts = options || {};
    if (client && !opts.force) return Promise.resolve(getClient());
    return openGate(client && opts.force ? 'edit' : 'register');
  }

  function queuePending(payload) {
    writeJson(PENDING_KEY, payload);
  }

  async function flushPending() {
    const pending = readJson(PENDING_KEY);
    if (!pending || !window.SV || !SV.supabaseApi || !SV.supabaseApi.isEnabled()) return;
    try {
      const response = await SV.supabaseApi.callFunction('cliente', {
        action: 'registrar',
        nome: pending.nome,
        telefone: pending.telefone,
        dataNascimento: pending.dataNascimento,
        visitorId: visitorId,
        pagina: pending.pagina || 'catalogo'
      });
      writeJson(PENDING_KEY, null);
      if (response && response.cliente) {
        saveClient(response.cliente);
        if (window.SV.ui && typeof SV.ui.toast === 'function') {
          SV.ui.toast('Cadastro sincronizado. Bem-vindo(a), ' + firstName(client.nome) + '!');
        }
      }
    } catch (err) {
      /* permanece pendente para a próxima visita */
    }
  }

  function saveOffline(payload) {
    const local = saveClient({
      id: client ? client.id : 'local-' + makeId(),
      nome: payload.nome,
      telefone: payload.telefone,
      dataNascimento: payload.dataNascimento
    });
    queuePending({
      nome: payload.nome,
      telefone: payload.telefone,
      dataNascimento: payload.dataNascimento,
      pagina: document.body.getAttribute('data-page') || 'catalogo'
    });
    if (gateDialog && gateDialog.open) gateDialog.close();
    const resolve = gateResolve;
    gateResolve = null;
    if (resolve) resolve(local);
    updateGreeting();
    if (window.SV.ui && typeof SV.ui.toast === 'function') {
      SV.ui.toast('Cadastro salvo neste dispositivo. Vamos sincronizar quando a conexão voltar.');
    }
  }

  function useOffline() {
    if (!gateDialog) return;
    const form = gateDialog.querySelector('[data-gate-form]');
    const nome = String(form.elements.nome.value || '').replace(/\s+/g, ' ').trim();
    const telDigits = onlyDigits(form.elements.telefone.value);
    const dataNascimento = String(form.elements.dataNascimento.value || '');
    if (nome.length < 2 || telDigits.length < 10 || telDigits.length > 11 || !validBirthDate(dataNascimento)) {
      setGateError('Preencha nome, telefone e data de nascimento para continuar offline.');
      return;
    }
    saveOffline({
      nome: nome,
      telefone: canonicalPhone(telDigits),
      dataNascimento: dataNascimento
    });
  }

  async function submitGate() {
    if (gateLoading || !gateDialog) return;
    setGateError('');
    const validation = validateGateForm();
    if (validation.error) {
      setGateError(validation.error);
      if (validation.focus) {
        try {
          validation.focus.focus();
        } catch (err) {
          /* ignora */
        }
      }
      return;
    }
    const data = validation.data;
    const offlineBtn = gateDialog.querySelector('[data-gate-offline]');

    if (!window.SV || !SV.supabaseApi || !SV.supabaseApi.isEnabled()) {
      setGateError('O cadastro online não está disponível agora. Você pode continuar offline e sincronizamos depois.');
      offlineBtn.hidden = false;
      return;
    }

    setGateLoading(true);
    try {
      const response = await SV.supabaseApi.callFunction('cliente', {
        action: 'registrar',
        nome: data.nome,
        telefone: data.telefone,
        dataNascimento: data.dataNascimento,
        visitorId: visitorId,
        pagina: document.body.getAttribute('data-page') || 'catalogo'
      });
      const saved = saveClient(response && response.cliente ? response.cliente : data);
      writeJson(PENDING_KEY, null);
      if (gateDialog.open) gateDialog.close();
      const resolve = gateResolve;
      gateResolve = null;
      setGateLoading(false);
      if (resolve) resolve(saved);
      updateGreeting();
      if (window.SV.ui && typeof SV.ui.toast === 'function') {
        SV.ui.toast(
          gateMode === 'edit'
            ? 'Dados atualizados.'
            : 'Tudo certo, ' + firstName(saved.nome) + '! Bom te ver por aqui.'
        );
      }
    } catch (err) {
      setGateLoading(false);
      const status = err && err.status;
      const code = err && err.code;
      if (status === 404 || code === 'NOT_FOUND' || code === 'NOT_CONFIGURED') {
        saveOffline({
          nome: data.nome,
          telefone: data.telefone,
          dataNascimento: data.dataNascimento
        });
        return;
      }
      const message = err && err.message ? err.message : 'Não foi possível salvar seu cadastro. Tente novamente.';
      setGateError(message);
      offlineBtn.hidden = false;
    }
  }

  function recordVisit(page) {
    if (!window.SV || !SV.supabaseApi || !SV.supabaseApi.isEnabled()) return Promise.resolve(null);
    return SV.supabaseApi
      .callFunction('cliente', {
        action: 'visita',
        visitorId: visitorId,
        pagina: page || document.body.getAttribute('data-page') || 'site'
      })
      .catch(function () {
        return null;
      });
  }

  function bindGreetingClicks(el) {
    if (el.getAttribute('data-greeting-bound') === '1') return;
    el.setAttribute('data-greeting-bound', '1');
    el.addEventListener('click', function () {
      requireClient({ force: true });
    });
  }

  function updateGreeting() {
    const chips = document.querySelectorAll('[data-client-greeting]');
    Array.prototype.forEach.call(chips, function (el) {
      if (client) {
        el.hidden = false;
        const label = 'Olá, ' + firstName(client.nome);
        const span = el.querySelector('[data-greeting-text]');
        if (span) span.textContent = label;
        else el.textContent = label;
        el.setAttribute('title', 'Ver ou editar meus dados');
        bindGreetingClicks(el);
      } else {
        el.hidden = true;
      }
    });
    const inline = document.querySelectorAll('[data-client-greeting-inline]');
    Array.prototype.forEach.call(inline, function (el) {
      if (client) {
        el.textContent = 'Olá, ' + firstName(client.nome) + '!';
        el.hidden = false;
      } else {
        el.hidden = true;
        el.textContent = '';
      }
    });
  }

  function onLayout() {
    updateGreeting();
  }

  function whenReady() {
    return readyPromise || Promise.resolve(getClient());
  }

  async function init() {
    ensureVisitorId();
    loadClient();
    ensureGate();

    document.addEventListener('sv:layout', onLayout);
    if (document.querySelector('.site-header')) updateGreeting();

    await flushPending();

    const page = document.body.getAttribute('data-page') || 'site';
    if (page === 'catalog' && !client) {
      readyPromise = requireClient();
      // a visita deste carregamento é gravada junto com o cadastro (action registrar)
    } else {
      readyPromise = Promise.resolve(getClient());
      recordVisit(page);
    }

    window.setTimeout(function () {
      if (document.querySelector('.site-header')) updateGreeting();
    }, 0);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  SV.client = {
    get: getClient,
    save: saveClient,
    requireClient: requireClient,
    whenReady: whenReady,
    onLayout: onLayout,
    updateGreeting: updateGreeting,
    recordVisit: recordVisit,
    firstName: firstName,
    formatPhone: formatPhoneDisplay,
    canonicalPhone: canonicalPhone,
    makeId: makeId
  };
})();
