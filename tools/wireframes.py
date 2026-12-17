from PIL import Image, ImageDraw, ImageFont
S=2  # escala
R='/System/Library/Fonts/Supplemental/Arial.ttf'; B='/System/Library/Fonts/Supplemental/Arial Bold.ttf'
def F(sz,b=False): return ImageFont.truetype(B if b else R, int(sz*S))
BG=(247,247,250); INK=(30,32,48); GR=(214,216,226); DK=(120,124,145); RED=(232,80,91); NAVY=(58,61,94)
class Page:
    def __init__(s,title,h,notes_w=330):
        s.w=390; s.h=h; s.nw=notes_w
        s.im=Image.new('RGB',((s.w+s.nw+60)*S,(h+120)*S),(236,237,242)); s.d=ImageDraw.Draw(s.im)
        s.ox=30; s.oy=80
        s.d.text((s.ox*S,22*S),title,font=F(20,True),fill=INK)
        s.d.rounded_rectangle((s.ox*S-4,s.oy*S-4,(s.ox+s.w)*S+4,(s.oy+h)*S+4),radius=26*S,fill=BG,outline=INK,width=3)
        s.notes=[]
    def X(s,x): return (s.ox+x)*S
    def Y(s,y): return (s.oy+y)*S
    def rect(s,x,y,w,h,fill=None,out=GR,r=0,wd=2):
        s.d.rounded_rectangle((s.X(x),s.Y(y),s.X(x+w),s.Y(y+h)),radius=r*S,fill=fill,outline=out,width=wd)
    def txt(s,x,y,t,sz=12,b=False,c=INK,anchor='la'):
        s.d.text((s.X(x),s.Y(y)),t,font=F(sz,b),fill=c,anchor=anchor)
    def ph(s,x,y,w,h,label='',fill=GR):  # placeholder de imagem com X
        s.rect(x,y,w,h,fill=fill,out=DK,wd=2)
        s.d.line((s.X(x),s.Y(y),s.X(x+w),s.Y(y+h)),fill=DK,width=1); s.d.line((s.X(x+w),s.Y(y),s.X(x),s.Y(y+h)),fill=DK,width=1)
        if label: s.d.rectangle((s.X(x+w/2)-len(label)*3.6*S,s.Y(y+h/2)-8*S,s.X(x+w/2)+len(label)*3.6*S,s.Y(y+h/2)+9*S),fill=fill); s.txt(x+w/2,y+h/2,label,10,c=INK,anchor='mm')
    def btn(s,x,y,w,h,label,red=True):
        s.rect(x,y,w,h,fill=RED if red else None,out=RED if red else INK,r=h/2); s.txt(x+w/2,y+h/2,label,12,True,(255,255,255) if red else INK,'mm')
    def chip(s,x,y,label,on=False):
        w=len(label)*6.8+22; s.rect(x,y,w,28,fill=INK if on else None,out=INK,r=14); s.txt(x+w/2,y+14,label,11,on,(255,255,255) if on else INK,'mm'); return x+w+8
    def lines(s,x,y,w,n=3,gap=11):
        for i in range(n): s.d.rectangle((s.X(x),s.Y(y+i*gap),s.X(x+w*(0.6 if i==n-1 else 1)),s.Y(y+i*gap+4)),fill=GR)
    def header(s,y=0):
        s.rect(0,y,390,56,fill=(255,255,255),out=GR,wd=1); s.ph(14,y+12,70,32,'LOGO'); 
        for i,l in enumerate(['conta','pedido','menu']): s.rect(250+i*42,y+10,36,36,out=INK,r=6); s.txt(268+i*42,y+28,l[:3],9,anchor='mm')
    def tabbar(s,y,active=0):
        s.rect(0,y,390,64,fill=(255,255,255),out=INK,wd=2)
        for i,l in enumerate(['Início','Cartas','Loja','Decks','Mais']):
            cx=39+i*78; s.rect(cx-12,y+9,24,24,out=RED if i==active else INK,r=5,fill=RED if i==active else None); s.txt(cx,y+48,l,10,i==active,RED if i==active else INK,'mm')
    def note(s,y,n,t):
        s.notes.append((y,n,t))
    def save(s,name):
        s.d.rectangle((s.X(s.w)+5,s.Y(-10)-60*S,s.im.size[0],s.im.size[1]),fill=(236,237,242))
        s.d.line((s.X(s.w)+4,s.Y(18),s.X(s.w)+4,s.Y(s.h-18)),fill=INK,width=3)
        for y,n,t in s.notes:
            yy=s.Y(y); xx=(s.ox+s.w+28)*S
            s.d.line((s.X(s.w)+6,yy+10*S,xx-8,yy+10*S),fill=RED,width=2)
            s.d.ellipse((xx-4*S,yy+2*S,xx+18*S,yy+24*S),fill=RED); s.d.text((xx+7*S,yy+13*S),str(n),font=F(12,True),fill=(255,255,255),anchor='mm')
            words=t.split(); line=''; ly=yy
            for w in words:
                if len(line+w)>34: s.d.text((xx+26*S,ly),line,font=F(12),fill=INK); ly+=16*S; line=''
                line+=w+' '
            s.d.text((xx+26*S,ly),line,font=F(12),fill=INK)
        s.im.save(f'tools/out/wf/{name}.png')

