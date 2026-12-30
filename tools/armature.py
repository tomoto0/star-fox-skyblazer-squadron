"""Flight 35. Blender fabrication masters for moving bearings and flight hardware."""
from math import tau,sin,cos
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from meshbench import loft,plate,pin,band,finish,export,scene

def save(name):
    finish(name,1.13)
    ob=scene.objects[name]
    ob.rotation_euler=(tau/4,0,0)
    ob.location=(3.8*((len(scene.objects)-1)%3-1),3.4*((len(scene.objects)-1)//3-.5),0)

def duct(x,y,r,z,height,count):
    pin((x,y,z),(x,y,z+.08*height),r,0,n=24)
    band(z,r,.154*r,.42*height,2,3,24,x=x,y=y)
    for i in range(count):
        a=i*tau/count
        rings=[]
        for j in range(4):
            t=j/3
            turn=a+.47*t
            d=(.227+.632*t)*r
            rings.append([(x+cos(turn+k*.812/count)*d,y+sin(turn+k*.812/count)*d,
                           z+height*(.28+.071*k+.27*b)) for k,b in [(-1,0),(1,0),(1,1),(-1,1)]])
        loft(rings,lambda j,k:3 if k==2 else 1 if k==0 else 8,1)
    pin((x,y,z),(x,y,z+.67*height),r*.34,5,r*.24,16,3)
    pin((x,y,z+.65*height),(x,y,z+.77*height),r*.154,0,n=8)

def case(w,h,d):
    plate([(-w,-.46*h),(-.74*w,-h),(.71*w,-h),(w,-.58*h),
           (w,.47*h),(.67*w,h),(-.81*w,h),(-w,.68*h)],'z',0,d,8,1,.13)

# Curved rotor shrouds. A relief cut lets the old aiming light show through.
for i in range(8):
    a=i*tau/8
    band(.0,1.169,.261,.12,1,8,7,a+.026,.732)
    band(.126,1.104,.106,.056,2,7 if i%2 else 5,5,a+.061,.61)
    for j in range(2):
        b=a+.118+.52*j
        x,y=1.025*cos(b),1.025*sin(b)
        pin((x,y,.077),(x,y,.218),.048,0,.039,6,4)
    # Recessed curved bronze cooling tubes inside the outer shoulders.
    band(.078,.956,.033,.076,5,6,6,a+.049,.685)
save('Raceway')

# A right-handed stack. Reflection in X produces the port-side assembly.
case(1.33,.702,.53)
plate([(-1.24,-.39),(-.94,-.593),(.855,-.593),(1.19,.364),
       (1.03,.536),(-1.126,.536)],'z',.275,.11,0,2)
duct(-.618,.002,.513,.333,.36,11)
for i in range(7):
    x=-.062+i*.145
    h=.48-.036*max(0,i-3)
    plate([(x,-h),(x+.067,-h),(x+.332,h),(x+.22,h)],'z',.375,.242,
          3 if i%3==1 else 8,1)
for s in (-1,1):
    y=s*.621
    pin((-.942,y,.284),(.962,y,.284),.069,5,n=10)
    for j in range(6):
        x=-.89+.351*j
        pin((x,y,.284),(x+.078,y,.284),.087,2,n=9)
    for x in (-1.189,1.128):
        pin((x,s*.406,.19),(x,s*.406,.371),.083,1,n=6,cap=4)
save('Recuperator')

case(1.24,.457,.328)
for x in (-.686,.686):
    band(.161,.364,.096,.129,1,3,18,x=x)
    pin((x,0,.081),(x,0,.394),.239,2,.184,16,5)
    pin((x,0,.392),(x,0,.44),.122,0,.091,6,3)
    for j in range(6):
        a=j*tau/6
        u,v=x+.296*cos(a),.296*sin(a)
        pin((u,v,.27),(u,v,.331),.031,0,n=6)
for i in (-1,0,1):
    y=i*.159
    pin((-.528,y,.199),(.537,y,.199),.068,5 if i==0 else 3,n=9)
    pin((-.312,y,.199),(-.043,y,.199),.083,0,n=9)
    pin((-.047,y,.199),(.012,y,.199),.093,6,n=9)
save('Trunnion')

# Airframe cheek equipment, optical horizon sensors on a stepped plinth.
case(.768,.46,.367)
plate([(-.776,.128),(-.47,-.416),(.061,-.39),(.057,.432),(-.494,.432)],'z',.199,.191,7,2)
for x,y,r in [(.347,.016,.323),(-.237,.025,.201)]:
    pin((x,y,.156),(x,y,.389),r,0,r*.89,12)
    band(.371,.934*r,r*.24,.121,1,3,12,x=x,y=y)
    pin((x,y,.364),(x,y,.445),r*.676,10,r*.542,12,11)
    pin((x-.04,y+.034,.44),(x-.04,y+.034,.473),r*.236,11,n=8,cap=4)
for i in range(3):
    y=-.191+.153*i
    pin((-.55,y,.261),(-.55,y,.343),.037,0,n=6,cap=5)
save('Parallax')

# A low drag engine saddle with exposed lines and a divided ram intake.
plate([(-.456,-.71),(-.18,-1.16),(.239,-1.16),(.465,-.64),
       (.37,.94),(.116,1.323),(-.31,1.15)],'y',0,.33,8,2,.15)
for s in (-1,1):
    x=.372*s
    pin((x,.157,-.73),(x,.157,.823),.041,5,n=6)
    for z in (-.61,.237,.701):
        pin((x,.157,z),(x,.157,z+.072),.057,2,n=6)
for i in range(6):
    z=-.655+i*.209
    plate([(z,.119),(z+.148,.132),(z+.131,.216),(z-.025,.298)],'x',0,.56,1 if i!=1 else 6,3,.11)
plate([(-.304,.641),(.32,.641),(.09,1.226),(-.248,1.026)],'y',.149,.183,7,1)
save('Bleed')
# The Warden's two dishes rotate on one yoke. The elliptical petals
# are closed shells with an offset back skin and a shared feed truss.
for j in range(14):
    a=tau*j/14
    ribs=[]
    for k in range(4):
        t=a+(k/3-.5)*tau/14*.959
        section=[]
        for r in [.147,.343,.589,.791,.945]:
            section.append((r*cos(t),r*sin(t),.27*r*r-.239))
        ribs.append(section+[(x,y,z-.043) for x,y,z in reversed(section)])
    loft(ribs,lambda i,k: (8 if j%2 else 3) if k<4 else (7 if k==4 else 1),2)
    pin((.132*cos(a),.132*sin(a),-.276),(.938*cos(a),.938*sin(a),-.048),.026,2,n=6)
band(-.08,.992,.065,.129,1,5,42)
pin((0,0,-.376),(0,0,-.141),.208,2,.173,14,0)
for k in range(3):
    a=tau/3*k
    pin((.93*cos(a),.93*sin(a),.008),(.071*cos(a),.071*sin(a),.555),.025,5,n=7)
pin((0,0,.454),(0,0,.623),.127,0,.113,10,11)
band(.511,.146,.047,.063,1,6,14)
save('Petal')
export('armature', palette=False)
