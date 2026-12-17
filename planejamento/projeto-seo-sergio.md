# PROJETO DE SEO — Joano TCG (por Sergio)

Base da análise: li todo `tools/build_site.py` (gerador das 17 páginas) e `docs/js/products.js`, e listei `docs/`. Não abri o CSS nem os JS de runtime (`shop.js`, `main.js`, `deckpage.js`, `deckview.js`). Pontos que dependem deles estão marcados como "a confirmar".

Verificado no ar (17/12/2026):
- `https://luanfontel.github.io/joano-tcg-site/robots.txt` devolve **404**.
- Uma busca web por "Joano TCG card game Belém Edme Neto" **não retornou nenhum resultado do site nem da marca**. É um sinal de que a marca ainda não está indexada ou não é encontrada. Não consegui confirmar por fora, só o Search Console confirma.

Não tenho acesso a Search Console, GA nem a ferramentas pagas. Não há dados de ranking, tráfego ou volume de busca neste relatório. Onde digo "alto/médio/baixo", é estimativa qualitativa minha.

---

## 1) DIAGNÓSTICO TÉCNICO

### Resumo executivo
1. O site não tem `robots.txt`, `sitemap.xml`, canonical, Open Graph, Twitter Card, JSON-LD, favicon nem `noindex`. O template `page()` (build_site.py, linhas 53–132) só emite `<title>` e `<meta description>`.
2. Descrições curtas e genéricas: de 28 a 70 caracteres, e várias são só o nome da página.
3. Dois problemas de conteúdo rastreável:
   - os produtos da loja são desenhados por JS (`#shop-grid` vazio no HTML);
   - as cartas só existem como botões que abrem um modal. Não há URL própria para nenhuma das 115 cartas.
4. A home tem **3 tags `<h1>`** (uma por slide) e a loja **não tem `<h1>`**.
5. Páginas privadas e utilitárias (carrinho, checkout, conta, entrar, pedido, deck) estão indexáveis. A pasta `docs/wireframes/index.html` também está publicada.
6. O site está em subpasta de github.io (`/joano-tcg-site/`). Isso limita robots.txt, sitemap e a reputação do domínio.

### 1.1 Title e meta description por página (estado atual → proposta)
O formato atual é `{título} · Joano TCG` (build_site.py:70). A tabela abaixo é a decisão proposta. Limites: title até ~60 caracteres, description 120–155.

| Página | Title atual | Description atual | Proposta |
|---|---|---|---|
| index | "Início · Joano TCG" | "Joano TCG — card game de duelos entre guerreiros." | Title: `Joano TCG — Card game brasileiro de duelos e cartas colecionáveis`. Desc: `Joano TCG é um card game de duelos entre guerreiros, com cartas ilustradas, boosters, torneios em Belém (PA) e deck inicial de 20 cartas. Aprenda a jogar.` |
| expansao | "Joano Especial de Natal · Joano TCG" | "Expansão atual do Joano TCG: Joano Especial de Natal." | Title: `Joano Especial de Natal — Expansão e todas as cartas do Joano TCG`. Desc: `Veja as 7 cartas novas do Joano Especial de Natal e o catálogo completo das versões 1.0 a 1.3 do Joano TCG, com atributos, habilidades e raridades.` |
| loja | "Loja · Joano TCG" | "Loja do Joano TCG." | Title: `Comprar Joano TCG — Boosters, Pack Box e Joano Party`. Desc: `Compre Booster Padrão (R$ 5,90), Super Pack, Pack Box e o jogo Joano Party. Frete por CEP e pedido confirmado pelo WhatsApp.` Ver tarefa 2: preços saem dos dados, não são digitados à mão. |
| onde-jogar | "Onde Jogar · Joano TCG" | "Onde jogar Joano TCG." | Title: `Onde jogar Joano TCG em Belém — Lojas e campeonatos`. Desc: `Mapa e endereços das lojas de Belém (PA) com Joano TCG, agenda de campeonatos, Corujão Geek e torneios semanais.` |
| como-jogar | "Como jogar · Joano TCG" | descrição razoável (73 caracteres) | Title: `Como jogar Joano TCG — Regras, dado e primeiro deck de 20 cartas`. Desc: `Aprenda as regras do Joano TCG em 5 passos: dado de atributo, compra de cartas, armas e efeitos e duelo. Monte seu primeiro deck passo a passo.` |
| decks | "Decks da Comunidade · Joano TCG" | "Biblioteca de decks..." | Title: `Decks de Joano TCG — Listas e estratégias da comunidade`. Desc mantém a ideia e cita "decks de 20 cartas". |
| contador | "Contador de pontos · Joano TCG" | ok | Title: `Contador de pontos e dado de atributos para Joano TCG`. Página útil, que atrai backlinks naturais. |
| representante | "Seja um representante Joano! · Joano TCG" | "Seja um representante do Joano TCG." | Desc: `Leve o Joano TCG para a sua loja, clube ou grupo de jogo: organize partidas e torneios como representante oficial.` |
| privacidade, termos | adequados | curtos | Manter. Pouca importância de SEO. |
| carrinho, checkout, entrar, conta, pedido, deck, galeria | genéricos | genéricos | Receberão `noindex` (ver 1.6). |

### 1.2 H1 e hierarquia
- **index.html**: 3 `<h1>` (linhas 216, 226, 236), um por slide do carrossel. Além disso, nenhum H1 diz "Joano TCG". Correção: um único `<h1>` visível ou `sr-only` ("Joano TCG — card game brasileiro de duelos") e os títulos de slide viram `<p class="h1-like">`/`<h2>`. O estilo é mantido por classe CSS.
- **loja.html**: não tem H1, só `<h2>` do produto destaque. Falta um hero com H1 (`<section class="page-hero compact">` como nas outras páginas).
- **onde-jogar.html**: não tem H1 (usa `sec_head`, que gera `<h2>`). Mesmo caso de `expansao` (o H1 só aparece no hero).
- **conta, carrinho, checkout**: têm H1 via `ecom_hero`. `pedido` e `deck` não têm.
- **Saltos de nível**: em `carrinho`, `h2.sub` aparece sem hierarquia clara. Na home, os `<h3>` dos cards vêm sem `<h2>` anterior em alguns blocos. Revisar depois do H1 corrigido.
- **Texto em imagem/CSS**: o logo é `<img>` com alt "Joano — Estampas Ilustradas". Não há nome da marca como texto visível acima da dobra além dos slides.

### 1.3 Canonical, Open Graph, Twitter, favicon
- Nenhum existe hoje. Consequências: o site pode ser indexado em duas variantes (`/index.html` e `/`); compartilhamentos no WhatsApp e Instagram saem sem imagem ou título bons. O WhatsApp é o canal principal da comunidade, então o impacto é real.
- **Proposta**: constante `BASE` no build (hoje `https://luanfontel.github.io/joano-tcg-site/`, depois o domínio próprio). Canonical absoluto em toda página. A home usa `BASE` (sem `index.html`).
- **Imagem OG**: 1200×630, criada a partir de `assets/arte/grande-cristal.webp` ou do logo sobre fundo. Salvar como `assets/og-joano.jpg`. Hoje não existe imagem nesse formato.
- **Favicon**: o diretório `docs/` não tem favicon nem `apple-touch-icon`. Gerar a partir de `assets/logo-joano.png`.

