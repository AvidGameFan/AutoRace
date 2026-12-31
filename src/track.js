import { CatmullRomCurve3, Vector3 } from 'three';

export const meadowCircuit = {
  id: 'meadow-circuit',
  name: 'Meadow Circuit',
  laps: 3,
  roadWidth: 18,
  runoffWidth: 5,
  points: [
    [45, 28], [45, -28], [36, -52], [0, -62], [-36, -52],
    [-45, -28], [-45, 28], [-36, 52], [0, 62], [36, 52],
  ],
};

export const highlandCircuit = {
  id: 'highland-circuit',
  name: 'Highland Circuit',
  laps: 2,
  roadWidth: 16,
  runoffWidth: 4,
  palette: { grass: 0x8c9a76, runoff: 0xb7a784, foliage: 0x627b59, hills: 0x8b8b70 },
  points: [
    [0, -75], [15, -75], [30, -75], [45, -75], [70, -70],
    [90, -50], [92, -20], [75, 0], [45, 3], [18, -5],
    [-3, -10], [-16, 0], [-17, 13], [-4, 27], [5, 32],
    [35, 36], [62, 46], [65, 68], [45, 87], [10, 85],
    [-15, 68], [-30, 45], [-50, 39], [-70, 45], [-90, 40],
    [-100, 15], [-105, -10], [-108, -35], [-108, -50],
    [-106, -60], [-101, -68], [-93, -73], [-83, -75],
    [-75, -75], [-55, -75], [-30, -75],
  ],
};

// Surface and scenery ranges are fractions of the lap, measured from the first point.
export const grandTourCircuit = {
  id: 'grand-tour-circuit',
  name: 'Grand Tour Circuit',
  laps: 2,
  roadWidth: 16,
  runoffWidth: 5,
  samples: 896,
  checkpoints: 8,
  points: [
    [60, -200], [100, -200], [140, -200], [185, -192], [220, -165], [235, -125],
    [235, -85], [232, -55], [212, -35], [212, -12], [235, 8], [240, 40],
    [242, 90], [238, 140], [225, 180], [195, 205], [150, 205],
    [105, 180], [60, 204], [15, 178], [-30, 204], [-75, 200],
    [-120, 190], [-142, 165], [-132, 138], [-100, 128], [-40, 130], [30, 130], [95, 130],
    [135, 115], [148, 88], [132, 62], [95, 55],
    [40, 60], [-30, 72], [-80, 62], [-112, 35], [-102, 5], [-65, -8],
    [0, 0], [70, 0], [125, -10], [155, -40], [155, -82], [128, -110], [80, -116],
    [25, -96], [-35, -122], [-95, -105], [-140, -60], [-170, -15], [-205, -5],
    [-238, -30], [-252, -80], [-248, -140], [-225, -185], [-180, -202],
    [-120, -200], [-60, -200], [0, -200],
  ],
  surfaces: [
    { type: 'wet', from: 0.14, to: 0.19 },
    { type: 'dirt', from: 0.47, to: 0.55 },
    { type: 'wet', from: 0.81, to: 0.85 },
  ],
  scenery: {
    forests: [{ from: 0.22, to: 0.36 }],
    villages: [{ from: 0.6, to: 0.7 }],
    arches: [0.1, 0.44, 0.58, 0.9],
    lakes: [{ x: 45, z: -52, radius: 26 }, { x: -185, z: -110, radius: 40 }],
  },
};

export const surfaceTypes = {
  dirt: { label: 'DIRT', grip: 0.65, color: 0x8f6f4c, roughness: 1 },
  wet: { label: 'WET', grip: 0.55, color: 0x34556b, roughness: 0.25 },
};

export const trackDefinitions = [meadowCircuit, highlandCircuit, grandTourCircuit];

export function surfaceAt(track, progress) {
  return track.surfaces?.find(({ from, to }) => progress >= from && progress < to)?.type ?? null;
}

