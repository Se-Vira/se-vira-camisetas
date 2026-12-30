# Se Vira — Loja de camisetas com pedido pelo WhatsApp

Site estático (HTML, CSS e JS puros, sem build e sem dependências externas no navegador) publicado no **GitHub Pages**:

- **Site:** https://se-vira.github.io/se-vira-camisetas/
- **Repositório:** https://github.com/Se-Vira/se-vira-camisetas (`main`, raiz `/`)
- **WhatsApp:** `5519999692598` (+55 19 99969-2598)
- **Supabase:** https://tgtersyncqwmpkkdblkj.supabase.co

A compra é fechada **pelo WhatsApp**: o cliente navega, monta o carrinho e envia um resumo organizado; a Se Vira confirma valores, frete e prazo no atendimento. Não há checkout/pagamento online.

## Páginas

- **Início (`index.html`)**: hero, destaques, categorias, personalização, como funciona e CTA.
- **Catálogo (`catalogo.html`)**: 117 estampas, 8 categorias, busca, filtros, ordenação, Grade/Lista, deep link `?estampa=`, cadastro antes de entrar, modal com foto dominante, cor/tamanho/quantidade, carrinho, descrição/características, frete, trocas, pagamento, guia de medidas e pedido direto pelo WhatsApp.
- **Personalizar (`personalizar.html`)**: foto local, prévia em SVG, ajustes, PNG 1200×1500, envio do layout + foto original via Supabase e WhatsApp (com fallback manual).
- **Sobre (`sobre.html`)**: tela de marca animada, pilares, números, galeria, jornada, FAQ e CTA.
- **Pedido (`pedido.html?p=token`)**: página privada (`noindex`) para a Se Vira visualizar e baixar o layout e a foto original de um pedido personalizado.

## Cadastro, visitas e privacidade

- Ao entrar no **Catálogo** pela primeira vez no dispositivo, o visitante informa **nome, telefone e data de nascimento** e aceita o aviso de privacidade.
- O cadastro é enviado para a Edge Function `cliente` do Supabase (`clientes` + `visitas`). O navegador guarda a identificação em `localStorage` (`se-vira:cliente:v1`) para pular o cadastro nas próximas visitas, mostrar **“Olá, Nome”** no cabeçalho e preencher o pedido.
- Toda página principal registra uma visita (página + data/hora do servidor), inclusive anônima com `visitorId`; após o cadastro as visitas são vinculadas ao cliente.
- A data de nascimento **não** vai na mensagem do WhatsApp. Nenhum dado pessoal é gravado no repositório do GitHub Pages.
- Se o Supabase estiver indisponível, o cliente pode continuar offline: o cadastro fica local e é sincronizado automaticamente na próxima visita.
- Para excluir dados de um cliente (LGPD), use os SQLs em `supabase/README.md`.

## Carrinho e pedido pelo WhatsApp

- O modal do produto permite escolher **cor (Branco/Preto)**, **tamanho (P/M/G/GG)**, **quantidade** e **Adicionar ao carrinho**; o carrinho fica em `localStorage` (`se-vira:carrinho:v1`) e o badge no cabeçalho mostra o total de peças.
- O drawer do carrinho (lateral no desktop, tela cheia no mobile) lista itens, permite alterar quantidade/remover, informar **CEP** e **observações** e finalizar pelo WhatsApp. Se não houver cliente identificado, o cadastro é solicitado antes de finalizar.
- A mensagem enviada usa formatação do WhatsApp (`*negrito*`, itens numerados, cor/tamanho/quantidade, link de cada estampa, total de peças, CEP/observações) e **não exibe preços** (não há preços no catálogo).
- Há também o link discreto “Pedir só esta estampa pelo WhatsApp”.

## Descrição, tamanhos e guia de medidas

- O modal exibe **Descrição e características** com padrão “Camiseta Premium – 100% Algodão” (texto + 5 características). Produtos podem sobrescrever `description` e `characteristics` no catálogo (editável pelo Software Publicador).
- Acordeões: **Frete e prazo de entrega**, **Trocas e devoluções** e **Pagamento**, adaptados ao atendimento pelo WhatsApp.
- **Guia de medidas** em diálogo próprio com as tabelas **REGULAR (CM)** e **BABY LOOK (CM)** e o texto de como medir.

## Personalização com Supabase

Arquitetura: **Supabase Storage + Edge Functions + link seguro no WhatsApp**. O GitHub Pages não consegue anexar arquivos via `wa.me`; o Supabase resolve isso:

