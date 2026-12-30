"""Rebuild the enemy workshop with blender -b -t 2 -P tools/battalion.py."""
from pathlib import Path
import sys
from math import cos, sin, tau
sys.path.insert(0, str(Path(__file__).resolve().parent))
from meshbench import loft, pin, band, plate, finish, export


def turned(profile, colours, n=20):
    loft([[(r*cos(i*tau/n), r*sin(i*tau/n), z) for i in range(n)]
          for z,r in profile],lambda j,k: colours[j-1])


def studs(n,r,z,diameter):
    for i in range(n):
        a = (i+.5)*tau/n
        x,y = r*cos(a),r*sin(a)
        pin((x,y,z-.027),(x,y,z+.022),diameter,1,n=6,cap=3)


# Split dovetail optical mount. The lens is recessed below a sun hood.
turned([(-.55,.61),(-.28,.89),(.05,.88),(.14,.77),(.18,.65),
        (.132,.54),(.276,.49),(.34,.32),(.371,.06)],
       [1,8,3,1,0,2,11,11],24)
band(.015,.906,.129,.119,2,3,24)
band(.112,.625,.091,.118,5,6)
for i in range(4):
    band(-.26,.958,.14,.44,7,8,5,tau*(i+.043)/4,1.37)
    a = tau*i/4+.72
    pin((.84*cos(a),.84*sin(a),.14),(.84*cos(a),.84*sin(a),.211),.055,2,n=6,cap=4)
finish('Optic')

# Tilted cooling vanes embedded in a spine panel. Face towards +Y.
plate([(-.49,-.66),(-.31,-1.04),(.31,-1.04),(.49,-.66),
       (.428,.948),(-.428,.948)],'y',0,.341,8,9)
plate([(-.34,-.74),(.34,-.74),(.295,.78),(-.295,.78)],'y',.181,.093,0,2)
for i in range(6):
    z = -.72+i*.232
    plate([(z,.22),(z+.147,.314),(z+.179,.257),(z+.071,.194)],'x',0,.661,3 if i<5 else 5,2)
for s in (-1,1):
    pin((s*.398,.144,-.749),(s*.354,.184,.813),.055,3,n=6)
finish('Louvre')

# Compound sweep with a hinge along the Z axis, tip light and a diagonal stripe.
profile = [(0,-.61),(.18,-.432),(1.55,.546),(1.73,.94),(.126,.577),(-.047,.37)]
plate(profile,'y',0,.158,8,2)
plate([(.079,-.44),(.151,-.39),(1.49,.57),(1.534,.733),(.003,.365)],'y',.081,.053,7,1)
plate([(.58,.012),(.751,.117),(.68,.57),(.522,.526)],'y',.111,.031,4,0)
for j in range(3):
    z = -.491+j*.316
    pin((0,0,z),(0,0,z+.279),.128,2 if j!=1 else 5,n=8)
pin((1.493,.01,.569),(1.637,.01,.881),.091,1,.052,n=8,cap=11)
finish('Rake')

# Variable-area engine bell. A hollow centre keeps the exhaust unobstructed.
turned([(-.808,.82),(-.694,.93),(-.332,.91),(-.259,.81),(.132,.748),
        (.411,.69),(.401,.556),(.173,.531),(-.282,.563)], [2,8,1,0,2,3,1,0],24)
band(-.591,.948,.094,.105,1,5,24)
for j in range(12):
    a = tau*j/12
    band(-.231,.822,.103,.61,2,8 if j%3 else 7,2,a+.026,.461)
    pin((.843*cos(a),.843*sin(a),-.37),(.751*cos(a),.751*sin(a),.305),.04,3,n=5)
finish('Iris')

# Sliding barrel shroud, with a real bore, fluted exterior and stand-off ribs.
turned([(-1,.39),(-.84,.492),(-.74,.48),(-.64,.391),(-.172,.366),
        (.132,.53),(.392,.53),(.461,.461),(.461,.336),(.318,.302),(-.543,.293)],
       [2,3,1,0,2,1,3,5,1,0])
band(.182,.545,.049,.088,2,7)
for j in range(8):
    a = j*tau/8
    band(-.736,.463,.108,.757,1,3,2,a+.11,.496)
    pin((.402*cos(a),.402*sin(a),-.073),(.49*cos(a),.49*sin(a),.182),.041,5,n=5)
finish('Muzzle')

# Splayed cheek plates and a flexible collar around the sliding barrel.
plate([(-.88,-1.12),(-1.22,-.54),(-1.19,.762),(-.83,1.11),(.83,1.11),
       (1.19,.762),(1.22,-.54),(.88,-1.12)],'z',-.42,1.138,8,1,.11)
turned([(.12,.947),(.211,.899),(.232,.762),(.362,.731),(.412,.55),(.04,.504)],
       [2,3,0,5,1],20)
for s in (-1,1):
    plate([(.695*s,-.957),(1.12*s,-.46),(1.08*s,.766),(.68*s,.982),
           (.936*s,.414),(.953*s,-.44)],'z',.161,.276,7,2)
    for k in (-1,1):
        pin((s*.991,k*.568,.205),(s*.991,k*.568,.345),.089,1,n=6,cap=3)
studs(8,.815,.211,.043)
finish('Mantlet')

# Road wheel or azimuth bearing, positive Z faces out of the running gear.
turned([(-.43,.741),(-.311,.984),(.193,.984),(.269,.88),(.28,.733),
        (.14,.65),(.132,.39),(.397,.35),(.406,.065)], [1,0,1,2,3,9,2,8],16)
band(.24,.401,.121,.174,1,5,16)
studs(6,.522,.147,.063)
pin((0,0,.288),(0,0,.461),.163,1,n=8,cap=3)
finish('Hub')

# Annular lift fan with twisted, inclined blades and anti-ingestion grille.
turned([(-.52,.706),(-.441,.881),(-.11,1),(.197,.979),(.253,.863),
        (.252,.757),(-.302,.718)], [1,8,9,2,3,1],24)
pin((0,0,-.384),(0,0,.127),.303,2,.214,12,cap=5)
def chord(r,b,z):
    return r*cos(a+b),r*sin(a+b),z


for i in range(12):
    a=tau*i/12
    if i%3==0:
        pin(chord(.159,0,.112),chord(.852,.21,.225),.026,2,n=5)
    band(-.038,1.021,.088,.261,1,7 if i%3==0 else 8,2,a+.035,.442)
finish('Duct')

# Rotors have their own axis. Their tips clear the duct at all angles.
for i in range(12):
    a=tau*i/12
    loft([[chord(r,b,z),chord(r,b+.328,z+.136),chord(r,b+.328,z+.168),chord(r,b,z+.032)]
          for r,b,z in [(.211,0,-.101),(.52,.253,-.166),(.718,.304,-.216)]],2 if i%2 else 3,1)
finish('Rotor')

# Concentric waveguide and ribs on the reverse end of the receiving horn.
turned([(-.316,.296),(-.18,.46),(-.129,.43),(.021,.23),(.145,.205),
        (.24,.301),(.311,.293),(.397,.209),(.408,.083)], [2,3,5,1,5,2,3,11])
for i in range(5):
    band(-.116+i*.073,.405-i*.016,.169,.039,2,5)
studs(8,.38,-.131,.023)
for j in range(4):
    a = tau*j/4+.28
    pin((.293*cos(a),.293*sin(a),-.304),(.194*cos(a),.194*sin(a),.317),.039,1,n=6)
pin((0,0,.321),(0,0,.514),.094,3,.046,10,cap=11)
finish('Receiver')

export('battalion')
