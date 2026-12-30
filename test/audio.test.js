import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../src/audio.js';

function parameter(value = 0) {
  return {
    value,
    setTargetAtTime(next) { this.value = next; },
  };
}

test('engine audio is silent outside an active race', () => {
  const gains = [];
  const fakeWindow = {
    AudioContext: class {
      state = 'running';
      currentTime = 0;
      destination = {};
      createGain() {
        const node = { gain: parameter(), connect() { return this; } };
        gains.push(node);
        return node;
      }
      createOscillator() {
        return {
          frequency: parameter(),
          connect(destination) { return destination; },
          start() {},
        };
      }
    },
  };
  const originalWindow = globalThis.window;
  globalThis.window = fakeWindow;
  try {
    const audio = createAudio(() => {});
    audio.initialize();
    const engineVolume = gains[1].gain;
    audio.update(0, 0, 0, false);
    assert.equal(engineVolume.value, 0);
    audio.update(12, 1, 0, true);
    assert.ok(Math.abs(engineVolume.value - 0.053) < 1e-12);
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});
