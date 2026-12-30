"""Blender masters for the flight surfaces, gun carriages and locks.
blender -b -t 2 --python-exit-code 1 -P tools/precision.py

Y is altitude, +Z points aft on aircraft and out of a wall on buildings.
Non-uniform mounts use the same local origins as their mechanical parents.
"""
import sys
from math import cos, sin, tau
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
from mathutils import Euler
from meshbench import loft, pin, plate, finish, export, scene

sides = [-1, 1]


def cover(x, y, z, w, h, d, top, edge=1, cut=.18, axis='z'):
    a, b = w/2, h/2
    t = min(a, b)*cut
    outline = [(x+u, y+v) for u, v in [
        (-a+t, -b), (a-t, -b), (a, -b+t), (a, b-t),
        (a-t, b), (-a+t, b), (-a, b-t), (-a, -b+t)]]
    plate(outline, axis, z, d, top, edge, b=.098)


def blade(x, y, z, w, h, d, mat, lean=0, axis='z'):
    plate([(x-w/2-lean, y-h/2), (x+w/2-lean, y-h/2),
           (x+w/2+lean, y+h/2), (x-w/2+lean, y+h/2)],
          axis, z, d, mat, 1, b=.13)


def stud(x, y, z, r=.052):
    pin((x, y, z-.023), (x, y, z+.026), r, 0, r*.82, n=6, cap=3)


def port(x, y, z, r, glass=11, n=12):
    # Dark inset inside a chamfered socket with an independent glass surface.
    loft([[(x+r*a*cos(tau*i/n), y+r*a*sin(tau*i/n), z+b*r)
           for i in range(n)] for a, b in [
               (.99, -.26), (1, .38), (.84, .57), (.61, .57), (.57, .21)]],
         lambda j, k: [0, 1, 3, 5, 0][j], glass)


def fairing(frames, trim=7):
    # Curved shoulders meet a flat bed. Each station is a section across Z.
    loft([[(x*w, base+y*rise, z) for x, y in [
        (-1, 0), (-.92, .48), (-.68, .88), (-.43, 1), (.43, 1),
        (.68, .88), (.92, .48), (1, 0)]] for z, w, base, rise in frames],
        lambda j, k: [1, 8, trim, 2 if j == 1 else 8, trim, 8, 1, 0][k], 1)


# Flight deck. A flush optical blister follows the taper ahead of the glass.
fairing([(-1.12, .096, -.155, .135), (-.89, .171, -.147, .162),
         (-.49, .232, -.126, .21), (.21, .329, -.106, .266),
         (.61, .367, -.038, .217), (.8, .304, -.018, .151)])
loft([[(x*w, y+b, z) for x, b in [(-1, -.049), (1, -.049), (1, 0), (-1, 0)]]
      for z, w, y in [(-.89, .068, .026), (-.49, .102, .091), (.202, .137, .167)]], 9, 9)
for i in range(4):
    z = -.55+.182*i
    blade(0, z, .089+.106*(z+.55), .214+.015*i, .112, .065, 2 if i != 2 else 11, axis='y')
for s in sides:
    pin((s*.218, .047, -.233), (s*.324, .097, .61), .026, 3, n=6)
    pin((s*.138, .153, .424), (s*.138, .197, .422), .037, 1, n=8, cap=5)
blade(0, .517, .18, .205, .329, .023, 7, axis='y')
finish('Sightline')

# Mount this on the actual moving brake. No pipes crossing the hinge.
cover(0, .67, .119, .333, .898, .037, 9, axis='y')
for j in range(5):
    z = .334+j*.149
    plate([(z, .13), (z+.089, .123), (z+.11, .173), (z+.068, .19)],
          'x', 0, .215+j*.008, 3 if j < 4 else 5, 1)
for s in sides:
    pin((s*.143, .118, .242), (s*.168, .142, 1.024), .018, 4, n=6)
    pin((s*.243, .072, .666), (s*.243, .119, .666), .021, 1, n=6, cap=3)
