# Supabase — Se Vira

Integrações usadas pelo site:

- **Cadastro/visitas:** Edge Function `cliente` + tabelas `clientes` e `visitas`.
- **Pedido personalizado:** Edge Function `pedido` + bucket privado `personalizacoes` + tabela `pedidos_personalizados`.

O site usa apenas a **URL** e a **publishable key** (`sb_publishable_...`) em `js/config.js`. A **secret key** (`sb_secret_...` / `service_role`) fica somente nos secrets das Edge Functions e no `.env` local do software; nunca no repositório.

## 1. Criar/abrir o projeto

Projeto atual: `https://tgtersyncqwmpkkdblkj.supabase.co`.

## 2. Aplicar o schema

1. Abra **SQL Editor** no Dashboard do Supabase.
2. Cole e execute o conteúdo de [`schema.sql`](./schema.sql).
3. Isso cria o bucket privado `personalizacoes`, as tabelas `pedidos_personalizados`, `clientes`, `visitas` e habilita RLS sem policies públicas.

## 3. Publicar as Edge Functions

### Opção A — Dashboard (mais simples)

1. **Edge Functions → Deploy a new function** (ou criar função):
   - Nome: `pedido`
   - Código: conteúdo de [`functions/pedido/index.ts`](./functions/pedido/index.ts)
   - Desative **Verify JWT** (`verify_jwt = false`).
2. Repita para `cliente` com [`functions/cliente/index.ts`](./functions/cliente/index.ts), também sem Verify JWT.
3. Em **Edge Functions → Secrets** (ou Project Settings → Edge Functions), defina:
   - `SUPABASE_SECRET_KEY` = sua chave secreta (`sb_secret_...`), se o runtime já não expuser `SUPABASE_SERVICE_ROLE_KEY`.
   - `SITE_URL` = `https://se-vira.github.io/se-vira-camisetas` (opcional; já é o padrão).
   - `CLEANUP_SECRET` = uma senha aleatória para chamar a limpeza de pedidos expirados (opcional, recomendado).
   - `ALLOWED_ORIGINS` não é obrigatório; o CORS aceita `https://se-vira.github.io` e `http://localhost`/`127.0.0.1`.

### Opção B — CLI

```bash
supabase link --project-ref tgtersyncqwmpkkdblkj
supabase secrets set SUPABASE_SECRET_KEY="<sb_secret_...>" CLEANUP_SECRET="<senha>" SITE_URL="https://se-vira.github.io/se-vira-camisetas"
supabase functions deploy pedido --no-verify-jwt
supabase functions deploy cliente --no-verify-jwt
```

## 4. Configurar o site

Em `js/config.js`:

```js
supabase: {
  enabled: true,
  url: 'https://tgtersyncqwmpkkdblkj.supabase.co',
  publishableKey: 'sb_publishable_...',
  functions: { pedido: 'pedido', cliente: 'cliente' }
}
```

Publique no GitHub Pages (`main`). Enquanto as funções não estiverem publicadas, o site mostra mensagens de erro amigáveis e mantém o cadastro local/fallback de personalização.

## 5. Testar

1. Abra o catálogo em uma janela anônima: o cadastro (nome, telefone, nascimento) deve aparecer; ao entrar, confirme em **Table Editor → clientes** e **visitas** (data/hora e página).
2. Recarregue: o nome deve aparecer no cabeçalho e o cadastro não deve ser pedido novamente.
3. Em **Personalizar**, envie uma foto e toque em “Enviar pedido no WhatsApp”. Devem aparecer `pedidos_personalizados`, os arquivos no bucket `personalizacoes` e o link `pedido.html?p=...`.
4. Abra o link do pedido: layout e foto original devem aparecer com botões de download.
5. Teste o link inválido/expirado e a ação de limpeza:

```bash
curl -X POST "https://tgtersyncqwmpkkdblkj.supabase.co/functions/v1/pedido" \
  -H "apikey: <publishable_key>" -H "Authorization: Bearer <publishable_key>" \
  -H "Content-Type: application/json" \
  -d '{"action":"limpar","secret":"<CLEANUP_SECRET>"}'
```

## Retenção e privacidade

- Pedidos personalizados expiram em **30 dias** (`expires_at`). A ação `limpar` remove arquivos do bucket e registros expirados; rode manualmente ou agende com Supabase Cron/função agendada.
- O bucket é privado; o site só acessa via signed upload/download URLs de curta duração.
- `clientes` guarda nome, telefone (com DDI 55) e data de nascimento; `visitas` guarda página, data/hora e `visitor_id` (anônimo antes do cadastro). Não há acesso direto anon/authenticated; tudo passa pelas Edge Functions.
- Para excluir os dados de um cliente (solicitação LGPD), remova as visitas e o cliente no Table Editor/SQL:

```sql
delete from public.visitas where cliente_id = (select id from public.clientes where telefone = '5519999999999');
delete from public.clientes where telefone = '5519999999999';
```

- **Segurança das chaves:** a `sb_secret_...` foi compartilhada em conversa; após configurar, recomenda-se rotacioná-la no Dashboard (Project Settings → API Keys) e atualizar apenas o `.env` local do software e os secrets das Edge Functions.
