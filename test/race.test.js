import test from 'node:test';
import assert from 'node:assert/strict';
import { initialCar, stepCar } from '../src/driving.js';
import { advanceRace, createRace, formatFinishMessage, formatRaceState, formatTime, startRace } from '../src/race.js';
import { applyTrackLimits, createTrack, crossedGate, grandTourCircuit, highlandCircuit, meadowCircuit, nearestTrackPoint } from '../src/track.js';

const track = createTrack(meadowCircuit);

function movingCar({ x, z, heading, speed }) {
  return {
    ...initialCar({ x, z, heading }), speed,
    velocityX: -Math.sin(heading) * speed,
    velocityZ: -Math.cos(heading) * speed,
  };
}

function cross(gate, direction = 1, offset = 0) {
  const acrossX = -gate.tz * offset;
  const acrossZ = gate.tx * offset;
  return [
    { x: gate.x - gate.tx * direction + acrossX, z: gate.z - gate.tz * direction + acrossZ },
    { x: gate.x + gate.tx * direction + acrossX, z: gate.z + gate.tz * direction + acrossZ },
  ];
}

test('gates count only forward crossings within the road', () => {
  const gate = track.gates[1];
  assert.equal(crossedGate(gate, track.halfWidth, ...cross(gate)), true);
  assert.equal(crossedGate(gate, track.halfWidth, ...cross(gate, -1)), false);
  assert.equal(crossedGate(gate, track.halfWidth, ...cross(gate, 1, track.halfWidth + 1)), false);
});

test('laps require ordered checkpoints, and recovery cannot award a checkpoint', () => {
  const race = createRace(track);
  startRace(race, 10);
  const pass = (index, now) => advanceRace(race, track, ...cross(track.gates[index]), now);
  pass(0, 11);
  pass(3, 12);
  pass(0, 13);
  assert.equal(race.completedLaps.length, 0);
  assert.equal(race.nextGate, 1);
  const recovered = { ...race.recovery };
  advanceRace(race, track, recovered, recovered, 14);
  assert.equal(race.nextGate, 1);
  let now = 20;
  for (let lap = 0; lap < track.laps; lap++) {
    for (const index of [1, 2, 3, 0]) pass(index, now++);
  }
  assert.equal(race.status, 'finished');
  assert.equal(race.completedLaps.length, track.laps);
  const finishedAt = race.finishedAt;
  pass(1, 100);
  assert.equal(race.finishedAt, finishedAt);
});

for (const definition of [meadowCircuit, highlandCircuit, grandTourCircuit]) {
  test(`${definition.name} counts checkpoints and finish crossings on either side of the runoff`, () => {
    const circuit = createTrack(definition);
    const offset = circuit.halfWidth + circuit.runoffWidth / 2;
    const lap = circuit.gates.map((_, index) => (index + 1) % circuit.gates.length);
    for (const side of [-1, 1]) {
      const race = createRace(circuit);
      startRace(race, 0);
      let now = 0;
      const pass = (index, across) => {
        const crossing = cross(circuit.gates[index], 1, across);
        for (const point of crossing) {
          assert.ok(nearestTrackPoint(circuit, point).distance < circuit.halfWidth + circuit.runoffWidth - 1.2);
        }
        advanceRace(race, circuit, ...crossing, ++now);
      };
      pass(0, offset * side);
      for (const index of lap) pass(index, 0);
      assert.equal(race.completedLaps.length, 1);
      assert.equal(race.nextGate, 1);
      for (const index of lap) pass(index, offset * side);
      assert.equal(race.completedLaps.length, 2);
      if (circuit.laps === 2) assert.equal(race.status, 'finished');
    }
  });
}

test('a missed checkpoint is reported at the finish without awarding a lap', () => {
  const race = createRace(track);
  startRace(race, 0);
  const pass = (index, now, direction = 1, offset = 0) => {
    advanceRace(race, track, ...cross(track.gates[index], direction, offset), now);
  };
  pass(0, 1);
  pass(1, 2);
  pass(0, 3, -1);
  pass(0, 4, 1, track.halfWidth + track.runoffWidth + 1);
  assert.equal(race.missedCheckpoint, null);
  pass(0, 5);
  assert.equal(race.completedLaps.length, 0);
  assert.equal(race.nextGate, 2);
  assert.equal(race.missedCheckpoint, 2);
  assert.match(formatRaceState(race), /Lap not counted.*checkpoint 2/);
  const recovered = { ...race.recovery };
  advanceRace(race, track, recovered, recovered, 6);
  assert.equal(race.nextGate, 2);
  pass(2, 7);
  assert.equal(race.missedCheckpoint, null);
  assert.equal(formatRaceState(race), 'Next checkpoint: 3');
  pass(3, 8);
  pass(0, 9);
  assert.equal(race.completedLaps.length, 1);
});

