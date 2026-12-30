import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../src/audio.js';

function parameter(value = 0) {
  return {
    value,
    setTargetAtTime(next) { this.value = next; },
  };
}

function setupAudio(t, { failFirstBuffer = false, initialize = true } = {}) {
  const oscillators = [];
  const sources = [];
  const contexts = [];
  const originalWindow = globalThis.window;
  t.after(() => {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  });
  const connect = function (destination) {
    this.destination = destination;
    return destination;
  };
  globalThis.window = {
    AudioContext: class {
      state = 'running';
      currentTime = 0;
      sampleRate = 8000;
      destination = {};
      constructor() { contexts.push(this); }
      createGain() {
        return { gain: parameter(), connect };
      }
      createOscillator() {
        const node = { frequency: parameter(), connect, start() {} };
        oscillators.push(node);
        return node;
      }
      createBuffer(channels, length) {
        if (failFirstBuffer) {
          failFirstBuffer = false;
          throw new Error('Noise buffer unavailable');
        }
        const samples = new Float32Array(length);
        return { getChannelData: () => samples };
      }
      createBufferSource() {
        const node = { connect, starts: 0, start() { this.starts++; } };
        sources.push(node);
        return node;
      }
      close() {
        this.state = 'closed';
        return Promise.resolve();
      }
    },
  };
  const audio = createAudio((error) => { throw error; });
  if (initialize) audio.initialize();
  return { audio, engine: oscillators[0], noise: sources[0], contexts };
}

const input = { accelerate: 1, brake: 0 };

function car(overrides = {}) {
  return { speed: 0, gear: 1, frontSliding: false, rearSliding: false, ...overrides };
}

test('engine audio is silent outside an active race', (t) => {
  const { audio, engine } = setupAudio(t);
  const engineVolume = engine.destination.gain;
  audio.update(car(), input, false);
  assert.equal(engineVolume.value, 0);
  audio.update(car({ speed: 12 }), input, true);
  assert.ok(Math.abs(engineVolume.value - 0.053) < 1e-12);
  audio.update(car({ speed: 12 }), input, false);
  assert.equal(engineVolume.value, 0);
});

test('engine pitch rises faster in first gear and drops when shifting to second', (t) => {
  const { audio, engine } = setupAudio(t);
  const vehicle = car({ speed: 12 });
  audio.update(vehicle, input, true);
  const firstAt12 = engine.frequency.value;
  assert.ok(firstAt12 > 42 + 12 * 7 + 32);
  vehicle.speed = 20;
  audio.update(vehicle, input, true);
  const firstAt20 = engine.frequency.value;
  assert.ok(firstAt20 > firstAt12);
  vehicle.gear = 2;
  audio.update(vehicle, input, true);
  const secondAt20 = engine.frequency.value;
  assert.ok(secondAt20 < firstAt20);
  vehicle.speed = 30;
  audio.update(vehicle, input, true);
  const secondAt30 = engine.frequency.value;
  assert.ok(secondAt30 > secondAt20);
  vehicle.gear = 1;
  audio.update(vehicle, input, true);
  assert.ok(engine.frequency.value > secondAt30);
});

test('looping white noise follows either tire slipping and stops outside a race', (t) => {
  const { audio, engine, noise } = setupAudio(t);
  const tireVolume = noise.destination.gain;
  const samples = noise.buffer.getChannelData(0);
  assert.equal(noise.loop, true);
  assert.equal(noise.starts, 1);
  assert.ok(samples.some((sample) => sample > 0));
  assert.ok(samples.some((sample) => sample < 0));
  assert.equal(noise.destination.destination, engine.destination.destination);
  assert.equal(tireVolume.value, 0);
  for (const axle of ['frontSliding', 'rearSliding']) {
    const vehicle = car({ [axle]: true });
    audio.update(vehicle, input, true);
    assert.ok(tireVolume.value > 0);
    audio.update(vehicle, input, false);
    assert.equal(tireVolume.value, 0);
    audio.update(vehicle, input, true);
    audio.update(car(), input, true);
    assert.equal(tireVolume.value, 0);
  }
  assert.equal(noise.starts, 1);
  audio.setVolume(0);
  assert.equal(noise.destination.destination.gain.value, 0);
});

test('a failed noise initialization is reported, cleaned up, and can be retried', (t) => {
  const { audio, contexts } = setupAudio(t, { failFirstBuffer: true, initialize: false });
  assert.throws(() => audio.initialize(), /Noise buffer unavailable/);
  assert.equal(contexts[0].state, 'closed');
  assert.doesNotThrow(() => audio.update(car(), input, true));
  assert.doesNotThrow(() => audio.initialize());
  assert.doesNotThrow(() => audio.update(car({ rearSliding: true }), input, true));
});
