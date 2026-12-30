/* ==========================================================================
   Se Vira — Cliente REST para Supabase (Edge Functions + Storage assinado)
   Sem dependências externas; usa a chave publishable pública.
   ========================================================================== */

(function () {
  'use strict';

  const SV = (window.SV = window.SV || {});
  const config = window.SE_VIRA_CONFIG || {};

  function settings() {
    return config.supabase || {};
  }

  function baseUrl() {
    return String(settings().url || '').replace(/\/+$/, '');
  }

  function isEnabled() {
    const s = settings();
    return !!(s.enabled && s.url && s.publishableKey);
  }

  function functionName(name) {
    const fns = settings().functions || {};
    return fns[name] || name;
  }

  async function callFunction(name, payload) {
    if (!isEnabled()) {
      const err = new Error('Integração com o servidor não configurada.');
      err.code = 'NOT_CONFIGURED';
      throw err;
    }
    const s = settings();
    const url = baseUrl() + '/functions/v1/' + encodeURIComponent(functionName(name));
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    if (controller) {
      timer = window.setTimeout(function () {
        try {
          controller.abort();
        } catch (err) {
          /* ignora */
        }
      }, 12000);
    }
    let res;
    let text = '';
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: s.publishableKey,
          Authorization: 'Bearer ' + s.publishableKey
        },
        body: JSON.stringify(payload || {}),
        signal: controller ? controller.signal : undefined
      });
      text = await res.text();
    } catch (networkErr) {
      const err =
        networkErr && networkErr.name === 'AbortError'
          ? Object.assign(new Error('O servidor demorou para responder. Tente novamente.'), { code: 'TIMEOUT' })
          : Object.assign(new Error('Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.'), { code: 'NETWORK' });
      throw err;
    } finally {
      if (timer) window.clearTimeout(timer);
    }

    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch (err) {
      data = null;
    }

    if (!res.ok) {
      const rawMessage = data && (data.message || data.error);
      const functionMissing =
        res.status === 404 && /requested function was not found/i.test(String(rawMessage || ''));
      let message =
        rawMessage ||
        (res.status === 404
          ? 'Serviço não encontrado no servidor.'
          : res.status === 410
            ? 'Este link expirou.'
            : 'Não foi possível concluir a operação. Tente novamente.');
      let code = (data && (data.code || data.error)) || 'HTTP_' + res.status;
      if (functionMissing) {
        message = 'O serviço do site ainda não foi ativado no servidor.';
        code = 'FUNCTION_NOT_FOUND';
      }
      const err = new Error(message);
      err.status = res.status;
      err.code = code;
      throw err;
    }

    return data || {};
  }

  function resolveUploadUrl(upload) {
    if (!upload) return '';
    const candidate = upload.signedUrl || upload.signed_url || upload.url || '';
    const base = baseUrl();
    if (/^https?:\/\//i.test(candidate)) return candidate;
    if (candidate) {
      if (candidate.indexOf('/storage/v1') === 0) return base + candidate;
      if (candidate.indexOf('/') === 0) return base + '/storage/v1' + candidate;
      return base + '/storage/v1/' + candidate;
    }
    if (upload.path && upload.token) {
      return base + '/storage/v1/object/upload/sign/personalizacoes/' + upload.path + '?token=' + encodeURIComponent(upload.token);
    }
    return '';
  }

  function uploadSigned(upload, blob, onProgress) {
    return new Promise(function (resolve, reject) {
      const s = settings();
      const url = resolveUploadUrl(upload);
      if (!url) {
        reject(new Error('URL de upload inválida.'));
        return;
      }
      try {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', url, true);
        xhr.setRequestHeader('x-upsert', 'false');
        xhr.setRequestHeader('apikey', s.publishableKey);
        xhr.setRequestHeader('Authorization', 'Bearer ' + s.publishableKey);
        xhr.setRequestHeader('Content-Type', blob.type || 'application/octet-stream');
        if (xhr.upload && typeof onProgress === 'function') {
          xhr.upload.onprogress = function (event) {
            if (event.lengthComputable) onProgress(event.loaded / event.total);
          };
        }
        xhr.onload = function () {
          if (xhr.status >= 200 && xhr.status < 300) {
            if (typeof onProgress === 'function') onProgress(1);
            resolve({ status: xhr.status });
            return;
          }
          let message = 'Falha ao enviar o arquivo.';
          try {
            const parsed = JSON.parse(xhr.responseText || '{}');
            if (parsed.message) message = parsed.message;
          } catch (err) {
            /* ignora */
          }
          const error = new Error(message);
          error.status = xhr.status;
          reject(error);
        };
        xhr.onerror = function () {
          reject(new Error('Falha de rede ao enviar o arquivo.'));
        };
        xhr.ontimeout = function () {
          reject(new Error('Tempo esgotado ao enviar o arquivo.'));
        };
        xhr.send(blob);
      } catch (err) {
        reject(err);
      }
    });
  }

  SV.supabaseApi = {
    isEnabled: isEnabled,
    callFunction: callFunction,
    uploadSigned: uploadSigned,
    resolveUploadUrl: resolveUploadUrl,
    baseUrl: baseUrl
  };
})();