test('fastest lap uses finish-line crossings and excludes the starting approach', () => {
  const race = createRace(track);
  startRace(race, 10);
  const pass = (index, now) => advanceRace(race, track, ...cross(track.gates[index]), now);
  pass(0, 13);
  for (const [gate, time] of [[1, 14], [2, 15], [3, 16], [0, 20],
    [1, 21], [2, 22], [3, 23], [0, 25],
    [1, 26], [2, 27], [3, 28], [0, 31]]) pass(gate, time);
  assert.equal(race.status, 'finished');
  assert.deepEqual(race.completedLaps, [7, 5, 6]);
  assert.equal(formatFinishMessage(race.completedLaps), 'Finished! Fastest lap: 00:05.00. Press restart to race again.');
  assert.equal(race.finishedAt - race.startedAt, 21);
});

test('runoff slows the car and barriers keep it inside the circuit', () => {
  const gate = track.gates[0];
  const onRunoff = movingCar({
    x: gate.x - gate.tz * (track.halfWidth + 2),
    z: gate.z + gate.tx * (track.halfWidth + 2),
    heading: Math.atan2(-gate.tx, -gate.tz),
    speed: 20,
  });
  assert.equal(applyTrackLimits(track, onRunoff, 0.1), false);
  assert.ok(onRunoff.speed < 20);
  assert.equal(onRunoff.onRunoff, true);
  const outside = movingCar({
    x: gate.x - gate.tz * (track.halfWidth + track.runoffWidth + 4),
    z: gate.z + gate.tx * (track.halfWidth + track.runoffWidth + 4),
    heading: Math.atan2(gate.tz, -gate.tx),
    speed: 20,
  });
  assert.equal(applyTrackLimits(track, outside, 0.1), true);
  assert.ok(nearestTrackPoint(track, outside).distance <= track.halfWidth + track.runoffWidth - 1.2 + 0.01);
  assert.ok(outside.speed < 0.000001);
});

test('impacts on either barrier turn at most half a degree toward the track', () => {
  const gate = track.gates[0];
  for (const side of [-1, 1]) {
    const normalX = -gate.tz * side;
    const normalZ = gate.tx * side;
    const distance = track.halfWidth + track.runoffWidth;
    for (const angle of [0.2, 0.7, Math.PI / 2]) {
      const dx = gate.tx * Math.cos(angle) + normalX * Math.sin(angle);
      const dz = gate.tz * Math.cos(angle) + normalZ * Math.sin(angle);
      const car = movingCar({
        x: gate.x + normalX * distance,
        z: gate.z + normalZ * distance,
        heading: Math.atan2(-dx, -dz),
        speed: 20,
      });
      const before = car.heading;
      assert.equal(applyTrackLimits(track, car, 1 / 120), true);
      const turn = Math.atan2(Math.sin(car.heading - before), Math.cos(car.heading - before));
      assert.ok(Math.abs(turn) <= 0.5 * Math.PI / 180 + 1e-10);
      assert.ok(Math.abs(turn) > 0);
      if (angle >= 0.7) assert.ok(Math.abs(Math.abs(turn) - 0.5 * Math.PI / 180) < 1e-10);
      assert.ok(-Math.sin(car.heading) * normalX - Math.cos(car.heading) * normalZ < dx * normalX + dz * normalZ);
    }
  }
});

test('wall contact only corrects penetration plus a small clearance', () => {
  const start = track.points[20];
  const end = track.points[21];
  const length = Math.hypot(end.x - start.x, end.z - start.z);
  const normalX = -(end.z - start.z) / length;
  const normalZ = (end.x - start.x) / length;
  const limit = track.halfWidth + track.runoffWidth - 1.2;
  for (const side of [-1, 1]) {
    const car = movingCar({
      x: (start.x + end.x) / 2 + side * normalX * (limit + 0.001),
      z: (start.z + end.z) / 2 + side * normalZ * (limit + 0.001),
      heading: Math.atan2(-side * normalX, -side * normalZ),
      speed: 20,
    });
    const before = { x: car.x, z: car.z };
    const penetration = nearestTrackPoint(track, car).distance - limit;
    assert.ok(penetration > 0);
    assert.equal(applyTrackLimits(track, car, 1 / 120), true);
    assert.ok(Math.hypot(car.x - before.x, car.z - before.z) <= penetration + 0.020001);
  }
});

