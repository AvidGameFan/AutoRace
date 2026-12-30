import test from 'node:test';
import assert from 'node:assert/strict';
import { initialCar, stepCar } from '../src/driving.js';
import { bindingValue, defaults, gamepadOptions, readActions } from '../src/input.js';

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
  const normal = initialCar({ x: 0, z: 0, heading: 0 });
  const sensitive = initialCar({ x: 0, z: 0, heading: 0 });
  normal.speed = 12;
  sensitive.speed = 12;
  const input = { left: 1, right: 0, accelerate: 0, brake: 0 };
  stepCar(normal, { ...input, sensitivity: 0.5 }, 0.1);
  stepCar(sensitive, { ...input, sensitivity: 1.5 }, 0.1);
  assert.ok(sensitive.heading > normal.heading);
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