### 1.4 robots.txt e sitemap.xml
- Os dois não existem (robots confirmado 404 no ar; o sitemap não está em `docs/`).
- **Atenção à subpasta**: o Google só lê `robots.txt` na raiz do host (`luanfontel.github.io/robots.txt`), que o projeto não controla. Qualquer `Disallow` colocado em `docs/robots.txt` será ignorado enquanto o site estiver em `/joano-tcg-site/`. Por isso o controle de indexação tem que ser feito por `<meta name="robots">`, não por robots.txt.
- O `sitemap.xml` na subpasta funciona normalmente se for enviado no Search Console, em propriedade de prefixo de URL com o endereço completo do projeto.
- Gerar os dois mesmo assim, para valerem quando o domínio próprio entrar. Use `Sitemap:` apontando para o endereço absoluto.

### 1.5 URLs e estrutura
- URLs planas e legíveis (`expansao.html`, `onde-jogar.html`). Boas. O sufixo `.html` não prejudica.
- **`galeria.html`**: é só um `location.replace("expansao.html#anteriores")` via JS. Fraco para SEO. Trocar por `<meta http-equiv="refresh" content="0;url=expansao.html">` + canonical + `noindex`, ou deletar o arquivo do build. O GitHub Pages não oferece redirecionamento 301.
- **`deck.html`**: é um template único que carrega o deck pelo JS (`Carregando deck…` vem no HTML). Não rastreável como conteúdo. Ver tarefa de decks estáticos na Fase 2.
- **Cartas sem URL própria**: o catálogo inteiro (115 cartas, 5 expansões, nomes, habilidades, frases) vive em `window.CARDS` e no modal. Isso desperdiça o maior ativo de cauda longa do site. É a maior oportunidade técnica.
- **Link interno quebrado/confuso**: em `onde-jogar.html` há "Ver as regras completas" com `index.html#como-jogar`, enquanto a página dedicada é `como-jogar.html`. Apontar para a página dedicada.
- **Tabbar mobile e menu**: ok. O rodapé repete a navegação. Falta link para `contador.html` e `decks.html`/`privacidade`/`termos` já estão no rodapé, mas o contador só aparece na tabbar e em "Mais".

### 1.6 Páginas que não devem ser indexadas
Aplicar `<meta name="robots" content="noindex, follow">` em: `carrinho`, `checkout`, `entrar`, `conta`, `pedido`, `deck` (template), `galeria` (redirecionador). Mais:
- `docs/wireframes/index.html` está publicado. Remover do `docs/` (ou, se for preciso mantê-lo, `noindex`). A pasta `wireframes` não é gerada pelo `build_site.py`, então a ação é manual/OpenCode.
- Não incluir essas páginas no sitemap.
- **Não** bloquear por robots.txt (o crawler precisa ler o `noindex`, e de qualquer forma o robots da subpasta é ignorado).
- Para `privacidade` e `termos`: manter indexáveis (exigência de confiança para Merchant Center/e-commerce), prioridade baixa no sitemap.

### 1.7 Imagens
- Estado bom: as cartas e fotos têm `loading="lazy"`, `width`/`height` e alt "Carta {nome}". Fotos de comunidade e produtos estão em WebP. As artes decorativas têm `alt=""`+`aria-hidden`, o que está correto.
- **Problemas**:
  - As cartas (`assets/cards/*.jpg`) são JPG de 638×1134. Não consegui medir o peso real dos arquivos. Conferir quais passam de ~150 KB e gerar versão WebP + `<picture>`.
  - Alt das cartas só traz o nome ("Carta Ryzu"). Enriquecer: `Carta Ryzu — Humano, valor 3, Joano TCG (Ver. 1.0)`.
  - `assets/cards/` tem muitos nomes feios e duplicados (`carta-espada-de-emma-v2-copiar.jpg`, `toon-ryzu-copia.jpg`, `trio-full-chico.jpg`). Nome de arquivo é sinal fraco, mas importa para Google Imagens. Renomear exige mexer em `cards_db.json`, então tem baixa prioridade.
  - As fotos da comunidade usam alt idêntico em todas ("Jogadores da comunidade Joano reunidos"). Diferenciar com local/evento quando possível.
  - A imagem LCP da home (`.hs-art` WebP de fundo do slide 1 e `hero-big` JPG) não tem `fetchpriority="high"` nem `preload`. Os slides 2 e 3 carregam sem `loading="lazy"` e ficam escondidos.
  - `ps-slide` da foto 01 é carregada em dobro (`ps-bg` + `ps-img`, mesmo arquivo; o navegador reaproveita o cache, mas vale revisar).
- Imagens de produto (`assets/produtos/*.webp?v=2`) são 1000×1000. Conferir peso.

### 1.8 Velocidade e Core Web Vitals (sem medição, só análise de código)
Não rodei Lighthouse nem PageSpeed. Medir em https://pagespeed.web.dev/ para `index`, `loja`, `expansao`. Riscos observáveis no código:
- **Bloqueio de renderização**: Google Fonts (3 famílias, `Bebas Neue`, `Barlow Condensed` 4 pesos, `Lora`) via `<link rel="stylesheet">` no head. Sugestão: reduzir os pesos, usar `preload` + `media="print" onload`, ou hospedar as fontes localmente.
- **`importmap` do three.js em todas as páginas** (`unpkg.com`). Só `dice3d.js`/`cards3d.js` o usam. Carregue o three.js sob demanda (ou só nas páginas que têm dado/carta 3D). `dice3d.js` e `cards3d.js` são carregados em todas as páginas (linhas 128–129).
- **Leaflet** (CSS+JS do unpkg) carregado inline em `onde-jogar.html`, sem `defer`. Pode carregar quando o mapa entrar na viewport.
- **JS sem `defer`**: os scripts de rodapé (`config`, `products`, `cards`, `main`, `dice3d`, `cards3d`, `shop`) rodam ao final do body, o que é aceitável, mas `cards.js` inclui o catálogo inteiro em todas as páginas. A página carrega dados de 115 cartas mesmo quando só precisa da home.
- **Cache-busting `?v={VER}`** usa `time.time()`, ou seja, o URL de CSS/JS muda a cada build, invalidando o cache dos visitantes a cada publicação. Preferir hash do conteúdo.
- **CLS**: logo e cartas têm largura/altura (bom). Carrossel e `hero-big`, `hs-prods` sem dimensões: verificar.
- **INP**: carrosséis automáticos e animações (tilt, partículas em `contador`) podem pesar em celulares simples. Medir antes de mexer.
- Metas oficiais: LCP < 2,5 s, INP < 200 ms, CLS < 0,1. Medir pelo relatório do Search Console (Core Web Vitals) quando houver dados de campo.

### 1.9 Mobile
- `viewport` correto, tabbar mobile própria, menu hambúrguer. Bom.
- Verificar tamanho de alvos de toque nos botões de `ct-m`/`ct-pb` e no chip de filtros (Lighthouse "Tap targets"). O Teste de Compatibilidade com Dispositivos Móveis foi descontinuado em 2023; use o Lighthouse.
- Carrossel horizontal de promos (`promo-scroll`) com rolagem lateral: manter links alternativos para os mesmos itens fora do scroll.

### 1.10 Links internos
- A navegação principal e o rodapé funcionam. Falta o que dá força ao SEO:
  - Home → expansão e loja existem. Não há link da home/expansão para páginas de carta, porque elas não existem.
  - Os cards de "Novidades" apontam para `loja.html` duas vezes, com a mesma âncora genérica "Saiba mais →". Usar âncoras descritivas ("Ver Joano Party na loja").
  - `Decks` → `deck.html?id=…`: confirmar o formato do link em `deckpage.js` (a confirmar).
  - Não há breadcrumbs visíveis.
- Links externos para Instagram usam `rel="noopener"`. Para redes sociais próprias, está ótimo. Para lojas parceiras, também é válido manter sem `nofollow`.

