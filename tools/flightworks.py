"""Flight 36. Shared airframe, vehicle, installation and tunnel masters.
Blender local +Y is game up, +Z is aft on a fighter and forward on a turret.
Run from the checkout with blender -b --python-exit-code 1 -P tools/flightworks.py.
"""
import sys
from math import cos, sin, pi, tau, sqrt
from pathlib import Path
from random import Random
import bpy
from mathutils import Euler
sys.path.insert(0, str(Path(__file__).resolve().parent))
import meshbench as bench
from meshbench import loft, pin, band, plate, scene

bpy.context.preferences.filepaths.save_version=0

sides=(-1,1)
groups={}
def save(name,group='Airframes',view='top'):
    bench.finish(name)
    ob=scene.objects[name]
    if group not in groups:
        groups[group]=bpy.data.collections.new(group)
        scene.collection.children.link(groups[group])
    scene.collection.objects.unlink(ob)
    groups[group].objects.link(ob)
    i=len(scene.objects)-1
    # Object transforms are preview-only. The exporter reads local vertices.
    ob.location=((i%6-2.5)*4.5,8-4*(i//6),0)
    # Present the featured surface to a camera looking down Blender Z.
    if view=='front':ob.rotation_euler=(pi/2,0,0)
    if view=='side':ob.rotation_euler=(0,-pi/2,0)
    ob.scale*=3.02/max(max(v.co[k] for v in ob.data.vertices)-min(v.co[k] for v in ob.data.vertices) for k in range(3))

def bevel(x,y,w,h,z,d,face,side=1,cut=.2,axis='z'):
    a,b=w/2,h/2
    u,v=a*(1-cut),b*(1-cut)
    plate([(i+x,j+y) for i,j in [(-a,-v),(-u,-b),(u,-b),(a,-v),(a,v),(u,b),(-u,b),(-a,v)]],
          axis,z,d,face,side,.115)

def bolt(x,y,z,r=.04,c=3):
    pin((x,y,z-.012),(x,y,z+.043),r,0,r*.86,n=6,cap=c)

def collar(z,r,lip,deep,metal,x=0,y=0,n=16):
    # A machined open bore with a step at the inner lip.
    band(z,r,lip,deep,1,metal,n,x=x,y=y)

# Elliptical windshield rabbets. Both rails follow the glass ellipsoid.
for z in [-.4,.44]:
    sections=[]
    for j in range(27):
        a=pi*j/26
        section=[]
        for offset,lift in [(-.052,-.019),(-.049,.016),(-.027,.037),(.027,.037),(.048,.016),(.052,-.019)]:
            r=.66*sqrt(1-((z+offset)/1.3728)**2)+lift
            section.append((.94*r*cos(a),.96*r*sin(a),z+offset))
        sections.append(section)
    loft(sections,lambda j,k: 5 if k==2 and j%8==1 else 2 if k==2 else 0,1)
for s in sides:
    rails=[]
    for j in range(15):
        z=-1.251+j*.178
        x=.615*sqrt(1-(z/1.38)**2)
        rails.append([(s*(x+i),y,z) for i,y in [(-.058,-.073),(.055,-.118),(.078,.048),(.052,.121),(-.048,.086)]])
    loft(rails,lambda j,k: 3 if k==2 else 9 if k==1 else 2,1)
    for z in [-.851,-.286,.21,.782]:
        x=s*.619*sqrt(1-(z/1.38)**2)
        pin((x,.05,z),(x,.149,z),.048,0,.037,7,5)
save('Canopy',view='front')

# Split-service dorsal spine with a recessed inspection fan and baffles.
bevel(0,0,.84,1.96,.021,.181,7,2,axis='y')
bevel(0,-.07,.691,1.742,.109,.068,0,9,axis='y')
for s in sides:
    x=.39*s
    pin((x,.093,-.733),(x,.128,.714),.051,2,n=8)
    for z in [-.62,.2,.59]:
        pin((x,.112,z),(x,.118,z+.073),.061,5,n=7)
for j in range(6):
    z=-.068+j*.151
    plate([(z,.102),(z+.126,.099),(z+.158,.158),(z+.016,.22)],'x',0,.53,8 if j==4 else 2,1)
for y,r,c in [(.128,.298,2),(.156,.257,0),(.185,.077,5)]:
    pin((0,y-.052,-.503),(0,y+.031,-.503),r,c,n=18)
for j in range(9):
    a=j*tau/9
    pin((.051*cos(a),.192,-.503+.051*sin(a)),(.224*cos(a+.37),.18,-.503+.224*sin(a+.37)),.026,3,.015,6)
save('Dorsal',view='front')

# An asymmetric shoulder intake and removable armour following the side jet.
loft([[(w*cos(i*tau/16),h*sin(i*tau/16),z) for i in range(16)]
      for z,w,h in [(-1.8,.281,.246),(-1.596,.372,.331),(-1.231,.427,.386),
                    (-.66,.471,.414),(.59,.481,.43),(1.26,.491,.438),
                    (1.471,.466,.401),(1.532,.425,.372)]],
     lambda j,k:1 if j==1 else (8 if j in (2,6) else 9 if k in (0,7) else 7),1)
pin((0,0,-1.869),(0,0,-1.719),.257,0,n=16)
for i in range(-2,3):
    y=i*.078
    pin((-.222,y,-1.877),(.222,y,-1.877),.022,3,n=6)
for s in sides:
    x=.273*s
    pin((x,.294,-.939),(x,.359,1.152),.042,3,n=7)
    for z in [-.827,.863]:
        pin((x,.325,z),(x,.333,z+.101),.062,5,n=7)
bevel(0,.04,.438,1.68,.408,.075,0,2,axis='y')
for i in range(9):
    z=-.702+i*.17
    plate([(z,.42),(z+.075,.426),(z+.132,.497),(z+.035,.502)],'x',0,.368,3 if i!=7 else 6,2)
save('Nacelle',view='front')

# Vectored nozzle shroud. The top and bottom lips leave a clear exhaust.
for i in range(12):
    a=tau*i/12
    strips=[]
    for z,r,b in [(-.53,.31,.22),(-.41,.365,.242),(.062,.39,.231),(.221,.351,.187)]:
        strips.append([(R*cos(a+d),R*sin(a+d),z) for R,d in [(r-.056,-b),(r,-b),(r+.027,0),(r,b),(r-.056,b)]])
    loft(strips,lambda j,k: 0 if k==4 else 7 if j==1 else 3 if i%3==0 else 2,5)
    bolt(.368*cos(a),.368*sin(a),.038,.029)
collar(-.294,.392,.058,.087,5,n=24)
save('Feather')

# Hero control spine and Vega's swept sensor blades.
plate([(-.59,-.078),(.76,-.078),(.746,.132),(.468,.358),(-.078,.315)],
      'x',0,.133,8,3,.061)
plate([(-.32,.002),(.709,.002),(.504,.19),(.018,.227)],'x',0,.147,7,9)
pin((0,.339,.36),(0,.352,.624),.047,2,n=7,cap=11)
save('Strake',view='side')

bevel(0,0,.35,2.06,.025,.29,7,2,axis='y')
for j in range(3):
    z=-.25+.281*j
    plate([(z,.142),(z+.154,.124),(z+.351,.36),(z+.11,.308)],'x',0,.162,2,7)
pin((0,.068,-.71),(0,.068,-1.46),.107,1,.025,10,6)
save('Pitot',view='side')

# Nova's segmented radome and Kit's twin overwing boost packs.
pin((0,0,-.062),(0,0,.093),.736,0,n=32)
for j in range(12):
    a=j*tau/12
    band(.05,.712,.334,.093,9,8 if j%3 else 7,3,a,.474)
    bolt(.562*cos(a+.237),.562*sin(a+.237),.139,.044,2)
collar(.061,.409,.078,.106,5,n=24)
pin((0,0,.067),(0,0,.244),.342,3,.272,20,11)
save('Radome')
bevel(0,0,.481,2.14,.043,.48,9,2,axis='y')
for j in range(5):
    z=-.58+.212*j
    plate([(z,.237),(z+.134,.263),(z+.205,.357),(z+.036,.312)],'x',0,.384,7,3)
for x in [-.168,.168]:
    pin((x,.21,-.868),(x,.24,.864),.041,3,n=6)
pin((0,.054,-.974),(0,.054,-1.348),.214,2,.145,12,0)
save('Ramjet',view='front')

# Coordinates in the wing drawing. The game lofts this spar with the
# exact sweep, taper and camber of the aircraft it is mounted on.
for lo,hi in [(.099,.221),(.223,.478),(.481,.669),(.674,.808),(.811,.948)]:
    plate([(lo,-.482),(hi,-.482),(hi-.011,-.256),(lo+.023,-.302)],'y',.019,.073,8 if lo>.3 else 7,2,.11)
    plate([(lo+.013,-.456),(hi-.009,-.456),(hi-.014,-.414),(lo+.017,-.414)],'y',.057,.018,9,2)
    for u in [lo+.036,hi-.024]:
        pin((u,.051,-.362),(u,.08,-.362),.005,0,n=6,cap=5)
for j in range(7):
    x=.256+j*.028
    plate([(x,-.158),(x+.017,-.159),(x+.024,.092),(x+.005,.121)],'y',.027,.079,3,1,.13)
for j in range(4):
    x=.782+j*.033
    plate([(x,.134),(x+.03,.1),(x+.031,.399),(x+.014,.443)],'y',.017,.059,7 if j!=1 else 8,9,.17)
save('Spar',view='front')

# Hollow vented barrel sleeve, split at the gas ports.
for end in [-1,1]:
    collar(.673 if end>0 else -.992,.619,.151,.283,5 if end>0 else 3,n=12)
for i in range(8):
    a=i*pi/4
    strips=[]
    for z,r in [(-.779,.603),(-.402,.663),(.452,.634),(.814,.588)]:
        strips.append([(R*cos(a+d),R*sin(a+d),z) for R,d in [(r-.099,-.225),(r,-.216),(r,.216),(r-.099,.225)]])
    loft(strips,lambda j,k:7 if k==1 and i%2 else 2 if k==1 else 0,1)
save('Jacket','Armour')

# Segment of a sloping side skirt. The recess runs between raised end cheeks.
plate([(-.964,-.648),(.722,-.648),(.962,-.318),(.952,.642),(-.682,.642),(-.964,.401)],
      'z',.026,.361,8,2,.124)
plate([(-.89,-.371),(.729,-.371),(.922,.062),(.895,.534),(-.657,.534)],
      'z',.253,.149,7,1)
for j in range(3):
    x=-.63+j*.48
    plate([(x,-.323),(x+.196,-.324),(x+.551,.396),(x+.343,.392)],'z',.346,.092,9 if j!=1 else 3,1)
for x in [-.663,.585]:
    bolt(x,-.493,.221,.079)
save('Skirt','Armour')

# A hydraulic leg shield with split toe and exposed ram.
bevel(0,.123,1.67,1.867,.07,.39,8,2)
plate([(-.717,.714),(-.517,-.648),(.561,-.637),(.774,.458),(.367,.918)],'z',.279,.23,7,9)
for x in [-.743,.743]:
    pin((x,.98,.23),(x,-.764,.248),.132,1,n=7)
    pin((x,-.64,.248),(x,-1.126,.263),.098,3,n=7)
    pin((x,-.58,.249),(x,-.737,.249),.148,5,n=7)
for j in range(4):
    y=-.424+j*.218
    plate([(-.462,y),(.416,y),(.493,y+.105),(-.455,y+.136)],'z',.417,.119,1,2)
save('Greave','Armour')

# Notched tread shoe, grousers extend to the outside of the return belt.
plate([(-1,-.27),(-.33,-.27),(-.24,-.18),(.5,-.18),(.55,-.26),(1,-.26),
       (1,.27),(.31,.27),(.26,.17),(-.33,.17),(-.42,.26),(-1,.26)],'z',0,.238,2,0,.067)
for s in sides:
    pin((s*.094,0,.123),(s*.807,.144,.144),.069,3,n=5)
save('Tread','Armour')

# Forward rangefinder pair on an articulated, faceted mantlet.
bevel(0,0,1.72,.956,.05,.71,8,2)
bevel(.035,0,1.54,.806,.413,.246,0,7)
for x,r in [(-.288,.348),(.385,.241)]:
    collar(.494,r,.083,.154,5,x=x,n=12)
    pin((x,0,.469),(x,0,.602),r*.76,1,r*.62,12,11)
    pin((x-.045,.056,.591),(x-.045,.056,.616),r*.242,11,n=6,cap=4)
for s in sides:
    pin((s*.581,.459,-.201),(s*.581,.459,.689),.081,3,n=6)
save('Stereo','Armour')

# An external missile guide with locking dogs around its mouth.
collar(.023,.637,.118,.142,2,n=12)
for j in range(4):
    a=j*tau/4+.44
    band(.058,.702,.163,.136,0,6 if j%2 else 3,2,a,.685)
save('Dog','Armour')

# Slotted plinth buttress. Its wide heel keys into the foundation.
loft([[(x*width,y,z*depth+front) for x,z in [(-1,-1),(1,-1),(1,.45),(.66,1),(-.66,1),(-1,.45)]]
      for y,width,depth,front in [(-1,.77,.53,.21),(-.76,.74,.56,.23),(.504,.497,.446,-.198),(1,.43,.423,-.32)]],
     lambda j,k: 7 if j==1 else 8 if k in (1,5) else 2,1)
for j in range(3):
    y=-.58+j*.39
    pin((-.355,y,.468-y*.36),(.355,y,.468-y*.36),.061,1,n=6)
save('Abutment','Armour')

# A guarded impeller recessed in one rooftop extraction housing.
pin((0,0,-.238),(0,0,.063),1.062,1,.99,24,0)
for j in range(13):
    a=tau*j/13
    strips=[]
    for r,b,h in [(.15,.079,.062),(.501,.269,.144),(.838,.521,.119)]:
        strips.append([(r*cos(a+b+u),r*sin(a+b+u),h+z)
                       for u,z in [(-.174,.012),(.139,-.048),(.16,.013),(-.14,.079)]])
    loft(strips,lambda j,k: 3 if k==2 else 2,1)
collar(.017,1,.127,.277,3,n=26)
collar(.12,.911,.068,.113,5,n=26)
pin((0,0,.01),(0,0,.312),.251,2,.172,18,6)
for i in range(3):
    a=i*tau/3
    pin((-.916*cos(a),-.916*sin(a),.27),(.916*cos(a),.916*sin(a),.27),.028,1,n=6)
for i in range(8):
    a=i*tau/8
    bolt(.923*cos(a),.923*sin(a),.292,.053,0)
save('Extractor','Buildings')

# A pressure door with two folding leaves and a bevelled gasket.
bevel(0,0,1.92,2.38,.03,.335,2,1)
bevel(0,-.062,1.609,2.041,.187,.151,0,9)
for s in sides:
    bevel(.36*s,-.091,.68,1.83,.247,.158,8,1,.28)
    bevel(.361*s,.4,.436,.429,.333,.101,1,3)
    bevel(.361*s,.391,.342,.292,.378,.026,11,0)
    for y in [-.726,.862]:
        pin((s*.694,y,.246),(s*.962,y,.284),.098,5,n=6)
    for i in range(3):
        y=-.723+i*.156
        pin((s*.114,y,.322),(s*.58,y,.342),.037,2,n=6)
bevel(0,1.094,1.18,.188,.226,.187,6,0)
collar(.341,.231,.1,.12,5,y=-.101,n=12)
pin((0,-.101,.27),(0,-.101,.466),.102,2,n=8)
save('Airlock','Buildings')

# Sealed coolant exchanger with a raised manifold and removable grille.
bevel(0,0,2.164,1.528,0,.851,8,9)
bevel(-.168,.036,1.393,1.236,.389,.211,1,2)
for j in range(6):
    y=-.492+.176*j
    plate([(.42,y),(.412,y+.092),(.61,y+.155),(.709,y+.106)],'x',-.164,1.236,3,2)
pin((.734,-.653,.459),(.734,.673,.459),.185,5,n=10)
for j in range(3):
    y=-.663+j*.556
    pin((.734,y,.456),(.734,y+.182,.456),.226,1,n=10)
for x in [-.887,.489]:
    for y in [-.612,.621]:
        bolt(x,y,.431,.078,5)
save('Manifold','Buildings')

# A small overhead crane with a twin sheave and suspended load block.
bevel(0,.241,1.879,.578,0,.751,7,1)
for s in sides:
    x=s*.548
    collar(.268,.341,.129,.212,5,x=x,y=.174,n=12)
    pin((x,.174,.319),(x,.174,.562),.196,1,.119,9,3)
    pin((x,.128,.353),(s*.185,-.741,.255),.036,2,n=6)
bevel(0,-.766,.633,.392,.244,.418,6,2)
band(.114,.259,.104,.164,1,5,11,-pi,pi*1.49,y=-1.032)
save('Hoist','Buildings')

# Portal units. On the wall X is the rail direction and Z the relief.
bevel(0,0,1.965,1.818,0,.249,0,2)
for s in sides:
    plate([(s*.982,-.68),(s*.624,-.895),(s*.529,.496),(s*.74,.91),(s*.961,.74)],'z',.163,.397,8,2)
    pin((s*.756,-.682,.346),(s*.786,.58,.346),.076,5,n=6)
    for y in [-.526,.42]:
        pin((s*.769,y,.349),(s*.777,y+.157,.349),.093,1,n=6)
for j in range(4):
    y=-.71+j*.359
    plate([(.072,y),(.068,y+.238),(.369,y+.325),(.524,y+.071)],'x',0,1.116,3 if j==3 else 7,1)
save('Baffle','Passages')

# Paired lock actuators, guarded feed and fasteners.
bevel(0,0,1.91,1.79,.031,.362,7,1)
bevel(0,0,1.65,1.52,.244,.233,0,2)
for s in sides:
    x=s*.425
    pin((x,-.825,.422),(x,.799,.422),.179,3,n=8)
    pin((x,-.786,.421),(x,.099,.421),.258,2,n=8)
    pin((x,-.046,.422),(x,.19,.422),.274,5,n=8)
    for y in [-.743,.732]:
        bevel(x,y,.611,.28,.472,.412,8,1)
        bolt(x,y,.679,.097)
for j in range(3):
    bevel(0,j*.327-.352,.211,.186,.421,.266,6 if j==1 else 2,1)
save('Lock','Passages')

# Bedding and vertical clefts in a thin stone facing. The irregular rear
# surface is embedded slightly into the supporting masonry.
for key,seed in [('Schist',63),('Limestone',91)]:
    rng=Random(seed)
    for i in range(5):
        x=-.818+.409*i
        base=-.93+rng.random()*.16
        crown=.63+rng.random()*.341
        r=.201+rng.random()*.079
        n=7+i%2
        rings=[]
        for j,(u,k) in enumerate([(0,.688),(.107,.977),(.346,1.1),(.385,.932),(.594,1.04),(.824,.917),(.942,.796),(1,.492)]):
            y=base+(crown-base)*u
            skew=(u-.5)*(.035 if seed==63 else .19)
            rings.append([(x+skew+r*k*cos(t*tau/n+.41*i),y+.051*sin(3.7*t+i),.097+k* (.58+.179*sin(i+j*7.9))*sin(t*tau/n+.41*i))
                          for t in range(n)])
        loft(rings,lambda j,k: (5 if j==3 else 2 if j==4 else 3+(j+i+k)%2) if seed==63 else (0 if j==3 else 2+(j+i+k)%3),1)
    save(key,'Passages')

# Six vectoring shoes are articulated separately at Z=0. Main combustion
# stays visible through the space inside them at full reverse deflection.
loft([[(x+dx,y*.5*w,z) for dx,y in [(-.056,-.757),(-.039,-1),(.039,-1),(.077,-.721),(.077,.721),(.038,1),(-.04,1),(-.056,.757)]]
      for z,w,x in [(-.098,.398,.001),(.067,.497,.025),(.366,.547,.073),(.589,.462,.076),(.691,.371,.04)]],
     lambda j,k:5 if j==1 else 9 if k==7 else 2 if j==4 else 7 if k==3 else 8,1)
for y in [-.144,.144]:
    pin((.081,y,.061),(.163,y,.517),.034,2,.021,7)
pin((0,-.265,0),(0,.265,0),.092,1,n=9,cap=5)
plate([(.176,-.054),(.176,.054),(.558,.069),(.556,-.06)],'x',.139,.039,3,0)
save('Vector','Airframes','side')

# Remotely controlled support drone. Its swept rails embrace the scanner
# hoop. The weapon and engine meet separate collars at the hull ends.
loft([[(w*cos(i*tau/14),h*sin(i*tau/14),z) for i in range(14)]
      for z,w,h in [(-1.122,.231,.228),(-.574,.574,.483),(-.239,.704,.657),
                    (.347,.633,.572),(.69,.438,.465),(.881,.379,.366)]],
     lambda j,k:0 if j in (1,5) else 7 if k in (1,5,8,12) else 8,1)
for s in sides:
    plate([(s*.372,-.657),(s*.961,.175),(s*1.04,.683),(s*.469,.559)],
          'y',0,.163,7,3)
    pin((s*.719,.074,-.198),(s*.826,.098,.784),.119,1,.146,9,11)
    for j in range(3):
        z=-.291+.136*j
        pin((s*.339,.591,z),(s*.526,.422,z),.046,9,n=6)
collar(.814,.404,.108,.185,5,n=18)
pin((0,0,.819),(0,0,.921),.262,2,.196,16,11)
for j in range(3):
    z=-1.269-.163*j
    pin((0,0,z),(0,0,z+.222),.205,3 if j==1 else 2,n=12)
save('EscortPod','Airframes','front')

# External link traverses the bustle. Shaped end covers, sloping spring
# seat and paired braided hose runs bracket the pivot ring.
plate([(-1,-.223),(-.739,-.364),(.773,-.364),(1,-.062),(.94,.251),(.51,.398),(-.883,.369)],
      'z',0,.461,8,1)
bevel(0,.031,1.768,.423,.214,.18,0,1)
for x in [-.624,.624]:
    collar(.239,.282,.103,.163,5,x=x,n=10)
    pin((x,0,.283),(x,0,.445),.147,1,.121,6,3)
for y in [-.077,.077]:
    pin((-.376,y,.337),(.431,y,.342),.067,3 if y>0 else 5,n=6)
save('Bogie','Armour')

# A four-lobed inspection bearing with an open centre. The pitch and yaw
# frames are both above it. The caps remain stationary during traversal.
for i in range(10):
    a=i*tau/10
    band(.004,1,.205,.109,2,7 if i%5 else 5,4,a+.031,.562)
    x,y=.896*cos(a+.303),.896*sin(a+.303)
    pin((x,y,.083),(x,y,.149),.052,1,.039,6,3)
save('Traverse','Armour')

# Buttressed skylight, used above a bulkhead and the airbase command booth.
bevel(0,0,1.994,1.685,0,.356,7,1)
bevel(0,-.016,1.789,1.39,.179,.185,1,2)
for i in range(5):
    x=-.681+i*.338
    plate([(x-.129,-.495),(x+.131,-.495),(x+.128,.461),(x-.111,.461)],'z',.269,.17,11 if i!=2 else 5,0)
    plate([(.286,-.51),(.286,.543),(.663,.578),(.525,.166)],'x',x-.145,.083,3,1)
for y in [-.558,.513]:
    pin((-.918,y,.353),(.899,y,.353),.077,8,n=6)
save('Lantern','Buildings')

# A battered pinnacle with radii in units of the matching collision
# cylinder. The crown tapers to 59% of the foot, like the flight probes.
levels=[(0,.904),(.124,.984),(.257,.896),(.294,.925),(.471,.941),(.536,.851),
        (.563,.958),(.677,.923),(.786,.821),(.898,.632),(.944,.606),(1,.423)]
rings=[]
for i,(h,r) in enumerate(levels):
    ring=[]
    for j in range(23):
        a=j*tau/23
        q=r*(1+.043*cos(5*a+h)+.031*sin(8*a+4*h)+.019*sin(3*a-7*h))
        rip=0 if i in (0,len(levels)-1) else .029*sin(2*a+2*h)+.012*cos(7*a)
        ring.append((q*cos(a),h+rip,q*sin(a)))
    rings.append(ring)
loft(rings,lambda i,k:5 if i==11 else 1 if i in (3,6) else 3 if (k+i)%3 else 4,5)
save('Pinnacle','Passages','front')


# Present the grouped library in solid material view.
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.shading.type='SOLID'
        space.shading.color_type='MATERIAL'
        space.overlay.show_overlays=False
        view=space.region_3d
        view.view_location=(0,0,0)
        view.view_rotation=Euler((.26,.03,-.061)).to_quaternion()
        view.view_perspective='ORTHO'
        view.view_distance=21
bench.export('flightworks', palette=False)
