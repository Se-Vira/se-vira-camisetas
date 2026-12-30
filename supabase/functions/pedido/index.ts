// ============================================================================
// Se Vira — Edge Function "pedido"
// Personalização: iniciar upload assinado → finalizar → consultar → limpar.
// Deploy: supabase functions deploy pedido --no-verify-jwt
// Secrets: SE_VIRA_SUPABASE_SECRET_KEY (ou SUPABASE_SERVICE_ROLE_KEY), SITE_URL,
//          CLEANUP_SECRET, ALLOWED_ORIGINS (opcional)
// ============================================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

const BUCKET = 'personalizacoes';
const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
const MAX_LAYOUT_BYTES = 8 * 1024 * 1024;
const MAX_BODY_BYTES = 64 * 1024;
const SIGNED_URL_TTL_SECONDS = 1800;
const COLORS = ['branco', 'preto'];
const PHOTO_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const PHOTO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
};
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_RE = /^[a-f0-9]{48}$/;
const DEFAULT_SITE_URL = 'https://se-vira.github.io/se-vira-camisetas';
const DEFAULT_ORIGIN = 'https://se-vira.github.io';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SERVICE_KEY =
  Deno.env.get('SE_VIRA_SUPABASE_SECRET_KEY') ||
  Deno.env.get('SUPABASE_SECRET_KEY') ||
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
  '';
const SITE_URL = (Deno.env.get('SITE_URL') || DEFAULT_SITE_URL).replace(/\/+$/, '');
const CLEANUP_SECRET = Deno.env.get('CLEANUP_SECRET') || '';
const EXTRA_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

let supabaseClient: ReturnType<typeof createClient> | null = null;