1. O site gera o layout PNG e usa a foto original.
2. Chama `pedido` (`action: iniciar`) → recebe signed upload URLs.
3. Envia layout + foto diretamente ao bucket privado `personalizacoes`.
4. Chama `pedido` (`action: finalizar`) → recebe `pedido.html?p=<token>`.
5. Mostra “Abrir WhatsApp e enviar pedido” com a mensagem pronta + link; a Se Vira abre o link e baixa os arquivos.

- Em falha do Supabase/desligado, o site mantém o fallback manual (Web Share nativo no celular ou download do layout + WhatsApp).
- Configuração do site em `js/config.js` (`supabase.url`, `supabase.publishableKey`, `supabase.enabled`, `functions`). A chave **publishable** é pública; a **secret** nunca fica no site/repositório.
- SQL, Edge Functions (`pedido` e `cliente`), secrets, CORS, expiração de 30 dias, limpeza e passo a passo: **`supabase/README.md`**.
- **Status:** o schema, as Edge Functions `pedido`/`cliente` e os secrets já foram aplicados/publicados no projeto `tgtersyncqwmpkkdblkj`, e o fluxo real foi testado. Para reaplicar ou configurar outro projeto, siga `supabase/README.md`; o secret da função usa o nome `SE_VIRA_SUPABASE_SECRET_KEY` (o CLI recusa prefixo `SUPABASE_`).

## Arquivos e configuração

- `js/config.js`: WhatsApp, cores, tamanhos, limite de foto e Supabase (URL + publishable key + nomes das funções).
- `js/supabase-api.js`: cliente REST (Edge Functions + upload assinado via XHR com progresso), sem CDN.
- `js/supabase-order.js`: orquestra `iniciar → upload → finalizar → mensagem`.
- `js/client.js`: cadastro/gate, visitas, saudação, edição de dados, modo offline/pendência.
- `js/cart.js`: carrinho, drawer, CEP/observações, mensagem e checkout WhatsApp.
- `js/product-info.js`: textos padrão, características, políticas, tamanhos e guia de medidas.
- `js/pedido.js` + `pedido.html` + `css/pedido.css`: visualizador do pedido.
- `css/commerce.css`: gate, saudação, carrinho, tamanhos, guia de medidas, informações do produto.
- `data/catalog.json` + `data/catalog-data.js`: catálogo (117 itens/121 imagens); `characteristics` e `featured` são campos opcionais novos suportados pelo site.
- `supabase/`: `schema.sql`, `functions/pedido/index.ts`, `functions/cliente/index.ts`, `README.md`.
- `assets/og-se-vira.png`, `robots.txt`, `sitemap.xml`, `404.html`, `.nojekyll`.
- O **Software Se vira** (app desktop Neutralinojs para publicar produtos/fotos/categorias/descrições no repositório) fica em `../Software Se vira/`, com README próprio.

## Rodando localmente

Na pasta `Site`:

```bash
python -m http.server 8080
```

Abra `http://localhost:8080/`. O site também funciona em `file://` para navegação/edição de imagem, mas os fluxos Supabase/edge functions exigem HTTP/HTTPS e funções publicadas.

## Publicação no GitHub Pages

1. Settings → Pages → Source: **Deploy from a branch** → Branch `main` / `(root)` → Save.
2. Cada push em `main` republica automaticamente em https://se-vira.github.io/se-vira-camisetas/.
3. Arquivos publicáveis: `index.html`, `catalogo.html`, `personalizar.html`, `sobre.html`, `pedido.html`, `404.html`, `robots.txt`, `sitemap.xml`, `.nojekyll`, `.gitignore`, `README.md`, `css/`, `js/`, `data/`, `assets/`, `media/`, `supabase/`.
4. Nunca envie `.env`, tokens, `node_modules/` ou backups locais. A pasta `supabase/functions` contém apenas código; os secrets ficam no Supabase.

## SEO e observações

- Títulos/descrições únicos, canonical, Open Graph/Twitter Card com `assets/og-se-vira.png`, `robots.txt`, `sitemap.xml` (4 páginas; `pedido.html` é `noindex` e fora do sitemap).
- Não há preços, estoque ou cálculo de frete no site; tudo é combinado no WhatsApp.
- Cores do site: somente Branco e Preto (ajustáveis em `js/config.js`).
- A chave `sb_secret_...` foi exposta em conversa; recomenda-se rotacioná-la no Supabase e manter o novo valor apenas em `Software Se vira/.env` e nos secrets das Edge Functions.
