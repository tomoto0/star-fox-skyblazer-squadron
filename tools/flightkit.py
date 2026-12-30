"""Run blender -b -t 2 -P tools/flightkit.py. The workbench layout is for
inspection. Local Y points up, the pilot looks down -Z, pivots stay local.
"""
import base64
from math import cos, sin, tau
from pathlib import Path
import json
import struct
import bpy
import bmesh
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
colours = ['101926','263448','55677d','98b2be','eff4f0','c58640','ffb239',
           'cc2137','d8e7eb','75162c','151a26','6cbaec']
labels = ['Recess','Graphite','Gunmetal','Steel','Pearl','Bronze','Caution',
          'Squadron','Hull','Trim','Carbon','Optic']
metals = []
for label, c in zip(labels, colours):
    mat = bpy.data.materials.new(label)
    mat.diffuse_color = tuple((int(c[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
    mat.roughness = .36
    mat.metallic = .67 if label in ('Bronze','Gunmetal','Steel') else .27
    metals.append(mat)
verts, faces, ids = [], [], []


def loft(rings, face, end=None):
    start, n = len(verts), len(rings[0])
    for i, ring in enumerate(rings):
        assert len(ring) == n
        verts.extend(ring)
        if i:
            for k in range(n):
                a, b = start+(i-1)*n+k, start+(i-1)*n+(k+1)%n
                faces.append((a,b,b+n,a+n))
                ids.append(face(i,k) if callable(face) else face)
    if end is not None:
        faces.extend((tuple(range(start+n-1,start-1,-1)),tuple(range(len(verts)-n,len(verts)))))
        ids.extend((end,end))


def pin(p,q,r,metal,tip=None,n=8,cap=None):
    p, q = Vector(p), Vector(q)
    axis = (q-p).normalized()
    x = axis.orthogonal().normalized()
    y = axis.cross(x)
    loft([[origin+radius*(x*cos(tau*i/n)+y*sin(tau*i/n)) for i in range(n)]
          for origin,radius in [(p,r),(q,tip or r)]],metal,metal if cap is None else cap)


def band(z,r,w,h,c,lip,n=20,lo=0,span=tau,x=0,y=0):
    path = [(r-w,z),(r-.59*w,z+h),(r-.14*w,z+h),(r,z+.69*h),(r,z)]
    loft([[(x+cos(a)*u,y+sin(a)*u,v) for u,v in path]
          for a in [lo+span*i/n for i in range(n+1)]],
         lambda i,k: lip if k==1 else c, c if span<tau else None)


def plate(points,axis,at,h,c,side=1,b=.06):
    mx = sum(a for a,_ in points)/len(points)
    my = sum(a for _,a in points)/len(points)
    def project(x,y,z):
        if axis=='z':
            return x,y,z
        return (x,z,y) if axis=='y' else (z,y,x)
    loft([[project(x+(mx-x)*t,y+(my-y)*t,z) for x,y in points]
          for z,t in [(at-.5*h,b),(at-.36*h,0),(at+.36*h,0),(at+.5*h,b)]],
         lambda i,k: c if i!=2 else side,c)


def finish(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    for mat in metals:
        mesh.materials.append(mat)
    for p,index in zip(mesh.polygons,ids):
        p.material_index = index
    assert not mesh.validate()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00004)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bmesh.ops.triangulate(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name,mesh)
    i = len(scene.objects)
    scene.collection.objects.link(obj)
    obj.location = (3.4*(i%3-1),0,4.4*(i//3-1))
    verts.clear()
    faces.clear()
    ids.clear()


# A nacelle built around the existing secondary exhaust pivot. Pipe
# collars seat against the same conical bell on all five airframes.
loft([[(r*cos(i*tau/24),r*sin(i*tau/24),z) for i in range(24)]
      for z,r in [(-.87,.35),(-.59,.428),(-.28,.422),(-.22,.38),(.05,.385),
                  (.132,.367),(.118,.286),(-.24,.254),(-.43,.273)]],
     lambda j,k: [0,1,2,3,1,2,3,0,2][j] if j!=2 or k%3 else 1)
band(-.37,.442,.063,.069,1,3,24)
band(-.145,.421,.042,.038,1,5,24)
band(.04,.392,.064,.146,2,3,24)
for i in range(12):
    a = tau*i/12
    band(.14,.393,.106,.073,0,1 if i%3 else 5,2,a+.053,.414)
    pin((.343*cos(a),.343*sin(a),.21),(.338*cos(a),.338*sin(a),.226),.016,3,n=6)
    band(-.58,.447,.045,.16,2,7 if i%3 else 4,2,a+.06,.373)
finish('Nozzle')

# Tapered dorsal interceptor. A lower open grille is exposed on braking.
outline = [(-.234,-.04),(.234,-.04),(.342,.84),(.267,1.31),
           (.144,1.42),(-.144,1.42),(-.267,1.31),(-.342,.84)]
plate(outline,'y',.041,.11,8,2)
plate([(-.174,.131),(.174,.131),(.221,1.28),(-.221,1.28)],'y',.102,.029,7,9)
plate([(-.204,.14),(.204,.14),(.256,1.24),(-.256,1.24)],'y',-.024,.039,0)
for s in [-1,1]:
    pin((s*.206,.031,0),(s*.336,.031,0),.099,2,n=12,cap=3)
    pin((s*.23,-.041,.23),(s*.25,-.041,1.21),.035,3)
    for j in [0,1]:
        y = -.065 if not j else .088
        pin((s*.232,y,.622),(s*.232,y+.04,.622),.024,5,n=6)
for k in range(4):
    v = .29+k*.202
    plate([(-.194,v),(.194,v),(.206,v+.076),(-.206,v+.076)],'y',-.083,.032,2,0)
plate([(-.24,1.18),(.24,1.18),(.19,1.24),(-.19,1.24)],'y',.123,.024,4)
finish('Speed brake')

# Arrow section, a tapered root and a plated movable trailing edge.
for ventral in (False,True):
    col = 9 if ventral else 7
    path = [(-.88,-.17),(.43,-.17),(.83,.25),(1.19,1.95),
            (1.13,2.18),(.54,2.18),(-.52,.93)]
    plate(path,'x',0,.154,col,1,.047)
    plate([(-.96,-.12),(-.51,.94),(.56,2.21),(.67,2.17),(-.34,.84),(-.66,-.12)],'x',0,.192,8 if not ventral else 2)
    plate([(.557,.06),(.94,.29),(1.31,1.92),(1.17,2.07),(.98,1.66)],'x',0,.118,1,3)
    for s in (-1,1):
        plate([(.22,1.58),(.92,1.58),(1.06,1.84),(.423,1.84)],'x',s*.082,.022,7 if ventral else 8,col)
        plate([(-.34,.34),(.55,.42),(.84,1.31),(.42,1.12)],'x',s*.084,.023,col,2)
        for i in range(3):
            u = .35+.147*i
            plate([(u,.54),(u+.079,.56),(u+.18,.86),(u+.11,.84)],'x',s*.102,.022,0,2)
        pin((s*.092,.17,.2),(s*.14,.17,.2),.07,2,.062,8,3)
        pin((s*.141,.17,.2),(s*.15,.17,.2),.035,0,n=6)
    pin((0,.12,-.75),(0,.12,.61),.135,2,.11,10)
    finish('Ventral' if ventral else 'Stabilizer')

# Chamfered intake lips and splitter, following the forward shoulders.
outer = [(-.32,-.17),(-.16,-.33),(.21,-.33),(.395,-.16),
         (.358,.185),(.19,.351),(-.16,.319),(-.32,.19)]
loft([[(u*k,v*k,z) for u,v in outer]
      for z,k in [(1.21,1.07),(.42,1.18),(.016,1.1),(-.071,.96),
                  (-.082,.81),(.11,.71),(.17,.72)]],
     lambda j,k: [0,1,7 if 2<=k<=5 else 2,8,3,1,0][j])
for j in range(5):
    v = (j-2)*.079
    pin((-.163,v,-.034),(.199,v,-.034),.024,2 if j!=1 else 5,n=6)
plate([(-.18,-.172),(.155,-.172),(.212,.16),(-.18,.16)],'z',.035,.03,0)
plate([(.197,.344),(1.1,.416),(1.14,.064),(.09,-.045)],'x',.352,.14,7,1)
for i in range(4):
    v = .28+i*.179
    plate([(v,.297),(v+.079,.304),(v+.139,.063),(v+.048,.06)],'x',.425,.04,0,3)
finish('Intake')

# Plate over the shoulder leading up to the rear hinge, with service fasteners.
plate([(-.205,-1.29),(.17,-.68),(.358,.22),(.21,.42),(-.263,.14)],'y',0,.118,8,1)
plate([(-.175,-1.08),(.091,-.526),(.17,.061),(-.144,-.219)],'y',.076,.038,1,3)
for k in range(5):
    x, z = -.113+.025*k,-.712+.121*k
    pin((x-.029,.091,z),(x+.083+k*.018,.091,z+.034),.022,2 if k%2 else 3,n=6)
for x,z in [(.18,.16),(-.14,.021)]:
    pin((x,.046,z),(x,.089,z),.039,2,n=6,cap=1)
finish('Service hatch')

# A D-section rail between the revolving gun pod and its wing bearing.
pin((-.64,0,0),(.72,0,0),.306,2,.211,16)
for i in range(8):
    x = -.54+i*.157
    r = .379-.014*i
    pin((x,0,0),(x+.116,0,0),r,1 if i%3==1 else 2,r-.019,12,3)
plate([(-.56,-.32),(.5,-.19),(.68,.04),(.51,.21),(-.61,.35)],'y',.241,.14,7,9)
plate([(-.48,-.16),(.33,-.098),(.41,.116),(-.51,.209)],'y',.319,.042,0)
for x in [-.32,-.19,-.06,.07,.2]:
    pin((x,.336,-.105),(x-.03,.336,.127),.027,3,n=6)
pin((.38,-.156,-.15),(.38,-.156,-.82),.105,2,n=10)
pin((.38,-.156,-.69),(.38,-.156,-1.03),.074,3,n=10)
finish('Hinge')

# Save and reopen the actual Blender scene before encoding local triangles.
dst = str(root/'tools/flightkit.blend')
bpy.ops.wm.save_as_mainfile(filepath=dst,compress=True)
bpy.ops.wm.open_mainfile(filepath=dst)
parts = {}
for ob in sorted(bpy.context.scene.objects,key=lambda ob:ob.name):
    mesh = ob.data
    assert len(mesh.materials)==len(labels) and not mesh.validate()
    mesh.calc_loop_triangles()
    data = bytearray(struct.pack('<H',len(mesh.vertices)))
    for v in mesh.vertices:
        data.extend(struct.pack('<3h',*(round(q*10000) for q in v.co)))
    for tri in mesh.loop_triangles:
        assert tri.area>1e-10,(ob.name,tri.area)
        data.extend(struct.pack('<3HB',*tri.vertices,tri.material_index))
    parts[ob.name] = base64.b64encode(data).decode()
    print('Verified',ob.name,len(mesh.vertices),len(mesh.loop_triangles))
out = root/'src/refit/flightkitData.mjs'
out.write_text('// Generated by tools/flightkit.py. Coordinates in 0.1 mm.\n'
               'export const colors='+json.dumps(colours)+';\nexport const parts='+json.dumps(parts,indent=2)+';\n')