test('continuous contact does not repeatedly add a nudge or impact penalty', () => {
  const gate = track.gates[0];
  const normalX = -gate.tz;
  const normalZ = gate.tx;
  const distance = track.halfWidth + track.runoffWidth;
  const dx = gate.tx * 0.9 + normalX * Math.sqrt(0.19);
  const dz = gate.tz * 0.9 + normalZ * Math.sqrt(0.19);
  const car = movingCar({
    x: gate.x + normalX * distance,
    z: gate.z + normalZ * distance,
    heading: Math.atan2(-dx, -dz),
    speed: 20,
  });
  applyTrackLimits(track, car, 1 / 120);
  const impactHeading = car.heading;
  let contacts = 0;
  for (let i = 0; i < 240; i++) {
    car.x = gate.x + normalX * distance;
    car.z = gate.z + normalZ * distance;
    stepCar(car, { accelerate: 1, brake: 0, left: 0, right: 0 }, 1 / 120);
    if (applyTrackLimits(track, car, 1 / 120)) contacts++;
  }
  assert.ok(contacts > 1);
  assert.equal(car.heading, impactHeading);
  assert.ok(car.speed > 10);
  car.x = gate.x;
  car.z = gate.z;
  applyTrackLimits(track, car, 0);
  assert.equal(car.wallContact, false);
  car.x = gate.x + normalX * distance;
  car.z = gate.z + normalZ * distance;
  car.heading = Math.atan2(-normalX, -normalZ);
  car.velocityX = normalX * 10;
  car.velocityZ = normalZ * 10;
  car.speed = 10;
  applyTrackLimits(track, car, 0);
  assert.equal(car.wallContact, true);
});

test('correcting a car already moving away from a barrier does not bounce or slow it', () => {
  const gate = track.gates[0];
  const normalX = -gate.tz;
  const normalZ = gate.tx;
  const distance = track.halfWidth + track.runoffWidth;
  const car = movingCar({
    x: gate.x + normalX * distance,
    z: gate.z + normalZ * distance,
    heading: Math.atan2(normalX, normalZ),
    speed: 10,
  });
  const heading = car.heading;
  applyTrackLimits(track, car, 0);
  assert.ok(Math.abs(car.speed - 10) < 1e-10);
  assert.equal(car.heading, heading);
});

test('a sideways slide into a barrier removes outward velocity even when the car points inward', () => {
  const start = track.points[20];
  const end = track.points[21];
  const length = Math.hypot(end.x - start.x, end.z - start.z);
  const tx = (end.x - start.x) / length;
  const tz = (end.z - start.z) / length;
  const nx = -tz;
  const nz = tx;
  const distance = track.halfWidth + track.runoffWidth;
  const car = movingCar({
    x: (start.x + end.x) / 2 + nx * distance,
    z: (start.z + end.z) / 2 + nz * distance,
    heading: Math.atan2(nx, nz),
    speed: 0,
  });
  car.velocityX = nx * 8 + tx * 12;
  car.velocityZ = nz * 8 + tz * 12;
  car.speed = Math.hypot(car.velocityX, car.velocityZ);
  const heading = car.heading;
  assert.equal(applyTrackLimits(track, car, 0), true);
  assert.equal(car.wallContact, true);
  assert.equal(car.heading, heading);
  assert.ok(Math.abs(car.velocityX * nx + car.velocityZ * nz) < 1e-9);
  assert.ok(car.speed > 0 && car.speed < 12);
});

test('the car can regain useful speed while still on the runoff', () => {
  const gate = track.gates[0];
  const x = gate.x - gate.tz * (track.halfWidth + 2);
  const z = gate.z + gate.tx * (track.halfWidth + 2);
  const car = initialCar({ x, z, heading: Math.atan2(-gate.tx, -gate.tz) });
  for (let i = 0; i < 360; i++) {
    stepCar(car, { accelerate: 1, brake: 0, left: 0, right: 0 }, 1 / 120);
    car.x = x;
    car.z = z;
    applyTrackLimits(track, car, 1 / 120);
  }
  assert.ok(car.speed > 14 && car.speed < 20);
});

test('race logic uses a different track definition and lap count', () => {
  const other = createTrack({
    ...meadowCircuit,
    name: 'Test circuit',
    laps: 1,
    roadWidth: 12,
    points: meadowCircuit.points.map(([x, z]) => [x + 200, z - 100]),
  });
  const race = createRace(other);
  startRace(race, 0);
  for (const [step, index] of [0, 1, 2, 3, 0].entries()) {
    advanceRace(race, other, ...cross(other.gates[index]), step + 1);
  }
  assert.equal(race.status, 'finished');
  assert.equal(race.completedLaps.length, 1);
  assert.equal(other.halfWidth, 6);
  assert.ok(other.start.x > 100);
});

