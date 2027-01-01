"""Build the five original Pilot HQ airframes.
Blender -b --factory-startup --python-exit-code 1 -P tools/vector_fleet.py
Dimensions are in local flight units (X span, Y height, -Z forward).
Blender objects are Z-up, nose along +Y, with real control-surface pivots.
"""
import base64
import json
import struct
from math import sin, cos, tau, pi, radians
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
# Each layer is a closed hard surface. Linked port/starboard parts share topology.
VOID, RUBBER, PLATE, METAL, RIM, PEARL, BODY, PAINT, TRIM, COPPER, LIGHT, GLASS, SKY, WHITE, WARNING = range(15)
common = ['08101d','152031','34455c','75879c','b8d0de','edf5f7',None,None,None,
          'd89c55',None,None,None,'f9ffff','f15b2a']
names = ['Intake','Gasket','Armour','Titanium','Lip','Ceramic','Skin','Livery','Second coat',
         'Brass','Ion','Glass shade','Glass sky','Hot filament','Caution']
def local(p):
    return (p[0], -p[2], p[1])

def flight(p):
    return (p.x, p.z, -p.y)

def start(ship,title,slot,colours,nose):
    global collection, centre, palette, rig, metal
    collection = bpy.data.collections.new(title)
    scene.collection.children.link(collection)
    centre = Vector((16*(slot%3-1)+8*(slot//3), 8-16*(slot//3), 0))
    palette = common.copy()
    metal = []
    for i,c in zip((BODY,PAINT,TRIM,LIGHT,GLASS,SKY),colours,strict=True):
        palette[i]=c
    for i,c in enumerate(palette):
        m=bpy.data.materials.new(ship+' '+names[i])
        m.diffuse_color=tuple((int(c[k:k+2],16)/255)**2.2 for k in (0,2,4))+(1,)
        m.roughness=.16 if i in (SKY,GLASS) else .36
        m.metallic=.65 if i in (METAL,RIM,COPPER) else .27
        metal.append(m)
    rig={'id':ship,'palette':palette,'nose':nose,'jets':[]}
    designs[ship]=rig

designs={}
vertices,faces,paint=[],[],[]

def link(name,pivot=(0,0,0),pair=True):
    mesh=bpy.data.meshes.new(rig['id']+' / '+name)
    origin=Vector(local(pivot))
    mesh.from_pydata([Vector(local(p))-origin for p in vertices],[],faces)
    for mat in metal: mesh.materials.append(mat)
    assert len(mesh.polygons)==len(paint)
    for f,c in zip(mesh.polygons,paint):
        f.material_index=c
        f.use_smooth=True
    assert not mesh.validate(),name
    bm=bmesh.new()
    bm.from_mesh(mesh)
    assert all(e.is_manifold for e in bm.edges),name
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    for edge in bm.edges:
        edge.smooth=edge.calc_face_angle()<radians(36)
    bmesh.ops.triangulate(bm,faces=list(bm.faces),quad_method='BEAUTY')
    assert all(f.calc_area()>1e-9 for f in bm.faces),name
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    for side in ([1,-1] if pair else [1]):
        obj=bpy.data.objects.new(mesh.name+(' L' if side==1 else ' R') if pair else mesh.name,mesh)
        obj['fighter']=rig['id']
        obj['part']=name
        obj['pair']=pair
        obj['pivot']=pivot
        obj.location=centre+Vector((side*origin.x,origin.y,origin.z))
        obj.scale.x=side
        collection.objects.link(obj)
    vertices.clear()
    faces.clear()
    paint.clear()

def shell(rings,mat,end=None,loop=False):
    n=len(rings[0])
    start=len(vertices)
    for ring in rings:
        assert len(ring)==n and n>=3
        vertices.extend(ring)
    for j in range(len(rings) if loop else len(rings)-1):
        a=start+j*n
        b=start+((j+1)%len(rings))*n
        for i in range(n):
            k=(i+1)%n
            faces.append((a+i,a+k,b+k,b+i))
            paint.append(mat(j,i) if callable(mat) else mat)
    if not loop:
        faces.extend([tuple(reversed(range(start,start+n))),tuple(range(len(vertices)-n,len(vertices)))])
        if end is None: end=mat
        paint.extend(end if isinstance(end,tuple) else [end,end])

def sp(x,p):
    return (1 if x>=0 else -1)*abs(x)**p

def section(x,y,z,w,h,n=20,square=1,tilt=0):
    return [(x+w*sp(cos(tau*i/n),square)+tilt*sin(tau*i/n),y+h*sp(sin(tau*i/n),square),z) for i in range(n)]

def fuselage(sections,n=20,square=.73):
    # Width and depth vary independently. A paint break runs down both chines.
    rings=[section(0,y,z,w,h,n,square) for z,y,w,h,_ in sections]
    def skin(j,i):
        height=sin(tau*(i+.5)/n)
        mat=sections[j+1][-1]
        if mat in (BODY,PEARL,PAINT):
            if height<-.57:return PLATE
            if height<-.14:return TRIM
            if height<.12:return RUBBER
        return mat
    shell(rings,skin,(VOID,PLATE))

def tube(x,y,profile,n=16,square=1,end=VOID,loop=False):
    # z, transverse radius, material of the preceding span
    rings=[section(x,y,z,r,r,n,square) for z,r,c in profile]
    shell(rings,lambda j,i:profile[(j+1)%len(profile)][-1],end,loop)

def pin(p,q,r,c,n=8,r2=None,cap=None):
    p,q=Vector(p),Vector(q)
    axis=(q-p).normalized()
    u=axis.orthogonal().normalized()
    v=axis.cross(u)
    shell([[o+radius*(cos(tau*i/n)*u+sin(tau*i/n)*v) for i in range(n)]
           for o,radius in [(p,r),(q,r if r2 is None else r2)]],c,c if cap is None else cap)

def tile(poly,y,h,c,side=RUBBER,lip=RIM,bevel=.065,slope=0,axis='y'):
    mx=sum(a for a,b in poly)/len(poly)
    mz=sum(b for a,b in poly)/len(poly)
    def pos(a,b,d):
        d+=slope*(a-mx)
        return (a,d,b) if axis=='y' else (d,b,a) if axis=='x' else (a,b,d)
    shell([[pos(a+(mx-a)*k,b+(mz-b)*k,d) for a,b in poly]
        for k,d in [(bevel,y-h*.5),(0,y-h*.28),(0,y+h*.21),(bevel,y+h*.5)]],
        lambda j,i:[side,side,lip][j],(side,c))

def panel(x,y,z,w,d,h,c,lip=METAL,slope=0,axis='y'):
    a,b=w*.5,d*.5
    t=min(a,b)*.38
    poly=[(x-a,z-b+t),(x-a+t,z-b),(x+a-t,z-b),(x+a,z-b+t),
          (x+a,z+b-t),(x+a-t,z+b),(x-a+t,z+b),(x-a,z+b-t)]
    tile(poly,y,h,c,lip=lip,slope=slope,axis=axis)

def mark(x,y,z,w,d,c,slope=0):
    # Thin inlaid colour breaks on an armour plate.
    shell([[(x+i*w,y+j*.012+slope*i*w,z+k*d) for i,k in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]]
           for j in [-1,1]],c)

def hatch(x,y,z,w,d,c,slats=5):
    panel(x,y,z,w,d,.087,c,RIM)
    panel(x,y+.051,z,w*.76,d*.74,.034,VOID,RUBBER)
    for j in range(slats):
        mark(x,y+.079,z+d*.61*(j/(slats-1)-.5),w*.62,d*.31/slats,METAL if j else LIGHT)
    for a in [-1,1]:
        for b in [-1,1]:
            pin((x+a*w*.39,y+.023,z+b*d*.4),(x+a*w*.39,y+.054,z+b*d*.4),.021,COPPER,6)

def foil(stations,side=TRIM,axis='x',cant=0):
    # Continuous asymmetric airfoil with leading bevel, darker spar and trailing knife edge.
    chord=[(0,0),(.035,.56),(.112,.86),(.19,.95),(.29,1),(.63,.78),
           (.76,.63),(.81,.56),(.965,.21),(1,.07),(1,-.12),(.74,-.44),(.24,-.64),(.045,-.38)]
    def ring(a,h,f,r,t,c):
        return [(a,h+t*v,f+u*(r-f)) if axis=='x' else (h+cant*a+t*v,a,f+u*(r-f)) for u,v in chord]
    def panel_colour(j,i):
        c=stations[j+1][-1]
        if i==0:return METAL
        if i==1:return RIM if c!=VOID else PLATE
        if i==2:return side
        if i==6:return RUBBER
        if i==8:return side
        if i>=9:return PLATE if i!=11 else c
        return c
    shell([ring(*s) for s in stations],panel_colour,(PLATE,METAL))

def canopy(z,y,w,h,l,angular=False):
    # Double sill and bowed windscreen. The lens uses the smooth Blender normals.
    n=12 if angular else 24
    guide=[(-1,.08,.03),(-.91,.43,.14),(-.73,.71,.39),(-.42,.94,.74),(-.1,1,.94),
           (.16,.98,1),(.4,.91,.89),(.65,.69,.64),(.84,.46,.36),(1,.09,.04)]
    def rim(a,u,v,k):
        return [(w*u*k*cos(tau*i/n),y+h*v*k*max(0,sin(tau*i/n))+.16*h*min(0,sin(tau*i/n)),z+a*l)
                for i in range(n)]
    # Low wraparound chin, pressurised glass, frame arches and crown stripe.
    shell([section(0,y-.055,z+a*l*1.08,w*u*1.16,h*.19,n,.68) for a,u,v in guide],
          lambda j,i: RIM if i<n//2 and i%3==0 else RUBBER, RUBBER)
    def shade(j,i):
        if i>=n//2:return RUBBER
        if i==0 or i==n//2-1:return TRIM
        if i==n//4:return SKY if j<6 else GLASS
        return SKY if (n*.12<i<n*.36 and j in (2,3,4,5)) else GLASS
    shell([rim(a,u,v,1) for a,u,v in guide],shade,RUBBER)
    link('Glass',pair=False)
    for j in [2,6,8]:
        a,u,v=guide[j]
        da=.019*l
        shell([rim(a+s*da/l,u,v,1.046) for s in [-1,1]],lambda k,i:RIM if i%4==0 else PLATE,RUBBER)
    for s in [-1,1]:
        for j in [2,3,4,5,6]:
            pts=[(s*w*u*1.07,y+.076,z+a*l) for a,u,v in guide[j:j+2]]
            pin(*pts,.037,METAL,8)
    # Stainless canopy runners, separate flush bolts, gas struts and
    # amber ejection handles paired on either side of the rear bulkhead.
    for s in [-1,1]:
        for j in (3,4,5,6):
            a,u,v=guide[j]
            x=s*w*u*1.075
            pin((x,y+.081,z+a*l),(x,y+.13,z+a*l),.037,PLATE,8,.026,RIM)
        p=(s*w*1.02,y+.114,z+.165*l)
        q=(s*w*.83,y+.18*h,z+.54*l)
        pin(p,q,.029,COPPER,8,.022)
        pin(q,(s*w*.69,y+.225*h,z+.66*l),.04,METAL,8)
        for j in range(3):
            mark(s*w*.98,y+.125,z+l*(.03+j*.043),.077,.039,WARNING if j==1 else WHITE)
    link('Cage',pair=False)

def engine(x,y,z,r,count=16,paired=True):
    # Segmented refractory petals, a ceramic throat and a recessed plasma core.
    rig['jets'].append([x,y,z,r,paired])
    tube(x,y,[(z+a*r,b*r,c) for a,b,c in [
        (-1.85,.78,RUBBER),(-1.54,.96,PLATE),(-1.46,1,RIM),(-1.39,1,TRIM),
        (-1.31,.94,METAL),(-1.23,.96,LIGHT),(-1.11,.9,RUBBER),(-.99,.94,METAL),
        (-.9,.9,COPPER),(-.84,.84,VOID),(-.18,.84,PLATE),(-.07,.77,RIM),
        (0,.72,TRIM),(-.055,.63,LIGHT),(-.32,.55,VOID),(-.36,.48,LIGHT),
        (-.25,.37,METAL),(-.2,.28,LIGHT),(-.21,.18,WHITE)]],count*2,end=(PLATE,LIGHT))
    for i in range(count):
        a=i*tau/count
        def petal(k,rad,dz):
            return (x+cos(k)*rad*r,y+sin(k)*rad*r,z+dz*r)
        def collar(z0,rad,tilt):
            return [petal(a+f*tau/count,rad+d,z0+offset) for f,d,offset in [
                (-.445,-.045,0),(-.445,.02,0),(-.26,.07,tilt),(.26,.07,tilt),(.445,.02,0),(.445,-.045,0)]]
        shell([collar(-.94,.935,0),collar(-.74,.91,0),collar(-.16,.825,.07)],
              lambda j,k:RIM if k in (1,3) else (PLATE if i%2 else METAL),(RUBBER,COPPER))

def exhaust_iris():
    # Chasing view: segmented nozzle lips ride actual axial bearings.
    # Different actuators fit each engine and retain the central bore.
    leaves={'phantom':12,'titan':10,'viper':9,'aurora':14,'eclipse':16}[rig['id']]
    for j,(x,y,z,r,paired) in enumerate(rig['jets']):
        for i in range(leaves):
            a=tau*i/leaves
            def vane(depth,rad,width,twist):
                return [(x+cos(a+tau*k/leaves)*r*(rad+h),
                         y+sin(a+tau*k/leaves)*r*(rad+h),z+r*depth)
                        for k,h in [(twist-width,-.034),(twist-width,.021),
                                    (twist-.6*width,.065),(twist+.6*width,.065),
                                    (twist+width,.021),(twist+width,-.034)]]
            reach=.31 if rig['id']=='phantom' else .15 if rig['id']=='titan' else .22
            shell([vane(-.39,.827,.44,0),vane(-.117,.806,.435,.04),
                   vane(.023,.763,.404,.086),vane(reach,.692,.328,.145)],
                  lambda n,k: LIGHT if n==1 and k==2 else METAL if k in (1,3) else
                      (VOID if k==5 else TRIM if i%2 else PLATE),(RUBBER,RIM))
        link('Iris'+str(j),(x,y,z),paired)

def port(x,y,z,r,hexagonal=False):
    tube(x,y,[(z+a*r,b*r,c) for a,b,c in [
        (.74,1,PLATE),(.18,1.04,TRIM),(.03,.98,RIM),(0,.85,METAL),
        (.11,.75,VOID),(.31,.71,RUBBER),(.33,.61,LIGHT),(.31,.57,VOID)]],
        12 if hexagonal else 24,.64 if hexagonal else 1,VOID)
    for i in range(-2,3):
        mark(x,y+r*i*.21,z+.265*r,r*(1.37-.08*abs(i)),.052,PLATE)

def wing_inlay(stations):
    # Fit individual relief badges to the airfoil between two stations.
    # U runs along the spar, V follows the local chord over the crown.
    ship=rig['id']
    span={'phantom':3,'titan':1,'viper':3,'aurora':2,'eclipse':4}[ship]
    a,b=stations[span:span+2]
    def surface(u,v,lift):
        x,y,f,r,t=[i+(j-i)*u for i,j in zip(a[:5],b[:5])]
        chord=.46+.16*v
        return (x,y+t*(1-.22*(chord-.29)/.34)+lift,f+(r-f)*chord)
    def inlay(poly,coat,base=.013):
        shell([[surface(u,v,dy) for u,v in poly] for dy in [base,base+.018]],
              RUBBER,(METAL,coat))
    # A flush inspection strip follows the same airfoil section as the
    # badge. Leave a visible reveal around the inset removable panel.
    def strip(u1,u2,v1,v2,coat,lift):
        inlay([(u1,v1),(u2,v1),(u2,v2),(u1,v2)],coat,lift)
    strip(.028,.968,.909,1.032,PLATE,.011)
    strip(.065,.94,.933,1.003,METAL,.032)
    for u in [.091,.851]:
        strip(u,u+.052,.945,.989,WHITE,.053)
    if ship=='phantom':
        # Twin arrowheads over a swept pearl panel.
        for u,c in [(.09,TRIM),(.43,PAINT)]:
            inlay([(u,-.83),(u+.14,-.83),(u+.42,0),
                   (u+.14,.83),(u,.83),(u+.255,0)],c)
    elif ship=='titan':
        # A chamfered load plate with three warning bars.
        inlay([(.08,-.69),(.24,-.89),(.91,-.89),(.91,.66),(.73,.89),(.08,.89)],RUBBER)
        for v in [-.74,-.24,.26]:
            inlay([(.18,v+.285),(.81,v),(.81,v+.24),(.18,v+.525)],PAINT,.035)
    elif ship=='viper':
        for u in [.11,.55]:
            inlay([(u,-.8),(u+.32,-.55),(u+.34,.14),(u+.085,.91),(u+.136,.09)],PLATE)
    elif ship=='aurora':
        for v in [-.68,.09]:
            inlay([(.071,v+.18),(.812,v-.1),(.933,v+.235),
                   (.475,v+.242),(.105,v+.674)],TRIM)
    else:
        # Circular, counter-sheared eclipse against the dark swept wing.
        def orbit(t,r):
            u=.478+cos(t)*r
            return (u,sin(t)*r*3.25-3.95*(u-.478))
        rim=[orbit(tau*j/32,.166) for j in range(32)]
        inlay(rim,PAINT)
        inlay([(u+.06,v-.34) for u,v in rim],VOID,.036)
        inlay([orbit(tau*j/12,.044) for j in range(12)],LIGHT,.059)

def wing(stations,flap,tip,mirror_fin=False):
    foil(stations)
    wing_inlay(stations)
    # Trace a narrow luminous marking following the varying chord and camber.
    stripe=[]
    for x,y,z0,z1,t,c in stations:
        z=z0+(z1-z0)*.25
        stripe.append([(x,y+t*.982+.009,z),(x,y+t*.99+.009,z+.048),
                       (x,y+t*.99+.025,z+.048),(x,y+t*.982+.025,z)])
    shell(stripe,lambda j,i:LIGHT if j%4!=0 else METAL,METAL)
    # The outer wing can extend beyond the light on an inward-canted fin.
    x,y,f,b,_,_=stations[-1]
    rig['spar']=[x,y,f+.4*(b-f)]
    root=stations[0]
    link('Wing',(root[0],root[1],(root[2]+root[3])*.5))
    foil(flap)
    # Actuator casings move with the flap. Locate each bearing on the
    # actual hinge, even on the downward-swept wing of the heavy fighter.
    for j in range(1,len(flap)-1):
        x,y,z,b,t,_=flap[j]
        pin((x,y+t*.24,z-.03),(x,y+t*.44,z+.53*(b-z)),t*.74,METAL,8,t*.49,TRIM)
        pin((x-t*.83,y+t*.71,z),(x+t*.83,y+t*.71,z),t*.57,PLATE,8,None,COPPER)
    link('Flap',(flap[0][0],flap[0][1],flap[0][2]))
    foil(tip,axis='y',cant=(-.34 if mirror_fin else .28))
    a,x,z0,z1,_,_=tip[0]
    last=tip[-1]
    rig['tip']=[last[1]+(-.34 if mirror_fin else .28)*last[0],last[0],last[3]-.04]
    # Recessed marker and contrasting cap on the inclined vertical tail.
    cant=-.34 if mirror_fin else .28
    for u,v,c in [(.29,.39,METAL),(.52,.62,LIGHT)]:
        def light(q):
            y,x,f,b,t=[aa+(bb-aa)*q for aa,bb in zip(tip[0][:5],tip[1][:5])]
            return (x+cant*y+t*.965,y,f+.347*(b-f))
        pin(light(u),light(v),.033,c,8)
    link('Fin',(x,a,(z0+z1)*.5))

def brake(x,y,z,w,d):
    tile([(x-.46*w,z),(x+.2*w,z),(x+.54*w,z+.7*d),(x+.4*w,z+d),(x-.31*w,z+.89*d)],
         y,.1,TRIM,PLATE,RIM)
    for i in range(3):
        mark(x-.07*w+i*.032,y+.057,z+d*(.27+i*.19),w*.54,.062,LIGHT if i==2 else PAINT)
    pin((x-w*.49,y,z+.074),(x+w*.32,y,z+.074),.067,METAL,10,cap=COPPER)
    link('Brake',(x,y,z+.074))

def tail(a,b):
    x,y,f,z=a
    u,v,g,w=b
    foil([(x,y,f,z,.123,PLATE),(x+.22,y+.04,f+.17,z+.07,.116,TRIM),
          (u-.32,v-.02,g-.22,w-.045,.082,PAINT),(u-.23,v-.01,g-.154,w-.03,.074,PEARL),
          (u,v,g,w,.045,BODY)])
    link('Pitch',(x,y,f+.14))

def gun(x,y,tip,back,r):
    # Moving accelerator sleeve, a separate charging collar, and a muzzle socket.
    tube(x,y,[(tip,r*.59,METAL),(tip+.07,r*.75,RIM),(tip+.22,r*.72,TRIM),
        (tip+.39,r*.71,METAL),(tip+.43,r*.9,COPPER),(tip+.52,r*.92,PLATE),
        (tip+.6,r,RIM),(back-.13,r,PLATE),(back,r*.7,RUBBER)],16,1,VOID)
    for i in range(3):
        mark(x,y+r+.012,tip+.74+i*.145,.12,.073,PAINT)
    link('Slide',(x,y,back))
    tube(x,y,[(tip-.01,r*.38,VOID),(tip-.026,r*.53,WHITE),
              (tip+.002,r*.58,LIGHT),(tip+.032,r*.52,TRIM)],16,1,LIGHT)
    link('Coil',(x,y,tip))
    rig['gun']=[x,y,tip-.09]

def backbone(z,y,w,d,vents):
    panel(0,y,z,w,d,.18,TRIM,RIM)
    panel(0,y+.1,z,w*.67,d*.9,.09,BODY,METAL)
    hatch(0,y+.156,z,w*.56,d*.68,PLATE,vents)

def phantom():
    start('phantom','PX-02  /  Phantom X',0,
          ['e3eeff','2465e3','14386e','50ccff','083872','55e6ff'],-7.38)
    fuselage([(-7.36,0,.038,.04,PLATE),(-6.73,.01,.157,.136,METAL),
        (-6.57,.02,.18,.15,LIGHT),(-5.78,.055,.354,.242,PAINT),(-5.66,.055,.371,.25,RUBBER),
        (-4.24,.06,.622,.351,BODY),(-2.63,.04,.825,.505,PEARL),(-1.72,.02,.91,.558,BODY),
        (-.33,.05,1.07,.607,BODY),(.5,.07,1.08,.6,PAINT),(1.22,.1,.94,.5,TRIM),
        (2.39,.1,.662,.39,PLATE),(3.78,.18,.245,.17,METAL),(4.07,.21,.095,.088,LIGHT)])
    backbone(1.41,.606,.79,2.3,7)
    link('Keel',pair=False)
    canopy(-1.95,.418,.575,.762,2.12)
    # Twin split booms and sharply swept canards leave an open X in plan view.
    shell([section(1.19,y,z,w,h,16,.6) for z,y,w,h in [
        (-3.15,-.077,.056,.071),(-2.17,-.01,.202,.182),(-1.12,.006,.39,.323),
        (.08,.05,.505,.487),(1.68,.18,.618,.59),(2.68,.22,.581,.548),(3.22,.24,.48,.481)]],
        lambda j,i: [RIM,PAINT,TRIM,BODY,PAINT,PLATE][j] if i<8 else PLATE,PLATE)
    foil([(.44,.058,-4.24,-2.71,.094,TRIM),(1.02,.062,-3.68,-2.37,.089,PAINT),
          (2.19,.19,-2.94,-2.39,.082,BODY),(2.3,.211,-2.87,-2.41,.07,TRIM),
          (2.82,.28,-2.65,-2.52,.042,PAINT)])
    tile([(.41,-4.36),(.64,-3.78),(1.11,-1.71),(1.05,-.42),(.69,-.19)],
         .219,.147,PAINT)
    tile([(.82,-1.64),(1.56,-.69),(1.79,.76),(1.35,.48),(.84,.03)],.369,.19,PEARL)
    port(1.365,.04,-1.09,.294)
    hatch(1.208,.758,1.747,.451,.85,BODY)
    # Tall outward-canted V-tail.
    foil([(.23,1.065,.92,3.27,.13,TRIM),(.91,1.085,1.48,3.49,.092,BODY),
          (1.69,1.09,2.37,3.91,.073,PAINT),(1.78,1.09,2.46,3.95,.069,PEARL),
          (2.29,1.09,3.21,4.05,.032,TRIM)],axis='y',cant=.53)
    # Two low, swept vortex fences ahead of the vertical stabilisers.
    for i in range(2):
        base=1.168+.158*i
        foil([(.412,base,-.521,.94,.036,METAL),(.586,base,-.115,.878,.03,PAINT),
              (.72,base,.354,.873,.018,RIM)],axis='y',cant=.184)
    engine(1.195,.19,3.93,.624,14)
    link('Booms')
    wing([(.83,.002,.19,2.85,.238,TRIM),(1.84,.022,-.14,2.91,.198,BODY),
          (2.54,.022,-.54,2.44,.189,PAINT),(2.64,.018,-.6,2.39,.175,TRIM),
          (4.68,-.07,-2.18,.36,.124,PEARL),(5.53,-.076,-2.91,-.93,.103,PAINT),
          (5.68,-.074,-3.04,-1.13,.096,PEARL),(6.32,-.058,-3.69,-2.37,.07,TRIM)],
         [(2.03,.02,2.41,2.99,.078,TRIM),(2.86,-.015,1.96,2.55,.087,PAINT),
          (4.81,-.05,.065,.51,.053,BODY),(5.24,-.072,-.55,-.31,.046,TRIM)],
         [(-.13,6.27,-3.71,-2.41,.081,TRIM),(.31,6.27,-3.89,-2.78,.074,PAINT),
          (.94,6.27,-4.18,-3.68,.046,PEARL),(1.05,6.27,-4.24,-3.91,.029,LIGHT)])
    tail((1.21,.13,1.77,3.4),(3.83,.59,3.86,4.57))
    brake(.661,.651,.49,.438,1.14)
    gun(1.11,-.172,-3.13,-.79,.146)

def titan():
    start('titan','TN-03  /  Titan',1,
          ['556784','f49a20','24314a','ff8a22','542811','ffcf63'],-5.45)
    fuselage([(-5.43,-.072,.37,.201,VOID),(-5.31,-.058,.62,.31,METAL),
        (-5.04,-.041,.772,.4,TRIM),(-4.82,-.029,.837,.441,PAINT),(-4.17,.01,1.08,.556,BODY),
        (-3.27,.014,1.25,.661,PLATE),(-2.03,.008,1.42,.73,BODY),(-.61,.02,1.72,.836,TRIM),
        (.76,.1,1.67,.86,BODY),(1.97,.11,1.42,.81,PLATE),(2.88,.13,1.38,.789,METAL),
        (3.04,.14,1.33,.736,TRIM),(3.28,.11,1.27,.691,VOID)],16,.44)
    backbone(1.44,.973,1.25,2.58,8)
    panel(0,.612,-3.69,.773,1.073,.137,PAINT)
    mark(0,.69,-3.88,.548,.108,TRIM)
    mark(0,.69,-3.64,.548,.108,PEARL)
    link('Keel',pair=False)
    canopy(-1.763,.692,.845,.828,1.925,True)
    shell([section(2.64,.003,z,w,h,16,.39) for z,w,h in [
        (-3.015,.62,.462),(-2.801,.839,.67),(-1.612,1.065,.833),(1.811,1.112,.91),
        (2.475,1.013,.827),(3.07,.815,.746)]],
        lambda j,i:[RIM,PAINT,BODY,PAINT,PLATE][j] if i<8 else PLATE,PLATE)
    port(2.648,.057,-3.312,.707,True)
    # Floating armour leaves a dark relief channel between each belt.
    for i,z in enumerate([-1.816,-.405,1.012,2.237]):
        y=.826+.082*sin(i*pi/3)
        panel(2.638,y,z,1.87,1.265 if i<3 else .824,.287,PAINT if i!=1 else BODY,METAL)
        if i in (0,2): hatch(2.65,y+.169,z,.924,.967,TRIM)
        else:
            for j in range(4):
                a=2.069+j*.297
                tile([(a,z+.31),(a+.143,z+.31),(a+.438,z-.31),(a+.295,z-.31)],
                     y+.16,.036,TRIM if j!=2 else PEARL,side=TRIM,lip=TRIM)
    tile([(.74,-4.42),(1.46,-3.69),(2.28,-1.3),(1.72,1.26),(.806,.512)],
         .336,.563,BODY,TRIM)
    panel(1.432,.666,-1.424,.491,2.565,.286,PAINT)
    hatch(1.36,.829,-1.36,.403,1.174,TRIM)
    # Riveted shoulder plates shelter the outer exhaust actuators.
    for j in range(3):
        panel(1.17+j*.576,3.583,.14,.527,.929,.266,TRIM if j==1 else METAL,axis='x')
        pin((3.69,.241,1.15+j*.576),(3.754,.241,1.15+j*.576),.081,COPPER,8,.052,LIGHT)
    engine(2.636,.014,3.854,.872,16)
    engine(.662,.119,3.858,.562,12)
    foil([(.45,2.98,.58,3.13,.213,TRIM),(.96,2.98,1.18,3.47,.17,BODY),
          (1.83,2.98,1.79,3.61,.13,PAINT),(1.95,2.98,1.95,3.61,.118,TRIM),
          (2.09,2.98,2.08,3.48,.096,RIM)],axis='y',cant=.096)
    link('Bulwarks')
    wing([(2.88,-.121,-2.38,2.48,.324,BODY),(3.82,-.21,-1.881,2.46,.284,TRIM),
          (4.6,-.31,-1.466,2.31,.225,BODY),(5.28,-.38,-.852,2.21,.206,PAINT),
          (5.42,-.391,-.733,2.19,.187,PEARL),(5.98,-.41,.186,2.024,.14,PLATE)],
         [(3.51,-.19,2.11,2.971,.16,RUBBER),(4.12,-.269,2.08,2.756,.144,PAINT),
          (5.453,-.379,1.932,2.622,.093,METAL),(5.88,-.4,1.834,2.26,.081,TRIM)],
         [(-1.15,5.903,.537,2.46,.093,TRIM),(-.88,5.903,.023,2.591,.156,PAINT),
          (-.45,5.903,-.18,2.453,.221,BODY),(.023,5.903,.127,2.397,.143,PAINT),
          (.23,5.903,.455,2.149,.092,RIM)])
    tail((1.28,.47,1.433,3.28),(2.58,.412,2.48,3.66))
    brake(1.294,.893,.286,.638,1.812)
    gun(1.515,-.345,-4.379,-1.433,.298)

def viper():
    start('viper','VP-04  /  Viper',2,
          ['597570','8bda32','1a303a','aeff4d','5c180f','ff803a'],-5.92)
    fuselage([(-5.91,-.186,.083,.12,METAL),(-5.29,-.11,.341,.246,TRIM),
        (-4.26,.008,.671,.357,PAINT),(-4.14,.026,.722,.37,VOID),
        (-3.3,.041,.815,.5,BODY),(-2.15,.11,.875,.631,TRIM),(-.36,.1,1.31,.706,PAINT),
        (.74,.065,1.22,.81,BODY),(1.93,.047,.931,.73,RUBBER),(2.4,0,.784,.712,PLATE)])
    # Single central sail, with a split-colour dorsal spine.
    foil([(.524,0,-.334,2.029,.168,PLATE),(.822,0,-.117,2.319,.167,BODY),
          (1.43,0,.48,2.596,.124,PAINT),(2.31,0,1.989,3.03,.081,TRIM),
          (2.46,0,2.211,3.114,.074,PEARL),(2.811,0,2.757,3.146,.046,PAINT)],axis='y')
    engine(0,0,3.54,.842,17,False)
    link('Keel',pair=False)
    canopy(-2.18,.53,.612,.752,1.857)
    # The missile rails sit in a dropped saddle, below the folded wing shoulders.
    foil([(.53,-.021,-3.714,1.994,.298,TRIM),(1.479,-.15,-2.797,2.432,.262,PAINT),
          (2.842,-.3,-1.577,2.461,.2,BODY),(3.4,-.397,-.683,1.813,.145,TRIM)])
    shell([section(x,h,z,w,d,12,.57) for x,h,z,w,d in [
        (.609,.103,-5.524,.055,.05),(.766,.054,-4.798,.113,.137),
        (1.221,.026,-3.171,.249,.278),(1.434,.013,-.954,.324,.403),
        (1.68,.006,1.735,.443,.461),(1.74,.089,3.236,.362,.403)]],
        lambda j,i:[METAL,PAINT,TRIM,BODY,PAINT][j] if i<6 else PLATE,PLATE)
    port(1.34,.016,-2.676,.29)
    hatch(1.572,.451,1.084,.5,1.128,TRIM)
    tile([(.916,-3.51),(1.205,-3.266),(1.711,-.29),(.981,.066)],.24,.171,PAINT)
    pin((.794,.254,-4.2),(1.024,.305,-3.101),.051,LIGHT)
    engine(1.744,.042,3.923,.425,12)
    link('Fangs')
    # Four exposed seeker rounds per side. Rounds and clamps share a sliding carriage.
    tile([(1.48,-1.763),(2.873,-1.595),(3.623,-.641),(3.811,2.075),(1.884,2.351)],
         -.174,.229,PLATE,VOID,METAL)
    rig['rails']=[]
    for i in range(4):
        x=1.856+i*.477
        y=.182+i*.048
        z=-2.843+.335*i
        rig['rails'].append([x,y,z])
        # Ceramic tail collars around each individual launch tube.
        tube(x,y,[(z+3.15,.154,PLATE),(z+3.236,.195,METAL),(z+3.33,.178,TRIM),
             (z+3.349,.126,RIM),(z+3.351,.087,VOID),(z+3.283,.079,LIGHT)],10,end=(PLATE,TRIM))
        panel(x,y-.236,z+1.948,.421,2.792,.26,TRIM)
        tube(x,y,[(z,.023,METAL),(z+.092,.076,WARNING),(z+.183,.12,WARNING),
            (z+.38,.164,TRIM),(z+.457,.166,METAL),(z+.515,.185,PAINT),
            (z+.601,.192,TRIM),(z+.712,.195,PEARL),(z+.763,.195,WARNING),
            (z+1.79,.195,PEARL),(z+1.94,.194,COPPER),(z+2.28,.192,PLATE),
            (z+2.92,.178,BODY),(z+3.19,.16,METAL),(z+3.292,.104,VOID)],12)
        for j in range(2):
            shelf=z+1.145+j*1.291
            panel(x,y+.187,shelf,.451,.128,.087,TRIM)
            mark(x,y+.234,shelf,.238,.057,PAINT)
        tile([(z+2.56,y+.127),(z+2.984,y+.425),(z+3.132,y+.426),(z+3.075,y+.11)],
             x,.07,TRIM,PLATE,PAINT,axis='x')
        for side in [-1,1]:
            pin((x+side*.203,y-.01,z+.62),(x+side*.203,y-.01,z+2.554),.021,METAL,6)
    link('Rack',(1.51,-.24,1.62))
    wing([(2.969,-.316,-.971,1.241,.222,TRIM),(3.96,-.195,-.282,1.912,.183,BODY),
          (4.474,.039,.371,2.421,.176,PAINT),(4.64,.098,.528,2.618,.149,TRIM),
          (5.62,.527,1.782,3.806,.108,PAINT),(5.772,.59,1.969,3.935,.098,PEARL),
          (6.49,.889,3.484,4.424,.047,TRIM)],
         [(3.544,-.218,1.394,2.323,.104,TRIM),(4.468,.04,2.093,2.917,.094,BODY),
          (5.261,.37,3.026,3.342,.078,PAINT),(5.734,.584,3.683,3.948,.047,PLATE)],
         [(.83,6.391,3.232,4.405,.091,PLATE),(1.132,6.391,3.545,4.683,.082,PAINT),
          (1.633,6.391,4.407,4.941,.052,RIM),(1.732,6.391,4.701,5.083,.027,LIGHT)],True)
    tail((1.288,.021,1.795,3.175),(3.695,.028,2.829,4.345))
    brake(.72,.764,-.193,.48,1.388)
    gun(1.078,-.284,-4.24,-1.874,.176)

def aurora():
    start('aurora','AU-05  /  Aurora',3,
          ['edf8ff','12d5c5','135978','40fff0','123973','5deffd'],-6.43)
    fuselage([(-6.431,-.021,.066,.063,RIM),(-6.07,-.016,.278,.148,PAINT),
        (-5.463,.026,.49,.245,PEARL),(-4.52,.013,.629,.353,PEARL),
        (-4.411,.028,.65,.371,TRIM),(-3.615,.032,.749,.5,BODY),
        (-2.018,.04,.925,.612,BODY),(-.28,.012,1.224,.741,PAINT),
        (.573,.012,1.302,.781,BODY),(1.784,.024,.994,.662,PEARL),
        (2.318,.074,.753,.539,TRIM),(3.07,.202,.549,.384,PAINT),
        (4.034,.464,.36,.234,PEARL),(4.686,.742,.115,.085,LIGHT)],28,.96)
    hatch(0,.745,1.336,.714,1.003,PEARL)
    # Aft energy keel, swept up between the annular fans.
    tube(0,-.163,[(2.114,.421,PLATE),(2.354,.427,TRIM),(2.427,.39,RIM),
                   (2.451,.301,LIGHT),(2.334,.223,VOID)],24,end=LIGHT)
    link('Keel',pair=False)
    canopy(-1.988,.51,.704,.922,2.464)
    foil([(.641,.04,-3.71,3.202,.222,PEARL),(1.394,.021,-2.3,2.889,.218,TRIM),
          (1.896,.014,-1.799,2.619,.216,PEARL),(2.981,.101,-1.464,2.37,.148,PAINT)])
    tile([(.417,-4.369),(.89,-3.021),(1.426,-1.046),(1.873,-.085),
          (1.772,.385),(.831,-.417)],.275,.172,TRIM,PLATE,PAINT)
    # Hollow nacelles with sculpted ducts. The light rings are recessed inside the lips.
    cx,cy=3.137,.263
    tube(cx,cy,[(-.771,1.164,TRIM),(-.691,1.282,RIM),(-.481,1.388,PEARL),(-.297,1.437,PAINT),
        (-.21,1.439,TRIM),(.376,1.471,BODY),(.476,1.467,TRIM),(.544,1.463,LIGHT),
        (1.237,1.417,PAINT),(1.566,1.341,BODY),(1.708,1.191,METAL),(1.679,1.075,LIGHT),
        (1.503,1.012,TRIM),(.92,1.071,VOID),(.82,1.093,LIGHT),(.26,1.106,PLATE),
        (-.401,1.112,VOID),(-.511,1.061,LIGHT),(-.628,1.082,TRIM),(-.722,1.108,RIM)],
        48,1,loop=True)
    for j in range(12):
        a=tau*(j+.5)/12
        def point(r,z):
            return (cx+cos(a)*r,cy+sin(a)*r,z)
        pin(point(1.431,-.181),point(1.454,.938),.044,METAL,8)
        pin(point(1.451,.571),point(1.429,1.224),.034,LIGHT,6)
        if j%3==0:pin(point(.342,.907),point(1.184,1.091),.056,TRIM,8)
    tube(cx,cy,[(-1.386,.074,RIM),(-1.237,.221,TRIM),(-.721,.422,PAINT),(-.602,.439,LIGHT),
         (-.467,.437,METAL),(.804,.384,RUBBER),(1.266,.353,TRIM)],24)
    engine(cx,cy,1.983,.402,12)
    # Arcing dorsal pair makes a forked wake.
    foil([(.23,.594,.939,3.682,.092,TRIM),(.756,.594,1.302,3.946,.083,BODY),
          (1.29,.594,2.428,4.034,.075,PAINT),(1.861,.594,3.96,4.537,.042,PEARL),
          (1.964,.594,4.259,4.608,.036,LIGHT)],axis='y',cant=.31)
    link('Ducts')
    # Radial pitch twists by 35 degrees from root to tip.
    for j in range(17):
        a=tau*j/17
        def blade(r,t,z):
            return [(cx+r*cos(a+t+u),cy+r*sin(a+t+u),z+v)
                    for u,v in [(-.056,.051),(-.054,-.013),(.057,-.211),(.074,-.149),(.012,.014)]]
        shell([blade(.306,0,.298),blade(.496,.024,.316),blade(.811,.167,.359),
               blade(1.012,.284,.417),blade(1.038,.295,.437)],
              lambda k,i:LIGHT if k==3 else (RIM if i==4 else PAINT if j%2 else METAL),PLATE)
    # Counter-rotating compressor band with intermittent luminous markers.
    tube(cx,cy,[(.458,.846,TRIM),(.44,.931,RIM),(.532,.917,METAL),(.541,.864,LIGHT)],40,loop=True)
    for i in range(5):
        a=tau*i/5
        x,y=cx+.883*cos(a),cy+.883*sin(a)
        pin((x,y,.525),(x,y,.575),.058,TRIM,8,.046,WHITE)
    link('Rotor',(cx,cy,.389))
    wing([(4.133,.257,-.332,1.803,.211,TRIM),(4.527,.266,-.512,1.764,.204,PEARL),
          (4.872,.329,-.888,1.602,.182,PAINT),(5.251,.436,-1.471,1.331,.167,PEARL),
          (5.569,.615,-1.537,1.022,.133,BODY),(5.958,.837,-1.209,.913,.115,PAINT),
          (6.124,1.042,-.864,.893,.094,TRIM),(6.254,1.311,-.439,.846,.076,PAINT)],
         [(4.432,.274,1.47,2.135,.107,TRIM),(4.938,.353,1.412,1.934,.084,PAINT),
          (5.618,.623,.918,1.28,.069,PEARL),(5.879,.832,.83,1.096,.043,TRIM)],
         [(1.121,5.874,-.47,.787,.087,TRIM),(1.656,5.874,-.021,.982,.077,BODY),
          (1.991,5.874,.528,1.021,.054,PAINT),(2.118,5.874,.758,1.077,.038,LIGHT)])
    tail((.668,.142,1.08,2.881),(2.611,.509,2.337,3.777))
    brake(.821,.642,.442,.41,1.172)
    gun(1.101,-.108,-2.865,-.859,.123)

def eclipse():
    start('eclipse','EC-06  /  Eclipse',4,
          ['413e67','a863f3','231d3c','d76bff','5a185b','ff62cf'],-5.934)
    fuselage([(-5.94,.043,.081,.093,TRIM),(-5.106,.073,.483,.235,METAL),
        (-4.941,.081,.535,.25,LIGHT),(-3.881,.116,.94,.317,TRIM),(-2.868,.108,1.263,.433,BODY),
        (-1.014,.108,1.72,.583,TRIM),(.88,.082,2.461,.686,BODY),(1.329,.034,2.8,.687,PAINT),
        (2.36,.017,1.34,.684,PLATE),(2.579,.018,.921,.695,RUBBER)],12,.64)
    # A black sun with a luminous inner annulus, visible from the chase camera.
    engine(0,.046,3.42,.87,20,False)
    tube(0,.046,[(2.748,1.043,PLATE),(2.866,1.061,METAL),(3.167,1.049,TRIM),
        (3.382,.995,PAINT),(3.419,.933,LIGHT),(3.314,.881,RIM),(2.823,.926,VOID)],40,loop=True)
    panel(0,.738,.236,1.34,1.586,.114,TRIM,PAINT)
    hatch(0,.828,.23,.847,1.371,PLATE,7)
    link('Keel',pair=False)
    canopy(-2.026,.46,.723,.647,1.638,True)
    # Each fork consists of a broad ceramic outer shell and two open power rails.
    foil([(.786,.136,-4.165,2.474,.284,TRIM),(1.743,.122,-3.716,2.24,.292,BODY),
          (2.135,.138,-3.103,2.098,.24,PAINT),(2.793,.111,-2.328,1.871,.205,PLATE)])
    tile([(.781,-3.376),(1.503,-3.238),(1.87,-1.438),(1.21,.156),(.858,-1.63)],
         .419,.193,BODY,TRIM,PAINT)
    panel(1.656,.486,.121,.662,2.317,.259,TRIM,BODY)
    for i in range(5):
        tile([(1.385,-.721+i*.318),(1.826,-.574+i*.318),(1.845,-.48+i*.318),(1.4,-.59+i*.318)],
             .641,.041,PAINT if i%2 else LIGHT,side=VOID,lip=PAINT)
    panel(2.036,.227,-3.396,.412,3.817,.366,PLATE,TRIM)
    for i in range(6):
        panel(2.036,.443,-4.637+i*.444,.553,.236,.195,PAINT if i in (0,5) else METAL,TRIM)
    engine(1.799,.034,2.611,.408,12)
    link('Prongs')
    wing([(1.998,.096,-3.232,1.856,.263,PLATE),(2.775,.052,-2.335,2.162,.217,TRIM),
          (3.31,.071,-1.656,2.709,.199,PAINT),(3.43,.07,-1.51,2.588,.187,COPPER),
          (4.034,.078,-.671,2.034,.144,BODY),(5.366,.081,1.041,3.557,.124,TRIM),
          (5.467,.084,1.184,3.659,.117,PAINT),(6.34,.109,2.728,4.603,.081,BODY),
          (6.921,.119,4.172,5.316,.044,PAINT)],
         [(3.434,.059,2.253,2.911,.081,PLATE),(4.019,.052,1.726,2.311,.08,PAINT),
          (5.266,.079,3.124,3.758,.069,TRIM),(5.66,.111,3.498,4.021,.043,LIGHT)],
         [(.059,6.563,3.401,4.979,.068,TRIM),(.657,6.563,4.261,5.308,.055,BODY),
          (1.409,6.563,5.367,5.982,.042,PAINT),(1.681,6.563,5.814,6.175,.023,LIGHT)],True)
    tail((.814,.141,1.412,2.283),(3.533,-.201,2.406,4.553))
    brake(1.109,.613,.613,.631,1.339)
    # A travelling breech retracts under the fork as the paired emitters fire.
    x=2.039
    for i in [-1,1]:
        a=x+i*.183
        tile([(a-.094,-6.789),(a+.101,-6.427),(a+.106,-2.332),(a-.094,-2.613)],
             .164,.309,TRIM,PLATE,METAL)
        mark(a,.329,-4.99,.069,2.716,LIGHT)
        pin((a,.171,-6.513),(a,.172,-6.939),.108,PAINT,8,.055,WHITE)
    # Segmented magnetic confinement coils bridge the long twin rails.
    for j in range(5):
        z=-5.864+j*.436
        tube(x,.166,[(z,.114,METAL),(z+.08,.17,TRIM),(z+.137,.146,LIGHT),
             (z+.115,.102,RIM),(z,.082,VOID)],12,loop=True)
    pin((x,.166,-5.978),(x,.166,-2.673),.069,LIGHT,10)
    for j in range(3):
        panel(x,.063,-5.7+j*.524,.63,.133,.131,COPPER)
    link('Slide',(x,.165,-2.166))
    tube(x,.166,[(-6.221,.065,PAINT),(-6.166,.132,WHITE),(-6.021,.136,LIGHT),(-5.868,.091,METAL)],12,end=LIGHT)
    link('Coil',(x,.166,-6.098))
    rig['gun']=[x,.166,-6.233]

def pack(path):
    # Bake split Blender normals. The 10-byte vertex preserves paint boundaries
    # even on shared, smoothly shaded surfaces. Coordinate step is 1/3000.
    bpy.ops.wm.open_mainfile(filepath=str(path))
    for model in designs.values(): model['parts']={}
    for ob in sorted(bpy.context.scene.objects,key=lambda obj:obj.name):
        if ob.scale.x<0: continue
        data=designs[ob['fighter']]
        mesh=ob.data
        assert not mesh.validate(),ob.name
        mesh.calc_loop_triangles()
        normals=mesh.corner_normals
        lookup={}
        tri=bytearray()
        for t in mesh.loop_triangles:
            polygon=[]
            for i in t.loops:
                p=mesh.vertices[mesh.loops[i].vertex_index].co
                n=normals[i].vector
                assert .98<n.length<1.02,(ob.name,n)
                loc=tuple(round(v*3000) for v in flight(p))
                key=loc+tuple(round(v*127) for v in flight(n))+(t.material_index,)
                polygon.append(Vector(loc))
                slot=lookup.setdefault(key,len(lookup))
                tri.extend(struct.pack('<H',slot))
            a,b,c=polygon
            assert (b-a).cross(c-a).length>0,(ob.name,a,b,c)
        raw=struct.pack('<H',len(lookup))+b''.join(struct.pack('<3h3bB',*k) for k in lookup)+tri
        pivot=[round(f,5) for f in ob['pivot']]
        data['parts'][ob['part']]=[pivot,bool(ob['pair']),base64.b64encode(raw).decode('ascii')]
    for model in designs.values():
        print('Airframe',model['id'],sum(len(bpy.data.objects[o.name].data.polygons) for o in bpy.context.scene.objects if o['fighter']==model['id']),'triangles')
    target=ROOT/'src/refit/vectorFleetData.mjs'
    target.write_text('// Generated from tools/vector_fleet.blend by tools/vector_fleet.py.\nexport const frames='+json.dumps(designs,separators=(',',':'))+';\n')
    print('Size',target.stat().st_size)

for build in [phantom,titan,viper,aurora,eclipse]:
    build()
    exhaust_iris()
    assert not vertices
# Material colours, a top view and editable axes at the moving parts.
for screen in bpy.data.screens:
    for a in screen.areas:
        if a.type=='VIEW_3D':
            space=a.spaces.active
            space.shading.type='SOLID'
            space.shading.color_type='MATERIAL'
            space.shading.show_cavity=True
            space.overlay.show_overlays=False
            space.region_3d.view_location=(0,0,0)
            space.region_3d.view_distance=41
            space.region_3d.view_rotation=(1,0,0,0)
            space.region_3d.view_perspective='ORTHO'
path=ROOT/'tools/vector_fleet.blend'
bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True)
pack(path)
