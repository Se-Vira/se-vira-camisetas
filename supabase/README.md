# Supabase — Se Vira

Integrações usadas pelo site:

- **Cadastro/visitas:** Edge Function `cliente` + tabelas `clientes` e `visitas`.
- **Pedido personalizado:** Edge Function `pedido` + bucket privado `personalizacoes` + tabela `pedidos_personalizados`.

O site usa apenas a **URL** e a **publishable key** (`sb_publishable_...`) em `js/config.js`. A **secret key** (`sb_secret_...` / `service_role`) fica somente nos secrets das Edge Functions e no `.env` local do software; nunca no repositório.

Projeto atual: `https://tgtersyncqwmpkkdblkj.supabase.co`.

**Status neste projeto (30/12/2026):** `schema.sql` já foi aplicado, as Edge Functions `pedido` e `cliente` já estão publicadas com `verify_jwt=false`, os secrets `SE_VIRA_SUPABASE_SECRET_KEY`, `CLEANUP_SECRET` e `SITE_URL` já foram configurados e o fluxo real (cadastro, visitas, upload, consulta e limpeza) foi testado com sucesso. Os passos abaixo servem para reaplicar ou configurar um projeto novo.

## 1. Aplicar o schema

1. Abra **SQL Editor** no Dashboard do Supabase.
2. Cole e execute o conteúdo de [`schema.sql`](./schema.sql).
3. Isso cria o bucket privado `personalizacoes`, as tabelas `pedidos_personalizados`, `clientes`, `visitas`, habilita RLS sem policies, revoga privilégios diretos de `anon`/`authenticated` e mantém o acesso apenas pelo `service_role` (usado pelas Edge Functions).

Observações:

- O bucket tem limite de 20 MB e aceita somente `image/png`, `image/jpeg`, `image/webp`. Não crie policies em `storage.objects` para esse bucket: os uploads usam signed upload URLs geradas pela Edge Function e os downloads usam signed URLs de curta duração (30 min).
- O `schema.sql` pode ser executado novamente; ele também remove policies antigas dessas três tabelas.
- **Pré-requisito para aplicar/deploy:** schema e Edge Functions exigem acesso administrativo ao projeto. A chave `sb_secret_...` é uma chave de API de dados e **não** autentica a Management API/CLI. Use o **SQL Editor** do Dashboard ou um **Personal Access Token** da conta Supabase (`supabase login` / `SUPABASE_ACCESS_TOKEN`).

## 2. Publicar as Edge Functions

As duas funções precisam de **Verify JWT desabilitado** (`verify_jwt = false`), porque o site envia a publishable key (`sb_publishable_...`) no lugar de um JWT de usuário.

### Opção A — Dashboard (mais simples)

1. **Edge Functions → Deploy a new function**:
   - Nome: `pedido`
   - Código: conteúdo de [`functions/pedido/index.ts`](./functions/pedido/index.ts)
   - Desative **Verify JWT**.
2. Repita para `cliente` com [`functions/cliente/index.ts`](./functions/cliente/index.ts), também sem Verify JWT.
3. Em **Edge Functions → Secrets** (ou Project Settings → Edge Functions), defina:
   - `SE_VIRA_SUPABASE_SECRET_KEY` = sua chave secreta (`sb_secret_...`). **Use este nome**: o CLI do Supabase recusa nomes que começam com `SUPABASE_`. O código também aceita `SUPABASE_SECRET_KEY`/`SUPABASE_SERVICE_ROLE_KEY` como fallback, mas `SE_VIRA_SUPABASE_SECRET_KEY` garante funcionamento via CLI/Dashboard.
   - `SITE_URL` = `https://se-vira.github.io/se-vira-camisetas` (opcional; já é o padrão).
   - `CLEANUP_SECRET` = uma senha aleatória para chamar a limpeza de pedidos expirados (opcional, recomendado).
   - `ALLOWED_ORIGINS` = origens extras separadas por vírgula, sem barra final (opcional). Por padrão o CORS aceita exatamente `https://se-vira.github.io` (sem o path `/se-vira-camisetas`) e `http://localhost:<porta>` / `http://127.0.0.1:<porta>`.

### Opção B — CLI

O CLI do Supabase precisa de login (`supabase login`) ou `SUPABASE_ACCESS_TOKEN`; a chave secret do projeto não substitui esse login. Execute **a partir da pasta `Site/`** (que contém `supabase/config.toml` e `supabase/functions/`):