export function createTrack(definition) {
  const curve = new CatmullRomCurve3(
    definition.points.map(([x, z]) => new Vector3(x, 0, z)),
    true,
    'centripetal',
  );
  const count = definition.samples ?? 256;
  // The default arc-length table is too coarse to space points evenly on long circuits.
  if (definition.samples) curve.arcLengthDivisions = count * 4;
  const points = curve.getSpacedPoints(count).slice(0, count).map(({ x, z }) => ({ x, z }));
  const gateCount = definition.checkpoints ?? 4;
  const gates = Array.from({ length: gateCount }, (_, i) => Math.round(i * count / gateCount)).map((index) => {
    const point = points[index];
    const previous = points[(index + count - 1) % count];
    const next = points[(index + 1) % count];
    const length = Math.hypot(next.x - previous.x, next.z - previous.z);
    return { x: point.x, z: point.z, tx: (next.x - previous.x) / length, tz: (next.z - previous.z) / length };
  });
  const start = points[count - 9];
  const next = points[count - 8];
  const heading = Math.atan2(-(next.x - start.x), -(next.z - start.z));
  return { ...definition, points, gates, start: { ...start, heading }, halfWidth: definition.roadWidth / 2 };
}

export function nearestTrackPoint(track, position) {
  let nearest = null;
  let bestDistanceSquared = Infinity;
  for (let i = 0; i < track.points.length; i++) {
    const start = track.points[i];
    const end = track.points[(i + 1) % track.points.length];
    const dx = end.x - start.x;
    const dz = end.z - start.z;
    const lengthSquared = dx * dx + dz * dz;
    if (lengthSquared === 0) continue;
    const t = Math.max(0, Math.min(1, ((position.x - start.x) * dx + (position.z - start.z) * dz) / lengthSquared));
    const x = start.x + t * dx;
    const z = start.z + t * dz;
    const distanceSquared = (position.x - x) ** 2 + (position.z - z) ** 2;
    if (distanceSquared < bestDistanceSquared) {
      bestDistanceSquared = distanceSquared;
      nearest = { x, z, distance: Math.sqrt(distanceSquared), progress: (i + t) / track.points.length };
    }
  }
  return nearest;
}

export function applyTrackLimits(track, car, dt) {
  const nearest = nearestTrackPoint(track, car);
  car.onRunoff = nearest.distance > track.halfWidth;
  car.surface = car.onRunoff ? null : surfaceAt(track, nearest.progress);
  if (car.onRunoff) {
    const slowdown = Math.exp(-0.75 * dt);
    car.velocityX *= slowdown;
    car.velocityZ *= slowdown;
  }
  const limit = track.halfWidth + track.runoffWidth - 1.2;
  if (car.wallContact && nearest.distance < limit - 1.5) car.wallContact = false;
  if (nearest.distance > limit) {
    const normalX = (car.x - nearest.x) / nearest.distance;
    const normalZ = (car.z - nearest.z) / nearest.distance;
    const clearance = Math.max(0, limit - 0.02);
    car.x = nearest.x + normalX * clearance;
    car.z = nearest.z + normalZ * clearance;
    const directionX = -Math.sin(car.heading);
    const directionZ = -Math.cos(car.heading);
    const outwardVelocity = car.velocityX * normalX + car.velocityZ * normalZ;
    if (outwardVelocity > 0) {
      car.velocityX -= outwardVelocity * normalX;
      car.velocityZ -= outwardVelocity * normalZ;
      if (!car.wallContact) {
        const outwardHeading = directionX * normalX + directionZ * normalZ;
        if (outwardHeading > 0) {
          const reboundX = directionX - 1.35 * outwardHeading * normalX;
          const reboundZ = directionZ - 1.35 * outwardHeading * normalZ;
          const desiredHeading = Math.atan2(-reboundX, -reboundZ);
          const turn = Math.atan2(Math.sin(desiredHeading - car.heading), Math.cos(desiredHeading - car.heading));
          const maxTurn = 0.5 * Math.PI / 180;
          car.heading += Math.max(-maxTurn, Math.min(maxTurn, turn));
        }
        car.velocityX *= 0.65;
        car.velocityZ *= 0.65;
        car.wallContact = true;
      }
    }
    car.speed = Math.hypot(car.velocityX, car.velocityZ);
    return true;
  }
  car.speed = Math.hypot(car.velocityX, car.velocityZ);
  return false;
}

export function crossedGate(gate, halfWidth, previous, current) {
  const before = (previous.x - gate.x) * gate.tx + (previous.z - gate.z) * gate.tz;
  const after = (current.x - gate.x) * gate.tx + (current.z - gate.z) * gate.tz;
  if (before >= 0 || after < 0) return false;
  const t = -before / (after - before);
  const x = previous.x + (current.x - previous.x) * t - gate.x;
  const z = previous.z + (current.z - previous.z) * t - gate.z;
  return Math.abs(x * -gate.tz + z * gate.tx) <= halfWidth;
}
