exec(open('gen2.py').read().split("V={")[0])
f=mk({'g':(46,30,84,0),'b':(80,34,100,0),'r':(118,30,78,16)})
for k in range(3):
    s=shell(k,None,f)
    open(f'F{k}.svg','w').write(s.replace('rx="44"/></clipPath>','rx="0"/></clipPath>'))
    open(f'F{k}r.svg','w').write(s)
