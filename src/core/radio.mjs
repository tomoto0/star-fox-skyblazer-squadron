import { fieldLines } from './fieldLines.mjs';
import { flightLines } from './flightLines.mjs';

// Time with the channel silent after a subtitle closes, including when
// the next speaker is already queued. Timed lessons reserve this space.
export const RADIO_GAP = 1.2;

// Original English transmissions. Keep clip ID, subtitle and measured
// duration together so the HUD and the Web Audio player cannot drift apart.
const lines = [
  ['VEGA', 'vega-wave2', 1.769, "Tunnel ahead. Bank, then dive!"],
  ['VEGA', 'vega-wave4', 1.755, "Canyon narrows. Cut back hard!"],
  ['VEGA', 'vega-wave7', 2.305, "Over the lava! Dip, then climb again!"],
  ['VEGA', 'vega-wave12', 2.263, "Drop into the ruins. Keep it tight!"],
  ['VEGA', 'vega-ambient1', 3.716, "I've got the left side. Keep your nose on the lead ship."],
  ['VEGA', 'vega-ambient2', 1.985, "Breaking high. I'll cut them off."],
  ['VEGA', 'vega-ambient3', 3.067, "Stay with me, Bowie — I've got a clean angle."],
  ['VEGA', 'vega-ambient4', 2.56, "They're trying to box us in. Not happening."],
  ['VEGA', 'vega-kill1', 1.532, "Splash one. Who's next?"],
  ['VEGA', 'vega-kill2', 1.698, "That one's off your tail."],
  ['VEGA', 'vega-kill3', 1.795, "Clean hit — keep moving!"],
  ['VEGA', 'vega-kill4', 1.755, "Bandit down. Stay on them."],
  ['VEGA', 'vega-bombrun1', 2.016, "Making a run. Clear the front!"],
  ['VEGA', 'vega-bombrun2', 1.794, "Bomb out. Keep your distance."],
  ['VEGA', 'vega-bombrun3', 1.725, "I'm cracking the formation open!"],
  ['VEGA', 'vega-barrage1', 2.035, "Covering fire going out. Push through!"],
  ['VEGA', 'vega-barrage2', 2.535, "I'm pinning them down — take the opening!"],
  ['VEGA', 'vega-barrage3', 1.785, "Barrage on the lead formation!"],
  ['VEGA', 'vega-danger1', 2.545, "Bowie, I've got one glued to my tail!"],
  ['VEGA', 'vega-danger2', 2.727, "I'm tied up back here — shake this lancer!"],
  ['VEGA', 'vega-danger3', 2.347, "Need a hand! Bandit on my six!"],
  ['VEGA', 'vega-rescued1', 2.278, "Nice shot, Bowie. I owe you one."],
  ['VEGA', 'vega-rescued2', 2.607, "That was close. You got there in time."],
  ['VEGA', 'vega-rescued3', 2.257, "Tail is clear. Back in the fight!"],
  ['VEGA', 'vega-retreat1', 3.009, "I'm hit — breaking off before I lose the ship!"],
  ['VEGA', 'vega-retreat2', 2.022, "Taking damage. I am peeling away!"],
  ['VEGA', 'vega-retreat3', 2.877, "Too hot back here. I need a repair pass."],
  ['VEGA', 'vega-rejoin1', 2.583, "Repairs are green. I am back in it!"],
  ['VEGA', 'vega-rejoin2', 2.114, "I am rearmed and angry. Rejoining!"],
  ['VEGA', 'vega-rejoin3', 1.167, "Back on your wing, Bowie."],
  ['NOVA', 'nova-wave1', 2.305, "Follow the blue lights through the arches."],
  ['NOVA', 'nova-wave5', 2.378, "Under the falls. Pull up on exit."],
  ['NOVA', 'nova-wave9', 2.319, "Mind the ledge. Descend on the turn."],
  ['NOVA', 'nova-wave11', 2.009, "Gates are lifting. Match their height."],
  ['NOVA', 'nova-ambient1', 2.015, "Your six is clear for now."],
  ['NOVA', 'nova-ambient2', 2.049, "Formation's holding. Keep the pressure up."],
  ['NOVA', 'nova-ambient3', 1.999, "I've got the center lane covered."],
  ['NOVA', 'nova-ambient4', 2.358, "Easy does it. We're still in control."],
  ['NOVA', 'nova-kill1', 2.072, "Target neutralized. Your path is clear."],
  ['NOVA', 'nova-kill2', 1.998, "One less problem in the air."],
  ['NOVA', 'nova-kill3', 2.059, "Confirmed down. Stay on the route."],
  ['NOVA', 'nova-kill4', 1.528, "That threat is handled."],
  ['NOVA', 'nova-bombrun1', 2.563, "Dropping ordnance on the cluster. Give it room."],
  ['NOVA', 'nova-bombrun2', 1.772, "Marking the pack. Bomb away."],
  ['NOVA', 'nova-bombrun3', 1.617, "Opening a safe lane now."],
  ['NOVA', 'nova-volley1', 2.257, "I'm fanning the lane. Use the opening!"],
  ['NOVA', 'nova-volley2', 2.135, "Screening fire out. Keep your line."],
  ['NOVA', 'nova-volley3', 2.325, "Cover volley deployed. Move while they scatter."],
  ['NOVA', 'nova-danger1', 2.649, "I'm taking fire. I need that pursuer cleared."],
  ['NOVA', 'nova-danger2', 2.12, "Hostile on my tail. Requesting cover."],
  ['NOVA', 'nova-danger3', 3.121, "I can hold for a moment — not much longer."],
  ['NOVA', 'nova-rescued1', 1.835, "Thank you. Rejoining formation now."],
  ['NOVA', 'nova-rescued2', 1.797, "Pursuer destroyed. I am clear."],
  ['NOVA', 'nova-rescued3', 2.269, "Good work. I have the lane again."],
  ['NOVA', 'nova-retreat1', 2.349, "I'm losing power. Falling back to regroup."],
  ['NOVA', 'nova-retreat2', 2.104, "Damage is climbing. I am withdrawing."],
  ['NOVA', 'nova-retreat3', 2.579, "I need repairs. Cover the route without me."],
  ['NOVA', 'nova-rejoin1', 2.059, "Systems restored. Returning to formation."],
  ['NOVA', 'nova-rejoin2', 2.376, "Repairs complete. I have your flank again."],
  ['NOVA', 'nova-rejoin3', 2.205, "Back in position. Let us finish this."],
  ['KIT', 'kit-wave3', 1.923, "Climb the steps. Watch the lip!"],
  ['KIT', 'kit-wave6', 1.767, "Low gate first. Then climb!"],
  ['KIT', 'kit-wave8', 1.868, "Slalom! Swing wide between gates."],
  ['KIT', 'kit-wave10', 1.732, "Ride the ridge, then dive!"],
  ['KIT', 'kit-ambient1', 3.137, "I'm taking the high road — try to keep up!"],
  ['KIT', 'kit-ambient2', 1.506, "See that gap? Mine."],
  ['KIT', 'kit-ambient3', 3.143, "I'll swing wide and meet you on the other side."],
  ['KIT', 'kit-ambient4', 2.113, "That was close. Great flying, everyone."],
  ['KIT', 'kit-kill1', 2.303, "Got one! That was a fun angle."],
  ['KIT', 'kit-kill2', 2.082, "Nice and tidy. Let's find another."],
  ['KIT', 'kit-kill3', 2.294, "He's gone. Did you catch that turn?"],
  ['KIT', 'kit-kill4', 1.658, "All clear on my side!"],
  ['KIT', 'kit-bombrun1', 2.671, "Big delivery coming through! Give me some space."],
  ['KIT', 'kit-bombrun2', 1.78, "Looping in with a present."],
  ['KIT', 'kit-bombrun3', 2.763, "Heads up — this one's going to be loud!"],
  ['KIT', 'kit-loopbomb1', 2.603, "Rolling over the top. Bomb's on the way!"],
  ['KIT', 'kit-loopbomb2', 2.348, "Looping in now — keep clear below!"],
  ['KIT', 'kit-loopbomb3', 2.277, "High pass, clean drop. Here we go!"],
  ['KIT', 'kit-danger1', 2.048, "Hey, I've got company back here!"],
  ['KIT', 'kit-danger2', 2.24, "Can someone peel this guy off me?"],
  ['KIT', 'kit-danger3', 2.821, "I'm dodging, but I could really use a hand!"],
  ['KIT', 'kit-rescued1', 1.245, "Phew! Perfect timing!"],
  ['KIT', 'kit-rescued2', 2.067, "You saved my paint job. Thanks!"],
  ['KIT', 'kit-rescued3', 1.767, "That's what I call teamwork!"],
  ['KIT', 'kit-retreat1', 2.798, "Okay, that's enough sparks for one day! Pulling back!"],
  ['KIT', 'kit-retreat2', 2.632, "I'm hurt — taking a quick repair loop."],
  ['KIT', 'kit-retreat3', 3.324, "I'm heading out for a patch-up. Save some targets for me!"],
  ['KIT', 'kit-rejoin1', 2.676, "Fresh paint, full throttle — I am back!"],
  ['KIT', 'kit-rejoin2', 2.331, "All patched up! What did I miss?"],
  ['KIT', 'kit-rejoin3', 2.856, "Back in the sky. Let us make it count!"],
  ['KIT', 'kit-guard', 2.834, "Thanks for holding the line, Bowie! We owe you."],
  ['KIT', 'kit-roll', 2.325, "Bowie, barrel roll to deflect their fire!"],
];
fullGame: lines.push(
  ['VEGA', 'vega-wave14', 2.005, "High to low. Watch the crossfire!"],
  ['VEGA', 'vega-wave16', 2.072, "Climb through the crown. Last push!"],
  ['VEGA', 'vega-finale', 0.841, "All clear!"],
  ['NOVA', 'nova-wave13', 2.061, "Doors are sliding. Lead the opening."],
  ['NOVA', 'nova-finale', 0.846, "Rift closed."],
  ['KIT', 'kit-wave15', 1.788, "Spiral tunnel. Follow my wings!"],
  ['KIT', 'kit-finale', 0.654, "We did it!"],
);

