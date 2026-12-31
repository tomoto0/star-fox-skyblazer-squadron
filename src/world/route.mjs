// Every environmental layer reads the same route definition: terrain leaves it
// open, installations flank it, and beacons reveal its curve at a glance.
const ROUTE_SPECS = {
  sea:   { amp: 56, wavelength: 740, half: 78, phase: 0.2 },
  gorge: { amp: 44, wavelength: 580, half: 70, phase: 1.1 },
  ember: { amp: 38, wavelength: 510, half: 66, phase: 2.0 },
  dune:  { amp: 72, wavelength: 860, half: 84, phase: 2.7 },
};
fullGame: Object.assign(ROUTE_SPECS,{
  jade:  { amp:36,wavelength:481,half:73,phase:2.1 },
  mesa:  { amp:42,wavelength:536,half:67,phase:.88 },
  rift:  { amp:38,wavelength:600,half:71,phase:3.12 },
  belt:  { amp:47,wavelength:710,half:79,phase:1.26 },
  syzygy:{ amp:34,wavelength:680,half:87,phase:2.67 },
  ice:   { amp: 38, wavelength: 505, half: 70, phase: 1.3 },
});

export function flightRoute(zoneId, worldZ = 0) {
  const s = ROUTE_SPECS[zoneId] ?? ROUTE_SPECS.dune;
  const u = worldZ / s.wavelength + s.phase;
  return {
    center: Math.sin(u) * s.amp + Math.sin(u * 0.47 + 0.8) * s.amp * 0.22,
    halfWidth: s.half + Math.sin(u * 0.63) * 7,
  };
}

export function routeAt(game, worldZ) {
  const zoneId = game?.zone?.id;
  const chunks = game?.terrain?.chunks;
  if (chunks && chunks.length) {
    for (let i = 0; i < chunks.length; i++) {
      const ch = chunks[i];
      const cz = ch.position.z;
      if (worldZ <= cz + 12 && worldZ >= cz - 312) {
        return flightRoute(zoneId, ch.userData.virtualZ + (worldZ - cz));
      }
    }
  }
  return { center: 0, halfWidth: 74 };
}
