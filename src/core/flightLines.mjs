// Flight-specific transmissions have one speaker for the event. The shared
// reactions at the end have one performance per pilot. Times are measured
// from the edited mono masters, in seconds.
export const flightLines = [
  [1, 'clean', 'KIT', 2.056, "Ha! Right through the arches!"],
  [1, 'ray', 'VEGA', 2.187, "Rays on our six! Break!"],
  [1, 'mine', 'NOVA', 2.209, "Mines over the water! Shoot a gap!"],

  [2, 'clean', 'NOVA', 2.127, "Clear of the tunnel. Breathe, Bowie."],
  [2, 'pod', 'KIT', 2.066, "That pod's a floating cannon!"],
  [2, 'breacher', 'VEGA', 2.166, "Watch the wake! Something's coming up!"],

  [3, 'boss', 'NOVA', 2.577, "Two pods on the wings. Take them out!"],
  [3, 'warn', 'VEGA', 1.149, "Change altitude!"],
  [3, 'vent', 'NOVA', 1.367, "Vents open! Fire!"],
  [3, 'open', 'KIT', 2.389, "Both pods gone! I see the core!"],
  [3, 'finish', 'VEGA', 2.476, "Send that ray back to the deep!"],

  [4, 'drone', 'KIT', 2.376, "Look up! They're dropping into the gorge!"],
  [4, 'clean', 'VEGA', 2.187, "That's how you cut a canyon!"],
  [4, 'sniper', 'NOVA', 2.110, "Sniper in the pass. Keep moving!"],

  [5, 'flak', 'VEGA', 2.147, "Flak ahead! Don't fly straight!"],
  [5, 'clean', 'NOVA', 2.100, "Through the falls. Nice and steady."],
  [5, 'hovertank', 'KIT', 2.328, "A tank? Out here? Oh, come on!"],

  [6, 'boss', 'VEGA', 2.415, "Take the turrets! I'll watch the door!"],
  [6, 'warn', 'KIT', 0.940, "Slip through!"],
  [6, 'vent', 'VEGA', 1.439, "It's venting! Hit it!"],
  [6, 'open', 'NOVA', 2.340, "Door's open! Put it through the center!"],
  [6, 'finish', 'KIT', 2.142, "This fortress is coming apart!"],

  [7, 'skytalon', 'NOVA', 2.077, "Talon squadron! Watch your tails!"],
  [7, 'clean', 'KIT', 2.033, "Oh, my boots are cooking in here!"],
  [7, 'pincer', 'VEGA', 2.058, "Pincer attack! Punch through the middle!"],

  [8, 'sniper', 'KIT', 2.196, "Sniper! Who gave him that angle?"],
  [8, 'clean', 'NOVA', 2.005, "Clear of the gates. Wings intact."],
  [8, 'seeker', 'VEGA', 2.126, "Seekers! Don't let them settle in!"],

  [9, 'boss', 'KIT', 2.408, "It's all teeth! Where do we shoot?"],
  [9, 'answer', 'NOVA', 2.298, "The glowing joints, Kit! Aim there!"],
  [9, 'warn', 'NOVA', 0.902, "Dodge the arc!"],
  [9, 'open', 'VEGA', 2.357, "Joints are gone! Right down its throat!"],
  [9, 'finish', 'KIT', 2.128, "Hold still, you overgrown furnace!"],

  [10, 'scorpion', 'KIT', 1.658, "Claws in the sand! Pull up!"],
  [10, 'clean', 'VEGA', 2.346, "Ridge clear. Lost my shadow back there."],
  [10, 'siege', 'NOVA', 2.209, "Capital ship! Strip away the escorts!"],

  [11, 'relaydrone', 'NOVA', 2.152, "Relay drones circling! Break the chain!"],
  [11, 'clean', 'KIT', 2.326, "I could touch those gates with my wing!"],
  [11, 'strafer', 'VEGA', 2.124, "Strafers diving! Scatter!"],

  [12, 'boss', 'KIT', 2.467, "That's the flagship? It's a whole city!"],
  [12, 'warn', 'VEGA', 1.027, "Go vertical!"],
  [12, 'open', 'NOVA', 2.190, "Shield down! Concentrate on the core!"],
  [12, 'last', 'VEGA', 2.076, "She's going down swinging! Stay sharp!"],
  [12, 'finish', 'NOVA', 2.109, "Hull's breaking up. Finish this pass!"],

  [0, 'critical', 'VEGA', 2.127, "Bowie! You're hanging by a thread!"],
  [0, 'critical', 'NOVA', 2.408, "Shields critical! Get out of their sights!"],
  [0, 'critical', 'KIT', 2.376, "Bowie, talk to me! Stay with us!"],
  [0, 'recovery', 'VEGA', 2.348, "There's your shield! Back in the fight!"],
  [0, 'recovery', 'NOVA', 2.179, "Shields recovering. I can breathe again."],
  [0, 'recovery', 'KIT', 2.609, "You're still here! Don't scare me like that!"],
  [0, 'scrape', 'VEGA', 2.086, "Easy! You're grinding the hull!"],
  [0, 'scrape', 'NOVA', 2.386, "Wall contact! Ease back toward the center!"],
  [0, 'scrape', 'KIT', 2.046, "Whoa! That wall took some paint!"],
  [0, 'reflect', 'VEGA', 2.057, "Sent it right back at them!"],
  [0, 'reflect', 'NOVA', 1.965, "Clean deflection. Good timing!"],
  [0, 'reflect', 'KIT', 1.865, "Did you see that shot bounce?"],
  [0, 'streak', 'VEGA', 2.185, "Five in a row! Don't let up!"],
  [0, 'streak', 'NOVA', 2.357, "Five targets down in one run. Beautiful."],
  [0, 'streak', 'KIT', 2.396, "That's five! Leave a few for me!"],
  [0, 'overdrive', 'VEGA', 2.108, "Overdrive! Pour it on!"],
  [0, 'overdrive', 'NOVA', 2.399, "Power spike! Use it while it lasts!"],
  [0, 'overdrive', 'KIT', 2.367, "Those lasers are blazing! Go, go, go!"],
  [0, 'cover', 'VEGA', 2.626, "Kit, stay on my wing. I've got you."],
  [0, 'cover', 'NOVA', 1.893, "Good to hear your voice, Vega."],
  [0, 'cover', 'KIT', 2.159, "Nova! Thought we'd lost you there!"],
  [0, 'wounded', 'VEGA', 2.048, "Took a hit! Still flying!"],
  [0, 'wounded', 'NOVA', 2.509, "My shields are failing. I can hold on!"],
  [0, 'wounded', 'KIT', 2.450, "Sparks in my cockpit! I'm still here!"],
];

