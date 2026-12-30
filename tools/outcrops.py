"""Sculpted stone outcrops and crystal forms in the game's Y-up coordinates."""
from math import cos,sin,pi,tau,exp,sqrt
from pathlib import Path
from random import Random
import sys
import bmesh
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
import meshbench as bench
from meshbench import loft,finish,scene,export

rand=Random(58149).random
tints=['191929','342e3e','524756','766575','a08b92','c3b1a5',
       '384050','652337','ce4357','ed7345','ffaf50','ffe9b3']
bench.colours[:]=tints
for mat,c in zip(bench.metals,tints):
    mat.diffuse_color=tuple((int(c[j:j+2],16)/255)**2.2 for j in [0,2,4])+(1,)
    mat.metallic=.08
    mat.roughness=.74 if c in tints[:7] else .23
    mat.name='Stratum '+c

def save(name):
    finish(name)
    obj=scene.objects[name]
    i=len(scene.objects)-1
    obj.rotation_euler=(pi/2,0,0)
    obj.location=((i%3-1)*3.36,1.89-(i//3)*3.75,0)

def spur(x,z,r,h,tilt,seed,n=11):
    # Inclined bedding planes intersecting a jointed spine.
    rings=[]
    for t,k in [(0,1),(.19,.95),(.34,.764),(.402,.84),(.609,.668),
                (.68,.679),(.724,.537),(.84,.451),(.952,.29),(1,.143)]:
        ring=[]
        for j in range(n):
            a=tau*j/n
            chisel=.15*sin(3*a+seed)+.09*sin(5*a-seed+1.6*t)+.074*cos(8*a+seed)
            cut=.14*max(0,cos(4*a+t+seed))**6
            R=r*k*(1+chisel-cut+.139*(rand()-.5))
            X=R*cos(a)+x+h*t*tilt
            Z=R*sin(a)*.81+z+r*.14*t*sin(seed)
            beds=.061*sin(a*2+seed+t)+.025*sin(a*5+t*8)+.042*cos(a+seed)
            ring.append((X,h*(t-.04+beds*min(1,t*8)),Z))
        rings.append(ring)
    loft(rings,lambda j,k:1 if j in (3,6) else 4 if j>7 else 2+(k*3+j)%2,4)

spur(0,0,.788,1.8,.118,.42,23)
for j in range(10):
    a=2.4*j
    spur(.648*cos(a),.518*sin(a),.29+rand()*.18,.57+rand()*.85,
         .1*cos(a),j*.725)
save('Horn')

# Eroded columnar jointing with sloped fractured crowns and mineral bands.
for j in range(19):
    a=2.4*j
    d=.194*sqrt(j)
    phase=rand()*tau
    x,z=d*cos(a),d*sin(a)
    h=(1.23-.78*d)*(.73+.54*rand())
    r=.212+.05*rand()
    layers=[]
    for t,k in [(0,1.218),(.38,1.067),(.387,.957),(.481,1.026),(.722,.94),
                (.742,.887),(.754,.959),(.958,.954),(.979,.91),(1,.694)]:
        ring=[]
        for i in range(6):
            b=phase+tau*i/6
            R=r*k*(1+.063*cos(b*2+phase+t*1.031))
            y=t*h*(1+.041*cos(2*b+phase)+.023*sin(b+t))
            ring.append((x+R*cos(b)+y*.095,y-.046,z+R*sin(b)-y*.067))
        layers.append(ring)
    loft(layers,lambda i,k:1 if i==2 else 0 if i==5 else 4 if i>=8 else 2+(k+j)%2,4)
save('Jointed')

def stone(name,steps,pits,seed):
    bm=bmesh.new()
    bmesh.ops.create_icosphere(bm,subdivisions=steps,radius=1)
    bm.verts.ensure_lookup_table()
    bm.verts.index_update()
    bowls=[(Vector((x,y,z)).normalized(),r) for x,y,z,r in pits]
    for v in bm.verts:
        p=v.co
        x,y,z=p
        colat=y-.36*x+.057*sin(z*9+seed)
        radius=(.933+.053*sin(x*4.9+seed)*cos(z*5+y)
                +.077*cos(z*6.3+x*2.2)+.046*sin(y*8+z*3+seed)
                +.017*sin(x*18-z*7)*cos(y*17+seed))
        radius-=.073*exp(-336*(colat-.15)**2)
        for axis,r in bowls:
            d=(p-axis).length/r
            radius+=r*(.24*exp(-37*(d-.95)**2)-.68*max(0,1-d*d)**2)
        bench.verts.append(tuple(p*radius))
    for f in bm.faces:
        bench.faces.append(tuple(v.index for v in f.verts))
        c=f.calc_center_median()
        depth=min((c-a).length/r for a,r in bowls)
        bench.ids.append(0 if depth<.55 else 4 if depth<1.1 else 6 if c.z>.347 else 3)
    bm.free()
    save(name)

stone('Iron',4,[(.42,.25,.8,.421),(-.63,.28,.7,.286),(.12,-.46,.69,.199),
                (-.48,.21,-.61,.37),(.15,.71,-.1,.31),(.9,.05,.03,.32)],.318)
stone('Breccia',3,[(-.234,.45,.732,.51),(.79,-.32,-.691,.39),(-.7,.3,-.491,.31)],2.18)

# Six-sided quartz with a broken growth face, sharp terminal rhombohedra,
# smoky basal inclusions and a translucent-looking pair of bright edges.
def prism(x,z,h,r,a,d,phase,hot):
    layers=[]
    for t,k in [(0,.87),(.129,1),(.241,1),(.277,.973),(.293,1),
                (.594,.962),(.608,.91),(.627,.974),(.79,.931),(.831,.819),(.954,.315),(1,.062)]:
        ring=[]
        for j in range(6):
            b=j*pi/3+phase
            R=k*r*(1+.072*sin(j*3+phase))
            delay=(.034+.037*cos(phase))*sin(b*2+phase)+.017*(j%2)
            y=h*(t+delay*sin(pi*t)**.6)
            ring.append((x+y*cos(a)*d+R*cos(b),y+.127,z+y*sin(a)*d+R*sin(b)))
        layers.append(ring)
    def paint(i,k):
        if not hot:return 1+(k%3)
        if i in (4,7):return 11 if k%3==0 else 9
        if i>8:return 11 if k%3==1 else 8+k%3
        return 7 if i<3 else [8,7,9,10,8,7][k]
    loft(layers,paint,10 if hot else 1)
prism(0,0,.885,.128,.24,.049,.19,True)
for i in range(7):
    a=i*2.4
    prism(.098*cos(a),.098*sin(a),.273+.358*rand(),.047+.029*rand(),a,.213+.198*rand(),i*.71,True)
for i in range(14):
    a=i*2.4+.29
    prism(.178*cos(a),.178*sin(a),.085+.135*rand(),.042+.049*rand(),a,.372+rand()*.296,i*.53,i%4==2)
save('Geode')
export('outcrops')

# Keep the orbital belt meshes out of the free game bundle.
import json
out=bench.root/'src/refit/outcropsData.mjs'
head,raw=out.read_text().split('export const parts=')
parts=json.loads(raw.rstrip(';\n'))
orbital={k:parts.pop(k) for k in ['Iron','Breccia']}
out.write_text(head+'export const parts='+json.dumps(parts,indent=2)+';\n'
               +'export const orbital='+json.dumps(orbital,indent=2)+';\n')
