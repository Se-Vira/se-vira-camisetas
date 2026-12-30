// ============================================================================
// Se Vira — Edge Function "pedido"
// Personalização: iniciar upload assinado → finalizar → consultar → limpar.
// Deploy: supabase functions deploy pedido --no-verify-jwt
// Secrets: SUPABASE_SECRET_KEY (ou SUPABASE_SERVICE_ROLE_KEY), SITE_URL, CLEANUP_SECRET
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const BUCKET = 'personalizacoes';
const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
const MAX_LAYOUT_BYTES = 8 * 1024 * 1024;
const COLORS = ['branco', 'preto'];
const PHOTO_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const PHOTO_MIME = ['image/jpeg', 'image/png', 'image/webp'];

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SERVICE_KEY =
  Deno.env.get('SUPABASE_SECRET_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const SITE_URL = (Deno.env.get('SITE_URL') || 'https://se-vira.github.io/se-vira-camisetas').replace(/\/+$/, '');
const CLEANUP_SECRET = Deno.env.get('CLEANUP_SECRET') || '';

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') || '';
  const allowed =
    origin === 'https://se-vira.github.io' ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const allowOrigin = allowed ? origin : 'https://se-vira.github.io';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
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

function cleanText(value: unknown, max = 180) {
  return String(value == null ? '' : value)
    .replace(/[\\/\u0000-\u001f]/g, ' ')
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
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (cleaned || fallback).slice(0, 90);
}

function notExpired(row: { expires_at?: string | null }) {
  if (!row.expires_at) return true;
  return new Date(row.expires_at).getTime() > Date.now();
}

async function actionIniciar(req: Request, body: Record<string, unknown>) {
  const cor = String(body.cor || '').toLowerCase();
  if (!COLORS.includes(cor)) return fail(req, 400, 'INVALID_COLOR', 'Cor inválida.');

  const fotoMime = String(body.fotoMime || '').toLowerCase();
  const layoutMime = String(body.layoutMime || '').toLowerCase();
  if (!PHOTO_MIME.includes(fotoMime)) {
    return fail(req, 400, 'INVALID_PHOTO_TYPE', 'Envie uma foto JPG, PNG ou WebP.');
  }
  if (layoutMime !== 'image/png') {
    return fail(req, 400, 'INVALID_LAYOUT_TYPE', 'O layout precisa ser PNG.');
  }

  const fotoTamanho = Number(body.fotoTamanho) || 0;
  const layoutTamanho = Number(body.layoutTamanho) || 0;
  if (fotoTamanho <= 0 || fotoTamanho > MAX_PHOTO_BYTES) {
    return fail(req, 413, 'PHOTO_TOO_LARGE', 'A foto precisa ter até 15 MB.');
  }
  if (layoutTamanho <= 0 || layoutTamanho > MAX_LAYOUT_BYTES) {
    return fail(req, 413, 'LAYOUT_TOO_LARGE', 'O layout gerado é muito grande.');
  }

  const fotoNome = cleanText(body.fotoNome, 160) || 'minha-foto';
  const id = crypto.randomUUID();
  const accessToken = randomToken();
  const layoutPath = `${id}/layout.png`;
  const fotoPath = `${id}/foto.${PHOTO_EXT[fotoMime]}`;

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
    console.error('pedido.iniciar insert', insertError.message);
    return fail(req, 500, 'DB_ERROR', 'Não foi possível iniciar o pedido. Tente novamente.');
  }

  const layoutSigned = await supabase.storage.from(BUCKET).createSignedUploadUrl(layoutPath);
  const fotoSigned = await supabase.storage.from(BUCKET).createSignedUploadUrl(fotoPath);
  if (layoutSigned.error || fotoSigned.error || !layoutSigned.data || !fotoSigned.data) {
    console.error('pedido.iniciar signed upload', layoutSigned.error?.message, fotoSigned.error?.message);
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
  const pedidoId = cleanText(body.pedidoId, 60);
  const accessToken = cleanText(body.accessToken, 80);
  if (!pedidoId || !accessToken) return fail(req, 400, 'INVALID_INPUT', 'Pedido inválido.');

  const { data: row, error } = await supabase
    .from('pedidos_personalizados')
    .select('id, access_token, layout_path, foto_path, status, expires_at')
    .eq('id', pedidoId)
    .eq('access_token', accessToken)
    .maybeSingle();

  if (error) {
    console.error('pedido.finalizar select', error.message);
    return fail(req, 500, 'DB_ERROR', 'Não foi possível finalizar o pedido.');
  }
  if (!row) return fail(req, 404, 'NOT_FOUND', 'Pedido não encontrado.');
  if (row.status === 'expirado' || !notExpired(row)) {
    return fail(req, 410, 'EXPIRED', 'Este pedido expirou.');
  }

  const { data: files, error: listError } = await supabase.storage.from(BUCKET).list(pedidoId);
  if (listError) {
    console.error('pedido.finalizar list', listError.message);
    return fail(req, 500, 'STORAGE_ERROR', 'Não foi possível conferir os arquivos.');
  }
  const names = new Set((files || []).map((f) => f.name));
  const expected = [row.layout_path.split('/').pop(), row.foto_path.split('/').pop()];
  if (!expected.every((name) => name && names.has(name))) {
    return fail(req, 422, 'UPLOAD_INCOMPLETE', 'O envio dos arquivos ainda não foi concluído.');
  }

  const { error: updateError } = await supabase
    .from('pedidos_personalizados')
    .update({ status: 'pronto' })
    .eq('id', pedidoId);
  if (updateError) {
    console.error('pedido.finalizar update', updateError.message);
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

  const { data: row, error } = await supabase
    .from('pedidos_personalizados')
    .select('id, access_token, cor, foto_nome, layout_path, foto_path, status, created_at, expires_at')
    .eq('access_token', token)
    .maybeSingle();

  if (error) {
    console.error('pedido.consultar select', error.message);
    return fail(req, 500, 'DB_ERROR', 'Não foi possível consultar o pedido.');
  }
  if (!row) return fail(req, 404, 'NOT_FOUND', 'Pedido não encontrado.');
  if (row.status === 'expirado' || !notExpired(row)) {
    if (row.status !== 'expirado') {
      await supabase.from('pedidos_personalizados').update({ status: 'expirado' }).eq('id', row.id);
    }
    return fail(req, 410, 'EXPIRED', 'Este link expirou.');
  }
  if (row.status !== 'pronto') {
    return fail(req, 409, 'NOT_READY', 'Este pedido ainda não está pronto. Aguarde alguns instantes e tente novamente.');
  }

  const code = row.id.slice(0, 6);
  const layoutFileName = `se-vira-layout-${code}.png`;
  const fotoFileName = `se-vira-foto-${code}-${safeFileName(row.foto_nome, 'foto')}`;

  const layoutSigned = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(row.layout_path, 1800, { download: layoutFileName });
  const fotoSigned = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(row.foto_path, 1800, { download: fotoFileName });

  if (layoutSigned.error || fotoSigned.error || !layoutSigned.data || !fotoSigned.data) {
    console.error('pedido.consultar signed', layoutSigned.error?.message, fotoSigned.error?.message);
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
  if (secret !== CLEANUP_SECRET) return fail(req, 403, 'FORBIDDEN', 'Acesso negado.');

  const nowIso = new Date().toISOString();
  const { data: rows, error } = await supabase
    .from('pedidos_personalizados')
    .select('id, layout_path, foto_path')
    .lt('expires_at', nowIso);

  if (error) {
    console.error('pedido.limpar select', error.message);
    return fail(req, 500, 'DB_ERROR', 'Não foi possível listar os pedidos expirados.');
  }

  let removedFiles = 0;
  let removedRows = 0;
  for (const row of rows || []) {
    const paths = [row.layout_path, row.foto_path].filter(Boolean);
    if (paths.length) {
      const { error: rmError } = await supabase.storage.from(BUCKET).remove(paths);
      if (!rmError) removedFiles += paths.length;
    }
    const { error: delError } = await supabase.from('pedidos_personalizados').delete().eq('id', row.id);
    if (!delError) removedRows += 1;
  }

  return json(req, 200, { ok: true, removedOrders: removedRows, removedFiles });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(req) });
  if (req.method !== 'POST') return fail(req, 405, 'METHOD_NOT_ALLOWED', 'Método não permitido.');
  if (!SUPABASE_URL || !SERVICE_KEY) {
    return fail(req, 500, 'SERVER_CONFIG', 'Servidor não configurado.');
  }

  let body: Record<string, unknown> = {};
  try {
    const text = await req.text();
    body = text ? JSON.parse(text) : {};
  } catch (err) {
    return fail(req, 400, 'INVALID_JSON', 'Requisição inválida.');
  }

  const action = String(body.action || '');
  try {
    if (action === 'iniciar') return await actionIniciar(req, body);
    if (action === 'finalizar') return await actionFinalizar(req, body);
    if (action === 'consultar') return await actionConsultar(req, body);
    if (action === 'limpar') return await actionLimpar(req, body);
    return fail(req, 400, 'INVALID_ACTION', 'Ação inválida.');
  } catch (err) {
    console.error('pedido.unhandled', err instanceof Error ? err.message : 'erro');
    return fail(req, 500, 'INTERNAL_ERROR', 'Erro inesperado. Tente novamente.');
  }
});
