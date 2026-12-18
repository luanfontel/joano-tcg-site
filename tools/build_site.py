import json, shutil, os, html, re, time, hashlib, unicodedata
VER = '00000000'
W = '/Users/teste/Library/Application Support/Claude/scratch-workspaces/5d3aefd7-258e-4ba9-aa73-b03a18304658/f85b169c-a569-4549-ad4e-c6dc7d4c15df/scratch-2026-12-10-8ba8da'
S = W + '/docs'
BASE = 'https://joano.com.br/'
NOINDEX_PAGES = ('carrinho.html', 'checkout.html', 'entrar.html', 'conta.html', 'pedido.html', 'deck.html', 'galeria.html')
shutil.rmtree(S + '/wireframes', ignore_errors=True)
open(S + '/CNAME', 'w').write('joano.com.br')
IMG = '/private/tmp/claude-501/s/229844728276/scratchpad/imgs'
cards = json.load(open(W + '/data/cards_db.json'))
by = {c['arquivo']: c for c in cards}

# Open Graph, favicons e apple-touch-icon gerados no build (se Pillow estiver instalado)
try:
    from PIL import Image
except ImportError:
    Image = None
if Image:
    try:
        os.makedirs(S + '/assets', exist_ok=True)
        og = Image.open(f'{S}/assets/arte/grande-cristal.webp').convert('RGB')
        r = max(1200 / og.width, 630 / og.height)
        og = og.resize((max(1200, round(og.width * r)), max(630, round(og.height * r))), Image.LANCZOS)
        left, top = (og.width - 1200) // 2, (og.height - 630) // 2
        og = og.crop((left, top, left + 1200, top + 630))
        logo = Image.open(f'{S}/assets/logo-joano.png').convert('RGBA')
        lw = 640
        lh = max(1, round(logo.height * lw / logo.width))
        lg = logo.resize((lw, lh), Image.LANCZOS)
        og.paste(lg, ((1200 - lw) // 2, (630 - lh) // 2), lg)
        og.save(f'{S}/assets/og-joano.jpg', quality=86, optimize=True)
        for sz, fname in ((32, 'favicon-32.png'), (180, 'favicon-180.png')):
            icon = Image.new('RGB', (sz, sz), (11, 11, 18))
            pad = max(1, round(sz * 0.12))
            fw = sz - pad * 2
            fh = max(1, round(logo.height * fw / logo.width))
            if fh > fw:
                fh = fw
                fw = max(1, round(logo.width * fh / logo.height))
            li = logo.resize((fw, fh), Image.LANCZOS)
            icon.paste(li, ((sz - li.width) // 2, (sz - li.height) // 2), li)
            icon.save(f'{S}/assets/{fname}', optimize=True)
    except Exception:
        pass

NATAL = ['aprendiz', 'andria-e-andrey', 'bhanda-bhenda-bhinda-bhonda-e-januario', 'ryzu-e-gora',
         'floriano-e-cao-bola', 'convite', 'fofura-extrema-esquilograma']
PROMO = ['joano-promo', 'toon-ryzu-copia', 'toon-cao-bola-teste', 'toon-joano-teste-copia',
         'carta-esquilograma-da-copa-v2', 'fuga-promo', 'fofura-extrema-v2']
SHOW = ['carta-ryzu-v2', 'joano-carta-v2', 'andria-carta-v2', 'carta-andrey-v2', 'carta-emma-v2',
        'carta-gregory-v2', 'gora-carta-v2', 'celena-carta-v2', 'esquilograma-carta-v2',
        'cao-bola-marrom-carta-v2', 'viola-v2', 'espada-de-cristal-v2', 'carta-grande-cristal-v2',
        'banir-forca-v2', 'a-maldita-caixa-v2', 'joano-e-kynos', 'carta-apodrecido-full-v2']
SECTIONS = json.load(open(W + '/data/sections.json'))
need = list(dict.fromkeys(NATAL + PROMO + SHOW + list(SECTIONS)))
os.makedirs(S + '/assets/cards', exist_ok=True)
os.makedirs(S + '/css', exist_ok=True)
os.makedirs(S + '/js', exist_ok=True)


def _card_slug(nome):
    s = unicodedata.normalize('NFKD', str(nome or '')).encode('ascii', 'ignore').decode('ascii').lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-') or 'carta'


# T12: URL amigável e estável para cada carta (colisão recebe -{id})
CARD_URL = {}
_used_slugs = set()
for a in need:
    c = by[a]
    base_slug = 'carta-' + _card_slug(c.get('nome'))
    slug = base_slug
    if slug in _used_slugs:
        slug = base_slug + '-' + str(c.get('id'))
        n = 2
        while slug in _used_slugs:
            slug = base_slug + '-' + str(c.get('id')) + '-' + str(n); n += 1
    _used_slugs.add(slug)
    CARD_URL[a] = slug + '.html'

for a in need:
    dst = f'{S}/assets/cards/{a}.jpg'
    if not os.path.exists(dst) and os.path.exists(f'{IMG}/{a}.jpg'):
        try:
            from PIL import Image
            Image.open(f'{IMG}/{a}.jpg').convert('RGB').save(dst, quality=84, optimize=True)
        except ImportError:
            shutil.copy(f'{IMG}/{a}.jpg', dst)

# T16: WebP (qualidade 80) para cada carta, mantendo o JPG como fallback
for a in need:
    src_w = f'{S}/assets/cards/{a}.jpg'
    dst_w = f'{S}/assets/cards/{a}.webp'
    if os.path.exists(src_w) and not os.path.exists(dst_w):
        try:
            from PIL import Image as _WebPImage
            _WebPImage.open(src_w).convert('RGB').save(dst_w, 'WEBP', quality=80)
        except Exception:
            pass


def card_picture(a, alt_escaped, width=638, height=1134, lazy=False):
    img = f'<img src="assets/cards/{a}.jpg" alt="{alt_escaped}" width="{width}" height="{height}"' + (' loading="lazy"' if lazy else '') + '>'
    if os.path.exists(f'{S}/assets/cards/{a}.webp'):
        return f'<picture><source type="image/webp" srcset="assets/cards/{a}.webp">{img}</picture>'
    return img

PROD = '/private/tmp/claude-501/s/229844728276/scratchpad/prodimg'
os.makedirs(S + '/assets/produtos', exist_ok=True)
for f in (os.listdir(PROD) if os.path.isdir(PROD) else []):
    shutil.copy(f'{PROD}/{f}', f'{S}/assets/produtos/{f}')

keep = ['id', 'nome', 'tipo', 'categoria', 'raca', 'valor', 'FOR', 'RES', 'AGI', 'CAR', 'INT', 'ALM',
        'habilidade', 'efeito', 'duracao', 'frase', 'requisito', 'codigo', 'versao', 'raridade',
        'ilustrador', 'obs', 'arquivo']
data = [{k: by[a][k] for k in keep} for a in need]
open(S + '/js/cards.js', 'w').write('window.CARDS = ' + json.dumps(data, ensure_ascii=False) + ';\nwindow.SHOW = ' + json.dumps(SHOW) + ';\n')

NAV = [('expansao.html', 'Expansões', None),
       ('decks.html', 'Decks', None),
       ('como-jogar.html', 'Como jogar', None),
       ('loja.html', 'Loja', None),
       ('onde-jogar.html', 'Onde jogar', None),
       ('representante.html', 'Revenda na sua loja', None)]

# Botão externo "JOGAR ONLINE" (mesmo ícone de dado da tabbar, em SVG inline)
PLAY_URL = 'https://joanotcg.tech'
PLAY_INNER = ('<svg class="nav-play-ic" viewBox="0 0 32 32" width="26" height="26" aria-hidden="true" focusable="false">'
              '<rect x="4" y="4" width="24" height="24" rx="6" fill="#f5f6ff"/>'
              '<circle cx="11" cy="11" r="2.4" fill="#c4323d"/><circle cx="21" cy="11" r="2.4" fill="#c4323d"/>'
              '<circle cx="16" cy="16" r="2.4" fill="#c4323d"/><circle cx="11" cy="21" r="2.4" fill="#c4323d"/>'
              '<circle cx="21" cy="21" r="2.4" fill="#c4323d"/></svg>'
              '<span class="nav-play-txt">JOGAR ONLINE</span>')


DECO = {'expansao.html': ('viola', 'grande-cristal'),         'onde-jogar.html': ('grande-cristal', 'maldita-caixa')}


def page(fname, title, body, desc, extra_head='', jsonld=None):
    if fname in DECO:
        l, r = DECO[fname]
        body = re.sub(r'(<section class="page-hero[^"]*">)', r'\1<img class="deco deco-l" src="assets/arte/' + l + '.webp" alt="" aria-hidden="true"><img class="deco deco-r" src="assets/arte/' + r + '.webp" alt="" aria-hidden="true">', body, count=1)
    nav = ''
    for f, label, sub in NAV:
        cur = ' aria-current="page"' if f == fname else ''
        extra = f'<small>{sub}</small>' if sub else ''
        cls = ' class="nav-special"' if sub else (' class="nav-cta"' if 'representante' in f else '')
        nav += f'<li{cls}><a href="{f}"{cur}><span>{label}</span>{extra}</a></li>'
        if f == 'representante.html':
            nav += f'<li class="nav-play"><a href="{PLAY_URL}" target="_blank" rel="noopener">{PLAY_INNER}</a></li>'
    foot_nav = ''
    for ff, ll, ss in [('index.html', 'Início', None)] + NAV + [('contador.html', 'Contador de pontos', None)]:
        foot_nav += f'<li><a href="{ff}">{ll}</a></li>'
        if ff == 'representante.html':
            foot_nav += f'<li class="nav-play"><a href="{PLAY_URL}" target="_blank" rel="noopener">{PLAY_INNER}</a></li>'
    frete_script = f'<script src="js/frete.js?v={VER}"></script>\n' if fname in ('carrinho.html', 'checkout.html') else ''
    conta_script = f'<script src="js/google-config.js?v={VER}"></script>\n<script src="js/account.js?v={VER}"></script>\n' if fname == 'conta.html' else ''
    body = body.replace('@VER@', VER).replace('__VER__', VER)
    # T10: dependências reais confirmadas com Grep
    # dice3d.js só age onde existe #d6 (index.html e como-jogar.html; contador.html não tem #d6).
    # cards3d.js: miniatura 3D/modal de carta em index, expansao, expansao-*, promocionais, loja, decks e deck.
    is_exp_page = fname.startswith('expansao-') or fname == 'promocionais.html'
    needs_dice3d = fname in ('index.html', 'como-jogar.html')
    needs_cards3d = fname in ('index.html', 'expansao.html', 'loja.html', 'decks.html', 'deck.html') or is_exp_page
    needs_importmap = needs_dice3d or needs_cards3d
    unpkg_preconnect = '<link rel="preconnect" href="https://unpkg.com" crossorigin>\n' if (needs_dice3d or fname == 'onde-jogar.html') else ''
    importmap_html = '<script type="importmap">{"imports":{"three":"https://unpkg.com/three@0.160.0/build/three.module.js"}}</script>\n' if needs_importmap else ''
    dice_script = f'<script src="js/dice3d.js?v={VER}"></script>\n' if needs_dice3d else ''
    cards_script = f'<script src="js/cards3d.js?v={VER}"></script>\n' if needs_cards3d else ''
    # Scripts específicos de página: sempre no rodapé, depois de cards.js/main.js
    extra_scripts = ''
    if fname == 'como-jogar.html':
        extra_scripts = f'<script src="js/montador.js?v={VER}"></script>\n'
    elif fname == 'decks.html':
        extra_scripts = f'<script src="js/decks.js?v={VER}"></script>\n<script src="js/deckpage.js?v={VER}"></script>\n'
    elif fname == 'deck.html':
        extra_scripts = f'<script src="js/decks.js?v={VER}"></script>\n<script src="js/deckview.js?v={VER}"></script>\n'
    elif fname == 'contador.html':
        extra_scripts = f'<script src="js/contador.js?v={VER}"></script>\n'
    full_title = title if 'Joano TCG' in title else f'{title} · Joano TCG'
    title_html = html.escape(full_title)
    title_attr = html.escape(full_title, quote=True)
    desc_attr = html.escape(desc, quote=True)
    canon = BASE if fname == 'index.html' else BASE + fname
    is_noindex = fname in NOINDEX_PAGES
    robots = 'noindex, follow' if is_noindex else 'index, follow, max-image-preview:large'
    social = ''
    if not is_noindex:
        social = f'''<link rel="canonical" href="{canon}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Joano TCG">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="{title_attr}">
<meta property="og:description" content="{desc_attr}">
<meta property="og:url" content="{canon}">
<meta property="og:image" content="{BASE}assets/og-joano.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{title_attr}">
<meta name="twitter:description" content="{desc_attr}">
<meta name="twitter:image" content="{BASE}assets/og-joano.jpg">
'''
    jsonld_html = ''.join(f'<script type="application/ld+json">{json.dumps(item, ensure_ascii=False)}</script>\n' for item in (jsonld or []))
    return f'''<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title_html}</title>
<meta name="description" content="{desc_attr}">
<meta name="robots" content="{robots}">
{social}<link rel="icon" href="assets/favicon-32.png" sizes="32x32">
<link rel="apple-touch-icon" href="assets/favicon-180.png">
<meta name="theme-color" content="#0b0b12">
{extra_head}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
{unpkg_preconnect}<link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Barlow+Condensed:wght@400;500;600;700&family=Lora:ital,wght@0,400;1,400&display=swap" onload="this.onload=null;this.rel='stylesheet'">
<noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Barlow+Condensed:wght@400;500;600;700&family=Lora:ital,wght@0,400;1,400&display=swap"></noscript>
<link rel="stylesheet" href="css/style.css?v={VER}">
{importmap_html}{jsonld_html}</head>
<body data-page="{fname[:-5]}">
<div class="bg-art" aria-hidden="true"></div>
<a class="skip" href="#main">Pular para o conteúdo</a>
<header class="site-header">
  <a class="brand" href="index.html" aria-label="Joano TCG — início">
    <img src="assets/logo-joano.png" alt="Joano — Estampas Ilustradas" width="802" height="294">
  </a>
  <nav aria-label="Principal"><ul id="menu" class="menu">{nav}</ul></nav>
  <div class="hdr-tools">
    <a class="tool" id="tool-conta" href="conta.html" aria-label="Minha conta"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg><span class="t-label">Entrar</span></a>
    <a class="tool" href="carrinho.html" aria-label="Meu pedido"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7h14l-1.2 12H6.2z"/><path d="M9 7a3 3 0 016 0"/></svg><b class="cart-count" hidden>0</b></a>
  </div>
  <button class="menu-btn" aria-expanded="false" aria-controls="menu" aria-label="Abrir menu"><i></i><i></i><i></i></button>
</header>
<main id="main">
{body}
</main>
<nav class="tabbar" aria-label="Navegação rápida">
  <a href="index.html" data-p="index"><i>⌂</i><span>Início</span></a>
  <a href="loja.html" data-p="loja"><i>🛍</i><span>Loja</span></a>
  <a href="contador.html" class="tab-dice" data-p="contador" aria-label="Contador de pontos e dado"><b><svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><defs><linearGradient id="dg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#dfe3ee"/></linearGradient></defs><rect x="4" y="4" width="24" height="24" rx="6" fill="url(#dg)"/><circle cx="11" cy="11" r="2.4" fill="#c4323d"/><circle cx="21" cy="11" r="2.4" fill="#c4323d"/><circle cx="16" cy="16" r="2.4" fill="#c4323d"/><circle cx="11" cy="21" r="2.4" fill="#c4323d"/><circle cx="21" cy="21" r="2.4" fill="#c4323d"/></svg></b></a>
  <a href="decks.html" data-p="decks deck"><i>♞</i><span>Decks</span></a>
  <button type="button" id="tab-more" aria-expanded="false" aria-controls="more-sheet"><i>⋯</i><span>Mais</span></button>
</nav>
<div class="more-sheet" id="more-sheet" hidden>
  <div class="more-bg" data-close></div>
  <div class="more-panel" role="dialog" aria-label="Mais opções">
    <i class="more-grip"></i>
    <a href="expansao.html">Expansões</a><a href="como-jogar.html">Como jogar</a><a href="contador.html">Contador de pontos</a><a href="onde-jogar.html">Onde jogar</a><a href="representante.html">Revenda na sua loja</a><a class="more-play" href="{PLAY_URL}" target="_blank" rel="noopener">{PLAY_INNER}</a><a href="sobre.html">Sobre o Joano TCG</a><a href="conta.html">Minha conta</a><a href="carrinho.html">Meu pedido</a>
  </div>
</div>
<footer class="site-footer">
  <div class="foot-grid">
    <div>
      <a class="brand" href="index.html"><img src="assets/logo-joano.png" alt="Joano — Estampas Ilustradas" width="802" height="294"></a>
      <p class="serif">Um card game de duelos, valores e atributos.</p>
    </div>
    <ul>
      {foot_nav}
    </ul>
    <p class="fine">Personagens e artes © Joano / Edme Neto.<br>Siga no Instagram: <a href="https://www.instagram.com/joanotcg/" target="_blank" rel="noopener">@joanotcg</a><br><a href="sobre.html">Sobre o Joano TCG</a> · <a href="privacidade.html">Privacidade</a> · <a href="termos.html">Termos</a></p>
  </div>
</footer>
<div class="modal" id="modal" hidden role="dialog" aria-modal="true" aria-label="Detalhes da carta">
  <div class="modal-box"><button class="modal-x" aria-label="Fechar">×</button><div id="modal-body"></div></div>
</div>
<script src="js/config.js?v={VER}"></script>
<script src="js/products.js?v={VER}"></script>
<script src="js/cards.js?v={VER}"></script>
<script src="js/main.js?v={VER}"></script>
{extra_scripts}{dice_script}{cards_script}{frete_script}<script src="js/shop.js?v={VER}"></script>
{conta_script}</body>
</html>'''


def sec_head(title, tag=None, center=False):
    t = f'<p class="tagline">{tag}</p>' if tag else ''
    return f'<div class="sec-head{" center" if center else ""}"><h2>{title}</h2>{t}</div>'


def card_alt(a):
    c = by[a]
    nome = (c.get('nome') or '').strip()
    tipo = (c.get('tipo') or '').strip()
    raca = (c.get('raca') or '').strip()
    cat = (c.get('categoria') or '').strip()
    if raca:
        kind = ' '.join(x for x in (tipo, raca) if x)
    elif cat:
        kind = cat
    else:
        kind = tipo
    alt = f'Carta {nome}'
    if kind:
        alt += f' — {kind}'
    alt += ', Joano TCG'
    ver = (c.get('versao') or '').strip()
    if ver:
        alt += f' ({ver})'
    return alt

def card_btn(a, label=None):
    c = by[a]
    alt = html.escape(card_alt(a), quote=True)
    return (f'<a class="card-thumb" href="{CARD_URL[a]}" data-card="{a}" aria-label="Ver detalhes: {html.escape(c["nome"], quote=True)}">'
            f'{card_picture(a, alt, lazy=True)}'
            f'</a>')


# ------------------------------------------------------------- HOME
steps = [('1', 'Rolagem de dados', 'Role 1d6. O resultado define o atributo que decide o duelo da rodada.'),
         ('2', 'Compra de cartas', 'Sete cartas no primeiro turno; depois, uma por turno — a não ser que um efeito diga o contrário.'),
         ('3', 'Armas e efeitos', 'Cada jogador pode revelar uma carta de arma ou efeito por turno. Elas ficam ativas pelo número de turnos impresso.'),
         ('4', 'Escolha do guerreiro', 'Escolha um guerreiro da mão e coloque-o virado para baixo no campo.'),
         ('5', 'Duelo', 'Revele ao mesmo tempo, aplique os modificadores e compare o atributo sorteado. O maior vence.')]
steps_html = ''.join(f'''<article class="turn-card reveal"><div class="turn-num"><b>{n}</b><span>PASSO</span></div>
<h3>{t}</h3><div class="label-bar">{t}</div><p>{d}</p></article>''' for n, t, d in steps)

steps2 = [('1', 'Rolagem de dados', 'Role 1d6: o resultado define o atributo do duelo.'),
          ('2', 'Compra de cartas', '7 cartas no primeiro turno, depois 1 por turno.'),
          ('3', 'Armas e efeitos', 'Revele uma arma ou efeito por turno.'),
          ('4', 'Escolha do guerreiro', 'Coloque um guerreiro virado para baixo.'),
          ('5', 'Duelo', 'Revele junto, aplique os modificadores e compare o atributo: o maior vence.')]
steps_html2 = ''.join(f'<li class="ht-step s{n}"><span class="ht-n">{n}</span><div><h3>{t}</h3><p>{d}</p></div></li>' for n, t, d in steps2)

dice = [('1', 'FOR', 'Força'), ('2', 'AGI', 'Agilidade'), ('3', 'INT', 'Inteligência'),
        ('4', 'RES', 'Resistência'), ('5', 'CAR', 'Carisma'), ('6', 'ALM', 'Alma')]
PIPS = {1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9]}
d6_faces = ''.join(f'<div class="f f{n}">' + ''.join(f'<i style="grid-area:{(k-1)//3+1}/{(k-1)%3+1}"></i>' for k in PIPS[n]) + '</div>' for n in range(1, 7))
def _mini(n): return '<span class="pips">' + ''.join(f'<i style="grid-area:{(k-1)//3+1}/{(k-1)%3+1}"></i>' for k in PIPS[int(n)]) + '</span>'
dice_html = ''.join(f'<li data-n="{n}"><span class="die"><span class="num">{n}</span>{_mini(n)}</span><b>{s}</b><em>{l}</em></li>' for n, s, l in dice)

feat = [('Fácil de aprender', 'Cinco passos por turno e regras que cabem em um vídeo de três minutos.'),
        ('Duelos rápidos', 'Partida rápida com deck de 20 cartas.'),
        ('Guerreiros e armas', 'Humanos, Étheris, Animais e Corpo-Vazios, com classes e habilidades próprias.'),
        ('Colecionável', 'Cartas comuns, raras, full art, pixel art e promocionais de lojas parceiras.'),
        ('Valor e risco', 'Quem vence leva pontos iguais ao valor do guerreiro derrotado — mas o vencedor também sai do campo.'),
        ('Universo literário', 'As cartas nasceram junto da literatura de Joano. Acompanhe também nos livros.')]
feat_html = ''.join(f'<li class="feat reveal"><h3>{t}</h3><p>{d}</p></li>' for t, d in feat)

news = [('Dez 2026', 'Joano Especial de Natal', 'A expansão atual chega com sete cartas especiais, de Aprendiz a Floristas.', 'expansao.html', 'Ver as cartas de Natal →'),
        ('2026', 'Joano Party e boosters', 'Booster Padrão, Super Pack, Pack Box e o jogo Joano Party já estão na loja.', 'loja.html', 'Ir para a loja →'),
        ('2026', 'Cartas promocionais', 'Versões exclusivas para eventos de lojas parceiras, como Hey! Hero Geek Store, Supra Cards e Hit Legends.', 'loja.html', 'Ver cartas promocionais →'),
        ('2026', 'Ver. 1.3 — O Fim da Jornada', 'A versão mais recente do catálogo traz Athos, Aramis, Porthos, Cerco dos Safados e mais.', 'expansao.html#anteriores', 'Ver a versão 1.3 →')]
news_html = ''.join(f'<a class="news reveal" href="{h}"><time>{d}</time><h3>{t}</h3><p>{p}</p><span>{lbl}</span></a>' for d, t, p, h, lbl in news)

natal_strip = ''.join(f'<li>{card_btn(a)}<span>{html.escape(by[a]["nome"])}</span></li>' for a in NATAL)


art_items = [('viola', 'viola-v2', 'Viola', 'O Banjo. Alteração de status: CAR+3 / INT+2 / ALM+2 para Humanos e Étheris.'),
             ('grande-cristal', 'carta-grande-cristal-v2', 'Grande Cristal', 'Um dos fragmentos de poder que mudam o rumo do duelo.'),
             ('maldita-caixa', 'a-maldita-caixa-v2', 'A Maldita Caixa', 'Regra temporária: “Tudo é possível!” Role o dado e mude o atributo da rodada.')]
art_html = ''.join(f'<li class="art"><button class="art-btn tilt-wrap" data-card="{c}" aria-label="Ver a carta {n}"><span class="art-img"><img src="assets/arte/{a}.webp" alt="Ilustração da carta {n}" loading="lazy"></span><span class="art-cap"><b>{n}</b><i>{d}</i></span></button></li>' for a, c, n, d in art_items)

side_groups = [[0, 3, 6], [1, 4], [2, 5]]
side_html = ''
for gi, grp in enumerate(side_groups):
    sl = ''.join(f'<div class="hs-slide{" on" if i == 0 else ""}">{card_btn(NATAL[k])}</div>' for i, k in enumerate(grp))
    side_html += f'<div class="hslider side-slider" data-interval="{4200 + gi * 700}" aria-label="Cartas novas de Natal">{sl}</div>'
def ig(h): return f'<a class="ig" href="https://www.instagram.com/{h}/" target="_blank" rel="noopener">@{h}</a>'
EVENTS = [('Sáb 19/12 · 23h', '3º Corujão Geek — Edição de Natal', 'Campeonato de Joano', 'Pérola Recepções, Belém. Evento das 22h às 6h, com ingresso pela Sympla (link no perfil).', 'corujao.geek'),
          ('Seg 21/12', 'Hit Legends · Golden Shopping, loja 6', 'Desafio final de Joano', 'Formato MD3 multideck: três decks de 20 cartas. O vencedor enfrenta o atual campeão pelo título de 2026.', 'hitlegendsbelem'),
          ('Toda quarta · 19h', 'Hey! Hero Geek Store', 'Quarta é dia de Joano', 'Travessa Mauriti, 1426. Partidas e campeonatos toda semana, com calendário no perfil da loja.', 'heyheropokestore')]
POSTS = {'corujao.geek': ('corujao', 'https://www.instagram.com/p/DgYPWmusMAX/'),
         'hitlegendsbelem': ('hit', 'https://www.instagram.com/p/DggVm9yltbC/'),
         'heyheropokestore': ('hey', 'https://www.instagram.com/p/DfFDHmUIed-/')}
tn_home = ''.join(f'<li class="tn tn-home" style="--bg:url(../assets/eventos/{POSTS[h][0]}.jpg)"><div class="tn-body"><div class="label-bar">{l}</div><p class="tn-date">{d} · {t}</p><p>{i}</p><div class="tn-actions">{ig(h)}<a class="btn btn-red btn-sm" href="{POSTS[h][1]}" target="_blank" rel="noopener">Participar</a></div></div></li>' for d, l, t, i, h in EVENTS)
tn_html = ''.join(f'<li class="tn"><div class="label-bar">{l}</div><p class="tn-date">{d}</p><h3>{t}</h3><p>{i}</p>{ig(h)}</li>' for d, l, t, i, h in EVENTS)

PNAMES = {'heyheropokestore': 'Hey! Hero Geek Store', 'supracards_': 'Supra Cards', 'hitlegendsbelem': 'Hit Legends'}
promo_pills = ''.join(f'<li><a class="pp" data-store="{h}" href="https://www.instagram.com/{h}/" target="_blank" rel="noopener"><img src="assets/lojas/{h}.jpg" alt="" width="44" height="44"><span><b>{PNAMES[h]}</b><i>@{h}</i></span></a></li>' for h in PNAMES)
home = f'''
<section class="home-top" aria-label="Destaques">
  <h1 class="sr-only">Joano TCG — card game brasileiro de duelos entre guerreiros</h1>
  <div class="hslider main-slider" data-interval="6000" aria-roledescription="carrossel">
    <div class="hs-slide on">
      <img class="hs-art" src="assets/arte/grande-cristal.webp" alt="" aria-hidden="true" fetchpriority="high"><div class="hs-shade"></div>
      <div class="hs-copy">
        <p class="badge static">Expansão atual</p>
        <h2 class="hs-title">JOANO ESPECIAL<br>DE <em>NATAL</em></h2>
        <p class="serif">7 cartas novas já disponíveis</p>
        <div class="cta-row"><a class="btn btn-red" href="expansao.html">Ver as cartas</a><a class="btn btn-ghost" href="loja.html">Comprar</a></div>
      </div>
      <div class="hero-big"><img class="hb1" src="assets/cards/ryzu-e-gora.jpg" alt=""><img class="hb2" src="assets/cards/andria-e-andrey.jpg" alt=""></div>
    </div>
    <div class="hs-slide">
      <img class="hs-art" src="assets/arte/maldita-caixa.webp" alt="" aria-hidden="true" loading="lazy"><div class="hs-shade"></div>
      <div class="hs-copy">
        <p class="badge static">Loja oficial</p>
        <h2 class="hs-title">BOOSTERS E<br><em>JOANO PARTY</em></h2>
        <p class="serif">Compre direto pelo site</p>
        <div class="cta-row"><a class="btn btn-red" href="loja.html">Ir para a loja</a></div>
      </div>
      <div class="hs-prods"><img src="assets/produtos/super-pack.webp?v=2" alt="" loading="lazy"><img src="assets/produtos/joano-party.webp?v=2" alt="" loading="lazy"></div>
    </div>
    <div class="hs-slide">
      <img class="hs-art" src="assets/arte/viola.webp" alt="" aria-hidden="true" loading="lazy"><div class="hs-shade"></div>
      <div class="hs-copy">
        <p class="badge static">Comunidade</p>
        <h2 class="hs-title">JOGUE NAS<br><em>LOJAS PARCEIRAS</em></h2>
        <p class="serif">Ganhe cartas promocionais exclusivas</p>
        <div class="cta-row"><a class="btn btn-red" href="onde-jogar.html">Onde jogar</a><a class="btn btn-ghost" href="#como-jogar">Como jogar</a></div>
      </div>
      <div class="hs-prods"><img src="assets/cards/toon-ryzu-copia.jpg" alt="" loading="lazy"><img src="assets/cards/toon-joano-teste-copia.jpg" alt="" loading="lazy"></div>
    </div>
    <div class="hs-dots" role="tablist" aria-label="Escolher slide"><button role="tab" class="on" aria-label="Slide 1"></button><button role="tab" aria-label="Slide 2"></button><button role="tab" aria-label="Slide 3"></button></div>
  </div>
  {side_html}
</section>

<section class="home-start"><div class="hs-banner"><div><b>Novo por aqui?</b><span>Monte seu primeiro deck em poucos minutos</span></div><a class="btn btn-red" href="como-jogar.html#monte">Montar meu deck →</a></div></section>
<section class="section tourneys" id="campeonatos">
  <ul class="tn-grid">{tn_home}</ul>
</section>

<section id="como-jogar" class="section howto">
  <div class="ht-top">
    <div class="ht-video" id="ht-video">
      <div class="ht-ph"><b>Vídeo tutorial</b><span>Aprenda a jogar Joano em 3 minutos. Em breve aqui.</span></div>
    </div>
    <ol class="ht-steps">{steps_html2}</ol>
  </div>
  <div class="ht-dice">
    <div class="ht-dice-text"><h3>O dado decide</h3><p>Cada resultado do 1d6 corresponde a um atributo da carta.</p><p class="d6-result" id="d6-result" role="status" aria-live="polite">O resultado aparece aqui</p></div>
    <div class="d6-wrap"><button class="d6" id="d6" type="button" aria-label="Rolar o dado de 6 lados"><span class="cube">{d6_faces}</span></button><span class="d6-hint" id="d6-hint">Clique para girar o dado</span></div>
    <ul class="dice">{dice_html}</ul>
  </div>
  <div class="win-row">
    <div><b>10</b><span>pontos para vencer<br>modo simplificado · deck de 20</span></div>
    <div><b>20</b><span>pontos para vencer<br>partida longa · deck de 50</span></div>
    <div><b>0</b><span>guerreiros na mão do oponente<br>e você vence na hora</span></div>
  </div>
</section>

<section class="section promos center" id="promocionais">
  {sec_head('Cartas promocionais', 'Edições limitadas de eventos e lojas parceiras', True)}
  <ul class="promo-stores" aria-label="Lojas parceiras">{promo_pills}</ul>
  <p class="promo-hint">Passe o mouse (ou toque) numa loja para ver a carta exclusiva dela</p>
  <ul class="cards-grid promo-row">@@PROMO@@</ul>
</section>





<section class="section">
  {sec_head('Fique por dentro', 'Novidades')}
  <div class="news-grid">{news_html}</div>
</section>

<section class="section community">
  {sec_head('Faça parte', 'Comunidade', True)}
  <p class="lead center">Entre no grupo do WhatsApp de Joano, encontre outros jogadores e acompanhe lançamentos, eventos e cartas promocionais.</p>
  <div class="cta-row center">
    <a class="btn btn-red" href="https://chat.whatsapp.com/D5c8gS8AsKI7jLSc3bxyjs" target="_blank" rel="noopener">Entrar no grupo do WhatsApp</a>
    <a class="btn btn-ghost" href="onde-jogar.html">Onde jogar</a>
    <a class="btn btn-ghost" href="representante.html">Seja um representante</a>
  </div>
</section>
'''


# ------------------------------------------------------------- GALERIA
EXP_TITLES = {'Natal 2026': ('Joano Especial de Natal', 'Natal 2026'),
              'Ver. 1.0 - O Emblema Do Rei Solitário': ('Ver. 1.0 — O Emblema do Rei Solitário', 'Versão 1.0'),
              'Ver. 1.1 - O Caixa Dos Desejos Preguiçosos': ('Ver. 1.1 — O Caixa dos Desejos Preguiçosos', 'Versão 1.1'),
              'Ver. 1.2 - Exterminador De Humanos': ('Ver. 1.2 — Exterminador de Humanos', 'Versão 1.2'),
              'Ver. 1.3 - O Fim Da Jornada': ('Ver. 1.3 — O Fim da Jornada', 'Versão 1.3'),
              'Promocional': ('Cartas promocionais', 'Promocional')}
groups = []
for arq, (ver, rar) in SECTIONS.items():
    if not groups or groups[-1][0] != ver:
        groups.append((ver, []))
    groups[-1][1].append(arq)
groups = [g for g in groups if g[0] != 'Natal 2026'][::-1] if False else [g for g in groups if g[0] != 'Natal 2026']
groups.sort(key=lambda g: (g[0].startswith('Promocional'), -float((re.search(r'Ver\. (\d+\.\d+)', g[0]) or re.search(r'(0)', '0')).group(1))))

# T13: uma página própria por expansão (Natal + versões + promocionais)
EXP_SLUGS = {
    'Natal 2026': 'expansao-natal-2026.html',
    'Ver. 1.0 - O Emblema Do Rei Solitário': 'expansao-ver-1-0.html',
    'Ver. 1.1 - O Caixa Dos Desejos Preguiçosos': 'expansao-ver-1-1.html',
    'Ver. 1.2 - Exterminador De Humanos': 'expansao-ver-1-2.html',
    'Ver. 1.3 - O Fim Da Jornada': 'expansao-ver-1-3.html',
    'Promocional': 'promocionais.html',
}
natal_arqs = [a for a in need if SECTIONS.get(a, [None])[0] == 'Natal 2026']
EXP_GROUPS = [('Natal 2026', natal_arqs)] + groups
EXP_CARD_LIST = {v: list(arqs) for v, arqs in EXP_GROUPS}
EXP_CARD_GROUP = {a: v for v, arqs in EXP_GROUPS for a in arqs}

jump = ''.join(f'<a class="chip" href="#g{i}">{EXP_TITLES[v][0].split(" — ")[0]} <small>{len(c)}</small></a>' for i, (v, c) in enumerate(groups))
gsec = ''
for i, (v, arqs) in enumerate(groups):
    t, tag = EXP_TITLES[v]
    exp_url = EXP_SLUGS[v]
    lis = ''.join(f'<li class="g-card" data-tipo="{html.escape(by[a]["tipo"])}" data-q="{html.escape((by[a]["nome"] + " " + str(by[a]["categoria"] or "") + " " + str(by[a]["raca"] or "")).lower())}">{card_btn(a)}</li>' for a in arqs)
    title_link = f'<a href="{exp_url}">{t}</a>'
    gsec += f'<section class="section g-exp" id="g{i}">{sec_head(title_link, f"{tag} · {len(arqs)} cartas")}<p class="g-all"><a class="btn btn-ghost btn-sm" href="{exp_url}">Ver todas as {len(arqs)} cartas →</a></p><ul class="g-grid">{lis}</ul></section>\n'
gal_tools = f'''<section class="section g-tools" id="anteriores">
  {sec_head('Expansões anteriores', 'Todas as cartas, da mais recente para a mais antiga')}
  <div class="g-bar">
    <input id="g-search" type="search" placeholder="Buscar carta, raça ou categoria…" aria-label="Buscar carta">
    <div class="filters" role="group" aria-label="Filtrar por tipo"><button class="chip on" data-t="all">Todas</button><button class="chip" data-t="Personagem">Guerreiros</button><button class="chip" data-t="Efeito">Armas e efeitos</button></div>
  </div>
  <nav class="g-jump" aria-label="Ir para expansão">{jump}</nav>
  <p class="meta" id="g-count"></p>
</section>
{gsec}'''
galeria = '<section class="section"><p class="lead center">Esta página mudou: as cartas agora ficam em <a href="expansao.html">Expansões</a>.</p></section><script>location.replace("expansao.html#anteriores")</script>'



# ------------------------------------------------------------- DECKS DA COMUNIDADE
# Estrutura de cadastro (futuro: envio pela comunidade, upload de foto, aprovacao antes de publicar):
# id, nome, capa (arquivo da carta), criador{nome,foto}, resumo, descricao, cartas[{arquivo,qtd}],
# categoria, estrategia, formato, publicado, atualizado, status (publicado | rascunho | demonstracao)
def _pick(tipo, n):
    seen, out = set(), []
    for c in cards:
        if c['tipo'] == tipo and c['versao'].startswith('Ver. 1.0') and (c['categoria'] or '-') not in seen:
            seen.add(c['categoria'] or '-'); out.append(c['arquivo'])
        if len(out) == n: break
    for c in cards:
        if len(out) == n: break
        if c['tipo'] == tipo and c['versao'].startswith('Ver. 1.0') and c['arquivo'] not in out: out.append(c['arquivo'])
    return out
_pers, _efe = _pick('Personagem', 10), _pick('Efeito', 10)
DECKS = [{
    'id': 'deck-experimental', 'nome': 'Deck Experimental', 'capa': _pers[0],
    'criador': {'nome': 'Treinador da Comunidade', 'foto': 'assets/avatar-demo.svg'},
    'resumo': 'Deck de exemplo para mostrar como as cartas são organizadas e apresentadas na plataforma.',
    'descricao': 'Este é um deck experimental criado para demonstrar como as cartas podem ser organizadas e apresentadas na plataforma. A ideia é construir uma estratégia equilibrada, com personagens principais, cartas de apoio e recursos para manter o ritmo da partida.',
    'cartas': [{'arquivo': a, 'qtd': 1} for a in _pers + _efe],
    'categoria': 'Demonstração', 'estrategia': 'Equilibrado', 'formato': 'Partida rápida (20 cartas)',
    'publicado': '2026-12-16', 'atualizado': '2026-12-16', 'status': 'demonstracao'}]
open(S + '/js/decks.js', 'w').write('window.DECKS = ' + json.dumps(DECKS, ensure_ascii=False) + ';\n')
decks = f'''
<section class="page-hero compact">
  <div class="ink ink-a"></div>
  <h1>DECKS DA COMUNIDADE</h1>
  <p class="tagline big">Descubra estratégias, conheça os decks que estão em destaque e compartilhe suas combinações com a comunidade.</p>
</section>
<section class="section dk-start">
  <div class="dk-banner"><div><b>Novo por aqui? Monte seu primeiro deck passo a passo</b><span>Só cartas simples. Leva poucos minutos.</span></div><a class="btn btn-red" href="como-jogar.html#monte">Montar meu deck →</a></div>
  <div class="dk-tabs" id="dk-tabs" role="group" aria-label="Estratégia"></div>
</section>
<section class="section g-tools">
  <div class="g-bar dk-bar">
    <input id="dk-q" type="search" placeholder="Buscar deck ou criador…" aria-label="Buscar deck">
    <select id="dk-sort" aria-label="Ordenar"><option value="recentes">Mais recentes</option><option disabled>Mais populares (em breve, com dados reais)</option><option disabled>Mais utilizados (em breve, com dados reais)</option></select>
    <select id="dk-f-cat" aria-label="Categoria"><option value="">Categoria: todas</option></select>
    <select id="dk-f-est" aria-label="Estratégia"><option value="">Estratégia: todas</option></select>
    <select id="dk-f-fmt" aria-label="Formato de jogo"><option value="">Formato: todos</option></select>
  </div>
  <p class="meta" id="dk-count"></p>
  <p class="meta">Quer ver o seu deck aqui? Em breve a comunidade poderá enviar listas, com foto de perfil e explicação da estratégia, para aprovação antes de publicar.</p>
</section>
<section class="section"><ul class="dk-grid" id="dk-grid"></ul></section>
<section class="section dk-rules">
  <details class="rules">
    <summary>Como montar um deck de 20 cartas <small>regras oficiais</small></summary>
    <ul class="rules-grid">
      <li><b>20</b><span>cartas no deck</span></li>
      <li><b>até 3</b><span>cópias de cada carta</span></li>
      <li><b>∞</b><span>cartas de valor 1<br>sem limite</span></li>
      <li><b>10</b><span>cartas de valor 2<br>no máximo</span></li>
      <li><b>2</b><span>cartas de valor 3<br>no máximo</span></li>
      <li><b>1</b><span>carta de valor 4 ou 5<br>no máximo</span></li>
    </ul>
    <p class="rules-note">Efeitos e itens não têm limite de quantidade, a menos que a carta diga o contrário (por exemplo, “Somente uma cópia por deck”).</p>
  </details>
</section>


'''

deck_page = f'''<div id="dv"><div class="dv-wrap"><p class="lead">Carregando deck…</p></div></div>
'''

# ------------------------------------------------------------- EXPANSÃO
nat_html = ''.join(f'<li class="reveal">{card_btn(a)}<h3>{html.escape(by[a]["nome"])}</h3>'
                   f'<p class="meta">{html.escape(str(by[a]["categoria"] or by[a]["raca"] or ""))}'
                   f'{" · valor " + str(by[a]["valor"]) if by[a]["tipo"] == "Personagem" and by[a]["valor"] is not None else ""}</p></li>'
                   for a in NATAL)
expansao = f'''
<section class="exp-cover">
  <img class="exp-art" src="assets/arte/grande-cristal.webp" alt="" aria-hidden="true"><div class="exp-shade"></div>
  <div class="exp-copy">
    <p class="badge static">Expansão atual · Natal 2026</p>
    <h1>JOANO ESPECIAL DE NATAL</h1>
    <p class="serif">7 cartas novas · disponível agora</p>
    <div class="cta-row"><a class="btn btn-red" href="loja.html">Ver na loja</a><a class="btn btn-ghost" href="#cartas-exp">Ver as cartas</a></div>
  </div>
</section>
<section class="section" id="cartas-exp">
  {sec_head('As cartas da expansão', 'Clique para ver atributos, habilidade e requisitos')}
  <ul class="cards-grid exp-strip">{nat_html}</ul>
  <p class="g-all"><a class="btn btn-ghost btn-sm" href="expansao-natal-2026.html">Ver todas as {len(natal_arqs)} cartas →</a></p>
</section>
{gal_tools}
<section class="section exp-prev">
  <div class="exp-prev-row"><div class="exp-prev-card soon"><div><b>Próxima expansão</b><span>Em breve</span></div></div></div>
</section>
'''

# ------------------------------------------------------------- LOJA
def promo_note(a):
    n = {'toon-ryzu-copia': 'Exclusiva para eventos da Hey! Hero Geek Store',
         'toon-cao-bola-teste': 'Exclusiva para eventos da Supra Cards',
         'toon-joano-teste-copia': 'Exclusiva para eventos da Hit Legends',
         'joano-promo': 'Esgotada · set/out 2026',
         'fuga-promo': 'Set 2026',
         'carta-esquilograma-da-copa-v2': 'Esgotada · jun 2026',
         'fofura-extrema-v2': 'Esgotada · fev/out 2026'}
    return n[a]


PSTORE = {'toon-ryzu-copia': 'heyheropokestore', 'toon-cao-bola-teste': 'supracards_', 'toon-joano-teste-copia': 'hitlegendsbelem'}
PNAMES = {'heyheropokestore': 'Hey! Hero Geek Store', 'supracards_': 'Supra Cards', 'hitlegendsbelem': 'Hit Legends'}
promo_html = ''.join(f'<li class="reveal" data-store="{PSTORE.get(a, "")}">{card_btn(a)}<h3>{html.escape(by[a]["nome"])}</h3><p class="meta">{promo_note(a)}</p></li>'
                     for a in PROMO)
def brl_pt(v):
    return ('R$ %.2f' % v).replace('.', ',')

# T8: FAQs (mesma lista Python alimenta o HTML visível e o JSON-LD FAQPage)
FAQ_COMOJOGAR = [
    ('Quantas cartas tem um deck de Joano TCG?', 'No modo simplificado, o deck tem 20 cartas, com até 3 cópias de cada carta. Cartas de valor 1 não têm limite, e há limites para valores 2, 3, 4 e 5.'),
    ('Como se vence uma partida de Joano TCG?', 'Vence quem chegar primeiro a 10 pontos no modo simplificado (deck de 20 cartas), ou quem deixar o oponente sem guerreiros na mão.'),
    ('Como funciona o dado no Joano TCG?', 'No início da rodada, role 1d6. O número define o atributo que decide o duelo: 1 Força, 2 Agilidade, 3 Inteligência, 4 Resistência, 5 Carisma e 6 Alma.'),
    ('Quantas cartas eu compro no começo?', 'Sete cartas no primeiro turno e uma por turno depois, a menos que um efeito diga o contrário.'),
]
FAQ_LOJA = [
    ('Como pago meu pedido?', 'O pagamento é combinado pelo WhatsApp depois de finalizar; o pedido fica reservado por 24 horas.'),
    ('Como é calculado o frete?', 'Estimativa por CEP e peso, valores de PAC e SEDEX; o valor final pode variar.'),
    ('Posso trocar um produto?', 'Em caso de defeito de fabricação ou item diferente do pedido, fale com a loja em até 7 dias após o recebimento, com fotos'),
    ('Vocês enviam para todo o Brasil?', 'O site calcula o frete por CEP; confirme a entrega no WhatsApp.'),
    ('Onde comprar pessoalmente?', 'Além da loja online, o Joano TCG é vendido e jogado em lojas físicas parceiras em Belém (PA): Hey! Hero Geek Store, Hit Legends TCG, Ver-O-Brick, Supra Cards e Imperium Card Games. Endereços e links estão na seção “Lojas parceiras” desta página.'),
]

def faq_html(items):
    return ''.join(f'<details><summary>{html.escape(q)}</summary><p>{html.escape(a)}</p></details>' for q, a in items)

def faq_jsonld(items):
    return {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        'mainEntity': [
            {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}}
            for q, a in items
        ],
    }

PRODUCTS = [
    dict(id='booster-padrao', nome='Booster Padrão', cat='Booster', desc='Pacote com 5 cards sortidos.', preco=5.90, peso=40, img='assets/produtos/booster-padrao.webp?v=2'),
    dict(id='super-pack', nome='Super Pack', cat='Booster', desc='Pacote com 10 cards sortidos.', preco=11.90, peso=75, img='assets/produtos/super-pack.webp?v=2'),
    dict(id='pack-box', nome='Pack Box', cat='Caixa', desc='A caixa completa de Joano TCG para quem quer colecionar e jogar.', preco=199.90, peso=900, img='assets/produtos/pack-box.webp?v=2'),
    dict(id='joano-party', nome='Joano Party by Edme Neto', cat='Jogo', desc='Jogo completo e bem caótico para 2 a 8 jogadores. Jogue com amigos e família.', preco=84.90, peso=450, img='assets/produtos/joano-party.webp?v=2'),
]
open(S + '/js/products.js', 'w').write('window.PRODUCTS = ' + json.dumps(PRODUCTS, ensure_ascii=False) + ';\n')

# T7: cards dos produtos renderizados já no HTML (mesmo markup de shop.js)
product_cards_html = ''.join(
    f'<li class="product tx" id="{p["id"]}"><a class="p-img" href="#"><img src="{p["img"]}" alt="{html.escape(p["nome"], quote=True)}" loading="lazy" width="1000" height="1000"></a>'
    f'<div class="tx-body"><span class="badge static tx-cat">{html.escape(p["cat"])}</span><h3>{html.escape(p["nome"])}</h3><p>{html.escape(p["desc"])}</p>'
    f'<div class="tx-foot"><b>{brl_pt(p["preco"])}</b><button class="btn btn-red tx-add" data-add="{p["id"]}" aria-label="Adicionar {html.escape(p["nome"], quote=True)} ao pedido">Adicionar</button></div></div></li>'
    for p in PRODUCTS
)

# ---------- páginas da loja
def ecom_hero(t, tag=None):
    tg = f'<p class="tagline big">{tag}</p>' if tag else ''
    return f'<section class="page-hero compact"><div class="ink ink-b"></div><h1>{t}</h1>{tg}</section>'

loja = ecom_hero('LOJA JOANO TCG', 'Boosters, Pack Box e Joano Party. Pedido confirmado pelo WhatsApp.') + f'''
<nav class="loja-tabs" aria-label="Seções da loja"><a href="#loja-start" class="on">Comprar online</a><a href="#lojas-parceiras">Lojas parceiras</a></nav>
<section class="section loja-start" id="loja-start">
  <div class="ls-box" id="mais-vendido">
    <div class="ls-copy"><p class="badge static">Mais vendido</p><h3>{PRODUCTS[2]['nome']}</h3><p>{PRODUCTS[2]['desc']}</p><b class="ls-price">R$ {PRODUCTS[2]['preco']:.2f}</b>
      <div class="cta-row"><button class="btn btn-red" type="button" data-add="{PRODUCTS[2]['id']}">Adicionar ao pedido</button><a class="btn btn-ghost" href="#produtos">Ver detalhes</a></div></div>
    <img class="ls-img" src="{PRODUCTS[2]['img']}" alt="{PRODUCTS[2]['nome']}" width="1000" height="1000">
  </div>
</section>
<section class="section shop-sec" id="produtos">
  <div class="shop-chips" id="shop-chips" role="tablist" aria-label="Categorias"></div>
  <ul class="product-grid" id="shop-grid">{product_cards_html}</ul>
  <p class="fine note">Valores sujeitos a alteração; o pedido é confirmado pelo WhatsApp, onde combinamos o pagamento.</p>
  <div class="cta-row"><a class="btn btn-red" href="carrinho.html">Ver meu pedido</a></div>
</section>
@@LOJAS_PARCEIRAS@@
<section class="section faq" id="faq-loja">
  {sec_head('Perguntas frequentes', 'Pedidos, frete e trocas')}
  {faq_html(FAQ_LOJA)}
</section>
<section class="section dark">
  {sec_head('Cartas promocionais', 'Edições limitadas · arraste para o lado')}
  <ul class="cards-grid promo-scroll">{promo_html}</ul>
</section>
<div class="order-bar" id="order-bar" hidden><div><b data-n>0 itens</b><span data-total>R$ 0,00</span></div><a class="btn btn-red" href="carrinho.html">Finalizar pedido →</a></div>
'''

carrinho = ecom_hero('SEU PEDIDO') + '''
<section class="section cart">
  <p class="meta" id="cart-sub"></p>
  <button class="coupon-bar" id="coupon-toggle" aria-expanded="false" aria-controls="coupon-box"><span>🏷 CUPOM E CRÉDITO DA CONTA</span><i>›</i></button>
  <div id="coupon-box" hidden><form id="coupon-form" class="inline-form"><input name="cupom" placeholder="Código do cupom" aria-label="Código do cupom"><button class="btn btn-ghost" type="submit">Aplicar</button></form><p class="meta" id="coupon-msg" role="status"></p></div>
  <ul class="cart-list" id="cart-items"></ul>
  <div class="ec-frete" id="ec-frete">
    <h2 class="sub">Calcular frete</h2>
    <form id="frete-form" class="ec-frete-form" novalidate>
      <label>CEP de destino<input name="cep" id="frete-cep" data-mask="cep" inputmode="numeric" placeholder="00000-000" autocomplete="postal-code"></label>
      <button class="btn btn-ghost" id="frete-btn" type="submit">Calcular frete</button>
    </form>
    <p class="meta" id="frete-msg" role="status"></p>
    <ul class="ec-frete-opcoes" id="frete-opcoes" aria-label="Opções de frete"></ul>
    <p class="fine">Valores estimados de PAC e SEDEX conforme o CEP e o peso do pedido.</p>
  </div>
  <h2 class="sub">Quer adicionar mais alguma coisa?</h2>
  <ul class="strip" id="upsell"></ul>
  <p class="fine">Valores sujeitos a alteração; confirme a disponibilidade pelo WhatsApp.</p>
</section>
<div class="cart-bar">
  <div class="cb-in">
    <div class="co-sum" id="cart-lines"></div>
    <div class="cb-total"><span>Total</span><b id="cart-total">R$ 0,00</b></div>
    <div class="cb-btns"><a class="btn btn-ghost" href="loja.html">Adicionar mais itens</a><a class="btn btn-red" id="cart-next" href="checkout.html">Próximo</a></div>
  </div>
</div>
'''

checkout = ecom_hero('FINALIZAR PEDIDO') + '''
<section class="section checkout">
  <div class="co-grid">
    <div>
      <h2 class="sub">Endereço de entrega</h2>
      <ul class="addr-pick" id="co-addr"></ul>
      <button class="btn btn-ghost" id="co-new" type="button">+ Novo endereço</button>
      <h2 class="sub">Frete</h2>
      <div class="ec-frete" id="co-frete">
        <p class="meta" id="co-frete-msg" role="status">Escolha o endereço de entrega para calcular o frete.</p>
        <ul class="ec-frete-opcoes" id="co-frete-opcoes" aria-label="Opções de frete"></ul>
      </div>
      <h2 class="sub">Pagamento</h2>
      <p class="lead small">O pagamento é combinado pelo WhatsApp depois de finalizar. Seu pedido fica reservado por 24 horas.</p>
    </div>
    <aside class="ped-side">
      <h3>Resumo</h3>
      <ul class="ped-items" id="co-items"></ul>
      <div class="co-sum" id="co-sum"></div>
      <button class="btn btn-red wide" id="co-go" type="button">Finalizar pedido</button>
      <a class="fine" href="carrinho.html">← Voltar ao pedido</a>
    </aside>
  </div>
</section>
'''

entrar = '''
<section class="section auth">
  <div class="auth-box">
    <div class="auth-side">
      <h1>ENTRE.<br><em>SUA COLEÇÃO<br>ESPERA.</em></h1>
      <ul class="benefits">
        <li><i>▦</i><div><b>Pedidos num lugar só</b><span>Acompanhe cada compra, do pedido ao rastreio.</span></div></li>
        <li><i>➤</i><div><b>Endereços salvos</b><span>Compre de novo em dois cliques.</span></div></li>
        <li><i>✉</i><div><b>Reserva de 24 horas</b><span>A compra fica reservada enquanto se fecha no WhatsApp.</span></div></li>
        <li><i>❄</i><div><b>Novas coleções</b><span>Veja primeiro o que chega, como o Joano Especial de Natal.</span></div></li>
      </ul>
    </div>
    <div class="auth-main">
      <div id="panel-login">
        <h2>ACESSAR MINHA CONTA</h2>
        <form class="form" id="form-login" novalidate>
          <label>E-mail<input name="email" type="email" required autocomplete="email"></label>
          <label>Senha<input name="senha" type="password" required autocomplete="current-password"></label>
          <p class="err" id="login-msg" role="alert"></p>
          <button class="btn btn-red wide" type="submit">Entrar</button>
        </form>
        <p class="or"><span>ou</span></p>
        <button class="btn btn-ghost wide" data-show="criar" type="button">Criar uma conta</button>
      </div>
      <div id="panel-criar" hidden>
        <h2>CRIAR MINHA CONTA</h2>
        <form class="form" id="form-criar" novalidate>
          <label>E-mail<input name="email" type="email" required autocomplete="email"></label>
          <label>Senha<input name="senha" type="password" required autocomplete="new-password"><small>Ao menos 8 caracteres.</small></label>
          <label>Repita a senha<input name="senha2" type="password" required autocomplete="new-password"></label>
          <label>Nome e sobrenome<input name="nome" placeholder="Ana Lima" required autocomplete="name"></label>
          <label>Telefone com DDD<input name="tel" data-mask="tel" inputmode="tel" placeholder="(11) 91234-5678" required autocomplete="tel"><small>É por ele que a loja confirma os seus pedidos.</small></label>
          <label>CPF<input name="cpf" data-mask="cpf" inputmode="numeric" placeholder="000.000.000-00" required><small>Vai na etiqueta de envio e no pagamento. É pedido uma vez só.</small></label>
          <button class="btn btn-red wide" type="submit">Criar conta</button>
        </form>
        <p class="or"><span>ou</span></p>
        <button class="btn btn-ghost wide" data-show="login" type="button">Já tenho conta</button>
      </div>
      <p class="fine center-t">Seus dados ficam salvos apenas neste navegador e não são compartilhados.</p>
    </div>
  </div>
</section>
'''

conta = ecom_hero('MINHA CONTA') + '''
<section class="section account ec-conta ca-conta" id="conta-root">
  <p class="ca-loading" id="conta-loading">Carregando sua conta…</p>

  <div class="ca-guest" id="conta-guest" hidden>
    <div class="ca-guest-box">
      <p class="ca-eyebrow">Minha conta</p>
      <h2 class="ca-guest-title">Entre para acompanhar seus pedidos</h2>
      <p class="ca-guest-sub">Entre com o Google para preencher foto, nome e e-mail automaticamente, ou continue como visitante e cadastre seus dados manualmente.</p>
      <div class="ca-google-area">
        <div id="google-btn" class="ca-google-btn" hidden></div>
        <button class="btn btn-google ca-google-disabled" id="google-disabled" type="button" disabled><span class="ca-gmark" aria-hidden="true">G</span> Entrar com Google</button>
        <p class="ca-google-note" id="google-note" role="status" hidden>login Google ainda não configurado</p>
      </div>
      <div class="ca-or"><span>ou</span></div>
      <div class="ca-guest-actions">
        <button class="btn btn-red wide" id="conta-visitante" type="button" aria-expanded="false" aria-controls="conta-visitante-form">Continuar como visitante</button>
        <p class="fine">Cadastro manual com nome, e-mail, telefone e CPF opcional. Seus dados ficam salvos apenas neste navegador e não são compartilhados.</p>
      </div>
      <form class="form ca-guest-form" id="conta-visitante-form" novalidate hidden>
        <h3 class="sub">Cadastro manual</h3>
        <label>Nome e sobrenome<input name="nome" required autocomplete="name" placeholder="Ana Lima"></label>
        <label>E-mail<input name="email" type="email" required autocomplete="email" placeholder="ana@email.com"></label>
        <label>Telefone com DDD<input name="tel" data-mask="tel" inputmode="tel" required autocomplete="tel" placeholder="(11) 91234-5678"></label>
        <label>CPF (opcional)<input name="cpf" data-mask="cpf" inputmode="numeric" placeholder="000.000.000-00" autocomplete="off"></label>
        <p class="err" id="conta-visitante-msg" role="alert"></p>
        <div class="ca-form-actions">
          <button class="btn btn-red" type="submit">Criar cadastro e continuar</button>
          <button class="btn btn-ghost" type="button" id="conta-visitante-cancelar">Cancelar</button>
        </div>
        <p class="fine">Sem senha: o acesso fica salvo neste navegador. Se quiser, entre depois com o Google usando o mesmo e-mail.</p>
      </form>
    </div>
  </div>

  <div class="ca-app" id="conta-app" hidden>
    <div class="ca-top">
      <div class="ca-top-title"><p class="ca-eyebrow">Minha conta</p><h2 class="ca-greeting">Olá, <span id="ca-first-name">…</span></h2></div>
      <button class="btn btn-ghost ca-sair-top" type="button" data-conta="logout">Sair da conta</button>
    </div>

    <div class="ca-summary" aria-label="Resumo da conta">
      <section class="ca-sum-card ca-sum-profile" aria-labelledby="ca-sum-profile-t">
        <div class="ca-sum-label" id="ca-sum-profile-t">Conta</div>
        <div class="ca-sum-profile-row">
          <div class="ca-avatar ca-avatar-lg" id="ca-avatar" aria-hidden="true"></div>
          <div class="ca-ident">
            <div class="ca-ident-name" id="ca-sum-name"></div>
            <div class="ca-ident-mail" id="ca-sum-email"></div>
            <div class="ca-ident-origin" id="ca-sum-origin"></div>
          </div>
        </div>
      </section>
      <section class="ca-sum-card" aria-labelledby="ca-sum-order-t">
        <div class="ca-sum-label" id="ca-sum-order-t">Último pedido</div>
        <div id="ca-sum-order"></div>
      </section>
      <section class="ca-sum-card" aria-labelledby="ca-sum-addr-t">
        <div class="ca-sum-label" id="ca-sum-addr-t">Endereço principal</div>
        <div id="ca-sum-addr"></div>
      </section>
    </div>

    <div class="ca-layout">
      <aside class="ca-side" aria-label="Seções da conta">
        <div class="ca-side-user" id="ca-side-user"></div>
        <div class="ca-tabs" role="tablist" aria-label="Seções da minha conta" aria-orientation="vertical">
          <button type="button" role="tab" id="ca-tab-perfil" data-ca-tab="perfil" aria-controls="ca-panel-perfil" aria-selected="true" class="ca-tab on" tabindex="0"><span class="ca-tab-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg></span>Perfil</button>
          <button type="button" role="tab" id="ca-tab-enderecos" data-ca-tab="enderecos" aria-controls="ca-panel-enderecos" aria-selected="false" class="ca-tab" tabindex="-1"><span class="ca-tab-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-5.3 7-11a7 7 0 10-14 0c0 5.7 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg></span>Endereços</button>
          <button type="button" role="tab" id="ca-tab-pedidos" data-ca-tab="pedidos" aria-controls="ca-panel-pedidos" aria-selected="false" class="ca-tab" tabindex="-1"><span class="ca-tab-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 9h6M9 13h6M9 17h4"/></svg></span>Pedidos <span class="ca-tab-count" id="ca-count-pedidos">0</span></button>
        </div>
        <div class="ca-side-foot"><button class="btn btn-ghost wide" type="button" data-conta="logout">Sair da conta</button></div>
      </aside>

      <div class="ca-panels">
        <section class="ca-panel is-active" id="ca-panel-perfil" role="tabpanel" aria-labelledby="ca-tab-perfil">
          <button class="ca-acc-head" type="button" data-ca-acc="perfil" aria-expanded="true" aria-controls="ca-body-perfil"><span class="ca-acc-label"><span class="ca-tab-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg></span>Perfil</span><i class="ca-chev" aria-hidden="true"></i></button>
          <div class="ca-panel-body" id="ca-body-perfil">
            <div id="ca-perfil-card" class="ca-google-card"></div>
            <form class="form ca-perfil-form" id="ca-perfil-form" novalidate>
              <div class="ca-form-grid">
                <label class="ca-col-2"><span class="ca-field-label">Nome e sobrenome <span class="ca-selo-google" data-selo="nome" hidden><span class="ca-gmark" aria-hidden="true">G</span> do Google</span></span><input name="nome" required autocomplete="name"><small data-hint="nome" hidden>Preenchido automaticamente pelo Google.</small></label>
                <label class="ca-col-2"><span class="ca-field-label">E-mail <span class="ca-selo-google" data-selo="email" hidden><span class="ca-gmark" aria-hidden="true">G</span> do Google</span></span><input name="email" type="email" readonly aria-readonly="true" autocomplete="email"><small data-hint="email">O e-mail é o identificador da sua conta.</small></label>
                <label>Telefone com DDD<input name="tel" data-mask="tel" inputmode="tel" required autocomplete="tel" placeholder="(91) 98888-0000"></label>
                <label>CPF (opcional)<input name="cpf" data-mask="cpf" inputmode="numeric" placeholder="000.000.000-00" autocomplete="off"><small>Opcional — usado apenas para nota fiscal.</small></label>
              </div>
              <p class="ca-feedback" id="ca-perfil-feedback" role="status" aria-live="polite"></p>
              <div class="ca-form-actions"><button class="btn btn-red" type="submit">Salvar perfil</button></div>
            </form>
          </div>
        </section>

        <section class="ca-panel" id="ca-panel-enderecos" role="tabpanel" aria-labelledby="ca-tab-enderecos">
          <button class="ca-acc-head" type="button" data-ca-acc="enderecos" aria-expanded="false" aria-controls="ca-body-enderecos"><span class="ca-acc-label"><span class="ca-tab-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-5.3 7-11a7 7 0 10-14 0c0 5.7 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg></span>Endereços</span><i class="ca-chev" aria-hidden="true"></i></button>
          <div class="ca-panel-body" id="ca-body-enderecos">
            <div class="ca-sec-head"><p class="fine">O endereço marcado como principal vem selecionado na entrega da próxima compra.</p></div>
            <div id="ca-end-list" class="ca-addr-list"></div>
            <p class="ca-feedback" id="ca-enderecos-feedback" role="status" aria-live="polite"></p>
            <div class="ca-addr-form-wrap">
              <div class="ca-sec-head">
                <h3 class="sub" id="ca-addr-form-title">Adicionar endereço</h3>
                <button class="link-btn" type="button" id="ca-addr-toggle" aria-expanded="true" aria-controls="ca-addr-form">Fechar</button>
              </div>
              <form class="form ca-addr-form" id="ca-addr-form" novalidate>
                <input type="hidden" name="index" value="">
                <div class="ca-form-grid">
                  <label>Apelido<input name="apelido" placeholder="Casa ou Trabalho" required maxlength="30"></label>
                  <label>CEP<input name="cep" data-mask="cep" inputmode="numeric" placeholder="00000-000" required autocomplete="postal-code" maxlength="9"><small id="ca-cep-status" role="status">Digite o CEP para buscar no ViaCEP.</small></label>
                  <label class="ca-col-2">Rua<input name="rua" required autocomplete="address-line1"></label>
                  <label>Número<input name="numero" inputmode="numeric" required maxlength="12"></label>
                  <label>Complemento<input name="complemento" placeholder="Apto, bloco (opcional)" maxlength="40"></label>
                  <label>Bairro<input name="bairro" required></label>
                  <label>Cidade<input name="cidade" required autocomplete="address-level2"></label>
                  <label>UF<input name="uf" maxlength="2" required autocomplete="address-level1" placeholder="PA"></label>
                  <label class="ca-col-2">Destinatário<input name="destinatario" required autocomplete="name"><small>Quem recebe a entrega.</small></label>
                </div>
                <label class="ca-check"><input type="checkbox" name="principal"> <span>Marcar como endereço principal</span></label>
                <div class="ca-form-actions">
                  <button class="btn btn-red" type="submit" id="ca-addr-submit">Salvar endereço</button>
                  <button class="btn btn-ghost" type="button" id="ca-addr-cancel" hidden>Cancelar edição</button>
                </div>
              </form>
            </div>
          </div>
        </section>

        <section class="ca-panel" id="ca-panel-pedidos" role="tabpanel" aria-labelledby="ca-tab-pedidos">
          <button class="ca-acc-head" type="button" data-ca-acc="pedidos" aria-expanded="false" aria-controls="ca-body-pedidos"><span class="ca-acc-label"><span class="ca-tab-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 9h6M9 13h6M9 17h4"/></svg></span>Pedidos</span><i class="ca-chev" aria-hidden="true"></i></button>
          <div class="ca-panel-body" id="ca-body-pedidos">
            <div id="ca-orders-list" class="ca-orders-list"></div>
          </div>
        </section>
      </div>
    </div>
  </div>
</section>
'''

pedido = '''
<section class="section pedido">
  <p class="meta"><a href="conta.html">← Minha conta</a></p>
  <div id="ped-root"></div>
</section>
'''

# ------------------------------------------------------------- ONDE JOGAR
STORES = [('Hey! Hero Geek Store', 'heyheropokestore', 'Travessa Mauriti, 1426, entre Av. Marquês de Herval e Av. Pedro Miranda · Belém', 'Joano toda quarta, às 19h. Boosters à venda na loja e no site da loja.'),
          ('Hit Legends TCG', 'hitlegendsbelem', 'Golden Shopping, loja 6 · Av. Brás de Aguiar, 492 · Belém', 'Seg a sex, 10h às 20h; sáb, 10h às 18h. Sedia o desafio final de Joano em 21/12. WhatsApp (91) 92008-4439.'),
          ('Ver-O-Brick', 'verobrick', 'Shopping São Brás · Belém', 'Torneios semanais de Joano, com “learn to play” 1 hora antes. Confira o dia no perfil da loja.'),
          ('Supra Cards', 'supracards_', 'Marambaia · Belém', 'Campeonatos de Joano na loja. Toda segunda tem Liga Pokémon; veja o dia dos torneios de Joano no perfil.'),
          ('Imperium Card Games', 'imperiumcard.games', 'Ed. Village Office, sala 1307 · Rua Antônio Barreto, 130 · Belém', 'Joano à venda: Super Pack com 10 cartas. Envio para todo o Brasil.'),
          ('Corujão Geek', 'corujao.geek', 'Pérola Recepções · Belém', '3º Corujão Geek — Edição de Natal, de 19/12 às 22h a 20/12 às 6h, com campeonato de Joano às 23h.')]
COORDS = {'heyheropokestore': (-1.4291032, -48.4707157), 'hitlegendsbelem': (-1.4549349, -48.4873763), 'verobrick': (-1.4475285, -48.4662336),
          'supracards_': (-1.4022386, -48.4493434), 'imperiumcard.games': (-1.4461525, -48.4870308), 'corujao.geek': (-1.4581865, -48.489231)}
MAP_DATA = json.dumps([{'n': n, 'a': a, 'd': d, 'ig': h, 'p': COORDS[h]} for n, h, a, d in STORES], ensure_ascii=False)

# Lojas parceiras na página da loja (apenas lojas físicas; Corujão Geek é evento, não loja)
PARTNER_STORES = [s for s in STORES if s[1] != 'corujao.geek']

def store_whatsapp(desc):
    m = re.search(r'WhatsApp\s*\((\d{2})\)\s*(\d{4,5})-?(\d{4})', desc or '')
    return ('55' + m.group(1) + m.group(2) + m.group(3)) if m else ''

def partner_card(n, h, a, d):
    lat, lng = COORDS[h]
    wa = store_whatsapp(d)
    wa_btn = f'<a class="btn btn-ghost btn-sm" href="https://wa.me/{wa}" target="_blank" rel="noopener">WhatsApp</a>' if wa else ''
    return (
        f'<li class="parceira-card">'
        f'<div class="parceira-head"><img class="parceira-logo" src="assets/lojas/{h}.jpg" alt="" width="52" height="52" loading="lazy">'
        f'<h3>{html.escape(n)}</h3></div>'
        f'<address>{html.escape(a)}</address>'
        f'<p>{html.escape(d)}</p>'
        f'<div class="parceira-actions">'
        f'<a class="btn btn-red btn-sm" href="https://www.google.com/maps/dir/?api=1&amp;destination={lat},{lng}" target="_blank" rel="noopener">Como chegar</a>'
        f'<a class="btn btn-ghost btn-sm" href="https://www.instagram.com/{h}/" target="_blank" rel="noopener">@{h}</a>'
        f'{wa_btn}</div></li>'
    )

lojas_cards = ''.join(partner_card(n, h, a, d) for n, h, a, d in PARTNER_STORES)
lojas_html = f'''
<section class="section lojas-parceiras" id="lojas-parceiras">
  {sec_head('Lojas parceiras', 'Compre também nas lojas físicas que vendem Joano em Belém (PA)')}
  <p class="lead">Além da loja online, você encontra produtos e partidas de Joano TCG nas lojas físicas parceiras abaixo.</p>
  <ul class="parceiras-grid">{lojas_cards}</ul>
</section>
'''
loja = loja.replace('@@LOJAS_PARCEIRAS@@', lojas_html)
st_html = ''.join(f'<li class="store sl" data-i="{i}" tabindex="0" role="button" aria-label="Ver {html.escape(n)} no mapa"><img class="gc-logo" src="assets/lojas/{h}.jpg" alt="" width="34" height="34" loading="lazy"><b>{n}</b><span class="sl-go" aria-hidden="true">⌖</span></li>' for i, (n, h, a, d) in enumerate(STORES))
ev_html = tn_home
onde = f'''
<section class="page-hero compact"><div class="ink ink-a"></div><h1>ONDE JOGAR JOANO TCG EM BELÉM</h1><p class="tagline big">Lojas, endereços e campeonatos da comunidade.</p></section>
<section class="section first tourneys">
  {sec_head('Próximos campeonatos', 'Agenda de Joano')}
  <ul class="tn-grid">{ev_html}</ul>
</section>
<section class="section">
  {sec_head('Lojas com Joano', 'Onde jogar em Belém')}
  <div class="map-split">
  <div class="map-col"><div id="map" class="store-map" role="region" aria-label="Mapa das lojas em Belém"></div>
  <p class="meta map-note">Clique numa loja da lista para vê-la no mapa. A posição da Supra Cards (Marambaia) é aproximada.</p></div>
  <div class="store-side"><ul class="store-list">{st_html}</ul><div class="store-detail" id="sl-detail" aria-live="polite"></div></div>
  </div>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" defer></script>
  <script>
  (function(){{ var D={MAP_DATA}; function go(){{ if(!window.L) return setTimeout(go,100);
    var map=L.map('map',{{scrollWheelZoom:false}}); var at='Tiles &copy; Esri', T=function(n){{return L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/'+n+'/MapServer/tile/{{z}}/{{y}}/{{x}}',{{maxZoom:18,attribution:at}})}}, dk=L.layerGroup([T('Canvas/World_Dark_Gray_Base'),T('Canvas/World_Dark_Gray_Reference')]), lt=L.layerGroup([T('Canvas/World_Light_Gray_Base'),T('Canvas/World_Light_Gray_Reference')]).addTo(map), sat=L.layerGroup([T('World_Imagery'),T('Reference/World_Boundaries_and_Places')]);
    L.control.layers({{'Escuro':dk,'Claro':lt,'Satélite':sat}},null,{{position:'topright',collapsed:false}}).addTo(map);
    var ic=L.divIcon({{className:'pin',html:'<span></span>',iconSize:[26,34],iconAnchor:[13,34],popupAnchor:[0,-30]}}), b=[];
    var M=[]; D.forEach(function(s,i){{ b.push(s.p); var mk=L.marker(s.p,{{icon:ic}}); M.push(mk); mk.addTo(map).bindPopup('<b>'+s.n+'</b><br>'+s.a+'<br><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination='+s.p[0]+','+s.p[1]+'">Como chegar</a> · <a target="_blank" rel="noopener" href="https://www.instagram.com/'+s.ig+'/">@'+s.ig+'</a>'); }});
    map.fitBounds(b,{{padding:[40,40]}});
    var items=[].slice.call(document.querySelectorAll('.sl'));
    var det=document.getElementById('sl-detail');
    function sel(i,fly){{ items.forEach(function(e,k){{e.classList.toggle('on',k===i)}}); var s=D[i];
      det.innerHTML='<span class="sd-tag">Loja selecionada</span><div class="sd-head"><img src="assets/lojas/'+s.ig+'.jpg" alt="" width="56" height="56"><div><h3>'+s.n+'</h3><p class="addr">'+s.a+'</p></div></div><p>'+s.d+'</p><div class="sd-act"><a class="btn btn-red btn-sm" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination='+s.p[0]+','+s.p[1]+'">Como chegar</a><a class="ig" target="_blank" rel="noopener" href="https://www.instagram.com/'+s.ig+'/">@'+s.ig+'</a></div>';
      if(fly){{ map.flyTo(s.p,16,{{duration:.8}}); M[i].openPopup(); }} }}
    items.forEach(function(e,i){{ e.addEventListener('click',function(ev){{ if(ev.target.closest('a')) return; sel(i,true); }}); e.addEventListener('keydown',function(ev){{ if(ev.key==='Enter') sel(i,true); }}); }});
    M.forEach(function(m,i){{ m.on('click',function(){{ sel(i,false); }}); }}); sel(0,false); map.on('focus',function(){{map.scrollWheelZoom.enable()}}); }} if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',go); else go(); }})();
  </script>

</section>
<section class="section">
  {sec_head('Compre online', 'Loja parceira')}
  <p class="lead">Os produtos de Joano estão à venda aqui mesmo, na nossa loja.</p>
  <a class="btn btn-red" href="loja.html">Ver produtos</a>
</section>
<section class="section dark">
  {sec_head('Jogue em casa', 'Tudo o que precisa')}
  <div class="home-play">
    <ol class="reveal">
      <li><b>Monte o deck.</b> 20 cartas, no modo simplificado.</li>
      <li><b>Compre 7 cartas</b> e role o dado no primeiro turno.</li>
      <li><b>Duele</b> até chegar a 10 pontos — ou até o oponente ficar sem guerreiros.</li>
    </ol>
    <a class="btn btn-red" href="como-jogar.html">Ver as regras completas</a>
  </div>
</section>
<section class="section">
  {sec_head('Sua loja não está aqui?', 'Vamos mudar isso')}
  <p class="lead">Leve o Joano para a sua loja, clube ou grupo de jogo.</p>
  <a class="btn btn-red" href="representante.html">Seja um representante</a>
</section>
'''

# ------------------------------------------------------------- REPRESENTANTE
def rep_photo(n):
    lazy = ' loading="lazy"' if n > 1 else ''
    return f'<li class="ps-slide{" on" if n == 1 else ""}"><img class="ps-bg" src="assets/comunidade/foto-{n:02d}.webp" alt="" aria-hidden="true"><img class="ps-img" src="assets/comunidade/foto-{n:02d}.webp" alt="Foto {n} de 16 da comunidade Joano TCG em Belém"{lazy}></li>'
rep_photos = ''.join(rep_photo(n) for n in range(1, 17))
rep = f'''
<section class="page-hero">
  <div class="ink ink-a"></div>
  <h1>SEJA UM REPRESENTANTE JOANO!</h1>
  <p class="tagline big">Leve o jogo para a sua cidade</p>
</section>
<section class="section">
  {sec_head('Joano em números', 'Um jogo que cresce com a comunidade')}
  <ul class="num-grid">
    <li class="num"><b>12+</b><span>idade indicativa</span></li>
    <li class="num"><b>115</b><span>cartas ilustradas</span></li>
    <li class="num"><b>5</b><span>expansões lançadas</span></li>
    <li class="num"><b>6</b><span>lojas em Belém que acreditam no Joano</span></li>
    <li class="num hot"><b>Toda semana</b><span>uma comunidade jogando, com campeonatos nas lojas</span></li>
  </ul>
</section>
<section class="section">
  {sec_head('Joano acontece nas lojas', 'Fotos da comunidade')}
  <div class="photo-slider" data-interval="4500" aria-roledescription="carrossel" aria-label="Fotos da comunidade Joano">
    <ul class="ps-track">{rep_photos}</ul>
    <button class="ps-nav prev" type="button" aria-label="Foto anterior">‹</button><button class="ps-nav next" type="button" aria-label="Próxima foto">›</button>
    <div class="ps-count" aria-live="off"></div>
  </div>
</section>
<section class="section">
  {sec_head('O que faz um representante', 'Papel')}
  <ul class="feat-grid">
    <li class="feat reveal"><h3>Organiza partidas</h3><p>Reúne jogadores da região e apresenta o jogo a quem nunca jogou.</p></li>
    <li class="feat reveal"><h3>Realiza eventos</h3><p>Monta torneios e encontros em lojas, escolas e clubes.</p></li>
    <li class="feat reveal"><h3>Ensina as regras</h3><p>Usa o tutorial oficial e os decks de 20 cartas para começar rápido.</p></li>
  </ul>
</section>
<section class="section dark">
  {sec_head('Quero ser representante', 'Preencha o formulário')}
  <form class="form reveal" id="rep-form" novalidate>
    <label>Nome<input name="nome" required autocomplete="name"></label>
    <label>Cidade / Estado<input name="cidade" required autocomplete="address-level2"></label>
    <label>E-mail ou WhatsApp<input name="contato" required autocomplete="email"></label>
    <label>Como você pretende divulgar o Joano?<textarea name="msg" rows="4"></textarea></label>
    <button class="btn btn-red" type="submit">Enviar candidatura</button>
    <p class="form-msg" id="form-msg" role="status"></p>
  </form>
</section>
<a class="rep-cta" id="rep-cta" href="#rep-form">Quero ser representante</a>
'''

home = home.replace('@@PROMO@@', promo_html)


_hs=home.index('<section id="como-jogar"'); _open=home.index('>',_hs)+1; _he=home.index('</section>',_hs)
howto_inner=home[_open:_he]
comojogar = f'''
<section class="page-hero compact">
  <div class="ink ink-a"></div>
  <h1>COMO JOGAR</h1>
  <p class="tagline big">Aprenda as regras em minutos e monte o seu primeiro deck passo a passo.</p>
</section>
<nav class="cj-tabs" aria-label="Seções"><a href="#monte" class="on">Monte seu primeiro deck</a><a href="#regras">Regras e vídeo</a></nav>
<section class="section cj-section mk-sec" id="monte">
  <div class="cj-container">
    <div class="cj-head"><span>1</span><h2>MONTE SEU PRIMEIRO DECK</h2><p class="serif">Só cartas simples, sem efeitos complicados. Escolha por etapas.</p></div>
    <div class="cj-content" id="mk"><p class="lead">Carregando o montador…</p></div>
  </div>
</section>
<section class="section cj-section howto" id="regras">
  <div class="cj-container">
    <div class="cj-head"><span>2</span><h2>APRENDA A JOGAR</h2><p class="serif">Rolagem, compra de cartas, armas e efeitos, escolha do guerreiro e duelo.</p></div>
    <div class="cj-content cj-howto-content">{howto_inner}</div>
  </div>
</section>
<section class="section faq" id="faq">
  {sec_head('Perguntas frequentes', 'Regras em poucas linhas')}
  {faq_html(FAQ_COMOJOGAR)}
</section>
'''

# Página principal: só o modo simplificado (deck de 20). A página Como jogar já copiou o bloco acima.
home = home.replace('    <div><b>20</b><span>pontos para vencer<br>partida longa · deck de 50</span></div>\n', '', 1)

contador = """<div id="ct" class="ct">
  <section class="ct-p ct-top" data-p="1"><img class="ct-wm" src="assets/logo-joano.png" alt="" aria-hidden="true"><div class="ct-fx" aria-hidden="true"><span class="sm" style="--x:31%;--y:19%;--d:15s;--s:203px;animation-delay:-0s"></span><span class="sm" style="--x:-1%;--y:68%;--d:10s;--s:166px;animation-delay:-9s"></span><span class="sm" style="--x:-3%;--y:64%;--d:12s;--s:124px;animation-delay:-1s"></span><span class="sm" style="--x:45%;--y:53%;--d:10s;--s:150px;animation-delay:-1s"></span><span class="sm" style="--x:60%;--y:54%;--d:9s;--s:192px;animation-delay:-1s"></span><span class="em" style="left:32%;--d:7.2s;--w:2px;animation-delay:-5.2s"></span><span class="em" style="left:54%;--d:4.2s;--w:3px;animation-delay:-0.4s"></span><span class="em" style="left:21%;--d:5.4s;--w:3px;animation-delay:-4.9s"></span><span class="em" style="left:77%;--d:5.5s;--w:3px;animation-delay:-0.9s"></span><span class="em" style="left:77%;--d:7.2s;--w:4px;animation-delay:-0.9s"></span><span class="em" style="left:95%;--d:4.3s;--w:2px;animation-delay:-5.6s"></span><span class="em" style="left:67%;--d:7.4s;--w:5px;animation-delay:-7.0s"></span><span class="em" style="left:63%;--d:6.9s;--w:5px;animation-delay:-3.3s"></span><span class="em" style="left:35%;--d:8.0s;--w:3px;animation-delay:-0.7s"></span><span class="em" style="left:42%;--d:6.6s;--w:4px;animation-delay:-6.6s"></span><span class="em" style="left:40%;--d:7.0s;--w:2px;animation-delay:-1.1s"></span><span class="em" style="left:57%;--d:4.8s;--w:4px;animation-delay:-1.4s"></span><span class="em" style="left:66%;--d:6.1s;--w:2px;animation-delay:-6.9s"></span><span class="em" style="left:77%;--d:7.9s;--w:4px;animation-delay:-3.1s"></span><span class="em" style="left:48%;--d:7.0s;--w:5px;animation-delay:-0.6s"></span><span class="em" style="left:15%;--d:8.7s;--w:5px;animation-delay:-6.3s"></span><span class="em" style="left:12%;--d:4.3s;--w:4px;animation-delay:-5.8s"></span><span class="em" style="left:91%;--d:8.1s;--w:4px;animation-delay:-6.4s"></span></div><button class="ct-m" data-d="-1" aria-label="Tirar 1 ponto do jogador 2">−</button><div class="ct-n"><b>0</b><small>JOGADOR 2</small><em class="ct-r"></em></div><div class="ct-pl"><button class="ct-pb" data-d="1" aria-label="Dar 1 ponto ao jogador 2">+</button><span class="ct-delta" data-v="0"></span></div><ul class="ct-ab"><li data-n="1">FOR</li><li data-n="2">AGI</li><li data-n="3">INT</li><li data-n="4">RES</li><li data-n="5">CAR</li><li data-n="6">ALM</li></ul></section>
  <div class="ct-mid"><button class="ct-hex" data-act="menu" aria-label="Menu"><span></span></button></div>
  <section class="ct-p ct-bot" data-p="0"><img class="ct-wm" src="assets/logo-joano.png" alt="" aria-hidden="true"><div class="ct-fx" aria-hidden="true"><span class="sm" style="--x:31%;--y:19%;--d:15s;--s:203px;animation-delay:-0s"></span><span class="sm" style="--x:-1%;--y:68%;--d:10s;--s:166px;animation-delay:-9s"></span><span class="sm" style="--x:-3%;--y:64%;--d:12s;--s:124px;animation-delay:-1s"></span><span class="sm" style="--x:45%;--y:53%;--d:10s;--s:150px;animation-delay:-1s"></span><span class="sm" style="--x:60%;--y:54%;--d:9s;--s:192px;animation-delay:-1s"></span><span class="em" style="left:32%;--d:7.2s;--w:2px;animation-delay:-5.2s"></span><span class="em" style="left:54%;--d:4.2s;--w:3px;animation-delay:-0.4s"></span><span class="em" style="left:21%;--d:5.4s;--w:3px;animation-delay:-4.9s"></span><span class="em" style="left:77%;--d:5.5s;--w:3px;animation-delay:-0.9s"></span><span class="em" style="left:77%;--d:7.2s;--w:4px;animation-delay:-0.9s"></span><span class="em" style="left:95%;--d:4.3s;--w:2px;animation-delay:-5.6s"></span><span class="em" style="left:67%;--d:7.4s;--w:5px;animation-delay:-7.0s"></span><span class="em" style="left:63%;--d:6.9s;--w:5px;animation-delay:-3.3s"></span><span class="em" style="left:35%;--d:8.0s;--w:3px;animation-delay:-0.7s"></span><span class="em" style="left:42%;--d:6.6s;--w:4px;animation-delay:-6.6s"></span><span class="em" style="left:40%;--d:7.0s;--w:2px;animation-delay:-1.1s"></span><span class="em" style="left:57%;--d:4.8s;--w:4px;animation-delay:-1.4s"></span><span class="em" style="left:66%;--d:6.1s;--w:2px;animation-delay:-6.9s"></span><span class="em" style="left:77%;--d:7.9s;--w:4px;animation-delay:-3.1s"></span><span class="em" style="left:48%;--d:7.0s;--w:5px;animation-delay:-0.6s"></span><span class="em" style="left:15%;--d:8.7s;--w:5px;animation-delay:-6.3s"></span><span class="em" style="left:12%;--d:4.3s;--w:4px;animation-delay:-5.8s"></span><span class="em" style="left:91%;--d:8.1s;--w:4px;animation-delay:-6.4s"></span></div><button class="ct-m" data-d="-1" aria-label="Tirar 1 ponto do jogador 1">−</button><div class="ct-n"><b>0</b><small>JOGADOR 1</small><em class="ct-r"></em></div><div class="ct-pl"><button class="ct-pb" data-d="1" aria-label="Dar 1 ponto ao jogador 1">+</button><span class="ct-delta" data-v="0"></span></div><ul class="ct-ab"><li data-n="1">FOR</li><li data-n="2">AGI</li><li data-n="3">INT</li><li data-n="4">RES</li><li data-n="5">CAR</li><li data-n="6">ALM</li></ul></section>
  <button class="ct-dbtn" data-act="roll" aria-label="Rolar o dado de atributo"><svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><defs><linearGradient id="dg2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#dfe3ee"/></linearGradient></defs><rect x="4" y="4" width="24" height="24" rx="6" fill="url(#dg2)"/><circle cx="11" cy="11" r="2.4" fill="#c4323d"/><circle cx="21" cy="11" r="2.4" fill="#c4323d"/><circle cx="16" cy="16" r="2.4" fill="#c4323d"/><circle cx="11" cy="21" r="2.4" fill="#c4323d"/><circle cx="21" cy="21" r="2.4" fill="#c4323d"/></svg></button>
  <div class="ct-fly" id="ct-fly" aria-hidden="true"></div><div class="ct-fres" id="ct-fres"></div>
  <div class="ct-sheet" id="ct-menu" hidden><div class="ct-bg" data-act="close"></div><div class="ct-panel"><h2>Partida</h2>
    <p class="ct-lab">Pontos para vencer (máx. 25)</p><div class="ct-goals">__GOALS__</div>
    <button class="btn" data-act="undo">Desfazer última jogada</button>
    <button class="btn" data-act="fs" id="ct-fsb">Usar em tela cheia</button>
    <button class="btn" data-act="log">Registro de rolagens <span id="ct-logn"></span></button>
    <button class="btn" data-act="reset">Zerar placar</button>
    <a class="btn" href="como-jogar.html">Regras e montar deck</a>
    <a class="btn" href="index.html">Voltar ao site</a></div></div>
  <div class="ct-sheet" id="ct-dice" hidden><div class="ct-bg" data-act="close"></div><div class="ct-panel ct-dp"><h2>Dado de atributo</h2>
    <button class="ct-die" id="ct-die" data-act="roll" aria-label="Rolar o dado"></button>
    <div class="ct-res" id="ct-res">Toque no dado para rolar</div>
    <ul class="ct-attrs" id="ct-attrs"></ul>
    <button class="btn btn-red" data-act="roll">Rolar</button><button class="btn" data-act="close">Fechar</button></div></div>
  <div class="ct-sheet" id="ct-log" hidden><div class="ct-bg" data-act="close"></div><div class="ct-panel"><h2>Registro de rolagens</h2><ol class="ct-loglist" id="ct-loglist"></ol><button class="btn" data-act="clearlog">Limpar registro</button><button class="btn btn-red" data-act="close">Fechar</button></div></div>
  <div class="ct-sheet" id="ct-win" hidden><div class="ct-bg"></div><div class="ct-panel"><h2 id="ct-win-t">Vitória!</h2><p id="ct-win-s"></p><button class="btn btn-red" data-act="newgame">Nova partida</button><button class="btn" data-act="close">Continuar</button></div></div>
</div>"""
contador = contador.replace('__GOALS__', ''.join(f'<button data-act="goal" data-goal="{g}">{g}</button>' for g in (10, 15, 20, 25)))

privacidade = '''
<section class="page-hero compact"><h1>POLÍTICA DE PRIVACIDADE</h1></section>
<section class="section legal-page">
  <p class="legal-updated">Última atualização: 17 de dezembro de 2026</p>
  <div class="legal-body">
    <section>
      <h2>Resumo rápido</h2>
      <p>A sua privacidade é importante para nós. Esta política explica quais dados o site do Joano TCG usa, para que servem e como você pode pedir a exclusão deles.</p>
    </section>
    <section>
      <h2>Login com Google</h2>
      <p>Quando você escolhe “Entrar com Google”, o site recebe apenas <strong>nome, e-mail e foto de perfil</strong> da sua conta Google. Esses dados são usados somente para preencher a sua conta e identificar o seu pedido (como nome e contato do pedido). Não pedimos acesso a e-mails, contatos, arquivos ou outros dados da sua conta Google.</p>
    </section>
    <section>
      <h2>Dados salvos no seu navegador</h2>
      <p>Este site é estático e não possui banco de dados próprio. Os dados de perfil (nome, e-mail, telefone e CPF opcional), os endereços cadastrados e o histórico de pedidos ficam salvos no <strong>localStorage</strong> do seu navegador, ou seja, apenas no seu dispositivo.</p>
      <p>Se você limpar os dados do navegador, trocar de dispositivo ou usar outro navegador, essas informações não estarão disponíveis automaticamente.</p>
    </section>
    <section>
      <h2>Endereço e ViaCEP</h2>
      <p>Ao digitar o CEP, o site consulta o serviço público <strong>ViaCEP</strong> (viacep.com.br) para completar rua, bairro, cidade e estado. Apenas o CEP é enviado à consulta; os demais dados do endereço ficam no seu navegador.</p>
    </section>
    <section>
      <h2>Pagamentos</h2>
      <p>Os pagamentos serão processados por um provedor terceiro, o <strong>Mercado Pago</strong>. O site do Joano TCG <strong>não guarda dados de cartão</strong> (como número, validade ou código de segurança). O pagamento acontece no ambiente do próprio provedor, que possui sua própria política de privacidade.</p>
    </section>
    <section>
      <h2>Compartilhamento e venda de dados</h2>
      <p><strong>Não vendemos nem alugamos seus dados.</strong> As informações do seu pedido são usadas apenas para atender a compra (separar, enviar e dar suporte). Quando o pedido é combinado pelo WhatsApp, os dados que você envia na conversa seguem as regras do WhatsApp.</p>
    </section>
    <section>
      <h2>Como pedir a exclusão dos seus dados</h2>
      <p>Para pedir a exclusão dos seus dados, entre em contato pelo <strong>grupo de WhatsApp do Joano</strong> já divulgado no site: <a href="https://chat.whatsapp.com/D5c8gS8AsKI7jLSc3bxyjs" target="_blank" rel="noopener">chat.whatsapp.com/D5c8gS8AsKI7jLSc3bxyjs</a>. Informe o e-mail usado na conta e o pedido de exclusão. Também é possível apagar os dados localmente limpando os dados do navegador em “Minha conta” ou nas configurações do navegador.</p>
    </section>
    <section>
      <h2>Alterações nesta política</h2>
      <p>Podemos atualizar esta política para refletir mudanças no site ou na lei. A data de atualização no topo indica a versão mais recente.</p>
    </section>
  </div>
</section>
'''

termos = '''
<section class="page-hero compact"><h1>TERMOS DE SERVIÇO</h1></section>
<section class="section legal-page">
  <p class="legal-updated">Última atualização: 17 de dezembro de 2026</p>
  <div class="legal-body">
    <section>
      <h2>Uso do site</h2>
      <p>Ao usar o site do Joano TCG você concorda com estes termos. O conteúdo (textos, imagens e cartas) é para uso pessoal e divulgação do jogo; não é permitido copiar, revender artes ou usar o site para fins ilegais.</p>
      <p>O cadastro e o acesso à conta são pessoais. Você é responsável pelos dados informados e por manter o acesso ao seu navegador e à sua conta Google em segurança.</p>
    </section>
    <section>
      <h2>Pedidos</h2>
      <p>Os pedidos feitos pelo site são uma solicitação de compra e ficam reservados por 24 horas enquanto são confirmados pelo WhatsApp. A confirmação depende da disponibilidade dos produtos e do contato feito pela loja. Podemos cancelar pedidos com dados incorretos, suspeita de fraude ou falta de estoque, avisando você pelos dados de contato informados.</p>
    </section>
    <section>
      <h2>Preços e frete</h2>
      <p>Os preços e a disponibilidade dos produtos podem mudar sem aviso. O frete exibido no site é uma <strong>estimativa</strong> calculada pelo CEP de destino e pelo peso dos itens; o valor final pode variar conforme a transportadora, a região e as condições da entrega. O prazo informado é estimado e pode sofrer atrasos fora do nosso controle.</p>
    </section>
    <section>
      <h2>Trocas e devoluções</h2>
      <p>Se o produto chegar com defeito de fabricação ou diferente do pedido, fale com a loja pelo grupo de WhatsApp ou pelo contato do pedido em até 7 dias após o recebimento, com fotos do item e da embalagem. Fazemos a troca ou o reenvio após a análise. Itens abertos, usados ou danificados por uso indevido não são elegíveis para troca, salvo determinação legal.</p>
    </section>
    <section>
      <h2>Pagamentos</h2>
      <p>Os pagamentos serão processados por provedor terceiro (Mercado Pago). O Joano TCG não armazena dados de cartão. A confirmação do pedido ocorre somente após a identificação do pagamento ou o acordo direto pelo WhatsApp.</p>
    </section>
    <section>
      <h2>Limitação de responsabilidade</h2>
      <p>O site é oferecido no estado em que se encontra. Fazemos o possível para manter as informações corretas e o site no ar, mas não garantimos que ele ficará livre de erros ou interrupções. Não nos responsabilizamos por problemas causados por falhas de conexão, uso indevido do site, alterações feitas por terceiros ou por dados salvos apenas no navegador do usuário (como perda de endereços ou pedidos ao limpar o navegador).</p>
    </section>
    <section>
      <h2>Contato</h2>
      <p>Dúvidas sobre estes termos, pedidos, trocas ou privacidade podem ser enviadas pelo <strong>grupo de WhatsApp do Joano</strong>: <a href="https://chat.whatsapp.com/D5c8gS8AsKI7jLSc3bxyjs" target="_blank" rel="noopener">chat.whatsapp.com/D5c8gS8AsKI7jLSc3bxyjs</a>.</p>
    </section>
  </div>
</section>
'''

# T9: Sobre — números calculados do banco de cartas (sem valores fixos)
sobre_expansoes = len({c.get('versao') for c in cards if c.get('versao') and 'Promocional' not in c.get('versao')})
sobre = f'''
<section class="page-hero compact"><div class="ink ink-a"></div><h1>SOBRE O JOANO TCG</h1><p class="tagline big">O jogo, o universo e o autor.</p></section>
<section class="section sobre-page">
  <div class="sobre-grid">
    <article class="sobre-card">
      <h2>O jogo</h2>
      <p>Joano TCG é um card game de duelos entre guerreiros, com deck de 20 cartas. O catálogo reúne <strong>{len(cards)} cartas</strong> em <strong>{sobre_expansoes} expansões</strong>.</p>
    </article>
    <article class="sobre-card">
      <h2>O universo</h2>
      <p>O universo de Joano reúne <strong>Humanos, Étheris, Animais e Corpo-Vazios</strong>. As cartas nasceram junto da literatura de Joano.</p>
    </article>
    <article class="sobre-card">
      <h2>O autor</h2>
      <p>Personagens e artes © Joano / Edme Neto.</p>
    </article>
    <article class="sobre-card">
      <h2>Comunidade</h2>
      <p>Encontre lojas e campeonatos em Belém na página <a href="onde-jogar.html">Onde jogar</a>, entre no <a href="https://chat.whatsapp.com/D5c8gS8AsKI7jLSc3bxyjs" target="_blank" rel="noopener">grupo do WhatsApp de Joano</a> e siga <a href="https://www.instagram.com/joanotcg/" target="_blank" rel="noopener">@joanotcg</a> no Instagram.</p>
    </article>
  </div>
</section>
'''

loja_desc = f"Compre {PRODUCTS[0]['nome']} ({brl_pt(PRODUCTS[0]['preco'])}), {PRODUCTS[1]['nome']} ({brl_pt(PRODUCTS[1]['preco'])}), Pack Box e o jogo Joano Party. Frete por CEP e pedido confirmado pelo WhatsApp."

pages = {
    'index.html': ('Joano TCG — Card game brasileiro de duelos e cartas colecionáveis', home, 'Joano TCG é um card game de duelos entre guerreiros, com cartas ilustradas, boosters, torneios em Belém (PA) e deck inicial de 20 cartas. Aprenda a jogar.'),
    'expansao.html': ('Joano Especial de Natal — Expansão e todas as cartas do Joano TCG', expansao, 'Veja as 7 cartas novas do Joano Especial de Natal e o catálogo completo das versões 1.0 a 1.3 do Joano TCG, com atributos, habilidades e raridades.'),
    'loja.html': ('Comprar Joano TCG — Boosters, Pack Box e Joano Party', loja, loja_desc),
    'onde-jogar.html': ('Onde jogar Joano TCG em Belém — Lojas e campeonatos', onde, 'Mapa e endereços das lojas de Belém (PA) com Joano TCG, agenda de campeonatos, Corujão Geek e torneios semanais.'),
    'galeria.html': ('Galeria de cartas', galeria, 'Todas as cartas de Joano TCG, por expansão.'),
    'como-jogar.html': ('Como jogar Joano TCG — Regras, dado e primeiro deck de 20 cartas', comojogar, 'Aprenda as regras do Joano TCG em 5 passos: dado de atributo, compra de cartas, armas e efeitos e duelo. Monte seu primeiro deck passo a passo.'),
    'contador.html': ('Contador de pontos e dado de atributos para Joano TCG', contador, 'Marque pontos de dois jogadores, role o dado de atributos e acompanhe o registro de rolagens da partida de Joano TCG.'),
    'decks.html': ('Decks de Joano TCG — Listas e estratégias da comunidade', decks, 'Descubra decks de 20 cartas de Joano TCG compartilhados pela comunidade, com estratégia, formato e lista completa de cartas.'),
    'deck.html': ('Deck', deck_page, 'Página de um deck da comunidade de Joano TCG.'),
    'carrinho.html': ('Meu pedido', carrinho, 'Seu pedido Joano TCG.'),
    'checkout.html': ('Finalizar pedido', checkout, 'Finalizar pedido Joano TCG.'),
    'entrar.html': ('Entrar', entrar, 'Entrar ou criar conta.'),
    'conta.html': ('Minha conta', conta, 'Minha conta Joano TCG.'),
    'pedido.html': ('Acompanhar pedido', pedido, 'Acompanhe seu pedido.'),
    'representante.html': ('Seja um representante do Joano TCG', rep, 'Leve o Joano TCG para a sua loja, clube ou grupo de jogo: organize partidas e torneios como representante oficial.'),
    'privacidade.html': ('Política de Privacidade', privacidade, 'Como o site do Joano TCG usa seus dados: login com Google, dados salvos no navegador, ViaCEP e pagamentos.'),
    'termos.html': ('Termos de Serviço', termos, 'Termos de uso do site do Joano TCG: pedidos, preços, frete estimado, trocas e devoluções e pagamentos.'),
    'sobre.html': ('Sobre o Joano TCG — O jogo, o universo e o autor', sobre, 'Conheça a origem do Joano TCG, o universo de Humanos, Étheris, Animais e Corpo-Vazios e a comunidade de jogadores de Belém.'),
}

# ---------- T6: JSON-LD
org_jsonld = {
    '@context': 'https://schema.org',
    '@graph': [
        {
            '@type': 'Organization',
            '@id': BASE + '#org',
            'name': 'Joano TCG',
            'alternateName': 'Joano — Estampas Ilustradas',
            'url': BASE,
            'logo': BASE + 'assets/logo-joano.png',
            'sameAs': ['https://www.instagram.com/joanotcg/'],
            'founder': {'@type': 'Person', 'name': 'Edme Neto'},
            'areaServed': {'@type': 'AdministrativeArea', 'name': 'Pará, Brasil'},
        },
        {
            '@type': 'WebSite',
            '@id': BASE + '#website',
            'url': BASE,
            'name': 'Joano TCG',
            'inLanguage': 'pt-BR',
            'publisher': {'@id': BASE + '#org'},
        },
    ],
}
BREADCRUMB_NAMES = {
    'expansao.html': 'Expansões',
    'loja.html': 'Loja',
    'onde-jogar.html': 'Onde jogar',
    'como-jogar.html': 'Como jogar',
    'decks.html': 'Decks da Comunidade',
    'contador.html': 'Contador de pontos',
    'representante.html': 'Seja um representante',
}
JSONLD = {'index.html': [org_jsonld]}
for bf, bname in BREADCRUMB_NAMES.items():
    JSONLD[bf] = [{
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Início', 'item': BASE},
            {'@type': 'ListItem', 'position': 2, 'name': bname, 'item': BASE + bf},
        ],
    }]

# T8: FAQPage (cómo jogar e loja) a partir das mesmas listas do HTML visível
JSONLD['como-jogar.html'].append(faq_jsonld(FAQ_COMOJOGAR))
JSONLD['loja.html'].append(faq_jsonld(FAQ_LOJA))

# T7: Product + Offer (um bloco por produto, modelo 2.2)
def product_jsonld(p):
    nome = p['nome'] + (' Joano TCG' if 'Joano' not in p['nome'] else '')
    desc = p['desc']
    if 'Joano TCG' not in desc and desc.endswith('.') and desc.count('.') == 1:
        desc = desc[:-1] + ' de Joano TCG.'
    return {
        '@context': 'https://schema.org',
        '@type': 'Product',
        'name': nome,
        'description': desc,
        'image': BASE + p['img'].split('?')[0],
        'sku': p['id'],
        'brand': {'@type': 'Brand', 'name': 'Joano TCG'},
        'category': 'Jogo de cartas colecionáveis',
        'offers': {
            '@type': 'Offer',
            'url': BASE + 'loja.html#' + p['id'],
            'priceCurrency': 'BRL',
            'price': '%.2f' % p['preco'],
            'availability': 'https://schema.org/InStock',
            'itemCondition': 'https://schema.org/NewCondition',
            'seller': {'@id': BASE + '#org'},
        },
    }

for p in PRODUCTS:
    JSONLD['loja.html'].append(product_jsonld(p))

# ---------- T10.4: VER = hash do conteúdo (CSS + JS gerados), primeiros 8 caracteres
def _read_bytes(path):
    try:
        with open(path, 'rb') as fh:
            return fh.read()
    except OSError:
        return b''

_hver = hashlib.md5()
_hver.update(_read_bytes(S + '/css/style.css'))
for _fn in sorted(os.listdir(S + '/js')):
    if _fn.endswith('.js'):
        _hver.update(_read_bytes(S + '/js/' + _fn))
VER = _hver.hexdigest()[:8]

# ---------- T12: 115 páginas estáticas de cartas
def card_desc(c):
    txt = ' '.join(x for x in [str(c.get('habilidade') or '').strip(), str(c.get('efeito') or '').strip()] if x)
    txt = re.sub(r'\s+', ' ', txt).strip()
    if txt:
        return txt[:150]
    valor = c.get('valor')
    if valor is not None:
        return f"Carta {c.get('nome', '')} do Joano TCG: {c.get('tipo') or 'Carta'}, valor {valor}."
    return f"Carta {c.get('nome', '')} do Joano TCG: {c.get('tipo') or 'Carta'}."

def card_jsonld(a):
    c = by[a]
    exp_v = EXP_CARD_GROUP[a]
    exp_name = EXP_TITLES[exp_v][0]
    exp_url = BASE + EXP_SLUGS[exp_v]
    desc = card_desc(c)
    return [
        {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            'itemListElement': [
                {'@type': 'ListItem', 'position': 1, 'name': 'Início', 'item': BASE},
                {'@type': 'ListItem', 'position': 2, 'name': 'Expansões', 'item': BASE + 'expansao.html'},
                {'@type': 'ListItem', 'position': 3, 'name': exp_name, 'item': exp_url},
                {'@type': 'ListItem', 'position': 4, 'name': c['nome'], 'item': BASE + CARD_URL[a]},
            ],
        },
        {
            '@context': 'https://schema.org',
            '@type': 'CreativeWork',
            'name': c['nome'],
            'image': BASE + f'assets/cards/{a}.jpg',
            'description': desc,
            'creator': {'@type': 'Person', 'name': 'Edme Neto'},
            'isPartOf': {'@type': 'CreativeWorkSeries', 'name': exp_name, 'url': exp_url},
        },
    ]

def card_page_body(a):
    c = by[a]
    exp_v = EXP_CARD_GROUP[a]
    exp_name = EXP_TITLES[exp_v][0]
    exp_url = EXP_SLUGS[exp_v]
    alt = html.escape(card_alt(a), quote=True)
    rows = []
    for label, key in [('Tipo', 'tipo'), ('Raça', 'raca'), ('Categoria', 'categoria'), ('Valor', 'valor')]:
        v = c.get(key)
        if v is not None and str(v).strip() != '':
            rows.append((label, v))
    for key in ['FOR', 'RES', 'AGI', 'CAR', 'INT', 'ALM']:
        v = c.get(key)
        if v is not None and str(v).strip() != '':
            rows.append((key, v))
    for label, key in [('Raridade', 'raridade'), ('Ilustrador', 'ilustrador'), ('Código', 'codigo'), ('Versão', 'versao')]:
        v = c.get(key)
        if v is not None and str(v).strip() != '':
            rows.append((label, v))
    table = '<table class="carta-tabela"><tbody>' + ''.join(
        f'<tr><th scope="row">{html.escape(str(k))}</th><td>{html.escape(str(v))}</td></tr>' for k, v in rows
    ) + '</tbody></table>'
    blocks = []
    hab = str(c.get('habilidade') or '').strip()
    if hab:
        blocks.append(f'<section class="carta-bloco"><h2>Habilidade</h2><p>{html.escape(hab)}</p></section>')
    efe = str(c.get('efeito') or '').strip()
    if efe:
        dur = str(c.get('duracao') or '').strip()
        dur_html = f'<p class="carta-dur"><strong>Duração:</strong> {html.escape(dur)}</p>' if dur else ''
        blocks.append(f'<section class="carta-bloco"><h2>Efeito</h2><p>{html.escape(efe)}</p>{dur_html}</section>')
    req = str(c.get('requisito') or '').strip()
    if req:
        blocks.append(f'<section class="carta-bloco"><h2>Requisito</h2><p>{html.escape(req)}</p></section>')
    frase = str(c.get('frase') or '').strip()
    if frase:
        blocks.append(f'<blockquote class="serif">{html.escape(frase)}</blockquote>')
    mais = [b for b in EXP_CARD_LIST.get(exp_v, []) if b != a][:6]
    mais_html = ''.join(
        f'<li><a class="carta-mini" href="{CARD_URL[b]}">{card_picture(b, html.escape(card_alt(b), quote=True), lazy=True)}<span>{html.escape(by[b]["nome"])}</span></a></li>'
        for b in mais
    )
    return f'''
<section class="section carta-page">
  <p class="carta-voltar"><a href="expansao.html">← Voltar para Expansões</a> · <a href="{exp_url}">Voltar para {html.escape(exp_name)}</a> · <a href="expansao.html#anteriores">Ver na gradeza de cartas</a></p>
  <div class="carta-layout">
    <figure class="carta-figura">{card_picture(a, alt, lazy=False)}</figure>
    <div class="carta-info">
      <p class="meta">{html.escape(exp_name)}</p>
      <h1>{html.escape(str(c.get('nome') or ''))}</h1>
      {table}
      {''.join(blocks)}
    </div>
  </div>
  <div class="carta-mais">
    <h2>Mais cartas da mesma expansão</h2>
    <ul class="carta-mais-grid">{mais_html}</ul>
  </div>
</section>'''

for a in need:
    cf = CARD_URL[a]
    c = by[a]
    pages[cf] = (f"{c['nome']} — Carta do Joano TCG ({c.get('versao') or 'Joano TCG'})", card_page_body(a), card_desc(c))
    JSONLD[cf] = card_jsonld(a)

# ---------- T13: páginas de expansão
def exp_opening(v, n):
    if v == 'Natal 2026':
        return '7 cartas novas · disponível agora'
    m = re.search(r'Ver\.\s*(\d+\.\d+)', v)
    if m:
        return f'Versão {m.group(1)} do Joano TCG com {n} cartas.'
    return f'Cartas promocionais do Joano TCG com {n} cartas.'

def exp_card_item(a):
    c = by[a]
    meta = html.escape(str(c.get('categoria') or c.get('raca') or ''))
    val = f' · valor {c["valor"]}' if c.get('tipo') == 'Personagem' and c.get('valor') is not None else ''
    return f'<li class="reveal">{card_btn(a)}<h3>{html.escape(c["nome"])}</h3><p class="meta">{meta}{val}</p></li>'

def exp_page_body(v, arqs):
    t = EXP_TITLES[v][0]
    opening = exp_opening(v, len(arqs))
    items = ''.join(exp_card_item(a) for a in arqs)
    return f'''
<section class="page-hero compact"><div class="ink ink-a"></div><h1>{html.escape(t)}</h1><p class="tagline big">{html.escape(opening)}</p></section>
<section class="section exp-page">
  <p class="meta"><a href="expansao.html">← Voltar para Expansões</a></p>
  <ul class="cards-grid exp-page-grid">{items}</ul>
</section>'''

def exp_itemlist_jsonld(v, arqs):
    t = EXP_TITLES[v][0]
    return {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        'name': t,
        'numberOfItems': len(arqs),
        'itemListElement': [
            {'@type': 'ListItem', 'position': i + 1, 'name': by[a]['nome'], 'url': BASE + CARD_URL[a]}
            for i, a in enumerate(arqs)
        ],
    }

for v, arqs in EXP_GROUPS:
    ef = EXP_SLUGS[v]
    t = EXP_TITLES[v][0]
    pages[ef] = (f'{t} — Cartas e lista completa | Joano TCG', exp_page_body(v, arqs), f'Lista completa das {len(arqs)} cartas de {t} do Joano TCG, com imagens, atributos e links para cada carta.')
    JSONLD[ef] = [exp_itemlist_jsonld(v, arqs)]

for f, (t, b, d) in pages.items():
    extra_head = '<meta http-equiv="refresh" content="0;url=expansao.html#anteriores">' if f == 'galeria.html' else ''
    open(f'{S}/{f}', 'w').write(page(f, t, b, d, extra_head=extra_head, jsonld=JSONLD.get(f)))

# ---------- T4: robots.txt e sitemap.xml
open(S + '/robots.txt', 'w').write(f'User-agent: *\nAllow: /\n\nSitemap: {BASE}sitemap.xml\n')
TODAY = time.strftime('%Y-%m-%d')
SITEMAP_PRIO = {
    'index.html': '1.0',
    'loja.html': '0.9', 'expansao.html': '0.9', 'como-jogar.html': '0.9', 'onde-jogar.html': '0.9',
    'decks.html': '0.7', 'contador.html': '0.7', 'representante.html': '0.7',
    'privacidade.html': '0.3', 'termos.html': '0.3', 'sobre.html': '0.6',
}
EXP_PAGE_FILES = set(EXP_SLUGS.values())
sitemap_urls = []
for f in pages:
    if f in NOINDEX_PAGES:
        continue
    loc = BASE if f == 'index.html' else BASE + f
    if f.startswith('carta-'):
        prio = '0.5'
    elif f in EXP_PAGE_FILES:
        prio = '0.8'
    else:
        prio = SITEMAP_PRIO[f]
    sitemap_urls.append(f'  <url>\n    <loc>{loc}</loc>\n    <lastmod>{TODAY}</lastmod>\n    <priority>{prio}</priority>\n  </url>')
open(S + '/sitemap.xml', 'w').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + '\n'.join(sitemap_urls) + '\n</urlset>\n')
print('ok', len(need))