### 1.11 Acessibilidade (efeito indireto em SEO)
- Pontos fortes: `skip link`, `aria-label` em navegação, `role="status"`, `lang="pt-BR"`.
- Itens a corrigir:
  - `aria-hidden="true"` aplicado em `hero-big`/`hs-prods`, que mostram cartas e produtos reais (o conteúdo vira invisível para leitores de tela e para o entendimento semântico).
  - Os carrosséis rodam sem botão de pausa (WCAG 2.2.2).
  - Contraste dos textos sobre arte: não medi.
  - `<li class="store sl" role="button" tabindex="0">` funciona, mas `<button>` seria mais correto.
  - O `aria-label` do `.brand` na home sobrepõe o `alt` do logo (redundante, mas inofensivo).

### 1.12 Conteúdo e clareza de produto (E-E-A-T)
- Ponto positivo forte: o site tem autoria e marca clara ("© Joano / Edme Neto"), lojas físicas reais com endereço, agenda, política de privacidade e termos.
- Faltam: página "Sobre / Quem somos" (história do jogo, autor Edme Neto, livros de Joano), contato claro (e-mail/WhatsApp direto, não só grupo), CNPJ ou razão social se houver venda.
- Dados de carta e regras são texto original, o que é bom para evitar conteúdo duplicado.
- **Verificar com o cliente**: o site afirma "5 expansões" e "115 cartas" em `representante.html`, mas a página de expansões lista Natal 2026 + Ver. 1.0–1.3 + Promocional. Manter números sincronizados, vindos de `cards_db.json`, para não ter contradição.

### 1.13 Observações sobre estar em subpasta do github.io
1. `robots.txt` e `/.well-known` na raiz do host não são controláveis (ver 1.4).
2. Todo caminho absoluto iniciado por `/` quebra. O site usa só caminhos relativos (bom). Manter assim.
3. Reputação do domínio é compartilhada com o usuário `luanfontel` e o subdomínio `github.io`. Ranquear nome de marca em domínio emprestado é possível, mas mais lento e frágil.
4. O GitHub Pages não faz redirecionamento 301 nem envia cabeçalhos customizados (cache, `X-Robots-Tag`). Para isso, um domínio próprio com Cloudflare na frente resolve.
5. Ao migrar para domínio próprio, os URLs antigos de `github.io/joano-tcg-site/` ficam sem 301 (limitação do Pages). A mitigação é manter, no repositório antigo, páginas com `rel=canonical` e meta refresh apontando para o novo endereço. Planejar isso antes de divulgar muito o endereço atual (ver seção 5).

---

## 2) DADOS ESTRUTURADOS (JSON-LD pronto)

Notas:
- Os exemplos usam `https://luanfontel.github.io/joano-tcg-site/` como `BASE`. O build deve usar a constante `BASE` para trocar tudo quando o domínio mudar.
- Não use `AggregateRating`/`Review` sem avaliações reais (viola as diretrizes do Google).
- Para o JSON-LD de Product, `availability` assume estoque. Confirme com o cliente e, se algum item acabar, troque para `OutOfStock`. Rich results de Product dependem de elegibilidade do Google, e não há garantia de exibição.
- `FAQPage`: desde 2023 o Google restringiu o rich result de FAQ a sites governamentais/de saúde. Mantenha o schema por clareza semântica e para citação em respostas de IA, e não espere snippet expandido. As FAQs devem estar visíveis na página, com o mesmo texto.

### 2.1 Organization + WebSite (apenas na home, `@graph`)
```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://luanfontel.github.io/joano-tcg-site/#org",
      "name": "Joano TCG",
      "alternateName": "Joano — Estampas Ilustradas",
      "url": "https://luanfontel.github.io/joano-tcg-site/",
      "logo": "https://luanfontel.github.io/joano-tcg-site/assets/logo-joano.png",
      "sameAs": ["https://www.instagram.com/joanotcg/"],
      "founder": { "@type": "Person", "name": "Edme Neto" },
      "areaServed": { "@type": "AdministrativeArea", "name": "Pará, Brasil" }
    },
    {
      "@type": "WebSite",
      "@id": "https://luanfontel.github.io/joano-tcg-site/#website",
      "url": "https://luanfontel.github.io/joano-tcg-site/",
      "name": "Joano TCG",
      "inLanguage": "pt-BR",
      "publisher": { "@id": "https://luanfontel.github.io/joano-tcg-site/#org" }
    }
  ]
}
```
Sem `SearchAction`: o site não tem busca global (a busca de cartas é local da página de expansão).

### 2.2 Product + Offer (loja; um bloco por produto, gerado de `PRODUCTS`)
Exemplo para o Booster Padrão. Os demais usam os mesmos campos de `docs/js/products.js`: Super Pack 11,90; Pack Box 199,90; Joano Party 84,90.
```json
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Booster Padrão Joano TCG",
  "description": "Pacote com 5 cards sortidos de Joano TCG.",
  "image": "https://luanfontel.github.io/joano-tcg-site/assets/produtos/booster-padrao.webp",
  "sku": "booster-padrao",
  "brand": { "@type": "Brand", "name": "Joano TCG" },
  "category": "Jogo de cartas colecionáveis",
  "offers": {
    "@type": "Offer",
    "url": "https://luanfontel.github.io/joano-tcg-site/loja.html#booster-padrao",
    "priceCurrency": "BRL",
    "price": "5.90",
    "availability": "https://schema.org/InStock",
    "itemCondition": "https://schema.org/NewCondition",
    "seller": { "@id": "https://luanfontel.github.io/joano-tcg-site/#org" }
  }
}
```
Para o produto "Pack Box", usar `weight` (900 g) é opcional e dispensável. O `#booster-padrao` exige que cada card de produto na loja tenha `id` HTML (ver tarefa 4).

### 2.3 BreadcrumbList (exemplo para a página de expansão; replicar nas demais)
```json
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    { "@type": "ListItem", "position": 1, "name": "Início", "item": "https://luanfontel.github.io/joano-tcg-site/" },
    { "@type": "ListItem", "position": 2, "name": "Expansões", "item": "https://luanfontel.github.io/joano-tcg-site/expansao.html" }
  ]
}
```
Páginas de carta (Fase 2): Início → Expansões → {Nome da expansão} → {Nome da carta}.

### 2.4 FAQPage (para a página `como-jogar.html`; textos baseados nas regras já presentes no site)
```json
{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [
    {
      "@type": "Question",
      "name": "Quantas cartas tem um deck de Joano TCG?",
      "acceptedAnswer": { "@type": "Answer", "text": "No modo simplificado, o deck tem 20 cartas, com até 3 cópias de cada carta. Cartas de valor 1 não têm limite, e há limites para valores 2, 3, 4 e 5." }
    },
    {
      "@type": "Question",
      "name": "Como se vence uma partida de Joano TCG?",
      "acceptedAnswer": { "@type": "Answer", "text": "Vence quem chegar primeiro a 10 pontos no modo simplificado (deck de 20 cartas), ou quem deixar o oponente sem guerreiros na mão." }
    },
    {
      "@type": "Question",
      "name": "Como funciona o dado no Joano TCG?",
      "acceptedAnswer": { "@type": "Answer", "text": "No início da rodada, role 1d6. O número define o atributo que decide o duelo: 1 Força, 2 Agilidade, 3 Inteligência, 4 Resistência, 5 Carisma e 6 Alma." }
    },
    {
      "@type": "Question",
      "name": "Quantas cartas eu compro no começo?",
      "acceptedAnswer": { "@type": "Answer", "text": "Sete cartas no primeiro turno e uma por turno depois, a menos que um efeito diga o contrário." }
    }
  ]
}
```
Cada pergunta/resposta precisa existir também no HTML visível (acrescentar um bloco "Perguntas frequentes" em `como-jogar.html` com `<details>`). Uma FAQ da loja (frete, prazo, pagamento pelo WhatsApp) segue o mesmo modelo, usando o que consta em `termos.html`.

