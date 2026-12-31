"""Blender masters for curved escarpments. The wall surface is local z = 0."""
import sys
from math import sin, cos, tau
from pathlib import Path
from random import Random

sys.path.insert(0, str(Path(__file__).resolve().parent))
import meshbench as bench
from meshbench import loft, finish

# Match the stratigraphic slots in landforms.py, including the three mosses.
for mat, ink in zip(bench.metals, ['191822', '343139', '585355', '866c55', 'b98757',
                                  'ebc181', '284333', '536839', '8b9d47']):
    mat.name = 'Bed ' + ink
    mat.diffuse_color = tuple((int(ink[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
    mat.roughness, mat.metallic = .91, 0
rnd = Random(487)
U = rnd.uniform


def ledge(cx, cy, length, thickness, depth, seed, tilt, moss=False):
    """A bed cut from the wall, with an undercut, fracture lip and weathered top."""
    rows = []
    joint = U(.24,.76)
    for i in range(11):
        t = i/10
        x = (2*t-1)*length
        pinch = max(0, 1-abs(t-joint)*9)
        span = (.06+.94*sin(t*3.14159265)**.51)*(1-.54*pinch)
        h = thickness*(.51+span*.48)*U(.85,1.1)
        out = depth*span*U(.76,1.09)
        mid = cy+x*tilt+.038*sin(3*x+seed)+.019*sin(7*x+seed)
        # The ends and the whole back edge penetrate the parent rock.
        rows.append([(cx+x+.049*y*h, mid+y*h, out*z-.09)
                     for y,z in [(-.97,-.41),(-.74,.37),(-.34,.86),
                                 (.21,1),(.58,.88),(.97,.55),(.72,-.34)]])
    def tint(i,k):
        if k in (0,6):
            return 0
        if moss and k in (4,5) and 2<=i<=9 and abs(i/10-joint)>.11:
            return 6+(i+k)%3
        return min(5, (0,1,2,3,4,3)[k]+int(sin(seed+i*2.4)>.47))
    loft(rows,tint,1)


# Parallel courses of a tilted fault; roots and moss follow the damp upper lip.
for i in range(6):
    ledge(U(-.22,.22),-.73+.286*i,U(.63,1.04),U(.134,.202),U(.48,.98),
          i*3.7,.139,True)
finish('HangingBeds')

# A desert wind scoop. The softer middle has receded between two shelves.
for i,depth in enumerate([.63,.42,.28,.41,.94,.78,.44]):
    ledge(U(-.143,.143),-.78+.26*i,U(.74,1.06),U(.117,.19),depth,i*2.1,-.194)
finish('Scoop')


def flute(cx, foot, h, width, bend, reach, seed, n):
    """Fractured, non-circular prismatic columns with oblique, chipped ends."""
    outline = [tau*(k+U(-.17,.17))/n for k in range(n)]
    rows = []
    for t,r in [(0,.31),(.19,.92),(.48,1),(.76,.87),(.94,.98),(1,.67)]:
        row = []
        for a in outline:
            u = r*U(.84,1.09)
            row.append((cx+bend*(t-.5)+width*cos(a)*u,
                        foot+t*h+width*(.38*cos(a+seed)+.18*sin(a*3+seed)),
                        -.143+reach*(.58+sin(a)*.59)*u))
        rows.append(row)
    loft(rows,lambda i,k: 1 if i==1 else 4 if i==5 else 1+(k+int(seed))%3,4)


for k in range(9):
    x = (k-4)*.235
    flute(x,-.93+.37*abs(x)+U(-.07,.08),1.54+.36*cos(5*x)+U(-.08,.08),
          U(.119,.181),.44,U(.56,.89),k+.86,7)
finish('SlantPipes')

# Smaller blocks on the broken face of a sea stack.
for k in range(6):
    x = (k-2.5)*.34
    flute(x,-.92+U(-.089,.19),U(.93,1.46),.227,-.23,U(.58,.91),k*.72,6)
ledge(-.08,.46,.88,.145,.94,2.61,-.11,True)
ledge(.11,.71,.91,.18,.654,1.83,-.11,True)
finish('WaveNotch')
bench.export('escarpments',palette=False)
