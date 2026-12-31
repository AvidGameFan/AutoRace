import test from 'node:test';
import assert from 'node:assert/strict';
import { minimapGeometry } from '../src/minimap.js';
import { createTrack, grandTourCircuit } from '../src/track.js';

test('the minimap fits the whole circuit and marks each surface patch where it lies', () => {
  const track = createTrack(grandTourCircuit);
  const { viewBox, surfaces } = minimapGeometry(track);
  for (const { x, z } of track.points) {
    assert.ok(x > viewBox.x && x < viewBox.x + viewBox.width);
    assert.ok(z > viewBox.z && z < viewBox.z + viewBox.height);
  }
  assert.deepEqual(surfaces.map(({ type }) => type), track.surfaces.map(({ type }) => type));
  const first = track.points[Math.round(track.surfaces[0].from * track.points.length)];
  assert.ok(surfaces[0].path.startsWith(`M${first.x.toFixed(1)} ${first.z.toFixed(1)}L`));
});