finish('Brake cascade')

# The roll of the tips is produced at installation by the wing profile.
# X,Y are normalised span and chord, Z is the height off the cambered skin.
plate([(-.97, -.79), (-.71, -.96), (.96, -.83), (.78, .68),
       (.21, .91), (-.92, .74)], 'z', .017, .065, 8, 1)
plate([(-.91, -.63), (-.68, -.81), (.73, -.67), (.58, .52),
       (.41, .683), (-.781, .59)], 'z', .051, .033, 0, 9)
for i in range(6):
    x = -.686+i*.227
    h = .558-.021*i
    plate([(x, .059), (x+.134, .057), (x+.167, .119), (x+.078, .153)],
          'y', -.061, h*2, 3 if i not in (0, 5) else 7, 2)
for u in [-.826, .776]:
    stud(u, -.62, .074, .048)
finish('Wing gill')

# Lead ship. The outboard shoulder runs back to a split exhaust slot.
fairing([(-.942, .058, -.058, .092), (-.497, .168, -.055, .174),
         (-.136, .236, -.039, .247), (.303, .23, -.032, .227),
         (.616, .166, -.028, .142)])
for s in sides:
    pin((s*.129, .089, -.44), (s*.182, .093, .363), .029, 9, .047, n=7)
    pin((s*.182, .093, .351), (s*.142, .069, .622), .049, 2, .036, n=8, cap=11)
    plate([(s*.173, -.216), (s*.304, .31), (s*.287, .473), (s*.148, .31)],
          'y', .067, .059, 7, 9)
blade(0, .026, .205, .176, .282, .039, 7, axis='y')
finish('Lead stabiliser')

# VEGA. Forward-swept range probe with a stepped optical collar.
fairing([(-.902, .088, -.04, .149), (-.52, .143, -.045, .183),
         (.14, .218, -.039, .205), (.657, .102, -.041, .093)], 9)
for a, b, r, R, m in [(-1.52, -1.26, .019, .053, 3), (-1.273, -.741, .043, .064, 2),
                       (-1.02, -.83, .079, .092, 5), (-.87, -.496, .096, .115, 7)]:
    pin((0, .068, a), (0, .068, b), r, m, R, n=10)
for s in sides:
    plate([(s*.13, -.31), (s*.247, -.64), (s*.225, .15),
           (s*.123, .43)], 'y', .094, .108, 7, 1)
    pin((s*.19, .117, -.391), (s*.195, .122, .057), .024, 11, n=6)
finish('Vega probe')

# NOVA. Twin booms carry an outboard heat exchanger with open fins.
fairing([(-.713, .157, -.053, .171), (-.381, .272, -.051, .305),
         (.282, .255, -.043, .319), (.768, .14, -.027, .18)])
cover(0, -.021, .25, .347, .83, .062, 1, axis='y')
for j in range(6):
    blade(0, -.325+j*.123, .292, .32, .061, .053, 3 if j%3 else 5, axis='y')
for s in sides:
    pin((s*.174, .118, -.476), (s*.243, .146, .283), .033, 3, n=6)
    pin((s*.243, .146, .283), (s*.128, .124, .723), .035, 5, n=6)
port(0, .07, .755, .096, 0, n=8)
finish('Nova cooler')

# KIT. A staggered pair of split, low-drag vane tips.
for i in range(2):
    x = -.12+.208*i
    z = i*.294
    loft([[(x+w*u, v*h-.026, t+z) for u, v in
           [(-1, 0), (-.61, .62), (-.12, 1), (.23, .96), (.84, .56), (1, 0)]]
          for t, w, h in [(-.845, .046, .096), (-.15, .137, .236),
                          (.178, .119, .33-.091*i), (.78, .03, .108)]],
         lambda j, k: 1 if k in [0, 4, 5] else 4 if j == 2 and k == 2 else 7, 9)
    pin((x, .063, z-.716), (x, .15, z+.021), .042, 2, n=7)
    pin((x, .136, z-.248), (x, .171, z+.019), .046, 5, n=7)
