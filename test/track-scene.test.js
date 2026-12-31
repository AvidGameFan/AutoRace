import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrack, grandTourCircuit, highlandCircuit, meadowCircuit, nearestTrackPoint } from '../src/track.js';
import { createTrackScene, disposeTrackScene } from '../src/track-scene.js';

function cross(a, b, c) {
  return (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
}

function intersects(a, b, c, d) {
  return cross(a, b, c) * cross(a, b, d) < -1e-8
    && cross(c, d, a) * cross(c, d, b) < -1e-8;
}

for (const definition of [meadowCircuit, highlandCircuit, grandTourCircuit]) {
  test(`${definition.name} shows checkpoint and finish markings across the runoff`, () => {
    const track = createTrack(definition);
    const scene = createTrackScene(track);
    const barrier = track.halfWidth + track.runoffWidth;
    for (const gate of track.gates.slice(1)) {
      const marker = scene.children.find((object) => object.isMesh
        && object.geometry.parameters?.depth === 0.3
        && Math.hypot(object.position.x - gate.x, object.position.z - gate.z) < 1e-6);
      assert.ok(marker);
      assert.equal(marker.geometry.parameters.width, barrier * 2);
    }
    const finish = track.gates[0];
    const tiles = scene.children.filter((object) => object.isMesh
      && object.geometry.parameters?.height === 0.03
      && object.geometry.parameters?.depth === 0.7);
    assert.ok(tiles.length > 0);
    const edges = tiles.flatMap((tile) => {
      const across = (tile.position.x - finish.x) * -finish.tz + (tile.position.z - finish.z) * finish.tx;
      return [across - tile.geometry.parameters.width / 2, across + tile.geometry.parameters.width / 2];
    });
    assert.ok(Math.abs(Math.min(...edges) + barrier) < 1e-6);
    assert.ok(Math.abs(Math.max(...edges) - barrier) < 1e-6);
    disposeTrackScene(scene);
  });
}

for (const definition of [highlandCircuit, grandTourCircuit]) test(`${definition.name} road and barrier meshes do not fold or intersect`, () => {
  const track = createTrack(definition);
  const scene = createTrackScene(track);
  const count = track.points.length;
  const strips = scene.children.filter((object) => object.isMesh
    && object.geometry.getAttribute('position').count === count * 2
    && object.geometry.getIndex()?.count === count * 6);
  assert.ok(strips.length > 0);
  for (const mesh of strips) {
    const position = mesh.geometry.getAttribute('position');
    const edges = [0, 1].map((side) => Array.from({ length: count }, (_, i) => ({
      x: position.getX(i * 2 + side),
      z: position.getZ(i * 2 + side),
    })));
    const isSurface = Math.hypot(edges[0][0].x - edges[1][0].x, edges[0][0].z - edges[1][0].z) > 1e-6;
    for (const edge of isSurface ? edges : [edges[0]]) {
      for (let i = 0; i < count; i++) {
        for (let j = i + 2; j < count; j++) {
          if (i === 0 && j === count - 1) continue;
          assert.equal(intersects(edge[i], edge[(i + 1) % count], edge[j], edge[(j + 1) % count]), false,
            `Track boundary intersects at segments ${i} and ${j}`);
        }
      }
    }
    if (!isSurface) continue;
    const index = mesh.geometry.getIndex();
    let winding = 0;
    for (let i = 0; i < index.count; i += 3) {
      const points = [0, 1, 2].map((offset) => {
        const vertex = index.getX(i + offset);
        return { x: position.getX(vertex), z: position.getZ(vertex) };
      });
      const area = cross(...points);
      if (!winding) winding = Math.sign(area);
      assert.ok(area * winding > 1e-8, `Track surface folds at triangle ${i / 3}`);
    }
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < count; j++) {
        assert.equal(intersects(edges[0][i], edges[0][(i + 1) % count], edges[1][j], edges[1][(j + 1) % count]), false,
          `Opposite track boundaries intersect at segments ${i} and ${j}`);
      }
    }
  }
  disposeTrackScene(scene);
});

test('Grand Tour scenery stays outside the barriers', () => {
  const track = createTrack(grandTourCircuit);
  const barrier = track.halfWidth + track.runoffWidth;
  for (const lake of track.scenery.lakes) {
    assert.ok(nearestTrackPoint(track, lake).distance > lake.radius + barrier);
  }
  const scene = createTrackScene(track);
  const houses = scene.children.filter((object) => object.name === 'house');
  assert.ok(houses.length > 0);
  for (const house of houses) assert.ok(nearestTrackPoint(track, house.position).distance >= barrier + 5);
  disposeTrackScene(scene);
});

test('replacing a track releases each shared scene resource once', () => {
  const scene = createTrackScene(createTrack(highlandCircuit));
  const geometries = new Set();
  const materials = new Set();
  scene.traverse((object) => {
    if (!object.isMesh) return;
    geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
  });
  const disposals = new Map([...geometries, ...materials].map((resource) => [resource, 0]));
  for (const resource of disposals.keys()) {
    resource.addEventListener('dispose', () => disposals.set(resource, disposals.get(resource) + 1));
  }
  disposeTrackScene(scene);
  for (const count of disposals.values()) assert.equal(count, 1);
});
