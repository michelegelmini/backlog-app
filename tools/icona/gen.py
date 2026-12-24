# proposte di icona per Backlog nello stile di easyPod: vetro, glow leggero, chiara/scura/tinted
defs='''<filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="9"/></filter>
<filter id="sh" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="7"/></filter>
<linearGradient id="rim" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".95"/><stop offset=".4" stop-color="#fff" stop-opacity=".14"/><stop offset=".8" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#fff" stop-opacity=".5"/></linearGradient>'''
def grad(i,a,b,c): return f'<linearGradient id="{i}" x2="0" y2="1"><stop stop-color="{a}"/><stop offset=".5" stop-color="{b}"/><stop offset="1" stop-color="{c}"/></linearGradient>'
COL=grad('g','#84efa8','#2fd36b','#17b552')+grad('b','#7fd0ff','#2aa8ff','#0d86ea')+grad('r','#ff8a80','#ff4b4b','#e8323c')+grad('o','#ffd08a','#ffa63d','#f07f12')+grad('p','#c99bff','#a45cff','#8538ee')
MONO=''.join(grad(i,'#fff','#e4e4e4','#bdbdbd') for i in 'gbrop')
def shell(k, glass, inner):
    bg={0:('#fff','#ebebf0'),1:('#26262b','#030304'),2:('#000','#000')}[k]
    gl=('#fff',.2,.05) if k else ('#7d7d92',.10,.24)
    s=f'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><defs>{defs}{MONO if k==2 else COL}<linearGradient id="bg" x2="0" y2="1"><stop stop-color="{bg[0]}"/><stop offset="1" stop-color="{bg[1]}"/></linearGradient><radialGradient id="top" cx=".5" cy="0" r=".75"><stop stop-color="#fff" stop-opacity="{.13 if k else .9}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><linearGradient id="glass" x2="0" y2="1"><stop stop-color="{gl[0]}" stop-opacity="{gl[1]}"/><stop offset="1" stop-color="{gl[0]}" stop-opacity="{gl[2]}"/></linearGradient><clipPath id="card"><rect width="200" height="200" rx="44"/></clipPath></defs><g clip-path="url(#card)"><rect width="200" height="200" fill="url(#bg)"/>'
    if k!=2: s+='<rect width="200" height="200" fill="url(#top)"/>'
    if glass:
        if k==0: s+=f'<g transform="translate(0 7)" opacity=".16" filter="url(#sh)">{glass("fill=\"#30304a\"")}</g>'+glass('fill="#f6f6f9"')
        s+=glass('fill="url(#glass)"')
    s+=f'<g filter="url(#glow)" opacity="{(.45,.75,.3)[k]}">{inner(True)}</g>{inner(False)}'
    if glass: s+=glass(f'fill="none" stroke="{"url(#rim)" if k else "#fff"}" stroke-width="1.8" opacity="{.85 if k else 1}"',1.8)
    return s+'</g></svg>'
def rimmed(shape):  # forma colorata + bordo di luce
    return lambda glow: ''.join(shape(c,f'fill="url(#{c})"',0)+('' if glow else shape(c,'fill="none" stroke="url(#rim)" stroke-width="1.3"',1.3)) for c in shape.cols)
def R(x,y,w,h,r): return lambda e,d=0: f'<rect x="{x+d/2}" y="{y+d/2}" width="{w-d}" height="{h-d}" rx="{r-d/2}" {e}/>'

# A: libreria, tre "libri/giochi" verticali (verde PC, blu PlayStation, rosso Nintendo), l'ultimo appoggiato
def A(c,e,d):
    x={'g':58,'b':86,'r':120}[c]; h={'g':92,'b':108,'r':96}[c]; rot=' transform="rotate(14 132 146)"' if c=='r' else ''
    return f'<rect x="{x+d/2}" y="{146-h+d/2}" width="{22-d}" height="{h-d}" rx="{7-d/2}" {e}{rot}/>'
A.cols='gbr'
# B: play dentro una capsula orizzontale (controller/schermo) con due puntini colorati
def B(c,e,d):
    if c=='o': return f'<path d="M{86+d} {78+d*.8} L{86+d} {122-d*.8} L{124-d*1.4} 100 Z" stroke-linejoin="round" {e}/>'
    x={'g':48,'b':152}[c]; return f'<circle cx="{x}" cy="100" r="{9-d/2}" {e}/>'
B.cols='gbo'
# C: coda "Up next": tre pillole orizzontali di lunghezza diversa
def C(c,e,d):
    y={'g':62,'b':91,'o':120}[c]; w={'g':104,'b':78,'o':56}[c]
    return f'<rect x="{48+d/2}" y="{y+d/2}" width="{w-d}" height="{20-d}" rx="{(20-d)/2}" {e}/>'
C.cols='gbo'
# D: stella del Wrap in una cornice di vetro (biglietto)
def D(c,e,d):
    import math
    pts=[]; R1,R2=40-d*.8,17-d*.5
    for i in range(10):
        a=-math.pi/2+i*math.pi/5; rr=R1 if i%2==0 else R2; pts.append(f'{100+rr*math.cos(a):.1f},{102+rr*math.sin(a):.1f}')
    return f'<polygon points="{" ".join(pts)}" stroke-linejoin="round" {e}/>'
D.cols='o'
P={'A':(None,A),'B':(R(26,56,148,88,44),B),'C':(R(30,40,140,120,30),C),'D':(R(40,44,120,116,26),D)}
for n,(g,f) in P.items():
    for k in range(3): open(f'{n}{k}.svg','w').write(shell(k,g,rimmed(f)))
html='<html><body style="margin:0;background:#888;font:600 22px -apple-system,Helvetica;color:#fff"><table cellpadding="14">'
names={'A':'A · Shelf (PC, PlayStation, Nintendo)','B':'B · Play (games + films)','C':'C · Up next (the queue)','D':'D · Wrap star'}
for n in P: html+=f'<tr><td>{names[n]}</td>'+''.join(f'<td><img width="200" src="{n}{k}.svg"></td>' for k in range(3))+'</tr>'
open('grid.html','w').write(html+'<tr><td></td><td>Light</td><td>Dark</td><td>Tinted</td></tr></table></body></html>')