# ---------- 1 HOME ----------
p=Page('Wireframe 1 — Home (mobile 390 px)',1500)
p.rect(0,0,390,26,fill=RED,out=RED); p.txt(195,13,'Nova coleção: Natal já disponível →',10,True,(255,255,255),'mm')
p.header(26)
p.ph(14,96,362,200,'BANNER (desliza)'); p.txt(28,214,'EXPANSÃO ATUAL',9,True,RED); p.txt(28,230,'A expansão de Natal',16,True); p.btn(28,254,130,34,'Ver as cartas')
for i in range(4): p.rect(160+i*12,284,6,6,fill=INK if i==0 else GR,out=INK,r=3,wd=1)
p.note(150,1,'Banner único com swipe; botão pedra vermelha com área de toque de 44 px.')
p.txt(14,312,'Coleção de Natal',14,True)
for i in range(4): p.ph(14+i*104,336,94,162,'carta')
p.note(380,2,'Cartas em fileira rolável (snap), com inclinação 3D ao toque.')
p.txt(14,520,'Campeonatos semanais',14,True)
for i in range(2):
    p.ph(14+i*300,544,284,190,'CARTAZ DO POST'); p.rect(14+i*300,654,284,80,fill=(40,42,62),out=NAVY); p.txt(26+i*300,664,'SÁB 19/12 · 23H',9,True,RED); p.txt(26+i*300,680,'Campeonato de Joano',12,True,(255,255,255)); p.btn(26+i*300,700,100,28,'Participar')
p.note(620,3,'Campeonatos em carrossel horizontal: 1 bloco por tela, botão Participar abre o post.')
p.txt(14,756,'Como jogar',14,True); p.ph(14,780,362,204,'VÍDEO 16:9')
for i in range(3): p.rect(14,998+i*52,362,44,out=INK,r=8); p.txt(28,1020+i*52,f'{i+1}  Passo {i+1}',12,True,anchor='lm'); p.txt(350,1020+i*52,'+',16,anchor='mm')
p.note(1060,4,'Vídeo no topo e os 5 passos em sanfona (um aberto por vez).')
p.txt(14,1170,'Cartas promocionais',14,True)
for i in range(4): p.ph(14+i*104,1194,94,162,'promo')
p.note(1260,5,'Promos em fileira rolável.')
p.rect(14,1376,362,60,fill=NAVY,out=NAVY,r=8); p.txt(195,1406,'Revenda Joano na sua loja  →',13,True,(255,255,255),'mm')
p.tabbar(1436,0)
p.note(1450,6,'Barra inferior fixa: Início, Cartas, Loja, Decks, Mais. Alcance com o polegar.')
p.save('1-home')

