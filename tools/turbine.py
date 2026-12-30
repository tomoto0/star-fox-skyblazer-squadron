"""Rooftop machinery. Blender -b -t 2 --python-exit-code 1 -P tools/turbine.py"""
from math import cos, sin, tau
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))

from meshbench import band, export, finish, loft, pin, plate


def point(a, r, h):
    return r*cos(a), r*sin(a), h


# The volute throat, recessed inlet, guard bars and bolted flange are
# fixed. Leave axial and tip clearance for the moving blade assembly.
pin((0, 0, -.24), (0, 0, .025), 1.054, 1, .995, 40, 0)
band(.018, 1.018, .144, .304, 1, 8, 36)
band(.29, .99, .092, .064, 2, 3, 36)
for i in range(12):
    a = tau*i/12
    band(.337, .992, .096, .028, 1, 7 if i % 3 == 0 else 2, 3, a+.02, .42)
    pin(point(a, .942, .34), point(a, .942, .381), .034, 3, .029, n=6, cap=1)
    if i % 3 == 0:
        pin(point(a, .958, .327), point(a+.31, .158, .391), .028, 1, n=6)
        pin(point(a+.339, .95, .336), point(a+.31, .158, .389), .014, 2, n=5)
band(.356, .207, .038, .044, 1, 3, 20)
finish('Intake shroud')

# Swept axial compressor. Twist, chord and camber vary along the span.
# Each blade closes at the tip. One pair has contrasting inspection paint.
for i in range(11):
    sections = []
    for radius, skew, chord, pitch in [
            (.169, -.14, .203, .09), (.338, -.038, .232, .082),
            (.59, .146, .212, .066), (.773, .338, .173, .054),
            (.839, .389, .131, .045)]:
        sections.append([point(tau*i/11+skew+u*chord, radius, .149+v*pitch)
                         for u, v in [(-1, .64), (-.69, .99), (.12, .77), (1, -.72),
                                      (.79, -.89), (.04, .31), (-.72, .52)]])
    loft(sections, lambda j, k: 7 if i in (0, 5) and j == 4 else
         (4 if k == 0 else 3 if k < 3 else 2), 1)
pin((0, 0, .038), (0, 0, .246), .24, 2, .19, 24, 3)
band(.233, .181, .062, .036, 2, 7, 24)
pin((0, 0, .25), (0, 0, .31), .116, 8, .086, 12, 6)
for i in range(6):
    a = tau*i/6
    pin(point(a, .144, .256), point(a, .144, .279), .018, 1, n=6)
finish('Swept impeller')

# Rotating two-sided antenna with folding end panels, exposed waveguides,
# service braces, vertical polarisation slots and an azimuth drive below.
pin((0, -.645, 0), (0, -.29, 0), .38, 2, .32, 20, 3)
pin((0, -.57, 0), (0, -.49, 0), .396, 7, n=20)
for side in (-1, 1):
    for i in range(3):
        x = side*(.27+.536*i)
        h = .35-.036*i
        outline = [(x+u, v) for u, v in
                   [(-.255, -.77*h), (-.217, -h), (.217, -h), (.255, -.77*h),
                    (.255, .77*h), (.217, h), (-.217, h), (-.255, .77*h)]]
        plate(outline, 'z', 0, .227, 8, 2)
        for face in (-1, 1):
            for k in range(5):
                u = x+(k-2)*.085
                pin((u, -.69*h, face*.12), (u, .69*h, face*.12),
                    .029, 11 if k == 4 else 1, n=4)
        pin((x-.257, -h, .061), (x+.257, -h, .061), .043, 7, n=6)
    pin((0, -.48, -.124), (1.51*side, -.18, -.136), .04, 2, n=6)
    pin((0, -.48, .124), (1.51*side, -.18, .136), .04, 2, n=6)
    pin((side*1.564, -.29, 0), (side*1.564, .31, 0), .064, 7, n=6)
    pin((side*1.564, .308, 0), (side*1.564, .38, 0), .048, 6, n=6)
finish('Sector array')

export('turbine', palette=False)