### 2.5 Event (onde-jogar; opcional, só para eventos com data futura confirmada)
Os eventos hoje (19/12 e 21/12/2026, quarta toda semana) são dados fixos no `build_site.py`. Gere Event apenas para campeonatos com data/horário/local conhecidos e remova após a data. Modelo:
```json
{
  "@context": "https://schema.org",
  "@type": "Event",
  "name": "3º Corujão Geek — Edição de Natal (campeonato de Joano)",
  "startDate": "2026-12-19T22:00:00-03:00",
  "endDate": "2026-12-20T06:00:00-03:00",
  "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode",
  "eventStatus": "https://schema.org/EventScheduled",
  "location": { "@type": "Place", "name": "Pérola Recepções", "address": { "@type": "PostalAddress", "addressLocality": "Belém", "addressRegion": "PA", "addressCountry": "BR" } },
  "organizer": { "@type": "Organization", "name": "Corujão Geek", "url": "https://www.instagram.com/corujao.geek/" }
}
```
O endereço de rua do Pérola Recepções não consta no site; peça ao cliente antes de publicar. Esse evento já passou depois de 20/12/2026, então a manutenção da agenda deve ser parte da rotina.

### 2.6 Carta (Fase 2) e LocalBusiness
- Cada página de carta pode usar `Product`/`CreativeWork` básico, sem `Offer` (a carta não é vendida avulsa). Use `CreativeWork` com `name`, `image`, `description` (habilidade + frase), `isPartOf` (a expansão) e `creator`.
- `LocalBusiness` só vale para as lojas parceiras se elas tiverem a própria página. Para o site Joano, não use LocalBusiness, porque o Joano não tem loja física própria (a loja do site é online).

---

## 3) ESTRATÉGIA DE PALAVRAS-CHAVE

Nenhum volume foi medido. A coluna "Potencial" é estimativa qualitativa. Validar no Google Keyword Planner, Search Console (depois de 2–4 semanas de dados) e Google Trends.

Observação importante: "Joano TCG" é uma marca nova e pequena. O cenário realista é ranquear primeiro por (a) a própria marca, (b) buscas locais de Belém e (c) a cauda longa feita das próprias cartas e regras (nomes como Ryzu, Andrey, A Maldita Caixa, Grande Cristal). Termos genéricos como "card game" ou "TCG" têm concorrência de Pokémon, Magic, Yu-Gi-Oh e dos grandes varejistas, e não devem ser a meta de curto prazo.

| Intenção | Termos | Página alvo | Potencial / Concorrência (qualitativo) |
|---|---|---|---|
| Marca/navegacional | joano tcg; joano card game; joano estampas ilustradas; edme neto joano | index | Baixo volume, concorrência nula. Meta: 1ª posição. |
| Marca + transação | comprar joano tcg; joano tcg booster; joano party jogo; joano pack box; super pack joano | loja | Baixo volume, alta conversão. |
| Informacional (regras) | como jogar joano tcg; regras joano tcg; joano tcg dado de atributos; como montar deck joano tcg | como-jogar | Baixo/médio. Nicho e sem concorrência. |
| Informacional (catálogo) | cartas joano tcg; lista de cartas joano; expansão joano especial de natal; joano ver 1.3 o fim da jornada | expansao + páginas de carta/expansão | Cauda longa específica. Alta chance de 1ª página. |
| Nomes de carta | ryzu joano tcg; andrey carta joano; maldita caixa joano; grande cristal joano; esquilograma joano | páginas de carta (Fase 2) | Volume mínimo, sem concorrência. Dá cobertura ampla. |
| Local | onde jogar tcg em belém; loja de card game belém; torneio de card game belém; campeonato tcg belém pa; loja de cartas colecionáveis belém | onde-jogar + artigo local | Médio local. Concorrentes: as lojas e as comunidades de Pokémon/Yu-Gi-Oh. |
| Comunidade | grupo de card game belém; campeonato corujão geek; hit legends belém; hey hero geek store | onde-jogar + blog | Baixo, mas conecta com as lojas parceiras (bom para links). |
| Presente/família | jogo de cartas para jogar com amigos e família; jogo caótico para 8 jogadores; presente geek natal | joano-party (loja + landing) | Médio, concorrência maior (marketplaces). Ângulo "Natal" é sazonal. |
| Revenda | representante de card game; revender jogo de cartas; distribuir jogo de cartas lojas | representante | Baixo, intenção B2B clara. |
| Ferramenta | contador de pontos para jogo de cartas; dado de atributos online | contador | Baixo/médio e potencial de backlinks. |

Termos de cabeça (card game brasileiro, TCG nacional, jogo de cartas colecionáveis) devem ser usados no texto e nos títulos, sem expectativa de ranquear a curto prazo. O artigo comparativo "TCG brasileiro" (seção 4) mira esse espaço.

Escrita: manter a palavra "Joano" sempre ao lado de "TCG" ou "card game" nas áreas de destaque. Existe ambiguidade natural de "Joano" como nome próprio.

---

## 4) PLANO DE CONTEÚDO

### 4.1 Páginas estruturais (prioridade alta)
1. **Páginas de expansão** `expansao-natal-2026.html`, `expansao-ver-1-0.html`, `…1-1`, `…1-2`, `…1-3`, `promocionais.html`: título, resumo, grade de cartas com link para cada carta, ItemList. Hoje tudo isso está empilhado em `expansao.html`. Manter `expansao.html` como índice.
2. **Páginas de carta** (115): nome, expansão, tipo, raça/categoria, valor, atributos (FOR/RES/AGI/CAR/INT/ALM), habilidade, efeito, frase, requisito, raridade, ilustrador, cartas relacionadas. Os campos já existem em `cards_db.json` (campos do `keep` na linha 36). Mantém o modal como atalho rápido, mas o link de cada miniatura passa a ser `<a href="carta-….html">`, com JS interceptando o clique para abrir o modal (progressive enhancement).
3. **FAQ** em `como-jogar.html` e na loja (frete, prazo, pagamento, trocas).
4. **Sobre o Joano** (`sobre.html`): origem do jogo, autor Edme Neto, relação com os livros de Joano (a home cita "Universo literário"), universo (Humanos, Étheris, Animais, Corpo-Vazios), 5 expansões. É a página de E-E-A-T e marca.
5. **Glossário** (`glossario.html`): Étheri, Corpo-Vazio, Guerreiro, Valor, Alma, FOR/AGI/INT/RES/CAR/ALM. Ótimo para cauda longa.

### 4.2 Blog / guias (`/guias`, planilha de 90 dias)
Ritmo realista: 2 artigos por mês, 600–1.000 palavras, escritos pela comunidade, com ilustração do jogo.
1. "Como jogar Joano TCG em 5 passos" (com vídeo; o espaço `ht-video` hoje mostra "Em breve").
2. "Deck inicial de 20 cartas: monte o seu primeiro deck de Joano".
3. "Entendendo os atributos e o dado: FOR, AGI, INT, RES, CAR, ALM".
4. "Joano Especial de Natal: todas as 7 cartas e como usá-las".
5. "Guia dos Humanos, Étheris, Animais e Corpo-Vazios".
6. "Onde jogar TCG em Belém: lojas, dias e como participar" (SEO local, ver 4.3).
7. "Joano Party: como jogar com amigos e família" (intenção de presente).
8. "TCG brasileiro: conheça os card games nacionais" (artigo de marca, de cabeça de termo).
9. Cobertura de campeonatos (resultado do Corujão Geek, Hit Legends) com fotos e nomes dos jogadores. Gera links e menções.
10. Decks de campeões, com lista de cartas (cada deck vira página estática).

