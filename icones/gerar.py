from PIL import Image, ImageDraw, ImageFont
S=1024; K=3
RED=(225,29,46,255); WHITE=(255,255,255,255); DARK=(24,24,30,255)

def base(fundo, raio=230):
    im=Image.new("RGBA",(S*K,S*K),(0,0,0,0)); d=ImageDraw.Draw(im)
    if fundo: d.rounded_rectangle((0,0,S*K-1,S*K-1),radius=raio*K,fill=fundo)
    return im,d
def poly(d,pts,cor,r=30):
    P=[(x*K,y*K) for x,y in pts]; d.polygon(P,fill=cor)
    for x,y in P: d.ellipse((x-r*K,y-r*K,x+r*K,y+r*K),fill=cor)
    n=len(P)
    for i in range(n): d.line((*P[i],*P[(i+1)%n]),fill=cor,width=2*r*K)
def lin(d,a,b,w,cor):
    d.line((a[0]*K,a[1]*K,b[0]*K,b[1]*K),fill=cor,width=w*K)
    for x,y in (a,b): d.ellipse(((x-w/2)*K,(y-w/2)*K,(x+w/2)*K,(y+w/2)*K),fill=cor)
def saida(im,nome): im.resize((S,S),Image.LANCZOS).save(nome)

# A: seta feita de play virado para baixo + base, fundo vermelho
im,d=base(RED)
lin(d,(512,190),(512,400),96,WHITE)
poly(d,[(290,420),(734,420),(512,730)],WHITE,34)
lin(d,(300,850),(724,850),84,WHITE)
saida(im,"icones/A.png")

# B: fundo escuro, play vermelho dentro de círculo branco com seta
im,d=base(DARK)
d.ellipse((190*K,150*K,834*K,794*K),fill=RED)
poly(d,[(430,330),(430,614),(660,472)],WHITE,30)
lin(d,(512,830),(512,930),0,WHITE) if False else None
lin(d,(330,880),(694,880),70,RED)
saida(im,"icones/B.png")

# C: fundo branco com borda, círculo vermelho com play e selo de seta
im,d=base((255,255,255,255))
d.rounded_rectangle((8*K,8*K,(S-8)*K,(S-8)*K),radius=225*K,outline=(230,230,236,255),width=14*K)
d.ellipse((150*K,130*K,830*K,810*K),fill=RED)
poly(d,[(400,300),(400,640),(650,470)],WHITE,36)
d.ellipse((560*K,560*K,900*K,900*K),fill=DARK); d.ellipse((580*K,580*K,880*K,880*K),fill=WHITE)
lin(d,(730,620),(730,800),56,RED); lin(d,(730,830),(670,770),56,RED); lin(d,(730,830),(790,770),56,RED)
saida(im,"icones/C.png")

# D: tela de vídeo (retângulo arredondado branco) com play vermelho e seta embaixo
im,d=base(RED)
d.rounded_rectangle((170*K,170*K,854*K,640*K),radius=90*K,fill=WHITE)
poly(d,[(450,290),(450,520),(640,405)],RED,24)
lin(d,(512,690),(512,830),70,WHITE); lin(d,(512,860),(430,778),70,WHITE); lin(d,(512,860),(594,778),70,WHITE)
saida(im,"icones/D.png")

# E: círculo branco com play vermelho sobre fundo vermelho e seta saindo
im,d=base(RED)
d.ellipse((190*K,120*K,834*K,764*K),fill=WHITE)
poly(d,[(440,300),(440,584),(670,442)],RED,30)
lin(d,(512,800),(512,900),0,WHITE) if False else None
lin(d,(512,820),(512,930),0,WHITE) if False else None
saida(im,"icones/E.png")

# folha de contato
folha=Image.new("RGB",(5*300,330),(240,240,244)); f=ImageFont.load_default()
for i,n in enumerate("ABCDE"):
    t=Image.open(f"icones/{n}.png").resize((280,280),Image.LANCZOS)
    folha.paste(t,(i*300+10,10),t); ImageDraw.Draw(folha).text((i*300+130,300),n,fill=(0,0,0),font=f)
folha.save("icones/folha.png")

# F: grafite, círculo coral com play, seta grossa embaixo (ajuste sugerido na revisão)
CORAL=(255,77,94,255)
im,d=base(DARK)
d.ellipse((222*K,110*K,802*K,690*K),fill=CORAL)
poly(d,[(450,270),(450,530),(660,400)],WHITE,28)
lin(d,(512,730),(512,850),92,WHITE)
poly(d,[(372,800),(652,800),(512,950)],WHITE,30)
saida(im,"icones/F.png")
fol=Image.new("RGB",(700,300),(240,240,244)); x=10
for t in (256,128,64,32,16):
    s=im.resize((S,S),Image.LANCZOS).resize((t,t),Image.LANCZOS); fol.paste(s,(x,10),s); x+=t+14
fol.save("icones/tamanhos.png")

# G: C branco com seta esmeralda dentro (referência CLoader)
import math
EME=(225,29,46,255)
im,d=base(DARK)
cx,cy,Ro,W=482,512,335,140
Rc=Ro-W/2
d.arc(((cx-Ro)*K,(cy-Ro)*K,(cx+Ro)*K,(cy+Ro)*K),42,318,fill=WHITE,width=W*K)
for ang in (42,318):
    x=cx+Rc*math.cos(math.radians(ang)); y=cy+Rc*math.sin(math.radians(ang))
    d.ellipse(((x-W/2)*K,(y-W/2)*K,(x+W/2)*K,(y+W/2)*K),fill=WHITE)
lin(d,(548,370),(548,580),84,EME)
lin(d,(548,650),(470,572),84,EME); lin(d,(548,650),(626,572),84,EME)
saida(im,"icones/G.png")
fol=Image.new("RGB",(700,300),(240,240,244)); x=10
for t in (256,128,64,32,16):
    s2=im.resize((S,S),Image.LANCZOS).resize((t,t),Image.LANCZOS); fol.paste(s2,(x,10),s2); x+=t+14
fol.save("icones/tamanhos-G.png")
