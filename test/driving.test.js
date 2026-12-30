import test from 'node:test';
import assert from 'node:assert/strict';
import { displayedSpeed, initialCar, stepCar } from '../src/driving.js';
import { bindingValue, defaults, gamepadOptions, readActions } from '../src/input.js';

function carAtSpeed(speed) {
  const car = initialCar({ x: 0, z: 0, heading: 0 });
  car.speed = speed;
  car.velocityZ = -speed;
  return car;
}

test('speed display converts meters per second to the selected units', () => {
  assert.equal(displayedSpeed(30, 'kmh'), 108);
  assert.equal(displayedSpeed(30, 'mph'), 67);
  assert.equal(displayedSpeed(0, 'mph'), 0);
});

test('driving accelerates, steers, and brakes without reversing', () => {
  const car = initialCar();
  for (let i = 0; i < 120; i++) stepCar(car, { accelerate: 1, brake: 0, left: 1, right: 0 }, 1 / 120);
  assert.ok(car.speed > 0);
  assert.ok(car.x < 0);
  assert.ok(car.z < 15);
  for (let i = 0; i < 240; i++) stepCar(car, { accelerate: 0, brake: 1, left: 0, right: 0 }, 1 / 120);
  assert.equal(car.speed, 0);
});

test('steering sensitivity scales turn response for both input types', () => {
  const normal = carAtSpeed(12);
  const sensitive = carAtSpeed(12);
  const input = { left: 1, right: 0, accelerate: 0, brake: 0 };
  stepCar(normal, { ...input, sensitivity: 0.5 }, 0.1);
  stepCar(sensitive, { ...input, sensitivity: 1.5 }, 0.1);
  assert.ok(sensitive.heading > normal.heading);
});

test('automatic gears shift up, stay engaged between thresholds, and shift down', () => {
  const car = initialCar();
  const throttle = { left: 0, right: 0, accelerate: 1, brake: 0 };
  for (let i = 0; i < 120 * 30; i++) stepCar(car, throttle, 1 / 120);
  assert.equal(car.gear, 2);
  assert.ok(car.speed > 32 && car.speed <= 36.000001);
  car.speed = 18;
  car.velocityX = 0;
  car.velocityZ = -18;
  stepCar(car, { ...throttle, accelerate: 0 }, 1 / 120);
  assert.equal(car.gear, 2);
  for (let i = 0; i < 240; i++) stepCar(car, { ...throttle, accelerate: 0, brake: 1 }, 1 / 120);
  assert.equal(car.gear, 1);
  assert.equal(car.speed, 0);
});

test('moderate turns on the road retain grip in either direction', () => {
  for (const direction of ['left', 'right']) {
    const car = carAtSpeed(20);
    const input = { left: 0, right: 0, accelerate: 0, brake: 0, [direction]: 0.7 };
    for (let i = 0; i < 60; i++) {
      stepCar(car, input, 1 / 120);
      assert.equal(car.frontSliding, false);
      assert.equal(car.rearSliding, false);
    }
  }
});

test('braking while cornering increases rear slip and releasing the turn restores grip', () => {
  const coasting = carAtSpeed(22);
  const braking = carAtSpeed(22);
  const turn = { left: 1, right: 0, accelerate: 0, brake: 0 };
  for (let i = 0; i < 36; i++) {
    stepCar(coasting, turn, 1 / 120);
    stepCar(braking, { ...turn, brake: 1 }, 1 / 120);
  }
  const lateralSpeed = (car) => Math.abs(car.velocityX * Math.cos(car.heading) - car.velocityZ * Math.sin(car.heading));
  assert.ok(lateralSpeed(braking) > lateralSpeed(coasting));
  assert.equal(braking.rearSliding, true);
  const sliding = lateralSpeed(braking);
  for (let i = 0; i < 120; i++) stepCar(braking, { ...turn, left: 0 }, 1 / 120);
  assert.ok(lateralSpeed(braking) < sliding * 0.1);
  assert.equal(braking.rearSliding, false);
  const recovered = initialCar(braking);
  assert.equal(recovered.speed, 0);
  assert.equal(recovered.velocityX, 0);
  assert.equal(recovered.velocityZ, 0);
  assert.equal(recovered.gear, 1);
});

test('excessive cornering speed produces front grip loss and sideways movement', () => {
  const car = carAtSpeed(35);
  for (let i = 0; i < 60; i++) {
    stepCar(car, { left: 1, right: 0, accelerate: 0, brake: 0 }, 1 / 120);
  }
  const lateralSpeed = Math.abs(car.velocityX * Math.cos(car.heading) - car.velocityZ * Math.sin(car.heading));
  assert.equal(car.frontSliding, true);
  assert.ok(lateralSpeed > 1);
});

test('runoff reduces cornering grip, while braking straight does not cause a skid', () => {
  const road = carAtSpeed(20);
  const runoff = carAtSpeed(20);
  runoff.onRunoff = true;
  const turn = { left: 0.8, right: 0, accelerate: 0, brake: 0 };
  for (let i = 0; i < 60; i++) {
    stepCar(road, turn, 1 / 120);
    stepCar(runoff, turn, 1 / 120);
  }
  const lateralSpeed = (car) => Math.abs(car.velocityX * Math.cos(car.heading) - car.velocityZ * Math.sin(car.heading));
  assert.ok(lateralSpeed(runoff) > lateralSpeed(road));
  const straight = carAtSpeed(20);
  for (let i = 0; i < 120; i++) {
    stepCar(straight, { left: 0, right: 0, accelerate: 0, brake: 1 }, 1 / 120);
  }
  assert.equal(straight.rearSliding, false);
  assert.equal(straight.speed, 0);
});

test('gamepad bindings honor directional axes and dead zones', () => {
  const pad = { axes: [-0.5], buttons: [{ value: 0.7 }] };
  assert.ok(bindingValue('axis:0:-1', pad) > 0);
  assert.equal(bindingValue('axis:0:1', pad), 0);
  assert.equal(bindingValue('axis:0:-1', { axes: [-0.1], buttons: [] }), 0);
  assert.equal(bindingValue('button:0', pad), 0.7);
  assert.equal(bindingValue('button:9', pad), 0);
  assert.equal(bindingValue('axis:0:0', pad), 0);
});

test('keyboard and selected gamepad inputs combine and disconnect safely', () => {
  const pad = { axes: [0.8], buttons: Array.from({ length: 10 }, (_, i) => ({ value: i === 7 ? 0.5 : 0 })) };
  const input = readActions(new Set(['KeyW']), pad, defaults);
  assert.equal(input.accelerate, 1);
  assert.ok(input.right > 0);
  assert.equal(readActions(new Set(), null, defaults).right, 0);
  assert.deepEqual(gamepadOptions({ axes: [0], buttons: [{ value: 0 }] }), [
    ['axis:0:-1', 'Axis 0 −'], ['axis:0:1', 'Axis 0 +'], ['button:0', 'Button 0'],
  ]);
});
