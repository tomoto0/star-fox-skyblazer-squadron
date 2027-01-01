"""Run blender -b -t 2 -P tools/spoilers.py. The hinge runs along X.
Each brake is stored in its stowed pose. Local positive Z points aft.
"""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from meshbench import pin, plate, loft, finish, export


def panel(outline, inset, paint, trim=1, thickness=.043):
    plate(outline, 'y', inset, thickness, paint, trim, .046)


def brake(name, tip, slotted=False):
    # A hollow, bifurcated trailing edge on the interceptor. The other
    # panel is broader, with a raised perforated cover over the air duct.
    skin = [(-.49, -.035), (.48, -.035), (.56, .22), (tip, .83),
            (tip-.04, 1), (tip-.30, 1.02)]
    if slotted:
        skin += [(.026,.47),(-.16,.48),(-.13,.907),(-.32,.91)]
    skin += [(-.53,.27)]
    panel(skin, 0, 7, 2, .086)
    panel([(-.46,.056),(.453,.056),(.51,.223),(.318,.391),
           (-.28,.397),(-.458,.23)], .043, 0, 3, .026)
    for i in range(4):
        z = .091+i*.069
        w = .419-.029*i
        # Folded lips, open to the front rather than printed texture lines.
        loft([[(-w,.06,z),(w,.06,z),(w-.032,.062,z+.046),(-w+.032,.062,z+.046)],
              [(-w,.093,z),(w,.093,z),(w-.032,.069,z+.046),(-w+.032,.069,z+.046)]],
             lambda j,k: 3 if k==0 else 1, 8)
    panel([(.108,.44),(.282,.422),(tip-.056,.787),(tip-.079,.934),
           (tip-.217,.917)], .045, 9, 2, .024)
    panel([(.19,.49),(.299,.48),(tip-.076,.787),(tip-.107,.856)],
          .057, 4, 3, .016)
    if not slotted:
        panel([(-.44,.298),(-.21,.425),(tip-.33,.957),
               (tip-.397,.902)], .047, 3)
    pin((-.58,0,0),(.57,0,0),.089,1,n=10,cap=5)
    for x in [-.417,.121]:
        pin((x,0,0),(x+.231,0,0),.114,3,n=8)
    # Clevis and hydraulic lug on the underside, visible during braking.
    pin((-.39,-.059,.08),(-.04,-.086,.39),.059,2,.042,n=7)
    pin((-.051,-.086,.39),(.131,-.086,.39),.059,5,n=7)
    finish(name)


brake('Kite brake', .469)
brake('Fork brake', .638, True)
# The heavy airframe has an antenna and a second pair of ducts. Low,
# interlocking plates clear both at full deployment.
panel([(-.49,0),(.48,0),(.51,.41),(.30,.96),(-.22,.96),(-.52,.46)],
      0, 7, 2, .108)
panel([(-.406,.142),(.404,.142),(.24,.48),(-.23,.48)], .055, 9, 3, .02)
panel([(-.239,.632),(.28,.632),(.216,.799),(-.19,.799)], .056, 6, 5, .02)
finish('Armoured brake')

export('spoilers', palette=False)