export const radio = new Map();
// One last transmission, separate from the in-flight chatter pool.
const distress = [
  ['VEGA', [
    [2.332, "Bowie! No!"],
    [1.292, "Answer me!"],
    [2.292, "No! Not him!"],
  ]],
  ['NOVA', [
    [1.222, "Stay with us!"],
    [2.352, "I lost his signal!"],
    [2.362, "Bowie! Do you copy?!"],
  ]],
  ['KIT', [
    [2.282, "Bowie! Say something!"],
    [2.382, "No! Bowie!"],
    [2.862, "No! No, no, no!"],
  ]],
].map(([who,takes]) => takes.map(([duration,text],i) => {
  const cue={who,text,duration,event:'loss',id:`${who.toLowerCase()}-loss-${i+1}`};
  radio.set(text,cue);
  return cue;
}));

export function lossCall(previous, random = Math.random) {
  // Roll the pilot first so skipping a repeat doesn't skew the odds.
  const pilot=distress[Math.floor(random()*distress.length)];
  const takes=pilot.filter(cue=>cue!==previous);
  return takes[Math.floor(random()*takes.length)];
}

export const COMMS = {};
export const briefings = [];
for (const [who,id,duration,text] of lines) {
  const cue={who,id,duration,text};
  radio.set(text,cue);
  const name=id.split('-')[1];
  if (name==='finale') {
    cue.gapBefore=.25; // Three short sign-offs share the 4.7 s flyout.
  } else if (name.startsWith('wave')) {
    briefings[Number(name.slice(4))]=cue;
  } else if (/\d$/.test(name)) {
    const category=name.slice(0,-1).replace('bombrun','bombRun');
    cue.event=category;
    const group=COMMS[category]??={};
    (group[who]??=[]).push(text);
  }
}