fullGame: flightLines.push(
  [13, 'phantom', 'NOVA', 2.157, "Phantoms on both flanks! Eyes wide!"],
  [13, 'clean', 'VEGA', 2.215, "Past the blast doors. Nobody blink."],
  [13, 'dreadwing', 'KIT', 2.592, "A Dreadwing! How many more have they got?"],

  [14, 'boss', 'VEGA', 2.377, "Matriarch dead ahead. Cut those guns off!"],
  [14, 'warn', 'NOVA', 0.991, "Break diagonally!"],
  [14, 'open', 'KIT', 2.736, "I can see the reactor! Light it up!"],
  [14, 'last', 'NOVA', 2.129, "Overdrive! Watch the second volley!"],
  [14, 'finish', 'KIT', 2.152, "Stay together! We're so close!"],

  [15, 'phantom', 'VEGA', 2.056, "Phantoms cutting across our bows!"],
  [15, 'clean', 'KIT', 2.579, "That spiral just turned my stomach inside out!"],
  [15, 'siege', 'NOVA', 2.256, "Command ship in sight. Save a bomb!"],

  [16, 'boss', 'NOVA', 2.899, "Four pylons. One shot at this. Stay with me."],
  [16, 'answer', 'KIT', 2.238, "Right here, Nova. All the way."],
  [16, 'warn', 'VEGA', 0.927, "Find the gap!"],
  [16, 'open', 'VEGA', 2.417, "Last pylon down! Burn through that core!"],
  [16, 'last', 'KIT', 2.139, "The whole sky's coming apart! Bowie!"],
);