finish('Kit split fin')

# Secondary engines. Interleaved hot and cold petals surround a clear bore.
for i in range(10):
    a = i*tau/10
    loft([[(R*cos(a+b), R*sin(a+b), z) for R, b in
           [(r-.034, -arc), (r, -arc), (r+.037, 0), (r, arc), (r-.034, arc)]]
          for r, arc, z in [(.39, .252, -.094), (.424, .298, .067),
                            (.395, .287, .24), (.35, .251, .357+.045*(i%2))]],
         lambda j, k: 0 if k == 4 else 7 if j == 1 else (2 if k == 1 else 3) if j == 2 else 1, 5)
    if i%2 == 0:
        pin((.436*cos(a), .436*sin(a), .04), (.412*cos(a), .412*sin(a), .235), .024, 3, n=6)
finish('Reheat sleeve')


# Armour. A pair of access panels follow the shoulder of the glacis.
plate([(-.92, -.857), (.448, -.929), (.936, -.461), (.752, .739),
       (-.13, .976), (-.906, .589)], 'z', .026, .197, 1, 0)
plate([(-.81, -.764), (.366, -.842), (.821, -.398), (.621, .65),
       (-.08, .84), (-.806, .504)], 'z', .15, .16, 8, 2)
cover(-.117, .031, .234, 1.127, .714, .138, 0)
for k in range(4):
    blade(-.463+k*.23, .032, .326, .129, .621, .14, 3 if k != 3 else 7, -.067)
for s in sides:
    stud(-.562, s*.562, .232)
    pin((.489, s*.39, .217), (.559, s*.39, .365), .052, 3, n=6)
pin((.559, -.39, .366), (.559, .39, .366), .057, 5, n=7)
blade(.037, -.592, .232, .599, .146, .044, 7)
finish('Glacis')

# Cast chevrons on the top track run, including the hinge barrels.
for j in range(6):
    y = -.83+j*.331
    blade(0, y, .024, 1.897, .299, .19, 1)
    for s in sides:
        plate([(s*.022, y+.009), (s*.823, y-.138), (s*.85, y-.043), (s*.022, y+.124)],
              'z', .133, .121, 2 if j%3 else 3, 0)
        pin((s*.56, y+.152, .06), (s*.962, y+.152, .06), .064, 2, n=6, cap=5)
finish('Track return')

# A compact walking joint. The inner damper remains visible between plates.
cover(0, 0, .041, 1.827, 1.628, .217, 1, cut=.52)
for s in sides:
    plate([(s*.217, -.844), (s*.71, -.684), (s*.937, .395), (s*.462, .823),
           (s*.192, .662)], 'z', .209, .222, 8, 2)
    blade(s*.501, -.017, .32, .147, 1.024, .055, 7, s*.101)
pin((0, -.743, .166), (0, .759, .166), .149, 3, n=9)
for j in [-1, 0, 1]:
    pin((0, .437*j-.077, .171), (0, .437*j+.077, .171), .196, 5 if j == 0 else 2, n=10)
for s in sides:
    pin((-.354, s*.794, .173), (.354, s*.794, .173), .157, 1, n=8, cap=3)
finish('Damping shoe')

# Recoil rails are concentric about the gun axis. No geometry crosses
# the bore. Fixed lugs are carried by the recoiling barrel itself.
for s in sides:
    x = s*.695
    pin((x, 0, -.886), (x, 0, .819), .078, 3, n=7)
    pin((x, 0, -.69), (x, 0, .103), .127, 2, .103, n=8)
    for z in [-.709, .624]:
        plate([(x-s*.202, -.254), (x+s*.097, -.129), (x+s*.153, .081),
               (x-s*.134, .28)], 'z', z, .203, 7, 1)
        stud(x, 0, z+.103, .057)
    pin((x, 0, -.057), (x, 0, .018), .142, 5, n=8)
