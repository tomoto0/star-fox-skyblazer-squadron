/**
 * Four zones distilled from the original concept paintings plus the polar campaign.
 *  Z1 AZURE SEA     — luminous sunset ocean, sea stacks, golden sun reflection (concept 4)
 *  Z2 CASCADE GORGE — bright sunlit day, warm sandstone cliffs, waterfalls, cobalt river (concept 1)
 *  Z3 EMBER CANYON  — fiery amber-violet dusk canyon, dark volcanic basalt, molten glow (concept 2)
 *  Z4 DUNE SEA      — bold cerulean sky, glowing cel cumulus clouds, golden dunes (concept 3)
 *  Z5 AURORA SHELF — fractured ice, snow cornices, cyan aurora and a solar foundry
 */
export const ZONES = {
  sea: {
    id: 'sea', name: 'AZURE SEA', terrain: 'ocean', skyImage: 'sky_sea', photoOpacity: 0.18,
    sky: {
      top: 0x1c4b8f, mid: 0xc46b88, horizon: 0xffbe74,
      sun: 0xfff6cf, sunSize: 0.056, sunGlow: 0xffa64d, sunY: 0.13,
      cloudTint: 0xffead2, clouds: 0.72,
      planet: 0xd8a8c6, planetRing: 0xffd2a0,
    },
    fog: { color: 0xbc919c, near: 460, far: 1950 },
    hemi: { sky: 0xffdfb8, ground: 0x153a5e, i: 1.18 },
    sun: { color: 0xffd699, i: 1.45, pos: [0.14, 0.28, -1] },
    water: { deep: 0x0d3d68, shallow: 0x1ea3b8, glint: 0xffcf78 },
    rock: { base: 0x2b455e, top: 0x7c8f8f, rim: 0xdca98a },
    floorY: 0,
    music: 'sea',
  },
  gorge: {
    id: 'gorge', name: 'CASCADE GORGE', terrain: 'gorge', skyImage: 'sky_day', photoOpacity: 0.22,
    sky: {
      top: 0x1866c9, mid: 0x62b4eb, horizon: 0xd6f2ff,
      sun: 0xffffff, sunSize: 0.022, sunGlow: 0xe8f9ff, sunY: 0.34,
      cloudTint: 0xffffff, clouds: 0.80,
      planet: 0xaad6ff, planetRing: 0xe6f6ff,
    },
    fog: { color: 0x9cd2ea, near: 520, far: 2050 },
    hemi: { sky: 0xe6f7ff, ground: 0x2d5866, i: 1.12 },
    sun: { color: 0xfff3d4, i: 1.44, pos: [0.42, 0.82, -0.5] },
    water: { deep: 0x0f4c85, shallow: 0x2ab0c6, glint: 0xe4ffff },
    rock: { base: 0x7a6246, top: 0xdfb982, moss: 0x45a846, rim: 0xf4e4c1 },
    floorY: 0,
    music: 'gorge',
  },
  ember: {
    id: 'ember', name: 'EMBER CANYON', terrain: 'ember', skyImage: 'sky_sunset', photoOpacity: 0.14,
    sky: {
      top: 0x1e224a, mid: 0x8c3c58, horizon: 0xff9838,
      sun: 0xfff0aa, sunSize: 0.044, sunGlow: 0xff6b26, sunY: 0.09,
      cloudTint: 0xf29f7e, clouds: 0.68,
      planet: 0x9d5b7a, planetRing: 0xffa064,
    },
    fog: { color: 0x7c4654, near: 420, far: 1760 },
    hemi: { sky: 0xf0a672, ground: 0x221728, i: 1.12 },
    sun: { color: 0xffb866, i: 1.62, pos: [-0.18, 0.22, -1] },
    rock: { base: 0x281826, top: 0x7e3c3c, rim: 0xe86e38, glow: 0xff5522 },
    ground: { base: 0x241c2d, lit: 0x563544 },
    floorY: 0,
    music: 'ember',
  },
  dune: {
    id: 'dune', name: 'DUNE SEA', terrain: 'dune', skyImage: 'sky_desert', photoOpacity: 0.18,
    sky: {
      top: 0x1a68c4, mid: 0x6dbce8, horizon: 0xfae0b8,
      sun: 0xfffce0, sunSize: 0.025, sunGlow: 0xfff0be, sunY: 0.36,
      cloudTint: 0xfffdf5, clouds: 0.88,
      planet: 0xc2b2e0, planetRing: 0xfbe5be,
    },
    fog: { color: 0xdfc9a6, near: 540, far: 2150 },
    hemi: { sky: 0xfff2d2, ground: 0x7d5836, i: 1.12 },
    sun: { color: 0xffefc4, i: 1.40, pos: [0.48, 0.78, -0.6] },
    sand: { base: 0xd99b4e, lit: 0xf7d48e, shade: 0x996130 },
    rock: { base: 0x7c4e36, top: 0xd49b5c, rim: 0xf6d89e },
    floorY: 0,
    music: 'dune',
  },
};

