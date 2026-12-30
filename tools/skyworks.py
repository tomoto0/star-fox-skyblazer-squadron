"""Flight 37. Blender source for unfolding weapon fairings and skyline models."""
from math import sin, cos, tau, pi
import sys
from pathlib import Path
from random import Random
import bpy
from mathutils import Euler
sys.path.insert(0, str(Path(__file__).resolve().parent))
import meshbench as bench
from meshbench import loft, plate, pin, band, scene

groups = {}


def save(name, group='Weapons', angle=0):
    bench.finish(name)
    obj = scene.objects[name]
    if group not in groups:
        groups[group] = bpy.data.collections.new(group)
        scene.collection.children.link(groups[group])
    scene.collection.objects.unlink(obj)
    groups[group].objects.link(obj)
    i = len(scene.objects)-1
    bounds = [max(v.co[k] for v in obj.data.vertices) for k in range(3)]
    floor = [min(v.co[k] for v in obj.data.vertices) for k in range(3)]
    scale = 3.35/max(a-b for a,b in zip(bounds,floor))
    obj.scale *= scale
    obj.rotation_euler.y = angle
    x,y,z = [(a+b)*.5*scale for a,b in zip(bounds,floor)]
    obj.location = ((i%4-1.5)*4.45-x*cos(angle)-z*sin(angle),
                    6-4*(i//4)-y,x*sin(angle)-z*cos(angle))


def drum(y, h, radius, c, top=None, sides=12, cap=None):
    pin((0,y,0),(0,y+h,0),radius,c,top,sides,cap)


def rim(y, r, w, h, c, n=20):
    loft([[(u*cos(t*tau/n),v,u*sin(t*tau/n))
           for u,v in [(r-w,y),(r,y),(r,y+h),(r-w,y+h)]]
          for t in range(n+1)],c)


def skin(points, c, z, thickness, side=1):
    plate(points,'z',z,thickness,c,side,.1)


# Each shoe hinges at its root. Local X points radially outward from
# the muzzle. Matching pivot placement lets the game reuse one rig.
for key, profile, sweep in [
    ('Hydrofoil',[(0,.21),(.31,.41),(.72,.37),(1.37,.17),(1.68,.035)],.57),
    ('Scissor',[(0,.21),(.34,.46),(.84,.35),(1.02,.23),(1.61,.054)],-.33),
    ('Inductor',[(0,.265),(.24,.393),(.81,.399),(1.18,.31),(1.32,.272)],.082)
]:
    def arc(x):return sweep*(x/1.68)**2
    rings=[]
    for x,r in profile:
        skew=arc(x)
        z=.14*x+.117*sin(1.9*x)
        rings.append([(x,skew+y*r,z+d*(.16-.052*x)) for y,d in
                      [(-.67,-1),(.67,-1),(1,-.4),(.92,.52),(.59,1),(-.72,1),(-1,.39),(-1,-.52)]])
    loft(rings,lambda i,k:5 if i==1 else 7 if k in (3,4) else 3 if k in (2,5) else 1,2)
    for i in range(1,4):
        u,v=profile[i][0],profile[i+1][0]
        for s in [-1,1]:
            def edge(t):
                x=u+(v-u)*t
                y=arc(x)+s*.55*(profile[i][1]*(1-t)+profile[i+1][1]*t)
                return (x,y,.089*x+.117*sin(x*1.9)+.152)
            pin(edge(.014),edge(.98),.039,11 if s>0 else 2,.029,6)
    pin((.097,0,-.19),(.097,0,.233),.194,0,n=12,cap=5)
    pin((.097,0,.2),(.097,0,.26),.119,5,n=8,cap=3)
    if key=='Inductor':
        for i in range(4):
            x=.436+i*.179
            pin((x,-.211,.31),(x,.179,.377),.059,2 if i!=3 else 5,n=5)
    if key=='Scissor':
        skin([(.281,-.115),(.503,-.421),(1.168,-.638),(.716,-.248)],8,.153,.193,5)
    save(key)

# Thin fairing with a recessed heat sink. The pin sits on the outboard
# face of the gun housing. A mirrored pair fits every interceptor.
loft([[(x+u*r,y*h,z) for u,y in [(-1,-.6),(-.42,-1),(.65,-.8),(1,-.24),
                                (.83,.72),(-.11,1),(-1,.69)]]
      for z,x,r,h in [(.39,0,.31,.33),(-.48,.146,.421,.67),(-1.46,.248,.367,.499),
                       (-2.21,.28,.192,.345),(-2.73,.146,.096,.118)]],
     lambda i,k:7 if k in (2,3) else 5 if i==1 else 8 if k==4 else 2,1)
pin((0,-.488,0),(0,.488,0),.206,1,n=7,cap=5)
pin((.177,.411,-.329),(.318,.174,-2.433),.072,11,.031,5)
for j in range(3):
    z=-.68-j*.245
    pin((.565,-.379+j*.041,z),(.57,.285,z-.137),.073,1,n=5)
save('Shroud',angle=-1.12)

# Convex range finder with a segmented bronze eyebrow and blue optic.
skin([(-.71,-.4),(-.536,.435),(.291,.795),(.714,.495),(.79,-.443),(-.17,-.72)],7,0,.41)
pin((0,0,.141),(0,0,.42),.639,1,.527,14)
band(.375,.514,.143,.146,5,3,14)
pin((0,0,.385),(0,0,.574),.333,2,.232,10,11)
for k in range(3):
    band(.143,.715,.13,.17,2,8,6,k*tau/3+.04,1.786)
save('Finder')

# Navigation lighthouse. Alternating masonry bands, lookout, caged
# Fresnel lens and two courses of rails. All heights are local to the rock.
for y,h,r,q,c in [(0,.155,.477,.445,1),(.155,.154,.446,.325,2),
                  (.309,.591,.326,.26,4),(.9,.256,.26,.228,7),
                  (1.156,.423,.228,.189,4),(1.579,.234,.19,.167,7),
                  (1.813,.154,.18,.319,1),(1.967,.046,.348,.348,3),
                  (2.013,.286,.187,.187,11),(2.299,.047,.264,.254,0),
                  (2.346,.151,.257,.057,7),(2.49,.244,.031,.014,3)]:
    drum(y,h,r,c,q,16)
for h in [2.059,2.166]:rim(h,.337,.022,.018,3)
for i in range(12):
    x,z=cos(tau*i/12),sin(tau*i/12)
    pin((x*.328,1.984,z*.328),(x*.328,2.18,z*.328),.009,3,n=4)
    if i%2:continue
    pin((x*.198,2.012,z*.198),(x*.198,2.307,z*.198),.022,2,n=5)
    pin((x*.42,.081,z*.42),(x*.263,.831,z*.263),.063,2,.028,5)
    for j in range(2):
        r=.291-j*.078
        pin((x*r,.573+j*.71,z*r),(x*r,.731+j*.71,z*r),.032,0,n=5)
save('LanternHouse','Outposts')

# Water bridge. The empty opening is framed by individual voussoirs.
for i in range(13):
    a=i*pi/13+.005
    b=(i+1)*pi/13-.005
    q=1.037 if i==6 else .96
    skin([(cos(t)*r,.333+sin(t)*r) for r,t in [(.703,a),(.709,b),(q,b),(q,a)]],
         8 if i%3 else 3,0,.356 if i==6 else .327,1)
for s in [-1,1]:
    for j in range(4):
        x=s*(.841-.053*j)
        y=.34+.185*j
        w=(.122,.149,.198,.266)[j]
        skin([(x-w,y),(x+w,y),(x+w,y+.196),(x-w,y+.196)],2 if j%2 else 8,0,.24)
    skin([(s*.64,-.22),(s*.954,-.22),(s*.965,.397),(s*.715,.397)],1,0,.392)
    for j in range(3):
        y=1.128+.091*j
        skin([(-.975,y),(.975,y),(.975,y+.093),(-.975,y+.093)],5 if j==1 else 8,s*.098,.144)
save('Aqueduct','Outposts',-.26)

# An off-axis, cleft chimney with glowing fractures and a recessed throat.
rng=Random(4881)
for j in range(11):
    a=tau*j/11
    height=.83+rng.random()*.24
    loft([[(r*cos(t),height*y,r*sin(t)) for r,t in [
        (q-.21,a+.028),(q-.21,a+.535),(q,a+.51),(q,a+.039)]]
        for q,y in [(.678,0),(.46,.37),(.445,.72),(.348,.857),(.375,1)]],
        lambda i,k:10 if k==0 else 1 if i==3 else 2,0)
drum(.14,.608,.433,11,.288,18,11)
drum(.722,.171,.278,0,.184,18,6)
save('Fumarole','Outposts')

# Broken sandstone obelisks. Cornices and the inset solar inlay follow
# the taper. Chip each of the four shoulders separately.
for j in range(2):
    rings=[]
    for i,(y,q) in enumerate([(0,.31),(.112,.31),(.162,.249),(.374,.213),
                             (.407,.223),(.436,.205),(.87,.167),(.917,.205),
                             (.936,.177),(.956,.196),(1,.188),(1.224,.014)]):
        if j and i>=9:break
        row=[]
        for x,z in [(-1,-.74),(-.68,-1),(.62,-1),(1,-.63),(1,.76),(.74,1),(-.67,1),(-1,.69)]:
            chip=y-(rng.uniform(.015,.113) if j and i==8 else rng.random()*.011)
            q0=q*(.945+rng.random()*.074)
            row.append((q0*x,chip,q0*z))
        rings.append(row)
    loft(rings,lambda i,k:5 if i in (2,5,8) else 3 if k%2 else 8,2)
    for s in [-1,1]:
        pin((s*.094,.238,.259),(s*.083,.857,.166),.019,5,.013,5)
    for i in range(5):
        h=.488+i*.071
        z=.213-(h-.436)*.091
        skin([(-.055,h),(0,h+.057),(.055,h),(.02,h+.005),(0,h+.029),(-.02,h+.005)],
             11 if i==2 else 1,z,.029)
    save('Broken' if j else 'Obelisk','Outposts',-.39)

# Cleaved ice garden. Keep the small needles attached to the central bed.
for j in range(9):
    a=tau*j/8
    d=.382 if j<8 else 0
    H=.56+rng.random()*.78 if j<8 else 1.779
    r=.121+rng.random()*.122 if j<8 else .375
    lean=.283 if j<8 else -.1
    facets=[]
    for y,q in [(0,1.178),(.19,.974),(.71,.794),(.85,.701),(1,.047)]:
        rim0=[]
        for i in range(6):
            t=tau*i/6+.66*a
            x,z=cos(t),sin(t)
            rim0.append(((d+lean*y)*cos(a)+x*r*q,y*H+.22*q*r*z,(d+lean*y)*sin(a)+z*r*q))
        facets.append(rim0)
    loft(facets,lambda i,k:11 if i==4 and k in (0,3) else 4 if k==1 else 8 if k==5 else 3,4)
save('Selenite','Outposts')

# One trussed sector spans 22.5 degrees. Small gaps between deck panels
# reveal the underframe when viewed edge-on.
for n in range(4):
    a=-pi/16+n*pi/32
    b=a+pi/32
    def segment(r,t,z):return (cos(t)*r,sin(t)*r,z)
    for i,r in enumerate([.905,1.057]):
        for z in [-.042,.042]:
            pin(segment(r,a,z),segment(r,b,z),.012,3 if i else 2,n=5)
    pin(segment(.905,a,.04),segment(1.057,b,.04),.0093,5,n=4)
    pin(segment(1.057,a,.04),segment(.905,b,.04),.0093,3,n=4)
    pin(segment(.905,a,.041),segment(.905,b,-.041),.0088,1,n=4)
    x=[segment(r,t,0)[:2] for r,t in [(.946,a+.004),(1.043,a+.004),(1.043,b-.004),(.946,b-.004)]]
    skin(x,8 if n!=1 else 7,-.039,.031,2)
    pin(segment(.919,a,.05),segment(.919,b-.006,.05),.0083,11,n=5)
for r in [.906,1.054]:
    pin((r,0,-.087),(r,0,.11),.043,1,.038,8,5)
    pin((r,0,.08),(r,0,.118),.021,11,n=6)
save('Truss','Framework')

for s in [-1,1]:
    for i in range(3):
        x=.132+i*.237
        skin([(x*s,-.626),((x+.217)*s,-.626),((x+.217)*s,.626),(x*s,.626)],
             1,-.004,.063)
        for k in range(5):
            y=-.587+k*.242
            skin([((x+.015)*s,y),((x+.203)*s,y),((x+.203)*s,y+.215),((x+.015)*s,y+.215)],
                 7 if (i+k)%3 else 8,.034,.016)
    pin((0,.032,0),(s*.864,.032,0),.036,3,n=5)
pin((0,-.812,0),(0,.812,0),.052,5,n=6)
save('Collector','Framework')

for i in range(8):
    a=tau*i/8
    x,z=cos(a),sin(a)
    pin((.173*x,.178,.173*z),(.091*x,1.102,.091*z),.045,2,.028,6)
    pin((.164*x,.4,.164*z),(.101*x,.899,.101*z),.016,11,n=5)
drum(.04,.335,.213,3,.168,8)
drum(.364,.648,.128,1,.083,8)
drum(1.001,.082,.16,5,.138)
drum(1.078,.09,.102,11,.088)
drum(1.161,.46,.058,3,.012,8)
save('Spires','Framework',.21)

# Half crown sector of a broken sun dial with an inset bronze ridge.
for i in range(6):
    a=i*tau/24
    b=a+.245
    for r,q,z,c in [(.808,1.,0,8),(.816,.844,.078,5),(.955,.982,.079,3)]:
        skin([(t*cos(k),t*sin(k)) for t,k in [(q,a),(q,b),(r,b),(r,a)]],c,z,.108 if r<.81 else .061)
    t=a+.088
    pin((.911*cos(t),.911*sin(t),.035),(.911*cos(t),.911*sin(t),.147),.036,11,n=5)
save('Solstice','Framework')

# Split-tip rudder. A slightly raked airfoil, with a raised signal strip
# and an inset carbon root. The mounting chord sits on the existing tip.
loft([[(u*w,y,z+v*d) for u,v in [(0,-1),(.88,-.64),(1,.12),(.37,1),(-.69,.62),(-1,-.51)]]
      for y,w,z,d in [(-.08,.124,0,.318),(.176,.127,.049,.35),
                      (.548,.087,.287,.292),(1.091,.06,.671,.18),(1.18,.037,.731,.13)]],
     lambda j,k:1 if j==1 else 4 if j==4 else 7 if k in (1,4) else 2,8)
for s in [-1,1]:
    plate([(.054,.257),(.346,.304),(.679,.826),(.519,.84)],'x',.087*s,.043,8,5)
save('Rudder',angle=-1.05)

for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        s=area.spaces.active
        s.shading.type='SOLID'
        s.shading.color_type='MATERIAL'
        s.overlay.show_overlays=False
        r=s.region_3d
        r.view_location=(0,0,0)
        r.view_rotation=Euler((.229,-.191,.013)).to_quaternion()
        r.view_perspective='ORTHO'
        r.view_distance=16
bench.export('skyworks')