### 4.3 SEO local e comunidade
- O Joano é um jogo que acontece em lojas reais em Belém. A oportunidade local passa pelas lojas parceiras: Hey! Hero Geek Store, Hit Legends TCG, Ver-O-Brick, Supra Cards, Imperium Card Games, Corujão Geek.
- A página `onde-jogar.html` precisa de: texto indexável por loja (hoje a lista é montada via HTML estático, mas o detalhe da loja é preenchido por JS em `#sl-detail`), endereço completo em texto, horários e link para o Google Maps. Considere uma seção por loja com `<h3>` e endereço.
- **Google Meu Negócio**: só se aplica a um local físico do Joano que atenda clientes (não é o caso do site). O que fazer: pedir às lojas parceiras que citem o Joano nas descrições e nos posts do perfil Google Business delas, linkando o site.
- Calendário de eventos como página própria (`agenda.html`), com data e horário em texto. Dados atuais ficam sob `EVENTS` em `build_site.py`.
- Se a Pérola Recepções/Golden Shopping/Shopping São Brás tiver página pública, vale pedir uma menção.

---

## 5) AUTORIDADE, OFF-PAGE E DOMÍNIO

### 5.1 Google Search Console (primeiro passo, custo zero)
1. Criar a propriedade tipo **Prefixo de URL** com `https://luanfontel.github.io/joano-tcg-site/` (propriedade de domínio não é possível no github.io). Verificar pelo arquivo HTML de verificação em `docs/` (ou meta tag no `page()`).
2. Enviar o `sitemap.xml`.
3. Pedir indexação da home, loja, expansão, como-jogar e onde-jogar.
4. Acompanhar: Cobertura/Indexação de páginas, Desempenho (consultas, páginas, CTR), Core Web Vitals, e o filtro de Search Type "AI Overviews", se disponível para a conta.
5. Bing Webmaster Tools: importar do Search Console em 1 clique. O Bing alimenta alguns assistentes de IA.

### 5.2 Google Analytics 4 (ou alternativa de privacidade)
- Medir sessões orgânicas, cliques em "Adicionar ao pedido", início de checkout e cliques no WhatsApp. Atualizar `privacidade.html` se for incluído (a política atual diz que o site não usa banco de dados próprio e não cita analytics/cookies). Também registrar o consentimento (LGPD) se usar cookies.
- Eventos úteis: `add_to_cart`, `begin_checkout`, `click_whatsapp`, `click_instagram`, `view_card_modal`.

### 5.3 Links e menções (white-hat)
- Perfis oficiais: Instagram @joanotcg (já existe), YouTube (vídeo tutorial), TikTok, Facebook; colocar o site na bio de todos.
- As 6 lojas parceiras: pedir link de volta para a página `onde-jogar.html` e `loja.html` no site e no Instagram delas. É a fonte de links mais realista e relevante.
- Comunidades e portais de nicho: grupos de TCG no Brasil, Ludopedia (cadastro do jogo), BoardGameGeek (cadastro do Joano Party), LigaFest e eventos geek do Pará, imprensa local de Belém (pautas de campeonato, "TCG nacional feito em Belém"), blogs de RPG/cards.
- Menções do autor Edme Neto: livros, entrevistas, podcasts.
- Evitar: compra de links, diretórios spam, PBN, conteúdo gerado em massa.

### 5.4 Domínio próprio vs github.io
Recomendação: **registrar domínio próprio (.com.br ou .com) agora, antes de divulgar o link atual em larga escala.**
- Benefícios: controle de robots.txt e sitemap na raiz, identidade de marca, e-mail profissional (contato@), possibilidade de CDN/redirecionamento 301 e cabeçalhos via Cloudflare, e acúmulo de autoridade num ativo próprio.
- Como: o GitHub Pages aceita domínio próprio (arquivo `CNAME` em `docs/`, DNS apontando para o GitHub, HTTPS automático). O build deve ter uma constante `BASE` e o caminho do `CNAME` pode ser gerado ali.
- Cuidados na migração: o endereço novo precisa de propriedade própria no Search Console; manter o site antigo com `canonical` e meta refresh para o novo; usar a ferramenta "Mudança de endereço" do Search Console quando aplicável. Não há 301 no Pages.
- Se o domínio não puder ser comprado já, todas as tarefas de SEO continuam válidas com `BASE` atual.

---

## 6) ROADMAP E KPIs

Impacto e esforço são estimativas qualitativas.

### Fase 0 — Vitórias rápidas (esta semana)
| Ação | Impacto | Esforço |
|---|---|---|
| Canonical, OG/Twitter, favicon, imagem OG em todas as páginas (T1) | Alto | Baixo |
| Titles/descriptions reescritos (T2) | Alto | Baixo |
| `noindex` em carrinho/checkout/conta/entrar/pedido/deck/galeria; remover wireframes (T3) | Alto | Baixo |
| `robots.txt` + `sitemap.xml` gerados no build (T4) | Alto | Baixo |
| Um único H1 por página, H1 na loja/onde-jogar (T5) | Médio | Baixo |
| Criar propriedade no Search Console, enviar sitemap | Alto | Baixo (manual, cliente) |
| JSON-LD Organization/WebSite/Breadcrumb (T6) | Médio | Baixo |

### Fase 1 — 30 dias
| Ação | Impacto | Esforço |
|---|---|---|
| Produtos da loja renderizados no HTML + JSON-LD Product (T7) | Alto | Médio |
| FAQ visível + FAQPage em `como-jogar` e loja (T8) | Médio | Baixo |
| Página `sobre.html` (T9) | Médio | Baixo |
| Performance: three.js e Leaflet sob demanda, fontes, hash de cache (T10) | Médio | Médio |
| Alt de imagens enriquecido, links internos descritivos (T11) | Médio | Baixo |
| Escolher e registrar domínio próprio; configurar CNAME | Alto | Baixo/médio |
| Perfil Instagram/YouTube com link; pedir links às 6 lojas | Alto | Baixo |

### Fase 2 — 60 dias
| Ação | Impacto | Esforço |
|---|---|---|
| Páginas estáticas das 115 cartas + páginas de expansão (T12, T13) | Alto | Alto |
| Decks da comunidade como páginas estáticas (T14) | Médio | Médio |
| `onde-jogar` com texto por loja e `agenda.html` (T15) | Médio | Médio |
| Glossário e primeiros 3 guias (seção 4.2) | Médio | Médio |
| Cadastro em Ludopedia/BoardGameGeek, release para imprensa de Belém | Médio | Baixo |
| WebP/`<picture>` para cartas (T16) | Médio | Médio |

### Fase 3 — 90 dias
| Ação | Impacto | Esforço |
|---|---|---|
| 6 guias publicados, 1 artigo de campeonato por evento | Médio | Médio |
| Revisar dados do Search Console: reescrever title/meta das páginas com impressões e CTR baixo | Alto | Baixo |
| Rodada de PageSpeed/CWV com dados de campo | Médio | Médio |
| Migração ao domínio próprio (se ainda não feita) | Alto | Médio |
| Estudo de vídeo tutorial no YouTube com link para o site | Médio | Médio |

### KPIs (medir no Search Console e GA4; sem metas numéricas inventadas, defina a linha de base na semana 2)
- Páginas indexadas / páginas enviadas no sitemap.
- Impressões e cliques orgânicos por página; CTR; posição média das consultas de marca ("joano tcg").
- Consultas de cauda longa (nomes de cartas, "como jogar", "Belém") e número de páginas com cliques.
- Core Web Vitals (campo): LCP, INP, CLS nas URLs de home e loja.
- Backlinks e domínios de referência (Search Console > Links).
- Conversões: cliques em "Adicionar ao pedido", pedidos iniciados, cliques para o WhatsApp.
- Visibilidade em respostas de IA (filtro AI Overviews do GSC, se disponível) e menções da marca.

