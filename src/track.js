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

export function createTrack(definition) {
  const curve = new CatmullRomCurve3(
    definition.points.map(([x, z]) => new Vector3(x, 0, z)),
    true,
    'centripetal',
  );
  const count = 256;
  const points = curve.getSpacedPoints(count).slice(0, count).map(({ x, z }) => ({ x, z }));
  const gates = [0, count / 4, count / 2, count * 3 / 4].map((index) => {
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
      nearest = { x, z, distance: Math.sqrt(distanceSquared) };
    }
  }
  return nearest;
}

export function applyTrackLimits(track, car, dt) {
  const nearest = nearestTrackPoint(track, car);
  if (nearest.distance > track.halfWidth) car.speed *= Math.exp(-0.75 * dt);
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
    const outward = directionX * normalX + directionZ * normalZ;
    if (!car.wallContact && outward > 0 && car.speed > 0) {
      const reboundX = directionX - 1.35 * outward * normalX;
      const reboundZ = directionZ - 1.35 * outward * normalZ;
      const desiredHeading = Math.atan2(-reboundX, -reboundZ);
      const turn = Math.atan2(Math.sin(desiredHeading - car.heading), Math.cos(desiredHeading - car.heading));
      const maxTurn = 0.5 * Math.PI / 180;
      car.heading += Math.max(-maxTurn, Math.min(maxTurn, turn));
      car.speed *= 0.65;
      car.wallContact = true;
    }
    return true;
  }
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