```bash
cd "Site" # caminho onde está a pasta supabase/
supabase link --project-ref tgtersyncqwmpkkdblkj
supabase secrets set SE_VIRA_SUPABASE_SECRET_KEY="<sb_secret_...>" CLEANUP_SECRET="<senha>" SITE_URL="https://se-vira.github.io/se-vira-camisetas"
supabase functions deploy pedido cliente --use-api --no-verify-jwt
```

O [`config.toml`](./config.toml) já define `verify_jwt = false` para `pedido` e `cliente`. Se preferir não usar o arquivo, acrescente `--no-verify-jwt` em cada `functions deploy`.

## 3. Configurar o site

Em `js/config.js`:

```js
supabase: {
  enabled: true,
  url: 'https://tgtersyncqwmpkkdblkj.supabase.co',
  publishableKey: 'sb_publishable_...',
  functions: { pedido: 'pedido', cliente: 'cliente' }
}
```

Publique no GitHub Pages (`main`). Neste projeto as funções já estão publicadas; em um projeto novo, enquanto não forem publicadas, o site mostra mensagens de erro amigáveis e mantém o cadastro local/fallback de personalização.

## 4. Testar

1. Abra o catálogo em uma janela anônima: o cadastro (nome, telefone, nascimento) deve aparecer; ao entrar, confirme em **Table Editor → clientes** e **visitas** (data/hora, página e `consentimento_em`).
2. Recarregue: o nome deve aparecer no cabeçalho e o cadastro não deve ser pedido novamente.
3. Em **Personalizar**, envie uma foto e toque em “Enviar pedido no WhatsApp”. Devem aparecer `pedidos_personalizados`, os arquivos no bucket `personalizacoes` e o link `pedido.html?p=...`.
4. Abra o link do pedido: layout e foto original devem aparecer com botões de download.
5. Confira que `anon` não lê as tabelas diretamente (deve retornar erro de permissão ou lista vazia, nunca registros):

```bash
curl "https://tgtersyncqwmpkkdblkj.supabase.co/rest/v1/pedidos_personalizados?select=*" \
  -H "apikey: <publishable_key>"
```

6. Teste link inválido, link expirado (410) e a ação de limpeza:

```bash
curl -X POST "https://tgtersyncqwmpkkdblkj.supabase.co/functions/v1/pedido" \
  -H "apikey: <publishable_key>" -H "Authorization: Bearer <publishable_key>" \
  -H "Content-Type: application/json" \
  -d '{"action":"limpar","secret":"<CLEANUP_SECRET>"}'
```

Se o upload para o Storage retornar 401/403 no navegador, confirme que a publishable key em `js/config.js` é a do projeto correto e que o bucket/funções estão publicados; o PUT assinado usa `apikey` + `Authorization: Bearer <publishable_key>`.

## Retenção e privacidade (LGPD)

- Pedidos personalizados expiram em **30 dias** (`expires_at`). A ação `limpar` remove os arquivos do bucket e os registros expirados; rode manualmente ou agende com Supabase Cron/função agendada. Ela não apaga pedidos enquanto a remoção dos arquivos falhar, para evitar arquivos órfãos.
- O bucket é privado; o site só acessa via signed upload/download URLs de curta duração.
- `clientes` guarda nome, telefone (com DDI 55), data de nascimento, `visitor_id` do dispositivo e `consentimento_em` (data/hora do cadastro/consentimento). `visitas` guarda página, data/hora, `visitor_id` e vínculo opcional com o cliente. Não há acesso direto anon/authenticated; tudo passa pelas Edge Functions.
- Para atender uma solicitação LGPD de um cliente, remova as visitas (incluindo as anônimas do mesmo `visitor_id`) e o cliente no **SQL Editor**:

```sql
with alvo as (
  select id, visitor_id
  from public.clientes
  where telefone = '5519999999999'
)
delete from public.visitas
where cliente_id in (select id from alvo)
   or visitor_id in (select visitor_id from alvo where visitor_id is not null);

delete from public.clientes where telefone = '5519999999999';
```

- Pedidos personalizados não são vinculados a `clientes` (apenas ao token do link). Se um pedido específico precisar ser excluído por solicitação LGPD, remova o registro em `pedidos_personalizados` e os arquivos da pasta `<id>` no bucket `personalizacoes` (ou aguarde a expiração/limpeza em 30 dias).
- **Segurança das chaves:** a `sb_secret_...` foi compartilhada em conversa; após configurar, recomenda-se rotacioná-la no Dashboard (Project Settings → API Keys) e atualizar apenas o `.env` local do software e os secrets das Edge Functions.