---

## 7) TAREFAS TÉCNICAS PARA O OPENCODE (build_site.py)

Regras gerais para todas as tarefas: editar só `tools/build_site.py` (e, quando dito, `docs/css/style.css` apenas acrescentando regras ao FINAL, e `docs/js/*.js`); nunca editar HTML gerado à mão; ao final de cada tarefa rodar `python3 -I tools/build_site.py`, que deve imprimir `ok 115`. Textos em pt-BR. Manter caminhos relativos nos assets já existentes.

**T1 — Base, canonical, Open Graph, Twitter, favicon**
1. No topo do `build_site.py`, após `S = W + '/docs'`, definir `BASE = 'https://luanfontel.github.io/joano-tcg-site/'` (constante única; terminar com `/`).
2. Em `page()`, acrescentar ao `<head>` (após o `<meta name="description">`): `<link rel="canonical" href="{canon}">`, onde `canon = BASE` para `index.html` e `BASE + fname` para as demais.
3. Acrescentar: `og:type` (`website`), `og:site_name` ("Joano TCG"), `og:locale` (`pt_BR`), `og:title` (o mesmo texto do `<title>`), `og:description` (o mesmo `desc`), `og:url` (= canon), `og:image` (`BASE + 'assets/og-joano.jpg'`), `og:image:width` 1200, `og:image:height` 630, `twitter:card` (`summary_large_image`), `twitter:title`, `twitter:description`, `twitter:image`.
4. Gerar `docs/assets/og-joano.jpg` (1200×630) com Pillow, dentro do build (importar PIL com try/except como já feito na linha 26): fundo = `docs/assets/arte/grande-cristal.webp` recortado/cobrindo 1200×630, com `docs/assets/logo-joano.png` centralizado, largura ~640 px. Se o Pillow não estiver instalado, pular sem erro.
5. Gerar `docs/assets/favicon-32.png`, `favicon-180.png` (apple-touch-icon) a partir de `logo-joano.png` (recorte quadrado centralizado, fundo `#0b0b12`) e acrescentar ao `<head>`: `<link rel="icon" href="assets/favicon-32.png" sizes="32x32">` e `<link rel="apple-touch-icon" href="assets/favicon-180.png">`. Também `<meta name="theme-color" content="#0b0b12">`.

**T2 — Titles e descriptions**
Em `pages` (linhas 965–983), substituir os pares título/descrição pelos da tabela 1.1. Alterar também o template: o título deve ser usado **sem** o sufixo automático " · Joano TCG" quando o título já contiver "Joano TCG" (condição `title if 'Joano TCG' in title else f'{title} · Joano TCG'`). Valores finais:
- index: título `Joano TCG — Card game brasileiro de duelos e cartas colecionáveis`; desc `Joano TCG é um card game de duelos entre guerreiros, com cartas ilustradas, boosters, torneios em Belém (PA) e deck inicial de 20 cartas. Aprenda a jogar.`
- expansao: `Joano Especial de Natal — Expansão e todas as cartas do Joano TCG`; desc `Veja as 7 cartas novas do Joano Especial de Natal e o catálogo completo das versões 1.0 a 1.3 do Joano TCG, com atributos, habilidades e raridades.`
- loja: `Comprar Joano TCG — Boosters, Pack Box e Joano Party`; desc gerado por f-string com os preços de `PRODUCTS`: `Compre Booster Padrão (R$ 5,90), Super Pack (R$ 11,90), Pack Box e o jogo Joano Party. Frete por CEP e pedido confirmado pelo WhatsApp.` (formatar com vírgula decimal).
- onde-jogar: `Onde jogar Joano TCG em Belém — Lojas e campeonatos`; desc `Mapa e endereços das lojas de Belém (PA) com Joano TCG, agenda de campeonatos, Corujão Geek e torneios semanais.`
- como-jogar: `Como jogar Joano TCG — Regras, dado e primeiro deck de 20 cartas`; desc `Aprenda as regras do Joano TCG em 5 passos: dado de atributo, compra de cartas, armas e efeitos e duelo. Monte seu primeiro deck passo a passo.`
- decks: `Decks de Joano TCG — Listas e estratégias da comunidade`; desc `Descubra decks de 20 cartas de Joano TCG compartilhados pela comunidade, com estratégia, formato e lista completa de cartas.`
- contador: `Contador de pontos e dado de atributos para Joano TCG`; desc `Marque pontos de dois jogadores, role o dado de atributos e acompanhe o registro de rolagens da partida de Joano TCG.`
- representante: `Seja um representante do Joano TCG`; desc `Leve o Joano TCG para a sua loja, clube ou grupo de jogo: organize partidas e torneios como representante oficial.`
- privacidade e termos: manter os títulos atuais; descrições: `Como o site do Joano TCG usa seus dados: login com Google, dados salvos no navegador, ViaCEP e pagamentos.` e `Termos de uso do site do Joano TCG: pedidos, preços, frete estimado, trocas e devoluções e pagamentos.`
Checar que nenhuma description passe de 160 caracteres.

**T3 — noindex em páginas privadas/utilitárias**
Em `page()`, acrescentar `<meta name="robots" content="noindex, follow">` ao head quando `fname in ('carrinho.html','checkout.html','entrar.html','conta.html','pedido.html','deck.html','galeria.html')`; para as demais, `<meta name="robots" content="index, follow, max-image-preview:large">`. Nessas 7 páginas, **não** gerar canonical/OG (opcional manter canonical). Em `galeria.html`, trocar o conteúdo por: `<meta http-equiv="refresh" content="0;url=expansao.html#anteriores">` (dentro do `<head>`, via parâmetro extra de `page()` `extra_head`) e manter o link manual e o script `location.replace` existentes. Informar ao responsável que `docs/wireframes/index.html` precisa ser apagado do repositório (o build não o gera; se o build tiver permissão, `shutil.rmtree(S + '/wireframes', ignore_errors=True)` no início).

**T4 — robots.txt e sitemap.xml**
No final do build, após o loop de escrita das páginas:
1. Gerar `docs/robots.txt` com:
```
User-agent: *
Allow: /

Sitemap: {BASE}sitemap.xml
```
2. Gerar `docs/sitemap.xml` (formato `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`) com `<loc>`, `<lastmod>` (data de hoje, `YYYY-MM-DD`) para todas as páginas **exceto** as 7 de noindex da T3. Prioridades: index 1.0; loja, expansao, como-jogar, onde-jogar 0.9; decks, contador, representante 0.7; privacidade e termos 0.3. `<loc>` da home é `BASE` (sem index.html).

**T5 — H1 e hierarquia**
1. `home`: nos três slides, trocar `<h1>` por `<h2 class="hs-title">`... Atenção: estilos atuais estão em seletor `h1` dentro de `.hs-copy`. Acrescentar ao FINAL de `docs/css/style.css` regras duplicando o estilo existente para `.hs-copy .hs-title` (copiar as propriedades do seletor atual de `.hs-copy h1`). Inserir, no início de `<section class="home-top">`, `<h1 class="sr-only">Joano TCG — card game brasileiro de duelos entre guerreiros</h1>`. Se `.sr-only` não existir no CSS, adicionar ao final do CSS a regra padrão (`position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap`).
2. `loja`: antes de `<section class="section loja-start">`, inserir `ecom_hero('LOJA JOANO TCG', 'Boosters, Pack Box e Joano Party. Pedido confirmado pelo WhatsApp.')`. Mudar o `<h2>` do produto destaque em `loja-start` para `<h3>`; o CSS dessa classe deve usar o seletor correspondente (acrescentar regra ao final do CSS se o estilo depender de `h2`).
3. `onde`: inserir no início um `<section class="page-hero compact"><div class="ink ink-a"></div><h1>ONDE JOGAR JOANO TCG EM BELÉM</h1><p class="tagline big">Lojas, endereços e campeonatos da comunidade.</p></section>`. Observação: `DECO` (linha 50) usa regex em `<section class="page-hero` para inserir as artes decorativas; manter o padrão.
4. `expansao`: manter H1 do hero.
5. Corrigir em `onde`: `href="index.html#como-jogar"` para `href="como-jogar.html"`.

