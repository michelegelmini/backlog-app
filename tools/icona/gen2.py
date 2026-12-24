exec(open('gen.py').read().split("# A: libreria")[0])
# scaffale con custodie larghe (non barre), mensola di vetro, una custodia che cade
def case(x,w,h,rot,base=150):
    def f(c,e,d):
        r=f' transform="rotate({rot} {x+w} {base})"' if rot else ''
        return f'<rect x="{x+d/2}" y="{base-h+d/2}" width="{w-d}" height="{h-d}" rx="{5-d/2}" {e}{r}/>'
    return f
def label(x,w,h,rot,base=150,k=0):  # etichetta sul dorso
    r=f' transform="rotate({rot} {x+w} {base})"' if rot else ''
    return f'<rect x="{x+6}" y="{base-h+14}" width="{w-12}" height="9" rx="3" fill="#fff" opacity=".85"{r}/>'
def mk(cases, labels=False, plank=True, extra=''):
    def inner(glow):
        s=''
        for c,(x,w,h,rot) in cases.items():
            f=case(x,w,h,rot); s+=f(c,f'fill="url(#{c})"',0)
            if not glow: s+=f(c,'fill="none" stroke="url(#rim)" stroke-width="1.3"',1.3)+(label(x,w,h,rot) if labels else '')
        if plank and not glow: s+='<rect x="36" y="150" width="128" height="9" rx="4.5" fill="url(#glass)" stroke="url(#rim)" stroke-width="1.3"/>'
        return s+('' if glow else extra)
    return inner
V={
 '1':(None, mk({'g':(46,30,84,0),'b':(80,34,100,0),'r':(118,30,78,16)})),
 '2':(None, mk({'g':(46,30,84,0),'b':(80,34,100,0),'r':(118,30,78,16)},labels=True)),
 '3':(R(30,30,140,140,34), mk({'g':(50,28,80,0),'b':(82,32,96,0),'r':(118,28,74,16)},labels=True,plank=False)),
 '4':(R(30,30,140,140,34), mk({'g':(50,28,80,0),'b':(82,32,96,0),'o':(118,28,74,16)},labels=True,plank=False)),
}
for n,(g,f) in V.items():
    for k in range(3): open(f'S{n}{k}.svg','w').write(shell(k,g,f))
names={'1':'1 · Game cases on a glass shelf','2':'2 · Same, with spine labels','3':'3 · Cases in a glass cubby','4':'4 · Cubby, orange = films'}
html='<html><body style="margin:0;background:#888;font:600 22px -apple-system,Helvetica;color:#fff"><table cellpadding="14">'
for n in V: html+=f'<tr><td>{names[n]}</td>'+''.join(f'<td><img width="200" src="S{n}{k}.svg"></td>' for k in range(3))+'</tr>'
open('grid2.html','w').write(html+'<tr><td></td><td>Light</td><td>Dark</td><td>Tinted</td></tr></table></body></html>')
