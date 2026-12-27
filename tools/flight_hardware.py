"""Build the flight hardware library with Blender 5 (background, factory startup).

Game coordinates: +X outboard, +Y up, +Z aft. Objects are laid out on a
workbench in Blender. The game uses the local coordinates about each pivot.
"""
from pathlib import Path
from math import cos, sin, tau
import bpy
import bmesh

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0

GRAPHITE, STEEL, SILVER = '192536', '526b88', 'b2cad7'
CERAMIC, COPPER, AMBER = 'e1e9ea', 'cb6730', 'ffba55'


def linear(hex_color):
    def channel(x):
        s = int(x, 16) / 255
        return s/12.92 if s < .04045 else ((s+.055)/1.055)**2.4
    return tuple(channel(hex_color[i:i+2]) for i in (0, 2, 4)) + (1.,)


class Part:
    def __init__(self):
        self.points, self.faces, self.colors = [], [], []

    def loft(self, rings, color, loop=False):
        base = len(self.points)
        n = len(rings[0])
        for ring in rings:
            assert len(ring) == n
            self.points.extend((x, -z, y) for x, y, z in ring)
        faces = []
        for i in range(len(rings) if loop else len(rings)-1):
            a, b = base + i*n, base + (i+1) % len(rings)*n
            for j in range(n):
                k = (j+1) % n
                faces.append((a+j, a+k, b+k, b+j))
        if not loop:
            faces.extend((tuple(reversed(range(base, base+n))),
                          tuple(range(len(self.points)-n, len(self.points)))))
        self.faces.extend(faces)
        self.colors.extend([linear(color)] * len(faces))

    def lathe(self, section, color, steps=48, angle=0., sweep=tau):
        # Interleaved concentric profiles have real back faces and bores.
        self.loft([[(r*cos(a), r*sin(a), z) for r, z in section]
                   for i in range(steps+int(sweep != tau))
                   for a in [angle + i*sweep/steps]], color, sweep == tau)

    def rail(self, stations, color, angle=0., axis='x'):
        rings = []
        for x, y, z, width, height in stations:
            ring = []
            for u, v in [(-1,-.61),(-.76,-1),(.76,-1),(1,-.61),
                         (1,.61),(.76,1),(-.76,1),(-1,.61)]:
                a, b = width*u, height*v
                px, py, pz = {'x': (x,y+a,z+b), 'z': (x+a,y+b,z),
                              'y': (x+a,y,z+b)}[axis]
                ring.append((px*cos(angle)-py*sin(angle), px*sin(angle)+py*cos(angle), pz))
            rings.append(ring)
        self.loft(rings, color)

    def finish(self, name, x, bevel):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.update()
        rgb = mesh.color_attributes.new(name="Paint", type='BYTE_COLOR', domain='CORNER')
        for poly, color in zip(mesh.polygons, self.colors):
            for v in poly.loop_indices:
                rgb.data[v].color = color
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        assert all(e.is_manifold for e in bm.edges)
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name, mesh)
        obj.location.x = x
        bpy.context.collection.objects.link(obj)
        mat = bpy.data.materials.new(name + ' enamel')
        if bpy.app.version < (5, 0, 0):
            mat.use_nodes = True
        shader = mat.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Metallic'].default_value = .48
        shader.inputs['Roughness'].default_value = .34
        color = mat.node_tree.nodes.new('ShaderNodeVertexColor')
        color.layer_name = 'Paint'
        mat.node_tree.links.new(color.outputs['Color'], shader.inputs['Base Color'])
        mesh.materials.append(mat)
        # Keep bevels editable. Low curvature sections shade across radial seams.
        m = obj.modifiers.new('Machined edges', 'BEVEL')
        m.width, m.segments, m.angle_limit = bevel, 1, .66
        m.harden_normals = True
        for poly in mesh.polygons:
            poly.use_smooth = True
        for edge in mesh.edges:
            edge.use_edge_sharp = False
        w = obj.modifiers.new('Panel normals', 'WEIGHTED_NORMAL')
        w.keep_sharp = True
        w.weight = 70
        bpy.context.view_layer.update()
        result = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
        result.calc_loop_triangles()
        print(name, len(result.loop_triangles), 'triangles')


# Recessed bearing race, twelve raised thermal tiles, alternating inspection marks.
p = Part()
p.lathe([(.81,-.27),(1.06,-.27),(1.16,-.18),(1.16,-.08),
         (1.095,.032),(.92,.051),(.82,.009)], GRAPHITE, 64)
p.lathe([(.78,-.06),(.86,-.058),(.895,.047),(.845,.111),(.783,.093)], SILVER)
p.lathe([(1.10,-.127),(1.174,-.127),(1.174,-.084),(1.11,-.085)], COPPER)
for i in range(12):
    a = i*tau/12
    p.lathe([(.88,.006),(1.11,-.05),(1.13,.034),(1.07,.103),(.946,.14),(.9,.12)],
            STEEL if i % 3 else CERAMIC, 4, a+.014, tau/12-.028)
    p.lathe([(.956,.126),(1.021,.10),(1.018,.124),(.96,.153)],
            AMBER if i % 3 else GRAPHITE, 3, a+.089, .27)
p.finish('Stator', -3, .006)

