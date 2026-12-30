# Se Vira — Camisetas e estampas personalizadas

Site estático (HTML, CSS e JS puros, sem build e sem dependências externas) para escolher uma estampa do catálogo ou personalizar uma camiseta com a própria foto e enviar o pedido pelo WhatsApp.

- **Publicado em:** https://se-vira.github.io/se-vira-camisetas/
- **Repositório:** https://github.com/Se-Vira/se-vira-camisetas
- **Hospedagem:** GitHub Pages, branch `main`, pasta raiz (`/`), publicação direta dos arquivos estáticos, sem etapa de build.

## Páginas

- **Início (`index.html`)**: hero, estampas em destaque, categorias, teaser de personalização, como funciona e CTA final.
- **Catálogo (`catalogo.html`)**: 117 estampas, 8 categorias, busca sem acento, filtros, ordenação, Grade/Lista, links diretos (`?estampa=`) e modal do produto com imagem em destaque, escolha de cor **Branco/Preto**, pedido pelo WhatsApp e atalho para personalizar com foto.
- **Personalizar (`personalizar.html`)**: escolha de cor, upload local de foto (JPG/PNG/WebP até 15 MB), prévia em mockup vetorial, arraste, tamanho, rotação, centralizar, download do layout em PNG 1200×1500 e envio do layout + foto original para o WhatsApp.
- **Sobre (`sobre.html`)**: proposta curta, como pedir e FAQ.

O menu principal tem **Início, Catálogo, Personalizar e Sobre**, além do CTA **Pedir no WhatsApp** (header, menu mobile e botão flutuante). Não há painel administrativo, login, carrinho, checkout ou pagamento online. Valores, tamanhos, prazo e pagamento são combinados no atendimento pelo WhatsApp.

## Configuração

Tudo que costuma mudar fica centralizado em `js/config.js`:

```js
whatsapp: '5519999692598', // +55 19 99969-2598
colors: [
  { id: 'branco', nome: 'Branco', hex: '#f4f2ee', dark: false },
  { id: 'preto', nome: 'Preto', hex: '#121212', dark: true }
],
defaultColor: 'branco',
maxPhotoBytes: 15 * 1024 * 1024
```

- Para trocar o número, altere apenas `whatsapp`. Os links com `data-wa-generic`, o modal do catálogo e a página Personalizar são atualizados pelo JS.
- As mensagens e o contrato de envio ficam em `js/order.js` (`productMessage`, `customMessage`, `sendCustomization`).
- Cores, tipografia, raios e breakpoints ficam em `css/tokens.css` e `css/store.css`.

## Como o pedido funciona

### Produto do catálogo
O modal monta um link `https://wa.me/<numero>?text=...` com estampa, código, categoria, cor escolhida e o link do produto (quando o site está em `http`/`https`). O cliente abre a conversa já com a mensagem pronta.

### Personalização com foto
1. A foto é lida e redimensionada **no navegador** (sem upload para servidor) e vira parte do SVG de prévia.
2. O layout é exportado como PNG 1200×1500 com o mockup da camiseta na cor escolhida e a foto recortada na área de estampa, sem as guias da prévia.
3. Envio:
   - **Celular com Web Share para arquivos**: `navigator.share` recebe o layout PNG + a foto original + a mensagem e abre o compartilhamento do aparelho para escolher o WhatsApp.
   - **Fallback (desktop/navegador sem suporte)**: o layout é baixado, aparece um painel com os passos e um botão **Abrir WhatsApp** com a mensagem pronta; o cliente anexa o layout baixado e a foto original na conversa.
4. O envio está isolado em `sendCustomization` (`js/order.js`). Hoje ele usa compartilhamento nativo/fallback; no futuro um backend ou a API oficial do WhatsApp pode substituir apenas essa função, mantendo o contrato `{ layoutBlob, layoutFileName, photoFile, colorId, message, title }`.

> Um link `wa.me` não consegue anexar arquivos sozinho. O compartilhamento nativo cobre o celular; no desktop o fallback resolve com download + anexo manual.

## Rodando localmente

Na pasta `Site`:

```bash
python -m http.server 8080
```

ou

```bash
npx serve .
```

Abra `http://localhost:8080/`. O site também funciona abrindo `index.html` diretamente (`file://`), inclusive upload, prévia, exportação e links do WhatsApp; o compartilhamento nativo depende do navegador/aparelho.

## Estrutura