// Choose the recording and button label together when the lesson starts.
const controls = {
  move:   ['WASD / ARROWS', 'DRAG STICK', 'LEFT STICK'],
  fire:   ['HOLD SPACE', 'AUTO-FIRE ON', 'HOLD A / RT'],
  aim:    ['MAGNETIC LASERS', 'MAGNETIC LASERS', 'MAGNETIC LASERS'],
  charge: ['HOLD C · RELEASE', 'HOLD LOCK · RELEASE', 'HOLD X / LT · RELEASE'],
  double: ['← ←  /  → →', 'TAP ROLL', 'LB / RB · ROLL'],
  roll:   ['Q / E · ROLL', 'TAP ROLL', 'LB / RB · ROLL'],
  brake:  ['HOLD ⌥ OPTION', 'HOLD BRAKE', 'L3 / R3 · BRAKE'],
  boost:  ['HOLD ⌘ COMMAND', 'HOLD BOOST', 'HOLD Y'],
  pickup: ['FLY INTO PICKUP', 'FLY INTO PICKUP', 'FLY INTO PICKUP'],
  bomb:   ['B · B AGAIN', 'BOMB · TAP AGAIN', 'B · B AGAIN'],
};

const device = input => input.gamepad?.connected ? 2 : input.touch?.enabled ? 1 : 0;

export function lessonHint(action,input) {
  if (action === 'fire' && input.touch?.enabled) return controls.fire[1];
  return controls[action][device(input)];
}