# Overlapping, hook-shaped radial jaws. Each shoe slides on a single +X rail.
p = Part()
p.rail([(-.26,0,.10,.126,.072),(-.18,0,.14,.185,.17),
        (.04,0,.098,.20,.19),(.28,0,-.025,.136,.165),(.36,0,-.12,.09,.08)], GRAPHITE)
p.rail([(-.245,0,.164,.125,.08),(-.155,0,.303,.17,.074),(.055,0,.28,.19,.07),
        (.23,0,.16,.158,.055),(.30,0,.06,.115,.036)], SILVER)
p.rail([(-.134,0,.38,.077,.019),(.044,0,.358,.09,.023),(.18,0,.256,.073,.018)], COPPER)
for y in (-.105, .105):
    p.rail([(-.115,y,.371,.014,.012),(.036,y,.35,.014,.012)], GRAPHITE)
p.finish('Latch', -1, .012)

# Swept fin, reinforced root and cap. The neutral enamel takes squadron livery.
p = Part()
p.rail([(-.12,-.18,0,.109,.48),(0,.11,.035,.14,.534),(.31,.67,.155,.105,.384),
        (.56,1.18,.38,.071,.23),(.57,1.30,.435,.051,.177)], 'ffffff', axis='y')
p.rail([(-.08,-.10,0,.13,.52),(.04,.15,.04,.149,.545),(.12,.31,.07,.142,.487)], STEEL, axis='y')
p.rail([(.49,1.062,.327,.081,.274),(.523,1.118,.355,.081,.255)], GRAPHITE, axis='y')
p.rail([(.554,1.19,.38,.076,.237),(.58,1.314,.44,.058,.18)], 'fdfdfd', axis='y')
p.finish('Winglet', 0, .015)

# Pulse charge. The exposed copper belt and hot rear throat rotate about Z.
p = Part()
p.lathe([(.038,-1.66),(.34,-1.52),(.7,-1.19),(.94,-.65),(.97,.72),
         (.79,1.12),(.60,1.35),(.43,1.36),(.40,.68),(.038,.50)], GRAPHITE, 32)
for i in range(8):
    a = i*tau/8
    p.lathe([(.37,-1.47),(.71,-1.21),(.98,-.65),(1.01,-.22),(.93,-.2),(.60,-1.12)],
            CERAMIC if i % 2 else STEEL, 4, a+.031, .724)
    p.lathe([(.93,.20),(1.026,.23),(1.04,.69),(.90,1.01),(.77,.98),(.89,.68)],
            COPPER if i % 2 else SILVER, 4, a+.031, .724)
    if i % 2 == 0:
        p.rail([(.88,0,.54,.119,.47),(1.18,0,.82,.098,.395),
                (1.39,0,1.15,.058,.18)], STEEL, a)
p.lathe([(.43,1.28),(.645,1.23),(.653,1.37),(.578,1.45),(.455,1.45)], SILVER)
p.finish('PulseCharge', 3, .01)

# Raised blast-door armour, a central louvre and two bronze bearing rails.
p = Part()
p.rail([(0,-.94,0,.24,.036),(0,-.77,0,.436,.074),
        (0,.66,0,.436,.074),(0,.94,0,.26,.045)], GRAPHITE, axis='y')
for side in (-1, 1):
    p.rail([(side*.23,-.93,.024,.038,.032),(side*.321,-.68,.084,.072,.064),
            (side*.321,.63,.084,.072,.064),(side*.21,.907,.035,.044,.028)],
           STEEL, axis='y')
    p.rail([(side*.317,-.51,.151,.018,.012),(side*.317,.51,.151,.018,.012)],
           COPPER, axis='y')
for i in range(6):
    y = (i-2.5)*.157
    p.rail([(-.22,y,.082,.042,.019),(-.18,y,.094,.057,.035),
            (.18,y,.094,.057,.035),(.22,y,.082,.042,.019)], '889cb4')
for side in (-1, 1):
    p.rail([(-.214,side*.637,.078,.052,.04),(0,side*.717,.069,.089,.062),
            (.214,side*.637,.078,.052,.04)], STEEL)
    p.rail([(-.1,side*.702,.134,.027,.012),(.1,side*.702,.134,.027,.012)], AMBER)
p.finish('Shutter', 5.5, .002)

# Three overlapping scutes on each flank of the articulated serpent. The
# back edge narrows to clear the next vertebra at the tightest bend.
p = Part()
for side in (-1, 1):
    for layer in range(3):
        z = .465 - layer*.45
        x = 1.08 - layer*.062
        p.rail([(side*(x-.12),.07,z-.62,.039,.16),
                (side*x,.072,z-.28,.103,.438),
                (side*(x-.072),.096,z+.13,.17,.595),
                (side*(x-.216),.122,z+.25,.083,.445)],
               ['7b3841', '49283a', '613148'][layer], axis='z')
        p.rail([(side*(x+.044),.056,z-.33,.024,.141),
                (side*(x+.104),.075,z-.22,.021,.315),
                (side*(x+.103),.082,z-.132,.02,.359)],
               COPPER, axis='z')
p.finish('Scutes', 7.65, .013)

# Blender exports Blender -Y to glTF +Z. Keep each pivot local for instancing.
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'tools/flight_hardware.blend'), compress=True)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'assets/models/flight_hardware.glb'),
                         export_format='GLB', export_apply=True, export_yup=True,
                         export_vertex_color='ACTIVE', export_normals=True,
                         export_texcoords=False, export_animations=False)
