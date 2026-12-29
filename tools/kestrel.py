"""Kestrel, fictional Skyblazer lock projectile. Run with Blender -b -P tools/kestrel.py.
Author at game scale (+Y up, -Z forward), then bake the evaluated surfaces by part.
"""
import bpy
from math import sin, cos, tau, pi
from pathlib import Path
import json

bpy.ops.wm.read_factory_settings(use_empty=True)
root = Path(__file__).resolve().parents[1]
scene = bpy.context.scene
palette = {}
for name, rgb in [('Pearl','e3ebef'),('Blue shadow','607788'),('Tungsten','213340'),
                  ('Amber','ff8423'),('Titanium','9eb3bd'),('Jet','0e1924'),('Stripe','eb4120')]:
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = tuple((int(rgb[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
    mat.metallic = .33
    mat.roughness = .37
    palette[name] = mat

def surface(name, verts, faces, paint, group=0, smooth=False):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    assert not mesh.validate()
    obj = bpy.data.objects.new(name,mesh)
    obj['batch'] = group
    scene.collection.objects.link(obj)
    for mat in palette.values():
        mesh.materials.append(mat)
    for face, c in zip(mesh.polygons,paint,strict=True):
        face.material_index = c
        face.use_smooth = smooth
    return obj

def lathe(name, rings, sides=24, partial=1., start=0):
    verts, faces, paint = [], [], []
    width = sides if partial==1. else sides+1
    for j,(z,r,c) in enumerate(rings):
        for i in range(width):
            a = tau*(i/sides*partial + start)
            verts.append((r*cos(a), r*sin(a), z))
        if j:
            for i in range(sides):
                k = width*(j-1)+i
                b = width*(j-1)+(i+1)%width
                faces.append((k,b,b+width,k+width))
                paint.append(c)
    surface(name,verts,faces,paint,smooth=partial==1.)

lathe('Radome and pearl skin',[
    (-4.9,.018,5),(-4.85,.18,2),(-4.68,.31,2),(-4.35,.455,4),(-3.98,.565,0),
    (-3.48,.665,0),(-3.37,.675,2),(-3.22,.69,3),(-3.12,.70,6),(-2.78,.71,0),
    (-2.69,.714,1),(-1.4,.72,0),(-1.33,.716,1),(.91,.716,0),(1.02,.72,2),
    (1.25,.72,3),(1.36,.712,2),(2.4,.704,0),(2.56,.698,1),(3.07,.69,4),
    (3.19,.672,2),(3.65,.59,1),(3.72,.603,3),(3.84,.61,2)])
lathe('Nozzle rim and inner bell',[(3.65,.56,1),(3.89,.609,4),(3.94,.57,2),
    (3.94,.47,4),(3.9,.435,3),(3.68,.39,5),(3.65,.02,2)])
for i in range(12):
    lathe('Fluting %02d'%i,[(3.21,.675,1),(3.57,.635,2),(3.86,.617,1)],2,.051,i/12)
for i in range(4):
    lathe('Identification bar %d'%i,[(-2.3,.714,1),(-1.59,.723,2)],2,.035,i/4-.018)
    lathe('Dorsal fairing %d'%i,[(-1.3,.71,1),(-.97,.752,4),(.46,.755,1),(.7,.71,4)],2,.036,i/4+.11)

# Chord sections with tapered edges, undersides and painted tips.
def foil(name,a,sections,group):
    verts, faces, paint = [], [], []
    for j,(r,z0,z1,h,c) in enumerate(sections):
        for f,v in [(0,0),(.18,1),(.74,.68),(1,0),(.74,-.68),(.18,-1)]:
            verts.append((r*cos(a)-v*h*sin(a),r*sin(a)+v*h*cos(a),z0+f*(z1-z0)))
        if j:
            for i in range(6):
                k=(j-1)*6+i
                b=(j-1)*6+(i+1)%6
                faces.append((k,b,b+6,k+6))
                paint.append(2 if i==2 else c if i<3 or c in (3,6) else 1)
    n=len(verts)
    faces.extend([tuple(reversed(range(6))),tuple(range(n-6,n))])
    paint.extend([2,2])
    surface(name,verts,faces,paint,group)

for i in range(2):
    foil('Swing wing %d'%i,pi*i,[(.5,-.94,.91,.165,2),(.87,-.8,1,.146,1),
        (1.08,-.63,1.04,.135,4),(2.97,.63,1.48,.08,0),(3.13,.75,1.51,.072,2),
        (3.46,1.07,1.57,.053,3),(3.6,1.24,1.57,.034,6)],i+1)
for i in range(4):
    foil('Tailplane %d'%i,pi/4+i*pi/2,[(.54,1.67,3.36,.12,1),
        (.87,1.99,3.49,.109,2),(1.46,2.85,3.68,.072,0),(1.65,3.15,3.76,.045,6)],0)
foil('Ventral scoop',-pi/2,[(.55,-1.76,2.21,.29,2),(.89,-1.62,1.14,.25,1),(1,-1.48,.12,.23,4)],0)

# Deduplicate within smooth surfaces only, preserving hard edges at the wing tips.
bpy.context.view_layer.update()
path = root/'tools/kestrel.blend'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True)
bpy.ops.wm.open_mainfile(filepath=str(path))
deps = bpy.context.evaluated_depsgraph_get()
batches=[]
for group in range(3):
    vertices, faces, lookup = [], [], {}
    for obj in bpy.context.scene.objects:
        if obj['batch'] != group: continue
        m = obj.evaluated_get(deps).data
        m.calc_loop_triangles()
        for tri in m.loop_triangles:
            for i in tri.vertices:
                v = m.vertices[i]
                normal = v.normal if tri.use_smooth else tri.normal
                key = tuple(round(c*1000) for c in (*v.co,*normal)) + (tri.material_index,)
                if key not in lookup:
                    lookup[key] = len(lookup)
                    vertices.extend(key)
                faces.append(lookup[key])
    assert len(faces)>0 and all(abs(i)<32767 for i in vertices)
    batches.append([vertices,faces])
    print('Kestrel part',group,len(lookup),'vertices',len(faces)//3,'triangles')
names=list(palette)
colors=[tuple(round(c*1000) for c in bpy.data.materials[n].diffuse_color[:3]) for n in names]
(root/'src/refit/kestrelData.mjs').write_text('// Generated from tools/kestrel.blend by tools/kestrel.py\nexport default '+json.dumps([colors,batches],separators=(',',':'))+';\n')
