// ============================================================================
// Se Vira — Edge Function "cliente"
// Cadastro de clientes do catálogo + histórico de visitas (data/hora/página).
// Deploy: supabase functions deploy cliente --no-verify-jwt
// Secrets: SE_VIRA_SUPABASE_SECRET_KEY (recomendado) ou SUPABASE_SERVICE_ROLE_KEY,
//          ALLOWED_ORIGINS (opcional)
// ============================================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

const MAX_BODY_BYTES = 64 * 1024;
const DEFAULT_ORIGIN = 'https://se-vira.github.io';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SERVICE_KEY =
  Deno.env.get('SE_VIRA_SUPABASE_SECRET_KEY') ||
  Deno.env.get('SUPABASE_SECRET_KEY') ||
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
  '';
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

function cleanText(value: unknown, max = 120) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f\\/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function normalizePhone(value: unknown) {
  let digits = String(value == null ? '' : value)
    .slice(0, 40)
    .replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) digits = '55' + digits;
  if (!/^55\d{10,11}$/.test(digits)) return '';
  return digits;
}

function validateVisitorId(value: unknown) {
  const id = cleanText(value, 90);
  if (!/^[A-Za-z0-9_-]{8,90}$/.test(id)) return '';
  return id;
}

function validateBirthDate(value: unknown) {
  const raw = String(value == null ? '' : value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return '';
  const date = new Date(raw + 'T00:00:00Z');
  if (Number.isNaN(date.getTime())) return '';
  if (date.toISOString().slice(0, 10) !== raw) return '';
  const now = new Date();
  if (date.getTime() > now.getTime()) return '';
  if (date.getUTCFullYear() < 1900) return '';
  return raw;
}

function normalizePage(value: unknown) {
  const raw = cleanText(value, 80).toLowerCase();
  if (!raw) return 'desconhecida';
  if (/^[a-z0-9-]{1,60}$/.test(raw)) return raw;
  return 'desconhecida';
}

async function insertVisit(clienteId: string | null, visitorId: string | null, pagina: string) {
  const { error } = await db().from('visitas').insert({
    cliente_id: clienteId,
    visitor_id: visitorId,
    pagina
  });
  if (error) logError('cliente.visita insert', error);
  return error;
}

async function actionRegistrar(req: Request, body: Record<string, unknown>) {
  const nome = cleanText(body.nome, 100);
  if (nome.length < 2) return fail(req, 400, 'INVALID_NAME', 'Informe seu nome completo.');
  if (!/[A-Za-zÀ-ÿ]/.test(nome)) return fail(req, 400, 'INVALID_NAME', 'Informe um nome válido.');

  const telefone = normalizePhone(body.telefone);
  if (!telefone) return fail(req, 400, 'INVALID_PHONE', 'Informe um telefone válido com DDD.');

  const dataNascimento = validateBirthDate(body.dataNascimento);
  if (!dataNascimento) {
    return fail(req, 400, 'INVALID_BIRTHDATE', 'Informe uma data de nascimento válida.');
  }

  const visitorId = validateVisitorId(body.visitorId) || null;
  const pagina = normalizePage(body.pagina || 'catalogo');
  const supabase = db();

  if (visitorId) {
    // visitor_id é único: libera o vínculo anterior do dispositivo antes de reatribuir.
    const { error: clearError } = await supabase
      .from('clientes')
      .update({ visitor_id: null })
      .eq('visitor_id', visitorId)
      .neq('telefone', telefone);
    if (clearError) {
      logError('cliente.registrar visitor clear', clearError);
      return fail(req, 500, 'DB_ERROR', 'Não foi possível salvar seu cadastro. Tente novamente.');
    }
  }

  const record: Record<string, unknown> = {
    nome,
    telefone,
    data_nascimento: dataNascimento,
    updated_at: new Date().toISOString()
  };
  if (visitorId) record.visitor_id = visitorId;

  const { data: cliente, error } = await supabase
    .from('clientes')
    .upsert(record, { onConflict: 'telefone' })
    .select('id, nome, telefone, data_nascimento')
    .single();

  if (error || !cliente) {
    logError('cliente.registrar upsert', error);
    return fail(req, 500, 'DB_ERROR', 'Não foi possível salvar seu cadastro. Tente novamente.');
  }

  const visitError = await insertVisit(cliente.id, visitorId, pagina);
  return json(req, 200, {
    ok: true,
    cliente: {
      id: cliente.id,
      nome: cliente.nome,
      telefone: cliente.telefone,
      dataNascimento: cliente.data_nascimento
    },
    visitSaved: !visitError
  });
}

async function actionVisita(req: Request, body: Record<string, unknown>) {
  const visitorId = validateVisitorId(body.visitorId);
  if (!visitorId) return fail(req, 400, 'INVALID_VISITOR', 'Visitante inválido.');
  const pagina = normalizePage(body.pagina);

  const { data, error } = await db()
    .from('clientes')
    .select('id')
    .eq('visitor_id', visitorId)
    .maybeSingle();
  if (error) {
    logError('cliente.visita select', error);
    return fail(req, 500, 'DB_ERROR', 'Não foi possível registrar a visita.');
  }

  const visitError = await insertVisit(data ? data.id : null, visitorId, pagina);
  if (visitError) return fail(req, 500, 'DB_ERROR', 'Não foi possível registrar a visita.');
  return json(req, 200, { ok: true, clienteId: data ? data.id : null });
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
    if (action === 'registrar') return await actionRegistrar(req, body);
    if (action === 'visita') return await actionVisita(req, body);
    return fail(req, 400, 'INVALID_ACTION', 'Ação inválida.');
  } catch (err) {
    logError('cliente.unhandled', err);
    return fail(req, 500, 'INTERNAL_ERROR', 'Erro inesperado. Tente novamente.');
  }
});
