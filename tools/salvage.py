"""Regenerate Flight 31 wreckage. Run Blender -b -t 2 -P tools/salvage.py.
One separate mesh per fragment. Units in metres. Local +Z faces the camera.
The game packs triangle paint IDs so individual pieces can inherit a hull's livery.
"""
from pathlib import Path
import base64
import math
import struct
import json
import bpy
import bmesh
from mathutils import Vector as V

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
colors = ['99a8ab', '384957', '18222d', 'e4ddc8', 'ca6935', 'fd9e37',
          '252522', '889ba6', '3a776e', '60392f', '992a24', '6db6c4']
for name, hexcol in zip(['Fracture', 'Rib', 'Char', 'Ceramic', 'Copper', 'Hot edge',
                         'Seal', 'Livery', 'PCB', 'Scale', 'Live', 'Glass'], colors):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = tuple((int(hexcol[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
    mat.roughness = .38
    mat.metallic = .72 if name in ('Copper','Fracture','Rib') else .32
mats = [bpy.data.materials[n] for n in ('Fracture','Rib','Char','Ceramic','Copper','Hot edge',
                                         'Seal','Livery','PCB','Scale','Live','Glass')]
verts, faces, paint = [], [], []
tau = math.tau
cos, sin = math.cos, math.sin


def shell(rings, c, end, cap=True):
    base, n = len(verts), len(rings[0])
    for j, ring in enumerate(rings):
        verts.extend(ring)
        if not j:
            continue
        for k in range(n):
            a, b = base+(j-1)*n+k, base+(j-1)*n+(k+1)%n
            faces.append((a,b,b+n,a+n))
            paint.append(c(j,k) if callable(c) else c)
    if cap:
        faces.extend([tuple(range(base+n-1,base-1,-1)),tuple(range(len(verts)-n,len(verts)))])
        paint.extend([end,end])


def shaft(a,b,r,c,tip=None,n=8,edge=None):
    a,b=V(a),V(b)
    z=(b-a).normalized()
    x=z.orthogonal().normalized()
    y=z.cross(x)
    shell([[p+rad*(cos(i*tau/n)*x+sin(i*tau/n)*y) for i in range(n)]
           for p,rad in [(a,r),(b,tip or r)]],c,c if edge is None else edge)


def wire(points,r,c):
    for i,(a,b) in enumerate(zip(points,points[1:])):
        shaft(a,b,r,c,n=5,edge=5 if i==len(points)-2 else c)


def plate(points, z, thick, color, cut=0):
    shell([[(x,y,h) for x,y in points] for h in [z,z+thick]],cut,color)


def block(x,y,z,w,h,d,c):
    plate([(x-w/2,y-h/2),(x+w/2,y-h/2),(x+w/2,y+h/2),(x-w/2,y+h/2)],z-d/2,d,c,1)


def arc(lo,hi,r1,r2,z,w,n,c,lip=0):
    shell([[(r*cos(a),r*sin(a),d) for r,d in [(r1,z),(r1,z+w),(r2,z+w),(r2,z)]]
           for a in [lo+(hi-lo)*i/n for i in range(n+1)]],
          lambda j,k:lip if k==1 else c, 9)


def finish(name, bend=None):
    if bend:
        for i,p in enumerate(verts):
            verts[i]=bend(*p)
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    for mat in mats:
        mesh.materials.append(mat)
    for poly,p in zip(mesh.polygons,paint):
        poly.material_index=p
    assert not mesh.validate()
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bmesh.ops.triangulate(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    obj=bpy.data.objects.new(name,mesh)
    i=len(scene.objects)
    scene.collection.objects.link(obj)
    obj.location=((i%4-1.5)*3.55,(.5-i//4)*2.8,0)
    verts.clear()
    faces.clear()
    paint.clear()


# Laminated skin peeling away from a box spar, broken ribs and exposed wiring.
for wing in (True,False):
    right=1.22 if wing else .85
    tip=.21 if wing else -.57
    border=[(-1,-.61),(-.48,-.72),(right,tip),(right-.09,.57),(-.36,.66),
            (-.87,.59),(-.71,.42),(-1.03,.29),(-.58,.18),(-.84,.04),
            (-.74,-.24),(-1.18,-.37),(-.78,-.43)]
    plate(border,-.074,.085,2,9)
    plate(border,.074,.033,7,0)
    for y in [-.29,.27]:
        end=.06 if y<0 else .96
        block((end-1.18)*.5,y,0,end+1.18,.062,.17,1)
        block(-.956,y,.082,.4,.045,.02,0)
    for i in range(6):
        x=-.47+.219*i
        shaft((x,.468,.1),(x,.468,.128),.026,0,n=6)
    plate([(-.57,.385),(.63,.352),(.58,.39),(-.48,.42)],.107,.012,3)
    plate([(-.37,-.24),(-.18,-.2),(-.09,.25),(-.29,.26)],.107,.01,4 if wing else 3)
    for s in [-1,1]:
        wire([(-.4,s*.085,0),(-1.05,s*.12,0),(-1.18,s*.23,.08),(-1.39,s*.18,.12)],.023,4 if s==1 else 10)
    finish('wing' if wing else 'armor',lambda x,y,z:(x,y,z+.13*x*y+.58*max(0,x-.49)**2+.28*max(0,-x-.64)*sin(y*11)))

# Sheared turbine with three interrupted shroud bands and twisted blades.
arc(.34,5.21,.76,.82,-.36,.68,22,7)
arc(.38,5.02,.775,.884,.27,.113,22,1)
arc(.19,5.4,.79,.87,-.38,.092,22,1,4)
shaft((0,0,-.48),(0,0,.27),.23,1,.17,14,0)
shaft((0,0,.27),(0,0,.38),.139,0,.08,8,2)
for i in range(13):
    a=i*tau/14
    length=.76 if 1<=i<=11 else .47
    rings=[]
    for r in [.148,length*.62,length]:
        t=a+.48*r
        rings.append([(r*cos(t+delta),r*sin(t+delta),z+.12*r) for delta,z in
                      [(-.14,-.22),(.15,.04),(.14,.11),(-.16,-.15)]])
    shell(rings,0 if i%2 else 1,4)
for i in range(7):
    a=.56+.68*i
    shaft((.81*cos(a),.81*sin(a),.369),(.81*cos(a),.81*sin(a),.41),.041,2,n=6)
finish('rotor')

# Manifold with a torn hose and exposed conductor bundle.
for j,y in enumerate([-.18,.13]):
    x=.68-j*.22
    shaft((-.84,y,0),(x,y,0),.142,0 if j else 4,n=10)
    for k in [-.76,-.43,.23,x-.07]:
        shaft((k-.04,y,0),(k+.04,y,0),.19,1,n=10)
    shaft((x,y,0),(x+.018,y,0),.105,2,n=10)
    wire([(-.81,y,0),(-1.01,1.35*y,.02),(-1.19,1.99*y,.31)],.062,6)
    for k in [-1,1]:
        wire([(x,y+.04*k,0),(x+.2,y+k*.07,.05),(x+.37,y+.14*k,-.05)],.026,4 if k==1 else 10)
block(-.31,-.03,0,.29,.71,.38,7)
block(-.32,-.03,.205,.18,.47,.042,2)
finish('pipe')

# Hinge truss and one fractured telescoping pushrod.
for s in [-1,1]:
    block(0,s*.228,0,1.99,.07,.14,1)
    block(.02,s*.251,.07,1.9,.043,.025,0)
    shaft((-.85,s*.21,-.13),(-.85,s*.21,.18),.121,0,n=8,edge=2)
for i in range(5):
    x=-.91+i*.36
    y=.22*(-1)**i
    shaft((x,y,0),(x+.36,-y,0),.04,4,n=5)
shaft((-.63,0,.13),(.08,0,.13),.094,7)
shaft((.08,0,.13),(.55,0,.13),.043,0)
wire([(.53,0,.13),(.68,.06,.15),(.78,.4,.27),(1.08,.44,.11)],.037,6)
finish('spar',lambda x,y,z:(x,y-.43*max(0,x-.45),z+.34*x*x))


# Exposed logic board, severed traces, cracked ceramic capacitors.
plate([(-.8,-.31),(-.56,-.41),(.43,-.4),(.38,-.27),(.67,-.1),(.52,.09),
       (.82,.25),(.75,.5),(-.76,.56)],-.04,.08,8,9)
for i in range(6):
    y=.39-i*.126
    block(-.035,y,.051,.99,.023,.014,4)
    block(-.685,y,.066,.143,.066,.09,3)
    block(.17,y,.08,.14,.06,.103,1 if i%3 else 0)
block(-.23,.1,.107,.54,.5,.135,2)
block(-.23,.1,.19,.39,.32,.05,1)
for i in range(4):
    block(-.34+.077*i,.1,.235,.024,.31,.056,0)
    block(-.34+.077*i,-.22,.096,.03,.15,.035,4)
for x in (-.47,.34):
    shaft((x,.39,0),(x,.39,.29),.108,1,n=10,edge=0)
finish('board')

# Scorched arc of an exhaust cone. Exposed insulation and cooling coils.
arc(-1.37,1.41,.69,.742,-.43,.79,13,2)
arc(-1.22,1.33,.764,.85,.07,.29,12,7)
for z in [-.38,-.24,-.11,.04,.31]:
    arc(-1.32,1.27,.738,.804,z,.052,11,4 if z<0 else 1)
for i in range(7):
    a=-1.12+i*.36
    arc(a,a+.303,.803,.844,-.4,.43,3,1,9)
    shaft((.79*cos(a),.79*sin(a),-.34),(.82*cos(a),.82*sin(a),.24),.036,0,n=5)
finish('cowling',lambda x,y,z:(x-.46+.09*sin(4*y)*z,y,z+.13*max(0,y-.23)*cos(y*27)))

# Warped canopy glass enclosed on two sides by the snapped frame.
plate([(-1,-.37),(.23,-.51),(.19,-.16),(.6,-.08),(.49,.03),(.77,.24),
       (.32,.22),(.55,.4),(-.47,.35)],-.035,.076,11)
for a,b in [((-1,-.37,0),(-.47,.35,0)),((-.47,.35,0),(.74,.406,0))]:
    shaft(a,b,.076,1,n=6,edge=0)
wire([(-.92,-.36,0),(-.17,-.44,.01),(.48,-.47,.04)],.049,4)
finish('glass',lambda x,y,z:(x,y,z+.26*x*x-.18*y))

dst=str(root/'tools'/'salvage.blend')
bpy.ops.wm.save_as_mainfile(filepath=dst,compress=True)
bpy.ops.wm.open_mainfile(filepath=dst)
parts={}
for ob in sorted(bpy.context.scene.objects,key=lambda o:o.name):
    m=ob.data
    assert len(m.materials)==len(colors) and not m.validate()
    m.calc_loop_triangles()
    raw=bytearray(struct.pack('<H',len(m.vertices)))
    for v in m.vertices:
        raw.extend(struct.pack('<3h',*(round(q*10000) for q in v.co)))
    for f in m.loop_triangles:
        assert f.area>1e-9,(ob.name,f.area)
        raw.extend(struct.pack('<3HB',*f.vertices,f.material_index))
    parts[ob.name]=base64.b64encode(raw).decode()
    print('Verified', ob.name,len(m.vertices),len(m.loop_triangles))
out=root/'src/refit/salvageData.mjs'
out.write_text('// Generated by tools/salvage.py. Little-endian vertex count, signed XYZ, then triangle indices and paint ID.\n'
               'export const colors='+json.dumps(colors)+';\nexport const parts='+json.dumps(parts,indent=2)+';\n')
