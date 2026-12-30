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
  array['image/png', 'image/jpeg', 'image/webp']::text[]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Pedidos de personalização (acesso somente por Edge Function / service role)
create table if not exists public.pedidos_personalizados (
  id uuid primary key default gen_random_uuid(),
  access_token text not null unique check (char_length(access_token) >= 32),
  cor text not null check (cor in ('branco', 'preto')),
  foto_nome text not null default '',
  layout_path text not null check (char_length(layout_path) > 0),
  foto_path text not null check (char_length(foto_path) > 0),
  status text not null default 'pendente' check (status in ('pendente', 'pronto', 'expirado')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);

create index if not exists pedidos_personalizados_expires_idx
  on public.pedidos_personalizados (expires_at);

-- Clientes identificados no catálogo
create table if not exists public.clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 2 and 100),
  telefone text not null unique check (telefone ~ '^55[0-9]{10,11}$'),
  data_nascimento date not null,
  visitor_id text unique check (visitor_id is null or visitor_id ~ '^[A-Za-z0-9_-]{8,90}$'),
  consentimento_em timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.clientes
  add column if not exists consentimento_em timestamptz not null default now();

create index if not exists clientes_visitor_idx
  on public.clientes (visitor_id);

-- Histórico de visitas (anônimas e vinculadas a clientes)
create table if not exists public.visitas (
  id bigint generated always as identity primary key,
  cliente_id uuid references public.clientes(id) on delete set null,
  visitor_id text check (visitor_id is null or visitor_id ~ '^[A-Za-z0-9_-]{8,90}$'),
  pagina text check (pagina is null or char_length(pagina) <= 80),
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

-- Garante que não exista nenhuma policy nessas tabelas (inclusive antigas).
do $$
declare
  pol record;
begin
  for pol in
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
      and tablename in ('pedidos_personalizados', 'clientes', 'visitas')
  loop
    execute format('drop policy if exists %I on public.%I', pol.policyname, pol.tablename);
  end loop;
end $$;

-- Defesa em profundidade: remove privilégios diretos de anon/authenticated.
-- O service_role continua com acesso total (e ignora RLS no Supabase).
revoke all on table public.pedidos_personalizados, public.clientes, public.visitas
  from public, anon, authenticated;
revoke all on sequence public.visitas_id_seq
  from public, anon, authenticated;

grant all on table public.pedidos_personalizados, public.clientes, public.visitas
  to service_role;
grant all on sequence public.visitas_id_seq
  to service_role;

-- Nenhuma policy é criada propositalmente para anon/authenticated.
-- O bucket também não recebe policies em storage.objects: uploads usam signed
-- upload URLs geradas pela Edge Function e downloads usam signed URLs de curta
-- duração. Não crie policies públicas para o bucket personalizacoes.
