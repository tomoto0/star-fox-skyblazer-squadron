"""Blender --background --factory-startup --python tools/rotor.py"""
import bpy, math, json, pathlib
root=pathlib.Path(__file__).resolve().parents[1]
scene=bpy.data.scenes.new('Axial compressor')
bpy.context.window.scene=scene
verts=[];faces=[]
def point(r,a,z):
    verts.append((r*math.cos(a),r*math.sin(a),z))
def strip(n,profile,arc=math.tau,start=0):
    base=len(verts); m=len(profile)
    closed=arc==math.tau
    for i in range(n+int(not closed)):
        for r,shift,z in profile: point(r,start+i*arc/n+shift,z)
    for i in range(n):
        for j in range(m):
            a=base+i*m;b=base+((i+1)%n if closed else i+1)*m
            k=(j+1)%m
            faces.append((a+j,b+j,b+k,a+k))
    if not closed:
        faces.extend([tuple(base+j for j in reversed(range(m))),tuple(base+n*m+j for j in range(m))])
strip(48,[(.86,0,0),(.86,0,.064),(.89,0,.10),(.97,0,.10),(1,0,.074),(1,0,0)])
strip(32,[(.46,0,0),(.46,0,.085),(.50,0,.12),(.55,0,.12),(.56,0,0)])
for j in range(20):
    a=math.tau*j/20
    strip(3,[(.54,0,.04),(.55,0,.104),(.70,.082,.115),(.88,.245,.066),(.88,.245,.013),(.70,.082,.05)],.135,a)
    strip(3,[(.896,0,.092),(.896,0,.124),(.956,0,.124),(.956,0,.092)],.16,a)
mesh=bpy.data.meshes.new('Swept blades');mesh.from_pydata(verts,[],faces);mesh.update()
obj=bpy.data.objects.new('Titanium impeller',mesh);scene.collection.objects.link(obj)
bpy.context.view_layer.objects.active=obj;obj.select_set(True)
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.object.mode_set(mode='OBJECT')
mesh.calc_loop_triangles()
buf=[round(c,5) for t in mesh.loop_triangles for i in t.vertices for c in mesh.vertices[i].co]
(root/'src/entities/rotorMesh.js').write_text('// Generated with tools/rotor.py\nexport default '+json.dumps(buf,separators=(',',':'))+';\n')
print(len(mesh.loop_triangles),'triangles')
bpy.ops.wm.save_as_mainfile(filepath=str(root/'tools/rotor.blend'),compress=True)
