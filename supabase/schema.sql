-- ============================================================================
-- Se Vira — Schema Supabase
-- Bucket privado de personalizações, pedidos, clientes e histórico de visitas.
-- Execute este arquivo no SQL Editor do projeto Supabase.
-- ============================================================================

create extension if not exists pgcrypto;

-- Bucket privado para layouts e fotos originais
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'personalizacoes',
  'personalizacoes',
  false,
  20971520,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Pedidos de personalização (acesso somente por Edge Function / service role)
create table if not exists public.pedidos_personalizados (
  id uuid primary key,
  access_token text not null unique,
  cor text not null check (cor in ('branco', 'preto')),
  foto_nome text not null default '',
  layout_path text not null,
  foto_path text not null,
  status text not null default 'pendente' check (status in ('pendente', 'pronto', 'expirado')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);

create index if not exists pedidos_personalizados_token_idx
  on public.pedidos_personalizados (access_token);

create index if not exists pedidos_personalizados_expires_idx
  on public.pedidos_personalizados (expires_at);

-- Clientes identificados no catálogo
create table if not exists public.clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  telefone text not null unique,
  data_nascimento date not null,
  visitor_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists clientes_visitor_idx
  on public.clientes (visitor_id);

-- Histórico de visitas (anônimas e vinculadas a clientes)
create table if not exists public.visitas (
  id bigint generated always as identity primary key,
  cliente_id uuid references public.clientes(id) on delete set null,
  visitor_id text,
  pagina text,
  criado_em timestamptz not null default now()
);

create index if not exists visitas_cliente_idx
  on public.visitas (cliente_id);

create index if not exists visitas_visitor_idx
  on public.visitas (visitor_id);

create index if not exists visitas_criado_em_idx
  on public.visitas (criado_em desc);

-- RLS: nenhum acesso direto para anon/authenticated.
-- Todo acesso passa pelas Edge Functions com a chave secreta (service role).
alter table public.pedidos_personalizados enable row level security;
alter table public.clientes enable row level security;
alter table public.visitas enable row level security;

-- Garante que não existam policies públicas antigas nessas tabelas.
drop policy if exists "anon_all_pedidos" on public.pedidos_personalizados;
drop policy if exists "anon_all_clientes" on public.clientes;
drop policy if exists "anon_all_visitas" on public.visitas;

-- Nenhuma policy é criada propositalmente para anon/authenticated.
-- O bucket também não recebe policies públicas: uploads usam signed upload URLs
-- geradas pela Edge Function e downloads usam signed URLs de curta duração.