export function lessonCue(cue,input) {
  if (cue?.id === 'kit-coach-fire' && input.touch?.enabled) return touchFireLesson;
  return cue?.lesson==='double' ? rollCalls[device(input)] : cue;
}

export const lessons = [null, [], []];
for (const [wave,at,action,who,id,duration,text] of [
  [1, 0, 'move', 'NOVA', 'nova-coach-steer', 3.402, "Bowie! Steer left! Follow the blue lights through the arches!"],
  [1, 5.6, 'fire', 'KIT', 'kit-coach-fire', 2.831, "Hold down fire! Keep those lasers going!"],
  [1, 10.8, 'move', 'KIT', 'kit-coach-gate', 3.204, "Line up with the arrow! Fly through the middle!"],
  [1, 16.5, 'aim', 'VEGA', 'vega-coach-magnet', 4.859, "Our lasers are magnetic! Even if your aim's a little off, they'll hit enemy weak spots!"],
  [1, 24, 'charge', 'NOVA', 'nova-coach-lock', 3.401, "Hold the lock button, sweep across the targets, then release!"],
  [1, 31, 'roll', 'VEGA', 'vega-coach-roll', 3.07, "Roll into their fire! Send those shots right back!"],
  [1, 39, 'pickup', 'KIT', 'kit-coach-pickup', 3.31, "Grab the laser upgrade! Give 'em more firepower!"],
  [2, 0, 'brake', 'NOVA', 'nova-coach-brake', 3.392, "Tunnel ahead! Brake before the turn, then dive!"],
  [2, 8.5, 'boost', 'VEGA', 'vega-coach-boost', 3.338, "Clear of the turn? Hit the boost and punch through!"],
  [2, 14, 'charge', 'KIT', 'kit-coach-battery', 3.349, "See that turret? Hold to lock on, then let go!"],
  [2, 23.5, 'fire', 'VEGA', 'vega-coach-missile', 3.437, "Missiles incoming! Shoot them down with your lasers!"],
  [2, 30, 'bomb', 'NOVA', 'nova-coach-bomb', 3.495, "Launch a bomb! Hit the button again to blow it midair!"],
  [2, 41, 'bomb', 'KIT', 'kit-coach-bombers', 3.227, "Wait till they bunch up, then drop a bomb!"],
  [2, 48, 'move', 'VEGA', 'vega-coach-evade', 3.033, "Break sideways when you see the targeting lines!"],
  [2, 54, 'double', 'VEGA', 'vega-coach-double', 4.56, "Use a barrel roll! Double-tap the left or right arrow to deflect their fire!"],
  [2, 61, 'fire', 'NOVA', 'nova-coach-vent', 3.772, "Watch for the boss to vent! Hit the glowing weak points!"],
]) {
  const cue={who,id,duration,text,lesson:action,at};
  lessons[wave].push(cue);
  radio.set(text,cue);
}

const rollLesson=lessons[2].find(cue=>cue.lesson==='double');
const rollCalls=[rollLesson,
  {...rollLesson,id:'vega-coach-touch',duration:3.46,text:"Use a barrel roll! Tap Roll to deflect their fire!"},
  {...rollLesson,id:'vega-coach-pad',duration:4.1,text:"Use a barrel roll! Hit either bumper to deflect their fire!"},
];
for (const cue of rollCalls) radio.set(cue.text,cue);

export const waveCalls = Array.from({length:27},()=>({}));
export const reactions = {};
for (const [wave,event,who,duration,text] of flightLines) {
  const prefix=wave ? String(wave).padStart(2,'0')+'-' : '';
  const id=who.toLowerCase()+'-live-'+prefix+event;
  const cue={wave,event,who,id,duration,text};
  radio.set(text,cue);
  if (wave) waveCalls[wave][event]=cue;
  else (reactions[event]??={})[who]=cue;
}

// Keep KIT's timing and recorded voice, without asking touch pilots to hold a button.
const touchFireLesson = {
  ...lessons[1].find(cue => cue.id === 'kit-coach-fire'),
  ...reactions.overdrive.KIT,
};

// The polar briefings reuse two recorded manoeuvre calls. Shared calls
// retain their audio ID, duration and original speaker.
fullGame: {
briefings[19]=briefings[15];
briefings[21]=briefings[16];
for(const [wave,source] of [[22,1],[23,4],[24,7],[26,16]]) briefings[wave]=briefings[source];
for (const [wave,calls] of [
  [17,{clean:4,sniper:8,pincer:7,skytalon:7}],
  [18,{warn:14,open:3,finish:12}],
  [19,{clean:15,pincer:7,phantom:13}],
  [20,{clean:11,siege:15,phantom:15}],
  [21,{finish:14}],
]) {
  for (const [event,from] of Object.entries(calls)) waveCalls[wave][event]=waveCalls[from][event];
}

}