**T6 — JSON-LD Organization, WebSite e BreadcrumbList**
1. Adicionar ao `page()` um parâmetro opcional `jsonld` (lista de dicts) e emitir, antes de `</head>`, `<script type="application/ld+json">…</script>` para cada item (`json.dumps(..., ensure_ascii=False)`).
2. Para `index.html`: o `@graph` Organization + WebSite da seção 2.1, com `BASE`.
3. Para `expansao`, `loja`, `onde-jogar`, `como-jogar`, `decks`, `contador`, `representante`: BreadcrumbList com 2 níveis (Início → nome da página), conforme o exemplo 2.3.
4. Não gerar JSON-LD nas 7 páginas noindex.

**T7 — Produtos renderizados no HTML + JSON-LD Product**
1. Ler `docs/js/shop.js` para ver como `#shop-grid` é preenchido. Reproduzir exatamente o mesmo markup de cada card em Python dentro do build, preenchendo `<ul class="product-grid" id="shop-grid">` com os 4 produtos de `PRODUCTS` (cada `<li id="{id}">` com imagem, nome, descrição, preço formatado `R$ 5,90` e o botão `data-add="{id}"`). O `shop.js` deve continuar funcionando (só não duplicar cards: se encontrar `#shop-grid` com filhos, apenas ligar os eventos; ajuste mínimo no JS).
2. Gerar um JSON-LD `Product` por produto (modelo 2.2), com `image` absoluta (`BASE + img sem a query ?v=2`), preço com ponto decimal e `url` = `BASE + 'loja.html#' + id`.
3. Largura/altura nas imagens dos produtos (1000×1000) e `loading="lazy"` nas que ficam abaixo da dobra.

**T8 — FAQ visível + FAQPage**
1. Em `comojogar`, após o bloco `{howto_block}`, acrescentar `<section class="section faq" id="faq">` com `sec_head('Perguntas frequentes', 'Regras em poucas linhas')` e 4 `<details><summary>` usando exatamente as 4 perguntas/respostas da seção 2.4.
2. Gerar o `FAQPage` JSON-LD correspondente, a partir da mesma lista Python (única fonte para HTML e JSON-LD).
3. Em `loja`, após `#produtos`, acrescentar FAQ com 4 itens: "Como pago meu pedido?" (O pagamento é combinado pelo WhatsApp depois de finalizar; o pedido fica reservado por 24 horas.), "Como é calculado o frete?" (Estimativa por CEP e peso, valores de PAC e SEDEX; o valor final pode variar.), "Posso trocar um produto?" (Em caso de defeito de fabricação ou item diferente do pedido, fale com a loja em até 7 dias após o recebimento, com fotos), "Vocês enviam para todo o Brasil?" (O site calcula o frete por CEP; confirme a entrega no WhatsApp.). Mesmo JSON-LD FAQPage.
4. CSS: acrescentar ao final de `style.css` estilos para `.faq details` reutilizando o visual de `.rules` (`details.rules` da página de decks).

**T9 — Página Sobre**
Criar `sobre.html` com H1 "SOBRE O JOANO TCG", seções: "O jogo" (card game de duelos entre guerreiros, deck de 20 cartas, 5 expansões e 115 cartas; calcular os números a partir de `cards_db.json`, nunca fixos), "O universo" (Humanos, Étheris, Animais e Corpo-Vazios; as cartas nasceram junto da literatura de Joano), "O autor" (Personagens e artes © Joano / Edme Neto), "Comunidade" (links para `onde-jogar.html`, grupo de WhatsApp e @joanotcg). Adicionar ao `pages` com title `Sobre o Joano TCG — O jogo, o universo e o autor`, desc `Conheça a origem do Joano TCG, o universo de Humanos, Étheris, Animais e Corpo-Vazios e a comunidade de jogadores de Belém.`. Incluir no `NAV`? **Não**: adicionar link apenas no rodapé (coluna `foot-grid`, junto de Privacidade/Termos) e em `more-sheet`. Incluir no sitemap. Observação: textos factuais além dos já presentes no site (como ano de criação e biografia do autor) devem ficar como marcador `[A PREENCHER PELO CLIENTE]` visível no relatório de retorno, **não** no HTML publicado; publique apenas o que já consta no site.

**T10 — Performance**
1. `importmap` do three.js: emitir só nas páginas que usam `dice3d.js`/`cards3d.js`. Descobrir (Grep) quais páginas dependem de cada script; carregar `dice3d.js` apenas em `index.html`, `como-jogar.html` e `contador.html` (se confirmado no código), e `cards3d.js` apenas onde houver `.tilt-wrap`/modal de carta 3D. Se houver dependência cruzada que quebre uma página, manter o script nela.
2. `onde-jogar.html`: carregar Leaflet com `defer` e inicializar o mapa em `DOMContentLoaded` (a função `go()` já espera `window.L`).
3. Google Fonts: reduzir `Barlow Condensed` aos pesos realmente usados (verificar no CSS com Grep e remover os não usados) e usar `<link rel="preload" as="style" href="…" onload="this.onload=null;this.rel='stylesheet'">` + `<noscript>` com o `<link rel="stylesheet">` normal.
4. Substituir `VER = str(int(time.time()))` por hash do conteúdo: `hashlib.md5` dos bytes de `style.css` e dos JS concatenados (primeiros 8 caracteres), para o cache só invalidar quando o arquivo mudar. O calculado deve ser feito **depois** de gerar `cards.js`/`products.js`/`decks.js`; se a ordem do script atual impedir, usar um hash de `docs/css/style.css` para CSS e do respectivo arquivo para cada JS.
5. Home: no primeiro slide, `fetchpriority="high"` na imagem `hs-art`; `loading="lazy"` nas imagens dos slides 2 e 3 (`hs-art` e `hs-prods`).
6. `<link rel="preconnect" href="https://unpkg.com" crossorigin>` apenas nas páginas que usam three.js ou Leaflet.

**T11 — Alt e links internos**
1. Em `card_btn()`, trocar o alt por `Carta {nome} — {tipo/raça ou categoria}, Joano TCG ({versão})`, usando os campos de `by[a]` (`tipo`, `raca`, `categoria`, `versao`), omitindo partes vazias, com `html.escape`.
2. `news`: trocar o rótulo "Saiba mais →" por rótulos descritivos por item: "Ver as cartas de Natal →", "Ir para a loja →", "Ver cartas promocionais →", "Ver a versão 1.3 →".
3. Rodapé: acrescentar links para `contador.html` ("Contador de pontos"), `sobre.html` (T9) e `decks.html` (já em NAV).
4. Fotos da comunidade em `rep`: alt `Foto {n} de {total} da comunidade Joano TCG em Belém` (n de 1 a 16).
5. `aria-hidden="true"` removido de `.hero-big` e `.hs-prods` apenas quando a imagem for informativa: mantê-las decorativas (`alt=""`) mas retirar o `aria-hidden` do container para não esconder links/slides. Não alterar o visual.