finish('Recoil guide')

# Remote sight: offset cameras, stepped prism, weather visor and colour bar.
cover(0, 0, .053, 1.945, 1.021, .435, 2, 0, .46)
cover(0, -.027, .271, 1.794, .755, .151, 0, 8, .41)
port(-.39, -.017, .359, .329)
port(.331, .066, .358, .204, 6, 10)
port(.638, -.132, .373, .109, 11, 8)
for j in range(3):
    blade(.127+.138*j, -.217, .362, .088, .078, .063, 5 if j == 2 else 3)
plate([(-1, -.153), (1, -.153), (.918, .598), (.673, .709), (-.829, .626)],
      'y', .467, .105, 8, 1)
blade(0, .469, .655, .906, .089, .095, 7)
for s in sides:
    stud(s*.847, .184, .319)
finish('Rangefinder')

# Retracted power drums and heat pipes in the plinth recess.
cover(0, 0, 0, 1.942, 1.733, .277, 1, 0, .37)
cover(0, .069, .129, 1.735, 1.296, .137, 0)
for x in [-.536, 0, .536]:
    pin((x, -.481, .236), (x, .584, .236), .193, 2 if x else 5, n=8)
    for y in [-.281, .307]:
        pin((x, y-.064, .236), (x, y+.064, .236), .217, 3, n=8)
for s in sides:
    blade(0, s*.675, .241, 1.608, .148, .213, 7)
    stud(s*.771, .654, .359, .067)
finish('Capacitor bay')

# Remote weapon pedestal bearing with exposed pinion teeth. Inner radius
# clears the search mast and the horn behind a tracking dish.
for k in range(12):
    a = k*tau/12
    loft([[(r*cos(a+b), r*sin(a+b), z) for r, b in
           [(.555, -.218), (.929, -.212), (1, .173), (.621, .203)]]
          for z in [-.066, .164]], lambda j, i: 0 if i == 3 else 2, 7 if k%3 == 0 else 3)
    if k%2 == 1:
        stud(.772*cos(a), .772*sin(a), .169, .074)
finish('Azimuth gear')


# Buildings. The command balcony has a cantilevered floor, angled
# mullions and an overhanging visor. The roofline stays readable at speed.
cover(0, 0, -.021, 1.964, 1.205, .353, 1, cut=.36)
for i in range(7):
    x = (i-3)*.247
    blade(x, .133, .171, .224, .584, .085, 11 if i not in (1, 5) else 5)
    pin((x-.107, -.234, .193), (x-.107, .446, .303), .023, 3, n=5)
plate([(-1, -.1), (1, -.1), (.903, .499), (-.903, .499)], 'y', .555, .163, 8, 2)
plate([(-1, -.12), (1, -.12), (.868, .683), (-.868, .683)], 'y', -.348, .146, 2, 7)
for x in [-.803, -.399, 0, .399, .803]:
    pin((x, -.713, .02), (x, -.357, .57), .042, 3, n=6)
    pin((x, -.355, .624), (x, .091, .624), .024, 2, n=5)
for y in [-.091, .082]:
    pin((-.851, y, .623), (.851, y, .623), .018, 5, n=5)
finish('Watch deck')

# Airfield ground supply. Grouped flexible lines exit the bottom of
# the cabinet and turn into the wall. Each clamp has a bronze ferrule.
cover(0, .251, .059, 1.911, 1.405, .316, 2)
for s in sides:
    x = .452*s
    cover(x, .273, .209, .789, 1.111, .143, 8)
    blade(x, .515, .288, .558, .315, .081, 1)
    for i in range(3):
        blade(x, .408+i*.095, .34, .437, .041, .055, 3 if i else 7)
    for d in sides:
        u = x+.158*d
        pin((u, -.257, .074), (u, -.728, .207), .073, 5 if d == 1 else 1, n=7)
        pin((u, -.728, .207), (u, -.937, -.084), .073, 2, n=7)
        pin((u, -.418, .116), (u, -.53, .152), .103, 3, n=7)
    stud(x-.214, -.064, .286)
    blade(x+.113, -.065, .29, .217, .15, .059, 7)