test('Highland has turns in both directions and its finish is in the last third of the straight', () => {
  const circuit = createTrack(highlandCircuit);
  const turns = circuit.points.map((point, index, points) => {
    const next = points[(index + 1) % points.length];
    const after = points[(index + 2) % points.length];
    return (next.x - point.x) * (after.z - next.z) - (next.z - point.z) * (after.x - next.x);
  });
  assert.ok(turns.filter((turn) => turn > 0.01).length > 5);
  assert.ok(turns.filter((turn) => turn < -0.01).length > 5);
  const finish = circuit.gates[0];
  let before = 0;
  let after = 0;
  while (Math.abs(circuit.points[circuit.points.length - before - 1].z - finish.z) < 0.05) before++;
  while (Math.abs(circuit.points[after + 1].z - finish.z) < 0.05) after++;
  const straightStart = circuit.points[circuit.points.length - before];
  const straightEnd = circuit.points[after];
  const fraction = (finish.x - straightStart.x) / (straightEnd.x - straightStart.x);
  assert.ok(straightEnd.x - straightStart.x > 80);
  assert.ok(fraction >= 2 / 3 && fraction < 1);
  for (let i = 0; i < circuit.points.length; i++) {
    for (let j = i + 1; j < circuit.points.length; j++) {
      if (Math.min(j - i, circuit.points.length - (j - i)) < 20) continue;
      const a = circuit.points[i];
      const b = circuit.points[j];
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 2 * (circuit.halfWidth + circuit.runoffWidth));
    }
  }
});

test('Highland recovery and ordered checkpoints do not award unintended laps', () => {
  const circuit = createTrack(highlandCircuit);
  const race = createRace(circuit);
  startRace(race, 0);
  const pass = (index, now) => advanceRace(race, circuit, ...cross(circuit.gates[index]), now);
  pass(0, 1);
  pass(2, 2);
  pass(0, 3);
  assert.equal(race.nextGate, 1);
  assert.equal(race.completedLaps.length, 0);
  pass(1, 4);
  const recovered = { ...race.recovery };
  advanceRace(race, circuit, recovered, recovered, 5);
  assert.equal(race.nextGate, 2);
  assert.equal(race.completedLaps.length, 0);
  assert.equal(createRace(circuit).recovery.x, circuit.start.x);
});

for (const definition of [meadowCircuit, highlandCircuit, grandTourCircuit]) {
  test(`the driving model can complete ${definition.name}`, () => {
    const track = createTrack(definition);
    const car = initialCar(track.start);
    const race = createRace(track);
    startRace(race, 0);
    const dt = 1 / 120;
    for (let step = 1; step <= 120 * 420 && race.status !== 'finished'; step++) {
      let closest = 0;
      let distance = Infinity;
      for (let i = 0; i < track.points.length; i++) {
        const point = track.points[i];
        const candidate = (point.x - car.x) ** 2 + (point.z - car.z) ** 2;
        if (candidate < distance) {
          distance = candidate;
          closest = i;
        }
      }
      const target = track.points[(closest + 9) % track.points.length];
      const desired = Math.atan2(-(target.x - car.x), -(target.z - car.z));
      const error = Math.atan2(Math.sin(desired - car.heading), Math.cos(desired - car.heading));
      const steer = Math.max(-1, Math.min(1, error * 3));
      const input = {
        left: Math.max(0, steer),
        right: Math.max(0, -steer),
        accelerate: car.speed < 17 ? 1 : 0,
        brake: car.speed > 19 ? 0.5 : 0,
      };
      const previous = { x: car.x, z: car.z };
      stepCar(car, input, dt);
      applyTrackLimits(track, car, dt);
      advanceRace(race, track, previous, car, step * dt);
    }
    assert.equal(race.status, 'finished');
    assert.equal(race.completedLaps.length, track.laps);
    assert.ok(race.completedLaps.every((lap) => lap > 0));
    assert.match(formatFinishMessage(race.completedLaps), /Fastest lap: \d{2}:\d{2}\.\d{2}/);
  });
}

test('surface patches reduce grip and braking only while the car is on them', () => {
  const circuit = createTrack(grandTourCircuit);
  const patch = circuit.surfaces.find(({ type }) => type === 'wet');
  const at = (fraction) => circuit.points[Math.round(fraction * circuit.points.length)];
  const drive = (point) => {
    const car = movingCar({ ...point, heading: 0, speed: 20 });
    applyTrackLimits(circuit, car, 0);
    const surface = car.surface;
    stepCar(car, { accelerate: 0, brake: 1, left: 0, right: 0 }, 0.1);
    return { surface, speed: car.speed };
  };
  const wet = drive(at((patch.from + patch.to) / 2));
  const dry = drive(at(patch.to + 0.02));
  assert.equal(wet.surface, 'wet');
  assert.equal(dry.surface, null);
  assert.ok(wet.speed > dry.speed);
});

test('time formatting shows minutes, seconds, and hundredths', () => {
  assert.equal(formatTime(65.43), '01:05.43');
});