# ---------- 2 LOJA ----------
p=Page('Wireframe 2 — Loja (mobile 390 px)',1300)
p.header(0); p.txt(14,72,'Produtos de Joano',16,True); p.txt(14,94,'Compre direto pelo site',11,c=DK)
x=14
for i,l in enumerate(['Todos','Booster','Caixa','Jogo']): x=p.chip(x,120,l,i==0)
p.note(130,1,'Filtros em chips roláveis, sem sair da página.')
for i in range(4):
    cx=14+(i%2)*186; cy=166+(i//2)*330
    p.rect(cx,cy,176,314,out=GR,r=10,fill=(255,255,255)); p.ph(cx+8,cy+8,160,160,'produto (sem fundo)',fill=(240,240,246))
    p.txt(cx+10,cy+182,'BOOSTER' if i%2==0 else 'CAIXA',9,True,RED); p.txt(cx+10,cy+198,'Nome do produto',12,True); p.lines(cx+10,cy+222,150,2); p.txt(cx+10,cy+264,'R$ 00,00',14,True); p.rect(cx+120,cy+254,44,44,fill=RED,out=RED,r=8); p.txt(cx+142,cy+276,'+',20,True,(255,255,255),'mm')
p.note(260,2,'2 colunas. Produto flutua ao tocar (sem hover). Botão + de 44 px adiciona sem abrir outra tela.')
p.rect(14,846,362,50,fill=INK,out=INK,r=25); p.txt(34,871,'Ver pedido (2 itens)',13,True,(255,255,255),'lm'); p.txt(356,871,'R$ 17,80',13,True,(255,255,255),'rm')
p.note(850,3,'Barra fixa do pedido aparece ao adicionar o 1º item; leva ao carrinho.')
p.txt(14,930,'Carrinho  (tela seguinte)',13,True)
for i in range(2): p.rect(14,956+i*84,362,74,out=GR,r=8,fill=(255,255,255)); p.ph(22,964+i*84,58,58,'img'); p.txt(92,972+i*84,'Nome do produto',12,True); p.txt(92,994+i*84,'R$ 00,00',11,c=DK); p.rect(262,980+i*84,100,34,out=INK,r=17); p.txt(312,997+i*84,'−   1   +',12,True,anchor='mm')
p.btn(14,1136,362,48,'Finalizar pelo WhatsApp'); p.note(1140,4,'Botão grande na base; checkout em 1 coluna, endereço preenchido pelo CEP.')
p.tabbar(1236,2); p.save('2-loja')

# ---------- 3 CARTAS ----------
p=Page('Wireframe 3 — Galeria de cartas e visualizador 3D (mobile)',1100,notes_w=330)
p.header(0); p.txt(14,72,'Galeria de cartas',16,True); p.txt(14,94,'115 cartas',11,c=DK)
p.rect(14,116,362,40,out=INK,r=20,fill=(255,255,255)); p.txt(34,136,'Buscar carta, raça ou categoria…',11,c=DK,anchor='lm')
x=14
for i,l in enumerate(['Todas','Guerreiros','Efeitos']): x=p.chip(x,166,l,i==0)
p.note(150,1,'Busca e filtros fixos no topo ao rolar.')
x=14
for i,l in enumerate(['Natal','1.0','1.1','1.2','1.3','Promo']): x=p.chip(x,204,l,False)
p.note(206,2,'Atalhos por expansão (rolagem horizontal).')
p.txt(14,252,'JOANO ESPECIAL DE NATAL  ·  7',12,True)
for r in range(3):
    for c in range(3): p.ph(14+c*122,276+r*212,114,197,'carta')
p.note(420,3,'3 colunas, proporção exata 5,8 × 10 cm. Toque abre o visualizador.')
p.tabbar(1036,1)
# visualizador (segunda tela)
ox=p.ox
p.rect(0,0,0,0)
p.txt(14,930,'',1)
p.save('3-cartas-a')
# tela do visualizador
q=Page('Wireframe 3 (cont.) — Visualizador 3D ao tocar numa carta',760)
q.rect(0,0,390,760,fill=(24,26,44),out=INK)
q.rect(330,16,44,44,out=(255,255,255),r=22,fill=(24,26,44)); q.txt(352,38,'X',14,True,(255,255,255),'mm')
q.ph(75,110,240,414,'CARTA 3D\n5,8×10',fill=(200,203,220))
q.txt(195,560,'Arraste: gira frente / verso',12,False,(220,222,240),'mm'); q.txt(195,584,'Toque duplo: amplia para ler',12,False,(220,222,240),'mm')
q.txt(195,640,'Sem menus. Só a carta e o botão fechar.',12,True,(255,255,255),'mm')
q.note(40,1,'Fechar sempre visível, 44 px.'); q.note(280,2,'Carta em tela quase cheia; gira com o dedo, mostra o verso.'); q.note(560,3,'Toque duplo amplia; arrasta para mover; toque duplo volta.')
q.save('3-cartas-b')

# ---------- 4 ONDE JOGAR ----------
p=Page('Wireframe 4 — Onde jogar (mobile 390 px)',1560)
p.header(0); p.txt(14,72,'Próximos campeonatos',16,True)
for i in range(2):
    y=104+i*236; p.ph(14,y,362,226,'CARTAZ DO POST'); p.rect(14,y+120,362,106,fill=(40,42,62),out=NAVY); p.ph(24,y+130,36,36,'logo'); p.txt(70,y+132,'SÁB 19/12 · 23H',9,True,RED); p.txt(70,y+148,'Campeonato de Joano',13,True,(255,255,255)); p.txt(70,y+168,'Local · cidade',10,c=(200,203,220)); p.btn(24,y+188,110,30,'Participar'); p.txt(150,y+203,'@loja',11,True,(255,255,255),'lm')
p.note(190,1,'Um cartaz por linha, informações sobre o degradê e botão Participar ao alcance do polegar.')
p.txt(14,590,'Lojas com Joano',16,True)
p.ph(14,620,362,260,'MAPA (6 pins)'); p.txt(14,888,'Toque num pin: nome, endereço e Como chegar',10,c=DK)
p.note(700,2,'Mapa com altura fixa; rolagem da página não é capturada (2 dedos para mover).')
for i in range(3):
    y=912+i*150; p.rect(14,y,362,138,out=RED,r=10,fill=(255,255,255)); p.ph(24,y+10,52,52,'logo'); p.txt(88,y+12,'BELÉM · PA',9,True,RED); p.txt(88,y+28,'Nome da loja',14,True); p.lines(24,y+74,330,2); p.btn(24,y+100,150,30,'Como chegar'); p.btn(186,y+100,150,30,'@instagram',False)
p.note(1000,3,'Card de loja com logo, endereço e 2 botões: Como chegar (abre o app de mapas) e Instagram.')
p.rect(14,1370,362,64,fill=NAVY,out=NAVY,r=8); p.txt(195,1402,'Sua loja não está aqui? Seja revendedor  →',12,True,(255,255,255),'mm')
p.tabbar(1496,4); p.save('4-onde-jogar')

a=Image.open('tools/out/wf/3-cartas-a.png'); b=Image.open('tools/out/wf/3-cartas-b.png')
W=a.size[0]+b.size[0]-60*S; H=max(a.size[1],b.size[1]); c=Image.new('RGB',(W,H),(236,237,242)); c.paste(a,(0,0)); c.paste(b.crop((int(30*S)-10,0,b.size[0],b.size[1])).resize(b.crop((int(30*S)-10,0,b.size[0],b.size[1])).size),(a.size[0]-int(0*S)-0,0)); c.save('tools/out/wf/3-cartas.png')
