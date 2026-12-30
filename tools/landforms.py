"""Flight 38. Fractured rocks, calving ice and coastal shelves in Blender."""
import json
import sys
from math import cos, sin, tau, sqrt, pi, exp
from pathlib import Path
from random import Random
import bpy
sys.path.insert(0, str(Path(__file__).resolve().parent))
import meshbench as bench
from meshbench import scene, loft


# Each stratum can be recoloured for the host bed at placement time.
inks = ['191822','343139','585355','866c55','b98757','ebc181',
        '284333','536839','8b9d47','14648d','62c5dd','eefbff']
bench.colours[:] = inks
for m, c in zip(bench.metals, inks):
    m.name = 'Bed ' + c
    m.diffuse_color = tuple((int(c[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
    m.roughness = .34 if c in inks[9:] else .88
    m.metallic = 0
rng = Random(31234)
U = rng.uniform
collections = {}


def save(key, family):
    bench.finish(key)
    ob = scene.objects[key]
    if family not in collections:
        collections[family] = bpy.data.collections.new(family)
        scene.collection.children.link(collections[family])
    scene.collection.objects.unlink(ob)
    collections[family].objects.link(ob)
    j = len(scene.objects)-1
    ob.location = (3.3*(j%4-1.5), (1-j//4)*3.41, 0)
    ob.rotation_euler = (pi/2, 0, .23*(-1)**j)


def body(x,z,y,rx,rz,h,pattern,n,seed,tilt,lean,paint,crown,power=.76):
    # A shared strike across beds and independent chipped edges. Broad
    # planar facets end in narrow ledges rather than uniformly round rings.
    def squish(v):
        return (abs(v)**power)*(1 if v>0 else -1)
    shift = U(0,.55)
    form = []
    for i in range(n):
        a = tau*(i+U(-.16,.16))/n+shift
        chip = .944+.063*cos(3*a-seed)+.068*sin(5*a+seed)-.126*max(0,cos(4*a+seed))**8
        form.append((squish(cos(a))*chip,squish(sin(a))*chip,U(-.05,.039),a))
    layers = []
    for t,w in pattern:
        ring = []
        for u,v,b,a in form:
            f = w*(1+.041*sin(3*a+seed+6*t)+.026*cos(a*7-5*t)+U(-.018,.021))
            X = f*u+lean*t
            Z = f*v+.058*t*sin(t*6+seed)
            Y = t+tilt*(X+.43*Z)+b+.026*sin(a*2+seed+3*t)
            ring.append((x+rx*X,y+h*Y,z+rz*Z))
        layers.append(ring)
    loft(layers,paint,crown)


# Split sea slate: flake edges present a broken face to the surf.
for i in range(5):
    t = i-2
    body(t*.314,-.032*i,-.21,.295,.62-.051*abs(t),.43+.28*cos(t*.92),
         [(0,.82),(.43,1),(.72,.94),(.81,.8),(.94,.91),(1,.65)],
         8,i,.18,-.37,lambda j,k:0 if j==1 else 1 if j==3 else 2+(k%3==0),3)
save('Littoral','Shore')

# The dark undercut reaches back into the bank. Patches of turf overhang
# the forward lip. Local +Z is outward towards the falling stream.
for i in range(3):
    body((i-1)*.49,0,-.58+.084*i,.567,.91,.79+.11*cos(i*2),
         [(0,.42),(.31,.67),(.53,.64),(.76,.92),(.84,1),(.96,.9),(1,.77)],
         11,i,.067,.047,lambda j,k:6 if j>4 and k%4 else 1 if j<4 else 2,7)
for i in range(8):
    body(.71-.201*i,.64+.091*sin(i*1.91),-.06,.142,.21,.26+.22*sin(i*4)**2,
         [(0,.53),(.4,1),(.78,.88),(1,.59)],6,i,.057,.38,lambda j,k:6 if j<2 else 7,8)
save('MossShelf','Shore')

# Scattered river cobbles with fractures and pale exposed abrasion faces.
for i in range(8):
    a, d = i*2.4, .248*sqrt(i)
    w = .43-.031*i
    body(cos(a)*d,sin(a)*d*.69,-.22,w,w*.9,.37+.49*(1-d),
         [(0,.85),(.48,1),(.82,.81),(1,.34)],7,i,.185,.2,lambda j,k:1 if j==1 else 2+k%2,3)
save('Shingle','Shore')

# Leaning groups of wind-eroded sandstone. The notch runs through the cap.
for i in range(4):
    body((i-1.5)*.373,.166*sin(i*4),-.42,.331,.724,.66+.29*sin(i*2.76)**2,
         [(0,.94),(.24,1),(.48,.8),(.57,.95),(.68,.83),(.73,.69),(.87,1),(.96,.97),(1,.71)],
         10,i,.054,.12,lambda j,k:[0,2,3,2,4,3,1,4,5,4][j],5)
save('Caprock','Desert')
for i in range(3):
    x = [-.12,.44,-.46][i]
    body(x,.19*sin(i*2),-.18,.39-.06*i,.41-.063*i,1.41-.313*i,
         [(0,1),(.19,.81),(.31,.85),(.37,.74),(.57,.64),(.69,.36),
          (.73,.39),(.75,.71),(.83,.96),(.946,.76),(1,.46)],10,3*i,.046,.34,
         lambda j,k:2 if j in (2,6) else 5 if j in (3,8) else 3+k%2,5)
save('Pedestal','Desert')

for i in range(11):
    s = i*2.4
    d = sqrt(i)*.254
    r = .39-.024*i
    body(d*cos(s),.68*d*sin(s),-.14,r,r*.74,.29+.57*(1-d),
         [(0,.9),(.48,1),(.71,.71),(.83,.84),(1,.45)],6,i,.12,.23,
         lambda j,k:1 if j==1 else 2 if j==3 else 3,4)
save('Talus','Desert')

# Contraction joints in basalt prisms, with staggered, fractured heads.
for i,(x,z) in enumerate([(0,0)]+[(.54*cos(k*tau/6),.51*sin(k*tau/6)) for k in range(6)]):
    body(x,z,-.25,.296,.299,1.38 if not i else U(.43,1.15),
         [(0,1),(.32,.96),(.48,.95),(.50,.86),(.52,.965),(.85,.96),(.97,.93),(1,.81)],
         6,i,.086,.33,lambda j,k:0 if j==3 else 3 if j==7 else 1+k%2,2,1)
save('Pipes','Volcanic')
for i in range(7):
    body((i-3)*.223,.08*cos(4*i),-.24,.247,.44,.69+.33*cos(i*1.34),
         [(0,1),(.61,.93),(.84,.76),(1,.43)],7,i,.123,-.67,
         lambda j,k:0 if j==1 else 2 if k%2 else 1,3)
save('BasaltLip','Volcanic')

# Vertical crevasses split the terminus. Snow bridges only the top few
# percent. Deep faces, transmitted blue and snow use separate paint slots.
for i in range(6):
    body((i-2.5)*.292,.13*sin(i*2.3),-.33,.215,.42+.17*sin(i)**2,.81+.59*sin(i*2.04)**2,
         [(0,1),(.52,.83),(.81,.66),(.91,.69),(.935,.74),(.98,.66),(1,.48)],
         8,i,.105,.6*sin(2.81*i),lambda j,k:11 if j>=5 else 10 if j>=3 and k%3 else 9,11)
save('Seracs','Glacier')
for i in range(7):
    a, d = i*2.4, sqrt(i)*.29
    r = .4-.032*i
    body(d*cos(a),d*sin(a)*.73,-.33,r,r*.91,.47+.54*(1-d),
         [(0,.8),(.58,1),(.87,.75),(.94,.74),(1,.6)],6,i,.182,.27,
         lambda j,k:9 if j==1 else 10 if j<4 else 11,11)
save('Growlers','Glacier')

# Pressure fins rise from the lee of an ice raft.
for i in range(9):
    x = (i-4)*.21
    body(x,.12*cos(5*i),-.216,.14,.39,.44+.66*cos(x*3.1)**2,
         [(0,1),(.36,.94),(.68,.82),(.89,.54),(1,.28)],6,i,.169,.86,
         lambda j,k:9 if j<2 else 10 if j<4 else 11,11)
save('Fins','Glacier')

# A compact impact breccia with a tilted rim, central bowl and radial ejecta.
rim = []
for r,h in [(.53,-.69),(.84,-.42),(1,-.04),(.89,.29),(.71,.57),(.49,.68),
            (.435,.78),(.36,.74),(.32,.56),(.203,.388),(.09,.334)]:
    row = []
    for i in range(19):
        a = i*tau/19
        f = r*(1+.076*cos(5*a)+.1*sin(3*a)+U(-.04,.04))
        row.append((f*cos(a),h+.158*f*cos(a+.55)+r*.068*sin(a*7)+U(-.027,.027),.86*f*sin(a)))
    rim.append(row)
loft(rim,lambda j,k:4 if j in (6,7) else 0 if j>8 else 1+(k+j)%3,1)
for i in range(7):
    a = tau*i/7+.11
    body(.621*cos(a),.58*sin(a),.267,.17,.143,U(.245,.48),
         [(0,1),(.62,.87),(1,.51)],6,i,.14,.3,lambda j,k:1+k%3,3)
save('Impact','Orbital')
bench.export('landforms')

# Keep late-campaign meshes out of the free browser bundle.
out = bench.root/'src/refit/landformsData.mjs'
head, raw = out.read_text().split('export const parts=')
parts = json.loads(raw.rstrip(';\n'))
late = {k:parts.pop(k) for k in ['Seracs','Growlers','Fins','Impact']}
out.write_text(head+'export const parts='+json.dumps(parts,indent=2)+';\n'
               +'export const late='+json.dumps(late,indent=2)+';\n')