// Keep the clip, HUD subtitle and event as one record. Feedback is
// triggered by play, not by a timer in the mission script.
export const feedback = {
  swarm:{who:'KIT',id:'kit-live-swarm',event:'swarm',duration:1.71,text:'Too many enemies!'},
};
radio.set(feedback.swarm.text,feedback.swarm);
const polar = [
  ['drift', 'VEGA', 2.592, "Quit flying straight! Break left or right!"],
  ['3-armor', 'VEGA', 3.282, "Stop pounding the hull! Shoot the wing pods!"],
  ['12-armor', 'VEGA', 3.272, "Cut out those four turrets! Leave the hull!"],
  ['scraping', 'NOVA', 3.282, "Another wall, Bowie? Brake before the bend!"],
  ['6-armor', 'NOVA', 3.192, "Four guns around the door. Pick them off!"],
  ['overshoot', 'KIT', 3.432, "Hey! Ease off the boost! You're all over the place!"],
  ['9-armor', 'KIT', 3.422, "Quit chasing the head! Hit the glowing joints!"],
  ['moving', 'KIT', 3.432, "He's banking back! Lead him into the turn!"],
];
fullGame: polar.push(
  ['18-move', 'VEGA', 3.212, "Sable brakes after the crossfire. Take the shot!"],
  ['21-armor', 'VEGA', 3.362, "Track the two blue relays! Ignore the center!"],
  ['14-armor', 'NOVA', 3.392, "Aim for the glowing guns on both wings!"],
  ['16-armor', 'NOVA', 3.252, "Those four pylons power the shield. Hit them first!"],
  ['21-move', 'NOVA', 3.252, "The iris is open. Stay on the gold core!"],
  ['18-armor', 'KIT', 3.402, "His wing pods, Bowie! You're wasting shots!"],
  ['21-last', 'KIT', 3.392, "Third blast coming! Stay above it!"],
  ['wave17', 'VEGA', 1.472, "Follow the blue seam!"],
  ['18-boss', 'VEGA', 2.912, "Shoot the wing guns! Pin him down!"],
  ['21-warn', 'VEGA', 1.332, "Break high!"],
  ['20-weaver', 'VEGA', 3.102, "Weavers! Dodge the second burst!"],
  ['wave18', 'NOVA', 2.772, "Sable on radar. Watch those turns."],
  ['wave20', 'NOVA', 2.992, "Moving locks. Line up with the lights."],
  ['21-open', 'NOVA', 2.622, "Both relays down! Hit the core!"],
);
for (const [key,who,duration,text] of polar) {
  const id=who.toLowerCase()+'-polar-'+key;
  const cue={who,id,duration,text};
  radio.set(text,cue);
  if (key.startsWith('wave')) {
    briefings[Number(key.slice(4))]=cue;
  } else if(key.includes('-')) {
    const [wave,event]=key.split('-');
    cue.wave=Number(wave);
    cue.event=event;
    waveCalls[cue.wave][event]=cue;
  } else {
    cue.event=key;
    feedback[key]=cue;
  }
}

fullGame: for (const [wave,calls] of [
  [22,{clean:4,skytalon:7}], [23,{clean:15,pincer:7}],
  [24,{pincer:7,clean:11}], [25,{clean:15}],
  [26,{boss:3,armor:3,warn:14,open:3,last:14,finish:14}],
]) {
  for(const [event,from] of Object.entries(calls)) waveCalls[wave][event]=waveCalls[from][event];
}
fullGame: briefings[25]=briefings[20];

// Supplemental recordings are alternatives, never additional scheduled calls.
// Keep the wave number first in live IDs for the audio access policy.
export const fieldCalls = {};
export const routeCalls = [];
for (const [who,key,duration,text] of fieldLines) {
  const wave=typeof key==='number' ? key : 0;
  const topic=wave ? (wave<=2 ? 'clean' : 'briefing') : key.replace(/-\d+$/, '');
  const suffix=wave ? 'live-'+String(wave).padStart(2,'0')+'-field' : 'field-'+key;
  const cue={who,id:who.toLowerCase()+'-'+suffix,wave,event:topic,duration,text};
  radio.set(text,cue);
  if (COMMS[topic]?.[who]) COMMS[topic][who].push(text);
  if (wave) routeCalls[wave]=cue;
  else ((fieldCalls[topic]??={})[who]??=[]).push(cue);
}