**T12 — Páginas estáticas de cartas**
1. Para cada carta em `need` (115), gerar `carta-{slug}.html`, onde `slug` = nome da carta sem acentos, minúsculo, letras/números separados por hífen; em colisão, acrescentar `-{id}`. Guardar o mapa `arquivo → arquivo_html` em um dict `CARD_URL`.
2. Conteúdo da página: `<h1>{nome}</h1>`, imagem grande (`assets/cards/{arquivo}.jpg`, `alt` de T11, `width=638 height=1134`), tabela com tipo, raça, categoria, valor, atributos FOR/RES/AGI/CAR/INT/ALM, raridade, ilustrador, código, versão; blocos "Habilidade", "Efeito" (com duração), "Requisito" e frase em `<blockquote class="serif">`, omitindo campos vazios; link "Voltar para {expansão}" e "Ver na gradeza de cartas" (`expansao.html#anteriores`); lista "Mais cartas da mesma expansão" com 6 miniaturas linkando as páginas.
3. Title: `{nome} — Carta do Joano TCG ({versão})`. Description: primeiros 150 caracteres de `habilidade + efeito`, ou `Carta {nome} do Joano TCG: {tipo}, valor {valor}.` se vazios.
4. JSON-LD: `BreadcrumbList` (Início → Expansões → expansão → carta) e `CreativeWork` (`name`, `image`, `description`, `creator` "Edme Neto", `isPartOf` = expansão).
5. Em `card_btn()`, a miniatura passa a ser `<a class="card-thumb" href="{CARD_URL}" data-card="{a}">` em vez de `<button>`; `docs/js/main.js` deve interceptar o clique (`preventDefault`) e abrir o modal como hoje, e deixar o clique com Ctrl/Cmd/meio abrir a página (verificar `e.metaKey||e.ctrlKey||e.button===1`). Adaptar o CSS apenas acrescentando ao final.
6. Adicionar as 115 páginas ao sitemap (prioridade 0.5). Os testes finais: `ok 115` continua válido (contagem de `need`).

**T13 — Páginas de expansão**
1. Gerar, a partir de `groups` e `EXP_TITLES`, uma página por expansão: `expansao-natal-2026.html`, `expansao-ver-1-0.html`, `expansao-ver-1-1.html`, `expansao-ver-1-2.html`, `expansao-ver-1-3.html`, `promocionais.html`. Cada uma com H1, parágrafo de abertura (Natal usa o texto atual do hero; as demais: "Versão X.Y do Joano TCG com N cartas.", sem inventar história), grade de cartas com links de T12 e `ItemList` JSON-LD das cartas.
2. Em `expansao.html`, converter os títulos das seções `g-exp` em links para essas páginas ("Ver todas as {N} cartas →"), mantendo a busca e os filtros atuais.
3. Titles: `{Nome da expansão} — Cartas e lista completa | Joano TCG`. Entram no sitemap (prioridade 0.8).

**T14 — Decks como páginas estáticas**
1. Para cada deck em `DECKS`, gerar `deck-{id}.html` com H1 (nome), resumo, descrição, criador, categoria, estratégia, formato e a lista de cartas com quantidade e links de T12 (renderizados em HTML, sem depender de JS). Manter `deck.html?id=…` funcionando para compatibilidade, mas `decks.html` passa a linkar para `deck-{id}.html`. O deck de demonstração (`status: demonstracao`) deve levar `noindex` até existir deck real; decks com `status: publicado` entram no sitemap.
2. JSON-LD BreadcrumbList e `ItemList`.

**T15 — Onde jogar e agenda**
1. Em `onde`, abaixo do mapa, acrescentar uma seção com um `<article>` por loja (`STORES`): `<h3>{nome}</h3>`, endereço em `<address>`, descrição, link para o Instagram e link "Como chegar" para `https://www.google.com/maps/dir/?api=1&destination={lat},{lng}`, tudo em HTML estático (sem depender do JS do mapa).
2. Criar `agenda.html` (H1 "AGENDA DE CAMPEONATOS DE JOANO TCG") listando `EVENTS` em HTML, e JSON-LD `Event` (modelo 2.5) apenas para eventos com data completa. Acrescentar uma constante `EVENTS_ISO` no build com `startDate`/`endDate` de cada evento (19/12/2026 22:00 a 20/12/2026 06:00 para o Corujão; 21/12/2026 para o Hit Legends sem horário, usar `startDate` só com data) e **omitir o JSON-LD de eventos cuja data já passou na data do build**. Para eventos recorrentes (Hey! Hero Geek Store, toda quarta 19h), não gerar Event; usar texto apenas.
3. Incluir `agenda.html` no sitemap (prioridade 0.7) e link em `onde-jogar.html`.

**T16 — Imagens das cartas em WebP**
1. Com Pillow, gerar `assets/cards/{arquivo}.webp` (qualidade 80) para cada carta, mantendo o JPG como fallback.
2. Em `card_btn()` e nas páginas de T12, usar `<picture><source type="image/webp" srcset="assets/cards/{a}.webp"><img src="assets/cards/{a}.jpg" …></picture>`, preservando `alt`, `width`, `height` e `loading`. Se a imagem WebP não puder ser gerada (Pillow ausente), usar apenas a tag `<img>` atual.
3. Relatar no retorno os 10 JPGs de maior peso (tamanho em KB, antes e depois).

**T17 — Verificação de ID de produto e âncoras**
Garantir que cada produto na loja tenha `id="{id}"` (T7) e que o item "Mais vendido" tenha `id="mais-vendido"`. Conferir que as âncoras do JSON-LD (`loja.html#booster-padrao`, etc.) existem.

**T18 — Verificação de arquivo para o Search Console (somente quando o cliente fornecer)**
Quando o cliente entregar o nome do arquivo `google….html` do Search Console, o OpenCode deve copiá-lo para `docs/` (conteúdo exato fornecido) e acrescentar ao build uma cópia no `docs/`, para não ser apagada. Alternativa: inserir a meta tag de verificação no `page()` (constante `GSC_META = ''`, só emitida se preenchida).

Retorno esperado de cada tarefa: "passou/falhou (ok N), arquivos alterados, resumo em até 5 linhas."

Ordem sugerida de entrega ao OpenCode: (1) T1+T2+T3+T4 juntas; (2) T5+T6; (3) T7+T8+T17; (4) T9+T11; (5) T10; (6) T12; (7) T13+T14; (8) T15; (9) T16. A T18 vai quando o cliente criar a propriedade no Search Console.

---

## Pendências que dependem do cliente
- Confirmar a disponibilidade em estoque dos 4 produtos (para `availability`).
- Domínio próprio: escolher e registrar.
- Endereço completo da Pérola Recepções e horário do Hit Legends em 21/12, se forem gerar eventos estruturados.
- Dados reais para a página "Sobre" (história, autor, ano) além do que já está no site.
- Search Console e GA4: criar as contas e compartilhar exportações (consultas e páginas) após 2–4 semanas para uma segunda rodada de ajustes.
- Consentimento e política: se o GA4 for adotado, atualizar `privacidade.html`.

Sources:
- Verificação ao vivo de `https://luanfontel.github.io/joano-tcg-site/robots.txt` (HTTP 404, 17/12/2026).
- Busca web "Joano TCG card game Belém Edme Neto" (17/12/2026): sem resultados da marca/site.
- Arquivos lidos: /Users/teste/Library/Application Support/Claude/scratch-workspaces/5d3aefd7-258e-4ba9-aa73-b03a18304658/f85b169c-a569-4549-ad4e-c6dc7d4c15df/scratch-2026-12-10-8ba8da/tools/build_site.py e /Users/teste/Library/Application Support/Claude/scratch-workspaces/5d3aefd7-258e-4ba9-aa73-b03a18304658/f85b169c-a569-4549-ad4e-c6dc7d4c15df/scratch-2026-12-10-8ba8da/docs/js/products.js; listagem de `docs/` na mesma pasta.