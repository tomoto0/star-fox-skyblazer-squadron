"""Original marine, volcanic and aerial creatures. Run blender -b -P tools/wildlife.py."""
from pathlib import Path
from math import sin, cos, pi, tau
import sys
import json
from mathutils import Vector
sys.path.insert(0, str(Path(__file__).resolve().parent))
import meshbench as bench
from meshbench import loft, root

# +Z is the snout in the game. Give each distinct tissue a stable palette
# slot so the shader can light scales, feathers, enamel and photophores.
colours = ['081627','133858','176b89','56c7b8','d8f1de','f59845','ffd963',
           'ef693c','5387a9','7e3b42','040920','60fff2']
labels = ['Socket','Dorsal','Flank','Ripple','Belly','Edge','Iris',
          'Crest','Fin','Lining','Pupil','Luminous']
bench.colours[:]=colours
for mat,name,c in zip(bench.metals,labels,colours):
    mat.name=name
    mat.diffuse_color=tuple((int(c[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
    mat.roughness=.19 if name in ['Iris','Pupil'] else .51
    mat.metallic=.07

sides=(-1,1)

def finish(name,x,y):
    bench.finish(name)
    ob=bench.scene.objects[name]
    # Present the animals in Blender's Z-up coordinates.
    ob.rotation_euler=(pi/2,0,0)
    ob.location=(x,y,0)
    for p in ob.data.polygons:
        p.use_smooth=True

def oval(c,r,col,n=12,m=7):
    x,y,z=c
    w,h,d=r
    loft([[(x+w*cos(a)*cos(b),y+h*sin(b),z+d*sin(a)*cos(b))
           for a in [tau*i/n for i in range(n)]]
          for b in [(j/m-.5)*3.04 for j in range(m+1)]],col,col)

def spine(stations,mat,n=22):
    # Each sample supplies depth, height, width and half-height.
    loft([[(w*cos(i*tau/n),y+h*sin(i*tau/n),z) for i in range(n)]
          for z,y,w,h in stations],mat,mat(1,0) if callable(mat) else mat)

def tube(path,col,n=8):
    # Parallel transport keeps thin curled horns and feelers untwisted.
    rings=[]
    pts=[Vector(p[:3]) for p in path]
    u=None
    for j,pt in enumerate(pts):
        axis=(pts[min(len(pts)-1,j+1)]-pts[max(0,j-1)]).normalized()
        u=axis.orthogonal().normalized() if u is None else (u-axis*axis.dot(u)).normalized()
        v=axis.cross(u)
        r=path[j][3]
        rings.append([pt+r*(u*cos(k*tau/n)+v*sin(k*tau/n)) for k in range(n)])
    loft(rings,col,col if isinstance(col,int) else col(1,0))

def eye(side,x,y,z,r):
    for offset,size,col in [(0,1.34,0),(.34,1.08,5),(.53,.93,6),(.81,.61,10)]:
        oval((side*(x+offset*r),y,z),(.42*size*r,size*r,size*r),col,12,6)
    oval((side*(x+1.04*r),y+.235*r,z+.22*r),(.071*r,.22*r,.22*r),4,8,4)

def vane(path,col,edge=1,axis=0,n=14):
    # Foil sections have a thick leading edge, camber and a sharp trailing edge.
    rings=[]
    for u,v,front,rear,h in path:
        ring=[]
        for k in range(n):
            a=k*tau/n
            t=.5-.5*cos(a)
            y=v+h*(sin(a)*(1.28-.56*t)+.31*sin(t*pi))
            z=front+(rear-front)*t
            ring.append((u,y,z) if axis==0 else (y,u,z))
        rings.append(ring)
    loft(rings,lambda j,k:edge if k in (0,n-1) else col(j,k) if callable(col) else col,edge)

def banded(n):
    def skin(j,k):
        ny=sin((k+.5)*tau/n)
        if ny<-.35:return 4
        if ny<-.15:return 3
        if ny<.1:return 8
        if ny<.57:return 2
        return 1
    return skin

def sailfish():
    spine([(-1.51,.04,.047,.081),(-1.27,.074,.091,.135),(-1.05,.06,.132,.191),
           (-.88,.024,.17,.263),(-.64,.013,.247,.368),(-.36,0,.33,.47),
           (-.13,0,.39,.535),(.12,.016,.416,.53),(.38,.031,.408,.494),
           (.59,.02,.371,.436),(.82,0,.331,.37),(1.01,-.015,.26,.281),
           (1.2,-.044,.183,.182),(1.36,-.047,.092,.084),(1.83,.018,.009,.009)],banded(32),32)
    # Crescent tail, comb-like sail, finlets and a lower jaw.
    for s in sides:
        vane([(s*a,.0,b,c,h) for a,b,c,h in [
            (0,-1.23,-1.57,.082),(.18,-1.35,-1.61,.067),(.45,-1.57,-1.76,.038),
            (.69,-1.85,-1.93,.018),(.775,-2,-2.019,.005)]],lambda j,k:7 if j>2 else 2,5,1)
        vane([(s*.23,-.093,.59,-.07,.086),(s*.48,-.162,.38,-.22,.063),
              (s*.81,-.185,.062,-.46,.038),(s*1.17,-.12,-.42,-.62,.018),
              (s*1.31,-.106,-.684,-.709,.006)],lambda j,k:3 if j%2 else 2,5)
        eye(s,.306,.099,.837,.068)
        for j in range(4):
            z=.414+.068*j
            tube([(s*.314,.25,z,.009),(s*.399,.088,z-.094,.022),
                  (s*.391,-.079,z-.071,.015),(s*.309,-.245,z+.06,.007)],1 if j%2 else 5)
        for j in range(12):
            z=.335-.089*j
            w=.402-.12*z*z+.095*z
            h=.52-.23*z*z
            tube([(s*w*.611,h*.79,z,.014),(s*w*.89,h*.449,z-.063,.018),
                  (s*w*.971,h*.22,z-.029,.011)],3 if j%3 else 11,6)
            oval((s*w*.987,.035,z),(.017,.019,.025),11,7,4)
    vane([(.31,0,.58,-.75,.061),(.55,0,.412,-.566,.045),(.76,0,.281,-.426,.03),
          (.94,0,.057,-.316,.016),(1.07,0,-.205,-.228,.005)],2,5,1)
    # The supporting rays taper along the actual camber of the sail.
    for i in range(8):
        f=i/7
        rib=[]
        for y,front,rear,h in [(.372,.54,-.651,.057),(.55,.412,-.566,.045),(.76,.281,-.426,.03),
                              (.94,.057,-.316,.016),(1.07,-.205,-.228,.005)]:
            rib.append((0,y,front+(rear-front)*f,h*1.46))
        tube(rib,7 if i%2 else 5,7)
    for i in range(5):
        z=-.701-i*.124
        tube([(0,.286-i*.045,z,.06),(0,.453-i*.061,z-.119,.006)],5)
    spine([(.801,-.139,.251,.141),(1.16,-.162,.194,.087),
           (1.377,-.112,.064,.039),(1.5,-.075,.011,.009)],4,14)
    finish('Marlin',-3.6,2.7)

def magma():
    stations=[]
    for j in range(26):
        t=j/25
        w=.04+.46*sin(t*pi*.79)**1.45
        stations.append((-2.4+3.29*t,.115*sin(t*5),w,w*.916))
    spine(stations+[(1.13,-.148,.406,.346),(1.42,-.163,.274,.241),(1.595,-.183,.115,.117)],1,24)
    for j in range(13):
        z,y,w,h=stations[1+2*j]
        # Raised overlapping basalt scales with narrow molten seams.
        def ring(z,y,w,h):
            return [(w*cos(k*tau/16),y+h*sin(k*tau/16),z+.078*(k%2)) for k in range(16)]
        loft([ring(z+d,y,w*f,h*f) for d,f in [(-.138,1.12),(-.089,1.21),(.038,1.15),(.095,1.042)]],
             lambda i,k:11 if i==3 else 0 if k%4==0 else 2 if i==1 else 1,0)
        tube([(0,y+.9*h,z,w*.48),(0,y+1.46*h,z-.129,w*.32),
              (0,y+1.8*h,z-.218,w*.169),(0,y+2*h,z-.36,.008)],lambda i,k:[0,0,7,6][i])
    for s in sides:
        eye(s,.389,-.015,1.167,.104)
        tube([(s*.277,.085,1.27,.131),(s*.487,.211,.992,.139),
              (s*.65,.408,.659,.076),(s*.722,.657,.509,.012)],lambda i,k:5 if i>2 else 0,12)
        for i in range(3):
            tube([(s*.355,-.11-i*.094,1.06,.102),(s*.629,-.086-i*.139,.791,.076),
                  (s*.773,-.097-i*.176,.471,.007)],2 if i%2 else 7,9)
        tube([(s*.068,-.254,1.612,.023),(s*.29,-.277,1.43,.031),
              (s*.41,-.313,1.167,.04),(s*.434,-.289,.99,.01)],11)
        for i in range(6):
            z=1.151+i*.069
            x=s*(.415-i*.039)
            tube([(x,-.269,z,.044),(x*.91,-.39-.054*cos(3*i),z+.026,.005)],6)
        for i in range(7):
            z,y,w,h=stations[7+i*3]
            tube([(s*w*.93,y,z,.071),(s*1.36*w,y+.058,z-.159,.048),
                  (s*1.61*w,y+.05,z-.322,.006)],7)
    spine([(.73,-.301,.41,.201),(1.172,-.427,.366,.123),(1.48,-.38,.233,.091),(1.588,-.311,.117,.036)],9,16)
    finish('Caldera',0,2.7)


def pterosaur():
    spine([(-1.04,.079,.042,.052),(-.72,.021,.166,.15),(-.36,-.014,.319,.275),
           (.044,.015,.375,.349),(.275,.047,.339,.332),(.511,.11,.238,.227),
           (.68,.24,.157,.176),(.894,.374,.168,.165),(1.131,.426,.227,.225),
           (1.263,.431,.213,.191),(1.39,.403,.14,.131)],banded(22))
    # Crest swept far aft, raised orbital ridges and a hollow-looking beak.
    vane([(.481,0,1.334,.834,.151),(.626,0,1.24,.491,.112),
          (.74,0,.916,.204,.061),(.799,0,.582,.073,.027),
          (.846,0,.172,.008,.007)],lambda j,k:5 if j==3 else 7,1,1)
    spine([(1.29,.428,.17,.104),(1.478,.416,.162,.108),(1.82,.347,.091,.059),
           (2.135,.27,.037,.027),(2.167,.23,.009,.014)],5,14)
    spine([(1.28,.323,.143,.075),(1.456,.225,.134,.063),(1.797,.145,.07,.041),
           (2.046,.179,.014,.009)],9,14)
    for s in sides:
        eye(s,.202,.476,1.23,.056)
        oval((s*.139,.452,1.559),(.014,.025,.042),10,8,5)
        for j in range(6):
            z=1.422+j*.081
            y=.324-j*.011
            tube([(s*(.122-.011*j),y,z,.019),(s*(.123-.011*j),y-.047-.022*(j%2),z,.003)],4,6)
        # Continuous cambered membrane braced by the forearm and bent digits.
        path=[(.143,0,.32,-.84,.157),(.48,.049,.319,-.649,.118),
              (.949,.151,.312,-.514,.073),(1.283,.251,.591,-.503,.068),
              (1.58,.21,.431,-.421,.047),(1.931,.111,.222,-.53,.037),
              (2.307,.001,-.098,-.624,.023),(2.602,-.064,-.39,-.714,.013),
              (2.854,-.107,-.773,-.792,.004)]
        vane([(s*a,*row) for a,*row in path],lambda j,k:7 if j in (5,8) else 2 if k in (1,2,11,12) else 8,1)
        tube([(s*a,b,c,.013+e*.73) for a,b,c,d,e in path],lambda j,k:1 if k%3 else 3,10)
        for j in range(6):
            x,y,front,rear,h=path[j+1]
            tube([(s*1.283,.29,.55,.045),(s*(x+1.28)*.5,y*.5+.161+h*.7,(rear+.55)*.51,.031),
                  (s*x,y,rear,.008)],5 if j%2==0 else 1)
            for k in (1,2,3):
                u=k*.19
                ridge=y+h*(1.28-.56*u+.31)*sin(pi*u)
                oval((s*x,ridge,front+(rear-front)*u),(.036,.019,.051),6 if k==1 else 5,7,4)
        for j in range(3):
            tube([(s*(1.23+.064*j),.28,.56,.041),(s*(1.176+.1*j),.36,.713,.027),
                  (s*(1.126+.12*j),.33,.778,.005)],4)
        tube([(s*.181,-.039,-.27,.121),(s*.322,-.234,-.613,.096),
              (s*.347,-.159,-.997,.051),(s*.373,-.25,-1.18,.042)],1,10)
        for j in [-1,0,1]:
            tube([(s*.373,-.25,-1.17,.038),(s*(.373+.072*j),-.346,-1.294,.025),
                  (s*(.373+.098*j),-.383,-1.224,.006)],5)
    tube([(0,.048,-.72,.132),(0,.109,-1.36,.048),(0,.203,-1.87,.012)],1)
    vane([(0,0,-1.389,-1.894,.092),(.219,.011,-1.647,-1.864,.047),
          (.352,.001,-1.849,-1.916,.009)],7,5,1)
    finish('Crestwing',4.8,2.7)

def manta():
    spine([(-1.52,.073,.027,.042),(-.89,.017,.171,.117),(-.473,0,.434,.213),
           (.035,0,.601,.274),(.554,.031,.648,.272),(.88,.024,.56,.174),
           (1.054,.014,.422,.111),(1.126,.023,.238,.052)],banded(28),28)
    tube([(0,.08,-1.22,.053),(0,.122,-1.63,.026),(0,.208,-2.05,.014),(0,.256,-2.311,.004)],11)
    for s in sides:
        path=[(.251,0,.94,-1.02,.18),(.621,.047,.857,-.743,.175),(.962,.085,.672,-.638,.119),
              (1.411,.143,.36,-.659,.073),(1.792,.171,.122,-.779,.04),(2.125,.221,-.236,-.891,.03),
              (2.406,.282,-.582,-.963,.018),(2.648,.412,-1.029,-1.066,.006)]
        vane([(s*u,*rest) for u,*rest in path],lambda j,k:4 if k>6 else 3 if j==6 else 1,5)
        eye(s,.585,.087,.818,.069)
        tube([(s*.451,.025,.88,.172),(s*.423,.044,1.18,.12),
              (s*.367,.15,1.432,.067),(s*.268,.32,1.522,.013)],lambda j,k:3 if k<4 else 4)
        for j in range(1,7):
            x,y,f,b,h=path[j]
            tube([(s*x,y+.052,f,.012),(s*x,y+h*1.39,(f+b)*.5,.027),
                  (s*x,y+.035,b,.008)],11 if j%2 else 3)
            for i in range(4):
                u=(i+1)/5
                oval((s*(x-.084),y+h*(.07+1.32*sin(u*pi)),f+u*(b-f)),(.025,.016,.034),11,6,4)
        for i in range(6):
            z=.691-.13*i
            tube([(s*.093,-.196,z,.021),(s*.267,-.23,z-.083,.023),
                  (s*.44,-.153,z,.012)],2)
    finish('Frostveil',-4.2,-2.7)

tendrils=[]

def void():
    # A translucent-looking rosette of overlapping shell lobes, axial eye,
    # coiled tactile filaments and a band of luminous organelles.
    spine([(-.72,.02,.391,.42),(-.411,0,.617,.652),(0,0,.69,.701),
           (.547,0,.66,.667),(.77,0,.503,.492),(.921,0,.317,.307)],1,30)
    for j in range(10):
        a=tau*j/10
        x,y=cos(a),sin(a)
        def at(r,z,w,t=0):return (r*x-y*t,r*y+x*t,z,w)
        tube([at(.49,.702,.118),at(.661,.447,.204),at(.75,.123,.188),
              at(.821,-.293,.145),at(.978,-.533,.056),at(1.106,-.739,.007)],
             lambda j,k:3 if k<3 else 2 if j%2 else 8,12)
        tube([at(.63,.664,.037),at(.822,.439,.041),at(.925,.04,.024),at(.983,-.493,.009)],11)
        sign=1 if j%2 else -1
        path=[]
        for i in range(17):
            u=i/16
            r=.44+u*(1.09 if j%2 else .41)+.213*sin(u*pi*2+j)
            path.append(at(r,-.327-u*(1.94+.43*cos(j*2)),.139*(1-u)**1.32+.008,sign*.32*sin(u*6-j)))
            if i%3==1:
                oval(at(r,-.327-u*(1.94+.43*cos(j*2)),0,sign*.32*sin(u*6-j))[:3],
                     (.141-i*.006,)*3,11,8,4)
        # Keep the damage volumes centred on the waving filaments. The
        # narrow luminous tips can pass through a wing without a hit.
        for x,y,z,r in path[2:16:2]:
            tendrils.append([round(a,4) for a in (x,y,z,max(r,.073))])
        tube(path,lambda j,k:8 if k<3 else 2 if j%2 else 1,8)
        tube([at(.491,.739,.079),at(.559,.934,.084),at(.49,1.145,.037),at(.37,1.261,.007)],7,9)
    for z,w,h,d,c in [(.818,.471,.467,.18,0),(.955,.411,.4,.166,3),
                      (1.042,.354,.351,.154,11),(1.143,.131,.312,.085,10),
                      (1.195,.052,.161,.052,5)]:
        oval((0,0,z),(w,h,d),c,20,10)
    finish('Umbra',1.1,-2.7)


def tern():
    spine([(-.65,.064,.019,.023),(-.43,0,.119,.113),(-.209,0,.184,.164),(.08,.006,.188,.17),
           (.292,.048,.132,.134),(.378,.116,.098,.12),(.498,.151,.123,.127),(.627,.131,.056,.083)],
          lambda j,k:1 if (j>5 and k<6) else 4 if k>5 else 8,12)
    spine([(.56,.122,.083,.062),(.707,.11,.052,.046),(.852,.103,.006,.009)],5,8)
    for s in sides:
        oval((s*.104,.16,.571),(.021,.025,.026),10,6,4)
        vane([(s*.087,.03,.164,-.296,.078),(s*.447,.138,.147,-.315,.05),
              (s*.903,.233,.306,-.223,.036),(s*1.176,.147,.123,-.266,.026),
              (s*1.64,.043,-.292,-.361,.013)],lambda j,k:8 if j==3 else 4,1,0,8)
        for j in range(6):
            t=j/5
            vane([(s*(.816+.201*t),.211,.21-.293*t,-.072-.093*t,.026),
                  (s*(1.22+.304*t),.107,.047-.339*t,-.11-.299*t,.018),
                  (s*(1.349+.442*t),.051,-.279-.149*t,-.336-.146*t,.006)],1 if j>1 else 8,1,0,6)
        vane([(s*.014,.007,-.342,-.716,.04),(s*.138,.04,-.507,-.831,.02),
              (s*.33,.078,-.869,-1.024,.008)],4,8,0,6)
    finish('Tern',5.3,-2.7)

sailfish()
magma()
pterosaur()
manta()
void()
tern()
bench.export('wildlife')
# Split late-campaign assets into a separately tree-shakable export.
out=root/'src/refit/wildlifeData.mjs'
head,raw=out.read_text().split('export const parts=')
parts=json.loads(raw.rstrip(';\n'))
extra={key:parts.pop(key) for key in ['Frostveil','Umbra']}
out.write_text(head+'export const parts='+json.dumps(parts,indent=2)+';\n'
               +'export const frontier='+json.dumps(extra,indent=2)+';\n'
               +'export const tendrils='+json.dumps(tendrils)+';\n')