function db() {
  if (!supabaseClient) {
    supabaseClient = createClient(SUPABASE_URL, SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  }
  return supabaseClient;
}

function isAllowedOrigin(origin: string) {
  if (!origin) return false;
  if (origin === DEFAULT_ORIGIN) return true;
  if (EXTRA_ORIGINS.includes(origin)) return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') || '';
  return {
    'Access-Control-Allow-Origin': isAllowedOrigin(origin) ? origin : DEFAULT_ORIGIN,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

function json(req: Request, status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(req),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function fail(req: Request, status: number, code: string, message: string) {
  return json(req, status, { error: code, message });
}

function logError(scope: string, error: unknown) {
  const err = (error || {}) as { code?: unknown; message?: unknown };
  const code = typeof err.code === 'string' ? err.code : 'unknown';
  const message = typeof err.message === 'string' ? err.message.slice(0, 160) : '';
  console.error(scope, code, message);
}

async function parseBody(
  req: Request
): Promise<{ body: Record<string, unknown> } | { response: Response }> {
  const contentLength = Number(req.headers.get('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return { response: fail(req, 413, 'PAYLOAD_TOO_LARGE', 'Requisição muito grande.') };
  }
  try {
    const text = await req.text();
    if (text.length > MAX_BODY_BYTES) {
      return { response: fail(req, 413, 'PAYLOAD_TOO_LARGE', 'Requisição muito grande.') };
    }
    if (!text.trim()) return { body: {} };
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { response: fail(req, 400, 'INVALID_JSON', 'Requisição inválida.') };
    }
    return { body: parsed as Record<string, unknown> };
  } catch (err) {
    return { response: fail(req, 400, 'INVALID_JSON', 'Requisição inválida.') };
  }
}

function cleanText(value: unknown, max = 180) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f\\/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function randomToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function safeFileName(name: string, fallback: string) {
  const cleaned = String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/-+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '');
  return (cleaned || fallback).slice(0, 90);
}

function notExpired(row: { expires_at?: string | null }) {
  if (!row.expires_at) return true;
  return new Date(row.expires_at).getTime() > Date.now();
}

function validStoredFile(meta: unknown, allowedMime: string[], maxBytes: number) {
  if (!meta || typeof meta !== 'object') return true;
  const data = meta as Record<string, unknown>;
  const rawSize = data.size ?? data.contentLength;
  if (rawSize != null) {
    const size = Number(rawSize);
    if (!Number.isFinite(size) || size <= 0 || size > maxBytes) return false;
  }
  const mimetype = data.mimetype == null ? '' : String(data.mimetype).toLowerCase();
  if (mimetype && !allowedMime.includes(mimetype)) return false;
  return true;
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function actionIniciar(req: Request, body: Record<string, unknown>) {
  const cor = String(body.cor || '').trim().toLowerCase();
  if (!COLORS.includes(cor)) return fail(req, 400, 'INVALID_COLOR', 'Cor inválida.');

  const fotoMime = String(body.fotoMime || '').trim().toLowerCase();
  const layoutMime = String(body.layoutMime || '').trim().toLowerCase();
  if (!PHOTO_MIME.includes(fotoMime)) {
    return fail(req, 400, 'INVALID_PHOTO_TYPE', 'Envie uma foto JPG, PNG ou WebP.');
  }
  if (layoutMime !== 'image/png') {
    return fail(req, 400, 'INVALID_LAYOUT_TYPE', 'O layout precisa ser PNG.');
  }

  const fotoTamanho = Number(body.fotoTamanho);
  const layoutTamanho = Number(body.layoutTamanho);
  if (!Number.isInteger(fotoTamanho) || fotoTamanho <= 0 || fotoTamanho > MAX_PHOTO_BYTES) {
    return fail(req, 413, 'PHOTO_TOO_LARGE', 'A foto precisa ter até 15 MB.');
  }
  if (
    !Number.isInteger(layoutTamanho) ||
    layoutTamanho <= 0 ||
    layoutTamanho > MAX_LAYOUT_BYTES
  ) {
    return fail(req, 413, 'LAYOUT_TOO_LARGE', 'O layout gerado é muito grande.');
  }

  const fotoNome = cleanText(body.fotoNome, 160) || 'minha-foto';
  const id = crypto.randomUUID();
  const accessToken = randomToken();
  const layoutPath = `${id}/layout.png`;
  const fotoPath = `${id}/foto.${PHOTO_EXT[fotoMime]}`;
  const supabase = db();

  const { error: insertError } = await supabase.from('pedidos_personalizados').insert({
    id,
    access_token: accessToken,
    cor,
    foto_nome: fotoNome,
    layout_path: layoutPath,
    foto_path: fotoPath,
    status: 'pendente'
  });
  if (insertError) {
    logError('pedido.iniciar insert', insertError);
    return fail(req, 500, 'DB_ERROR', 'Não foi possível iniciar o pedido. Tente novamente.');
  }

  const layoutSigned = await supabase.storage.from(BUCKET).createSignedUploadUrl(layoutPath);
  const fotoSigned = await supabase.storage.from(BUCKET).createSignedUploadUrl(fotoPath);
  if (layoutSigned.error || fotoSigned.error || !layoutSigned.data || !fotoSigned.data) {
    logError('pedido.iniciar signed upload', layoutSigned.error || fotoSigned.error);
    await supabase.from('pedidos_personalizados').delete().eq('id', id);
    return fail(req, 500, 'STORAGE_ERROR', 'Não foi possível preparar o envio dos arquivos.');
  }

  return json(req, 200, {
    ok: true,
    pedidoId: id,
    accessToken,
    uploads: {
      layout: {
        path: layoutSigned.data.path,
        token: layoutSigned.data.token,
        signedUrl: layoutSigned.data.signedUrl
      },
      photo: {
        path: fotoSigned.data.path,
        token: fotoSigned.data.token,
        signedUrl: fotoSigned.data.signedUrl
      }
    }
  });
}

async function actionFinalizar(req: Request, body: Record<string, unknown>) {
  const pedidoId = cleanText(body.pedidoId, 60).toLowerCase();
  const accessToken = cleanText(body.accessToken, 80);
  if (!pedidoId || !accessToken) return fail(req, 400, 'INVALID_INPUT', 'Pedido inválido.');
  if (!UUID_RE.test(pedidoId) || !TOKEN_RE.test(accessToken)) {
    return fail(req, 404, 'NOT_FOUND', 'Pedido não encontrado.');
  }

  const supabase = db();
  const { data: row, error } = await supabase
    .from('pedidos_personalizados')
    .select('id, access_token, layout_path, foto_path, status, expires_at')
    .eq('id', pedidoId)
    .eq('access_token', accessToken)
    .maybeSingle();

  if (error) {
    logError('pedido.finalizar select', error);
    return fail(req, 500, 'DB_ERROR', 'Não foi possível finalizar o pedido.');
  }
  if (!row) return fail(req, 404, 'NOT_FOUND', 'Pedido não encontrado.');
  if (row.status === 'expirado' || !notExpired(row)) {
    return fail(req, 410, 'EXPIRED', 'Este pedido expirou.');
  }

  const { data: files, error: listError } = await supabase.storage
    .from(BUCKET)
    .list(pedidoId, { limit: 100 });
  if (listError) {
    logError('pedido.finalizar list', listError);
    return fail(req, 500, 'STORAGE_ERROR', 'Não foi possível conferir os arquivos.');
  }

  const layoutName = row.layout_path.split('/').pop() || '';
  const fotoName = row.foto_path.split('/').pop() || '';
  const fileList = (files || []) as { name: string; metadata?: unknown }[];
  const byName = new Map(fileList.map((file) => [file.name, file] as const));
  const layoutFile = byName.get(layoutName);
  const fotoFile = byName.get(fotoName);
  if (!layoutName || !fotoName || !layoutFile || !fotoFile) {
    return fail(req, 422, 'UPLOAD_INCOMPLETE', 'O envio dos arquivos ainda não foi concluído.');
  }
  if (
    !validStoredFile(layoutFile.metadata, ['image/png'], MAX_LAYOUT_BYTES) ||
    !validStoredFile(fotoFile.metadata, PHOTO_MIME, MAX_PHOTO_BYTES)
  ) {
    return fail(req, 422, 'INVALID_UPLOAD', 'Os arquivos enviados são inválidos.');
  }

  const { error: updateError } = await supabase
    .from('pedidos_personalizados')
    .update({ status: 'pronto' })
    .eq('id', row.id)
    .eq('access_token', accessToken);
  if (updateError) {
    logError('pedido.finalizar update', updateError);
    return fail(req, 500, 'DB_ERROR', 'Não foi possível finalizar o pedido.');
  }

  return json(req, 200, {
    ok: true,
    pedidoUrl: `${SITE_URL}/pedido.html?p=${encodeURIComponent(accessToken)}`,
    code: pedidoId.slice(0, 6)
  });
}

async function actionConsultar(req: Request, body: Record<string, unknown>) {
  const token = cleanText(body.token, 80);
  if (!token) return fail(req, 400, 'INVALID_TOKEN', 'Link inválido.');
  if (!TOKEN_RE.test(token)) return fail(req, 404, 'NOT_FOUND', 'Pedido não encontrado.');

  const supabase = db();
  const { data: row, error } = await supabase
    .from('pedidos_personalizados')
    .select('id, access_token, cor, foto_nome, layout_path, foto_path, status, created_at, expires_at')
    .eq('access_token', token)
    .maybeSingle();

  if (error) {
    logError('pedido.consultar select', error);
    return fail(req, 500, 'DB_ERROR', 'Não foi possível consultar o pedido.');
  }
  if (!row) return fail(req, 404, 'NOT_FOUND', 'Pedido não encontrado.');
  if (row.status === 'expirado' || !notExpired(row)) {
    if (row.status !== 'expirado') {
      const { error: expireError } = await supabase
        .from('pedidos_personalizados')
        .update({ status: 'expirado' })
        .eq('id', row.id);
      if (expireError) logError('pedido.consultar expire', expireError);
    }
    return fail(req, 410, 'EXPIRED', 'Este link expirou.');
  }
  if (row.status !== 'pronto') {
    return fail(
      req,
      409,
      'NOT_READY',
      'Este pedido ainda não está pronto. Aguarde alguns instantes e tente novamente.'
    );
  }

  const code = row.id.slice(0, 6);
  const layoutFileName = `se-vira-layout-${code}.png`;
  const fotoFileName = `se-vira-foto-${code}-${safeFileName(row.foto_nome, 'foto')}`;

  const layoutSigned = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(row.layout_path, SIGNED_URL_TTL_SECONDS, { download: layoutFileName });
  const fotoSigned = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(row.foto_path, SIGNED_URL_TTL_SECONDS, { download: fotoFileName });

  if (layoutSigned.error || fotoSigned.error || !layoutSigned.data || !fotoSigned.data) {
    logError('pedido.consultar signed', layoutSigned.error || fotoSigned.error);
    return fail(req, 500, 'STORAGE_ERROR', 'Não foi possível gerar os links dos arquivos.');
  }

  return json(req, 200, {
    ok: true,
    pedido: {
      code,
      cor: row.cor,
      fotoNome: row.foto_nome,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      layoutUrl: layoutSigned.data.signedUrl,
      layoutFileName,
      fotoUrl: fotoSigned.data.signedUrl,
      fotoFileName
    }
  });
}

async function actionLimpar(req: Request, body: Record<string, unknown>) {
  if (!CLEANUP_SECRET) {
    return fail(req, 503, 'CLEANUP_DISABLED', 'Limpeza não configurada.');
  }
  const secret = String(body.secret || '');
  if (!safeEqual(secret, CLEANUP_SECRET)) return fail(req, 403, 'FORBIDDEN', 'Acesso negado.');

  const supabase = db();
  const nowIso = new Date().toISOString();
  let removedFiles = 0;
  let removedRows = 0;

  for (let batch = 0; batch < 10; batch += 1) {
    const { data: rows, error } = await supabase
      .from('pedidos_personalizados')
      .select('id, layout_path, foto_path')
      .lt('expires_at', nowIso)
      .limit(100);

    if (error) {
      logError('pedido.limpar select', error);
      return fail(req, 500, 'DB_ERROR', 'Não foi possível listar os pedidos expirados.');
    }
    if (!rows || rows.length === 0) break;

    let processedAny = false;
    for (const row of rows) {
      const folder = row.id;
      const paths = new Set<string>();
      if (row.layout_path) paths.add(row.layout_path);
      if (row.foto_path) paths.add(row.foto_path);

      const { data: listed, error: listError } = await supabase.storage
        .from(BUCKET)
        .list(folder, { limit: 100 });
      if (listError) logError('pedido.limpar list', listError);
      const listedFiles = (listed || []) as { name?: string }[];
      for (const file of listedFiles) {
        if (file.name) paths.add(`${folder}/${file.name}`);
      }

      if (paths.size > 0) {
        const { data: removed, error: removeError } = await supabase.storage
          .from(BUCKET)
          .remove(Array.from(paths));
        if (removeError) {
          logError('pedido.limpar remove', removeError);
          continue;
        }
        removedFiles += (removed || []).length;
      }

      const { error: deleteError } = await supabase
        .from('pedidos_personalizados')
        .delete()
        .eq('id', row.id);
      if (deleteError) {
        logError('pedido.limpar delete', deleteError);
        continue;
      }
      removedRows += 1;
      processedAny = true;
    }

    if (rows.length < 100) break;
    if (!processedAny) break;
  }

  return json(req, 200, { ok: true, removedOrders: removedRows, removedFiles });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return fail(req, 405, 'METHOD_NOT_ALLOWED', 'Método não permitido.');
  }
  if (!SUPABASE_URL || !SERVICE_KEY) {
    return fail(req, 500, 'SERVER_CONFIG', 'Servidor não configurado.');
  }

  const parsed = await parseBody(req);
  if ('response' in parsed) return parsed.response;
  const body = parsed.body;
  const action = String(body.action || '');

  try {
    if (action === 'iniciar') return await actionIniciar(req, body);
    if (action === 'finalizar') return await actionFinalizar(req, body);
    if (action === 'consultar') return await actionConsultar(req, body);
    if (action === 'limpar') return await actionLimpar(req, body);
    return fail(req, 400, 'INVALID_ACTION', 'Ação inválida.');
  } catch (err) {
    logError('pedido.unhandled', err);
    return fail(req, 500, 'INTERNAL_ERROR', 'Erro inesperado. Tente novamente.');
  }
});