```text
Site/
├── index.html                  # Início
├── catalogo.html               # Catálogo (117 estampas)
├── personalizar.html           # Personalização com foto
├── sobre.html                  # Sobre a marca
├── 404.html                    # Página 404 personalizada do GitHub Pages
├── robots.txt
├── sitemap.xml
├── .nojekyll                   # desativa o Jekyll no GitHub Pages
├── .gitignore
├── data/
│   ├── catalog.json            # catálogo original (117 itens, 121 imagens)
│   └── catalog-data.js         # catálogo como JS clássico (window.SE_VIRA_CATALOG)
├── media/                      # 121 imagens locais do catálogo
├── assets/
│   ├── logo-se-vira.webp
│   ├── og-se-vira.png          # imagem Open Graph 1200×630
│   ├── mockup-camisa-branco.svg
│   └── mockup-camisa-preto.svg
├── css/
│   ├── tokens.css              # variáveis de cor, fonte, layout e WhatsApp
│   ├── base.css                # reset, tipografia, utilidades e acessibilidade
│   ├── layout.css              # header, menu mobile, footer
│   ├── components.css          # botões, cards, galeria/modal base, toast
│   ├── pages.css               # hero, catálogo, sobre
│   ├── enhancements.css        # animações, reveal, progresso, voltar ao topo, grade/lista
│   ├── store.css               # WhatsApp, cores, modal do produto e teaser de personalização
│   ├── personalizar.css        # layout e componentes da página Personalizar
│   ├── sobre.css               # tela de marca: hero animado, manifesto, pilares, galeria, jornada e FAQ
│   └── mobile.css              # camada mobile
├── js/
│   ├── config.js               # número, cores, limites e mensagem padrão
│   ├── order.js                # mensagens, links wa.me e envio/compartilhamento
│   ├── catalog.js              # normalização, busca, filtros e ordenação
│   ├── layout.js               # header/footer/menu/flutuante compartilhados
│   ├── ui.js                   # imagens, reveal, toast, cards e seletor de cor
│   ├── effects.js              # progresso, voltar ao topo, prefetch, atalho /, spotlight/parallax
│   ├── mockup.js               # SVG da camiseta (prévia, exportação e assets da home)
│   ├── home.js                 # destaques e categorias da home
│   ├── catalogo.js             # catálogo, URL, modal, galeria, zoom, cores e pedido
│   ├── personalizar.js         # upload local, prévia, ajustes, PNG e envio
│   └── sobre.js                # texto por palavras, manifesto no scroll, jornada ativa e parallax
└── README.md
```

## Recursos e atalhos

- Catálogo: `/` foca a busca; `Esc` limpa a busca; `?estampa=ID` abre o modal; `?categoria=slug`, `?busca=termo`, `?ordem=az|za`; Grade/Lista persiste em `localStorage`; no modal, `←`/`→` trocam fotos e há zoom por botão/clique.
- Personalizar: arraste a foto na prévia (toque ou mouse), setas do teclado movem, sliders controlam tamanho e rotação, “Centralizar” reposiciona, “Remover” limpa a foto.
- Acessibilidade: foco visível, labels, `aria-live`, diálogo nativo, menu mobile com Esc/Tab, `prefers-reduced-motion` desliga animações, pulso do WhatsApp, autoplay e transições.
- SEO: títulos/descrições únicos por página, `lang="pt-BR"`, favicon local, canonical, Open Graph/Twitter Card com `assets/og-se-vira.png`, `robots.txt`, `sitemap.xml` e 404 personalizado; sem requisições externas (apenas links `wa.me` quando acionados).

## Publicação no GitHub Pages

O repositório `Se-Vira/se-vira-camisetas` publica os arquivos estáticos diretamente da raiz da branch `main`:

1. No GitHub, abra o repositório → **Settings → Pages**.
2. Em **Build and deployment**, escolha **Source: Deploy from a branch**.
3. Selecione **Branch: `main`** e pasta **`/ (root)`** → **Save**.
4. Aguarde o build (normalmente ~1 minuto) e acesse https://se-vira.github.io/se-vira-camisetas/.

Cada `git push` na branch `main` republica o site automaticamente. O arquivo `.nojekyll` evita o processamento do Jekyll e mantém os arquivos servidos como estão.

### Como atualizar

1. Edite os arquivos nesta pasta `Site/` e valide localmente (veja abaixo).
2. Copie os arquivos alterados para o repositório (mantendo a mesma estrutura de pastas).
3. Faça commit e push para `main`; aguarde o Pages atualizar e valide a URL pública.

Arquivos que **não** devem ir para o repositório: `tools/` de desenvolvimento local, `Software Se vira/`, arquivos temporários, `.env` ou tokens. O pacote publicável é: `index.html`, `catalogo.html`, `personalizar.html`, `sobre.html`, `404.html`, `robots.txt`, `sitemap.xml`, `.nojekyll`, `.gitignore`, `README.md`, `css/`, `js/`, `data/`, `assets/` e `media/`.

### Teste local no mesmo subpath do Pages

Para simular exatamente o endereço publicado, sirva a pasta acima montada em `/se-vira-camisetas/` (por exemplo, com um servidor local que mapeie esse prefixo) e abra `http://localhost:PORTA/se-vira-camisetas/`. Todos os links internos são relativos e funcionam nesse subpath e também em `file://`.

> **WhatsApp configurado:** +55 19 99969-2598 (`5519999692598`), em `js/config.js` e nos links estáticos de fallback. Se o número mudar, atualize `js/config.js`, os fallbacks (`<noscript>`/âncoras sem JS) e o README. O mesmo vale para `canonical`/`og:url`/`og:image`/`sitemap.xml` caso um domínio próprio seja configurado no futuro.

## Observações

- O catálogo não possui preços, tamanhos ou estoque; esses dados são combinados no WhatsApp.
- As cores disponíveis no site são somente Branco e Preto (ajustáveis em `js/config.js`).
- O layout exportado inclui fundo neutro, camiseta e foto; as guias tracejadas e o placeholder aparecem apenas na prévia.
- O número `5519999692598` (+55 19 99969-2598) está centralizado em `js/config.js`; links estáticos de fallback (ex.: `<noscript>`) também o utilizam.