fullGame: {
Object.assign(ZONES,{
  ice: {
    id: 'ice', name: 'AURORA SHELF', terrain: 'ice', skyImage: 'sky_day', photoOpacity: .035,
    sky: {
      top: 0x071536, mid: 0x175381, horizon: 0x96ecea,
      sun: 0xe5fcff, sunSize: .029, sunGlow: 0x85dbff, sunY: .17,
      cloudTint: 0x91b6e9, clouds: .18, planet: 0x768bd3, planetRing: 0x6bf0dd,
    },
    fog: { color: 0x638bb8, near: 365, far: 1610 },
    hemi: { sky: 0xe0f2ff, ground: 0x395782, i: 1.21 },
    sun: { color: 0xffebee, i: 1.58, pos: [-.68,.48,-.64] },
    rock: { base: 0x24487e, top: 0x76c9e3, rim: 0xd5feff },
    ground: { base: 0x122b57, lit: 0x56a5cc },
    floorY: 0, music: 'gorge',
  },
});
// Resolve each vista independently. Sky and lighting fallbacks still use
// the local environment maps, with only a trace of the photographic layer.
function frontier(id,name,base,sky,fog,hemi,sun,rock,music,sunPos,clouds) {
  const source=ZONES[base];
  ZONES[id]={
    id,name,terrain:id,frontier:true,skyImage:source.skyImage,photoOpacity:.025,
    sky:{...source.sky,top:sky[0],mid:sky[1],horizon:sky[2],sunGlow:sun,clouds,
      sunY:sky[3],planet:sky[4],planetRing:sky[5]},
    fog:{color:fog,near:390,far:base==='ice'?2180:1630},
    hemi:{sky:hemi[0],ground:hemi[1],i:1.26},sun:{color:sun,i:1.75,pos:sunPos},
    rock:{base:rock[0],top:rock[1],rim:rock[2],glow:rock[3]},
    ground:{base:rock[0],lit:rock[1]},floorY:0,music,
  };
}
frontier('jade','VERDANT CALDERA','gorge',[0x064e88,0x46c1d0,0xffefbc,.29,0xfff6da,0xf5c59d],
  0x8adad1,[0xe8fffd,0x215958],0xffe399,[0x123746,0x769e66,0xb8dc73],'canopy',[-.43,.74,-.62],.62);
frontier('mesa','OCHRE CATHEDRALS','dune',[0x423672,0xba6578,0xffda95,.135,0xffbb69,0xffdea0],
  0xce8583,[0xffeacf,0x6a234c],0xffc57d,[0x502543,0xc66d47,0xffc877],'canopy',[.31,.42,-.86],.34);
frontier('rift','SULFUR SEA','ember',[0x130d2f,0x5a2240,0xff6c24,.08,0xf77c4a,0xc6476a],
  0xa54637,[0xb8c1ff,0xb82c11],0xff8b4b,[0x120f23,0x5c3347,0xf86625,0xff4208],'umbra',[-.39,.36,-.83],.35);
frontier('belt','PERIAPSIS','ice',[0x020824,0x0d2149,0x458abc,.29,0x589eff,0x67f5ff],
  0x243973,[0xc1d6ff,0x2d3865],0xdba7ff,[0x16132d,0x514e79,0x74ddf3],'umbra',[.63,.35,-.71],0);
frontier('syzygy','ECLIPSE TERMINUS','ice',[0x09021e,0x350e38,0xbf5252,.13,0x431c55,0xffbd70],
  0x502044,[0xdfcdff,0x733652],0xffc289,[0x24152f,0x694069,0xfa9460],'umbra',[-.24,.42,-.87],0);

}

/** wave number (1-based) -> zone */
export const WAVE_ZONE = [null,
  ZONES.sea, ZONES.sea, ZONES.sea,
  ZONES.gorge, ZONES.gorge, ZONES.gorge,
  ZONES.ember, ZONES.ember, ZONES.ember,
  ZONES.dune, ZONES.dune, ZONES.dune,
];
fullGame: WAVE_ZONE.push(
  ZONES.ember, ZONES.ember,
  ZONES.dune, ZONES.dune,
  ZONES.ice, ZONES.ice, ZONES.ice, ZONES.ice, ZONES.ice,
  ZONES.jade, ZONES.mesa, ZONES.rift, ZONES.belt, ZONES.syzygy,
);