finish('Switchboard')

# Raised spine with triangulated webs across the barrel roof of a hangar.
for s in sides:
    x = s*.561
    pin((x, -.954, .134), (x, .954, .134), .072, 3, n=7)
    pin((x, -.913, .368), (x, .913, .368), .048, 5, n=6)
    for i in range(5):
        y = i*.429-.857
        pin((x, y, .021), (x, y, .389), .046, 2, n=6)
        if i != 4:
            pin((x, y, .366), (x, y+.427, .136), .034, 2, n=5)
for j in range(5):
    y = j*.431-.862
    blade(0, y, .046, 1.768, .143, .194, 1)
    blade(0, y, .202, .827, .341, .243, 8 if j%2 == 0 else 7)
    blade(0, y, .338, .594, .135, .058, 2)
finish('Truss spine')

# Radar. Coaxial drive and a short, flared waveguide on the rear face.
for i in range(8):
    a = i*tau/8
    loft([[(r*cos(a+b), r*sin(a+b), z) for r, b in
           [(.283, -.339), (.952, -.227), (.967, .166), (.284, .311)]]
          for z in [-.066, .106, .154]], lambda j, k: 8 if j == 2 else 1, 3 if i%2 else 7)
    x, y = .71*cos(a), .71*sin(a)
    stud(x, y, .158, .093)
pin((0, 0, .07), (0, 0, .278), .396, 1, .341, n=14)
port(0, 0, .281, .284, 2, n=12)
finish('Feed coupling')

# Tunnel jambs. A pair of counter-running cylinders with recessed centre,
# flushed backing, clevis heads and protective diagonal cheeks.
cover(0, 0, -.029, 1.891, 1.877, .26, 2, cut=.33)
cover(0, 0, .099, 1.737, 1.481, .168, 0)
for s in sides:
    v = s*.391
    pin((-.782, v, .234), (.785, v, .234), .104, 3, n=9)
    pin((s*.109, v, .234), (s*.716, v, .234), .181, 7, n=9)
    for x in [.121, .564]:
        pin((s*x, v, .234), (s*(x+.08), v, .234), .2, 2, n=8)
    cover(s*.742, 0, .228, .327, 1.731, .358, 8)
    for y in sides:
        stud(s*.742, .543*y, .409, .103)
    blade(0, s*.799, .224, 1.073, .169, .237, 5)
blade(0, .011, .195, 1.145, .161, .104, 1)
for j in [-1, 0, 1]:
    blade(j*.317, .011, .272, .239, .127, .075, 6 if j == 0 else 3, -.051)
finish('Lock piston')

# Recessed wall bay. All coordinates deliberately lie within ±1 by ±1
# and [0,.55] in relief. The installation warps it along the actual bend.
cover(0, 0, .083, 1.913, 1.836, .156, 2, cut=.34)
cover(0, 0, .154, 1.683, 1.612, .093, 0)
for s in sides:
    blade(s*.802, 0, .243, .128, 1.41, .18, 7)
    for j in range(4):
        blade(s*.805, -.42+.27*j, .351, .157, .078, .085, 3, -.042*s)
    pin((-.617, .59*s, .233), (.617, .59*s, .233), .084, 5, n=7)
for i in range(3):
    u = -.431+i*.431
    cover(u, -.038, .24, .384, .909, .161, 8)
    for j in range(3):
        blade(u, .051+j*.106, .352, .262, .059, .116, 1)
    blade(u, -.243, .354, .237, .092, .12, 7 if i != 1 else 11)
finish('Relay recess')

# Alternating pressure wedges. Widely spaced ribs break the receding
# silhouette without filling the opening or moving the collision wall.
plate([(-.94, -.73), (-.46, -.941), (.582, -.913), (.976, -.557),
       (.751, .85), (-.814, .898)], 'z', .046, .21, 1)
for s in sides:
    plate([(s*.854, -.626), (s*.36, -.874), (s*.119, -.334),
           (s*.224, .798), (s*.665, .744)], 'z', .201, .236, 8, 2)
    blade(s*.472, .257, .333, .34, .273, .072, 7, -.059*s)
    stud(s*.551, -.456, .326, .087)
pin((0, -.634, .142), (0, .626, .142), .101, 5, n=8)
for v in [-.524, .478]:
    pin((-.32, v, .144), (.32, v, .144), .142, 3, n=7)
finish('Crown key')

# Broken stone beds. A small dip and alternating lips pick out the joints
# in grazing light. Mantle colours are remapped to the local rock palette.
for i, (x, y, w, h, relief) in enumerate([
        (.07, -.61, .726, .29, .53), (-.117, -.209, .788, .236, .794),
        (.126, .132, .818, .181, .67), (.055, .414, .824, .198, .766),
        (-.094, .692, .655, .143, .493)]):
    rings = []
    for j, (z, scale) in enumerate([(-.39, .91), (.21, 1), (.79, .937), (1, .726)]):
        loop = []
        for k in range(10):
            a = tau*(k+.137*i)/10
            u = w*scale*cos(a)*(.949+.054*sin(3*i+2*k+j))
            v = h*scale*sin(a)*(.978+.128*cos(i+3*k+j))
            loop.append((x+u, y+v+u*.109, z*relief+.067*sin(i+j+k)))
        rings.append(loop)
    loft(rings, lambda j, k: (1, 2, 3, 8)[j] if k < 5 else (0, 1, 2, 1)[j], 2+i%2)
finish('Flood strata')

# A sheaf of ice blades. Uneven split planes meet a deep blue basal seam.
for i, (x, y, w, h, lean) in enumerate([
        (-.68, .36, .251, .543, -.043), (-.42, .49, .26, .97, .142),
        (-.049, .54, .353, 1.442, .084), (.266, .398, .252, .909, .227),
        (.516, .511, .221, 1.172, .179), (.733, .463, .192, .617, .04)]):
    rings = []
    for j, (t, scale, z) in enumerate([(-.32, .89, -.14), (0, 1, .15),
                                       (.237, .91, .31), (.682, .524, .528), (.96, .067, .582)]):
        ring = []
        for k in range(6):
            a = k*tau/6+.17*i
            ring.append((x+t*lean+w*scale*cos(a), y-h*t+.062*cos(2*a+j),
                         z+.43*w*scale*sin(a)+.092*sin(3*i)))
        rings.append(ring)
    loft(rings, lambda j, k: [1, 2, 11, 3, 8, 4][(k+i//2)%6], 4)
finish('Ice fracture')

# Place the editable parts in rows by assembly. Object transforms serve
# inspection only. The exporter reads mesh-local coordinates for the game.
scene.name = 'Skyblazer • Flight surfaces and mechanisms'
for i, obj in enumerate(scene.objects):
    obj.location = (3.15*(i%5-2), 0, 3.32*(2-i//5))
    obj.rotation_euler = ((2.51 if i in (0, 1, 3, 4, 5, 6) else 1.32), .04, .28)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.overlay.show_overlays = False
            view.shading.color_type = 'MATERIAL'
            view.shading.show_cavity = True
            view.shading.cavity_type = 'BOTH'
            view.region_3d.view_rotation = Euler((tau/4, 0, 0)).to_quaternion()
            view.region_3d.view_perspective = 'ORTHO'
            view.region_3d.view_distance = 15
export('precision', palette=False)
