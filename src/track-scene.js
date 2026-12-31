import * as THREE from 'three';
import { nearestTrackPoint, surfaceTypes } from './track.js';

export function createTrackScene(track) {
  const group = new THREE.Group();
  const grass = new THREE.MeshStandardMaterial({ color: track.palette?.grass ?? 0x84a570, roughness: 1, flatShading: true });
  const road = new THREE.MeshStandardMaterial({ color: 0x555f60, roughness: 0.94, side: THREE.DoubleSide });
  const runoff = new THREE.MeshStandardMaterial({ color: track.palette?.runoff ?? 0xa59c79, roughness: 1, side: THREE.DoubleSide });
  const rail = new THREE.MeshStandardMaterial({ color: 0xe7d7b6, roughness: 0.78, side: THREE.DoubleSide });
  const white = new THREE.MeshStandardMaterial({ color: 0xf0e3c9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x293d3d });
  const curbRed = new THREE.MeshStandardMaterial({ color: 0xc86650, roughness: 0.82 });
  const hillMaterial = new THREE.MeshStandardMaterial({ color: track.palette?.hills ?? 0x718b68, roughness: 1, flatShading: true });
  const checkpoint = new THREE.MeshStandardMaterial({ color: 0x9dc8b6 });
  const bark = new THREE.MeshStandardMaterial({ color: 0x7d6951, flatShading: true });
  const foliage = new THREE.MeshStandardMaterial({ color: track.palette?.foliage ?? 0x4f8063, flatShading: true });

  const extent = Math.max(...track.points.map(({ x, z }) => Math.hypot(x, z)));
  const horizon = Math.max(150, extent + 50);
  const groundSize = Math.max(500, (horizon + 100) * 2);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(groundSize, groundSize), grass);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  ground.receiveShadow = true;
  group.add(ground);

  const normals = track.points.map((point, i) => {
    const previous = track.points[(i + track.points.length - 1) % track.points.length];
    const next = track.points[(i + 1) % track.points.length];
    const length = Math.hypot(next.x - previous.x, next.z - previous.z);
    return { x: -(next.z - previous.z) / length, z: (next.x - previous.x) / length };
  });

  function strip(inner, outer, height, material, range) {
    const count = track.points.length;
    const first = range ? Math.round(range.from * count) : 0;
    const segments = range ? Math.round(range.to * count) - first : count;
    const vertices = range ? segments + 1 : count;
    const positions = [];
    const indices = [];
    for (let step = 0; step < vertices; step++) {
      const i = (first + step) % count;
      const point = track.points[i];
      const normal = normals[i];
      for (const offset of [inner, outer]) positions.push(point.x + normal.x * offset, height, point.z + normal.z * offset);
    }
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % vertices;
      indices.push(i * 2, i * 2 + 1, next * 2, i * 2 + 1, next * 2 + 1, next * 2);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const barrier = track.halfWidth + track.runoffWidth;
  strip(-barrier, barrier, -0.06, runoff);
  strip(-track.halfWidth, track.halfWidth, 0, road);
  strip(-track.halfWidth, -track.halfWidth + 0.2, 0.015, white);
  strip(track.halfWidth - 0.2, track.halfWidth, 0.015, white);

  for (const patch of track.surfaces ?? []) {
    const { color, roughness } = surfaceTypes[patch.type];
    const material = new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });
    strip(-track.halfWidth + 0.2, track.halfWidth - 0.2, 0.01, material, patch);
  }

  for (const side of [-1, 1]) {
    const positions = [];
    const indices = [];
    for (let i = 0; i < track.points.length; i++) {
      const point = track.points[i];
      const normal = normals[i];
      const x = point.x + normal.x * barrier * side;
      const z = point.z + normal.z * barrier * side;
      positions.push(x, -0.05, z, x, 0.8, z);
      const next = (i + 1) % track.points.length;
      indices.push(i * 2, next * 2, i * 2 + 1, i * 2 + 1, next * 2, next * 2 + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, rail);
    mesh.castShadow = true;
    group.add(mesh);
  }

  for (let i = 0; i < track.points.length; i += 4) {
    const point = track.points[i];
    const next = track.points[(i + 1) % track.points.length];
    const angle = Math.atan2(next.x - point.x, next.z - point.z);
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.055, 1.25), (i / 4) % 2 ? curbRed : white);
      curb.position.set(
        point.x + normals[i].x * (track.halfWidth - 0.38) * side,
        0.035,
        point.z + normals[i].z * (track.halfWidth - 0.38) * side,
      );
      curb.rotation.y = angle;
      curb.receiveShadow = true;
      group.add(curb);
    }
  }

  for (let i = 0; i < track.points.length; i += 8) {
    const point = track.points[i];
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.9, 0.18), white);
      post.position.set(
        point.x + normals[i].x * (barrier - 0.25) * side,
        0.4,
        point.z + normals[i].z * (barrier - 0.25) * side,
      );
      post.castShadow = true;
      group.add(post);
    }
  }

  const start = track.gates[0];
  const tileCount = 16;
  for (let i = 0; i < tileCount; i++) {
    for (let row = 0; row < 2; row++) {
      const tile = new THREE.Mesh(new THREE.BoxGeometry(barrier * 2 / tileCount, 0.03, 0.7), (i + row) % 2 ? dark : white);
      const across = -barrier + (i + 0.5) * barrier * 2 / tileCount;
      const along = (row - 0.5) * 0.7;
      tile.position.set(start.x - start.tz * across + start.tx * along, 0.025, start.z + start.tx * across + start.tz * along);
      tile.rotation.y = Math.atan2(-start.tx, -start.tz);
      group.add(tile);
    }
  }

  const gantry = new THREE.Group();
  gantry.position.set(start.x, 0, start.z);
  gantry.rotation.y = Math.atan2(-start.tx, -start.tz);
  for (const side of [-1, 1]) {
    const support = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.8, 0.6), dark);
    support.position.set(side * (barrier + 0.6), 2.9, 0);
    support.castShadow = true;
    gantry.add(support);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(barrier * 2 + 1.65, 0.75, 0.65), dark);
  beam.position.y = 5.8;
  beam.castShadow = true;
  gantry.add(beam);
  for (let i = 0; i < 10; i++) {
    const marker = new THREE.Mesh(new THREE.BoxGeometry(1, 0.36, 0.68), i % 2 ? curbRed : white);
    marker.position.set(i - 4.5, 5.8, 0);
    gantry.add(marker);
  }
  group.add(gantry);

  for (const gate of track.gates.slice(1)) {
    const marker = new THREE.Mesh(new THREE.BoxGeometry(barrier * 2, 0.025, 0.3), checkpoint);
    marker.position.set(gate.x, 0.02, gate.z);
    marker.rotation.y = Math.atan2(-gate.tx, -gate.tz);
    group.add(marker);
  }

  const lakes = track.scenery?.lakes ?? [];
  if (lakes.length) {
    const water = new THREE.MeshStandardMaterial({ color: 0x5d93a8, roughness: 0.3 });
    for (const lake of lakes) {
      const surface = new THREE.Mesh(new THREE.CircleGeometry(lake.radius, 40), water);
      surface.rotation.x = -Math.PI / 2;
      surface.position.set(lake.x, -0.08, lake.z);
      group.add(surface);
    }
  }
  const isClear = (x, z, margin) => nearestTrackPoint(track, { x, z }).distance >= barrier + margin
    && lakes.every((lake) => Math.hypot(x - lake.x, z - lake.z) > lake.radius + 2);
  const indicesIn = ({ from, to }, step) => {
    const indices = [];
    for (let i = Math.round(from * track.points.length); i < Math.round(to * track.points.length); i += step) indices.push(i);
    return indices;
  };
  const beside = (i, side, distance) => ({
    x: track.points[i].x + normals[i].x * distance * side,
    z: track.points[i].z + normals[i].z * distance * side,
  });

  const trunkGeometry = new THREE.CylinderGeometry(0.45, 0.6, 3, 10);
  const crownGeometry = new THREE.ConeGeometry(3, 6, 10);
  function addTree({ x, z }) {
    if (!isClear(x, z, 4)) return;
    const trunk = new THREE.Mesh(trunkGeometry, bark);
    trunk.position.set(x, 1.5, z);
    trunk.castShadow = true;
    const crown = new THREE.Mesh(crownGeometry, foliage);
    crown.position.set(x, 6, z);
    crown.castShadow = true;
    group.add(trunk, crown);
  }
  for (let i = 0; i < track.points.length; i += 12) addTree(beside(i, 1, barrier + 7 + (i % 3) * 2));
  for (const forest of track.scenery?.forests ?? []) {
    for (const i of indicesIn(forest, 3)) {
      for (const side of [-1, 1]) addTree(beside(i, side, barrier + 5 + (i % 4)));
      addTree(beside(i, i % 2 ? 1 : -1, barrier + 14 + (i % 5)));
    }
  }

  const villages = track.scenery?.villages ?? [];
  if (villages.length) {
    const walls = new THREE.MeshStandardMaterial({ color: 0xe4d4b4, roughness: 1 });
    const wallGeometry = new THREE.BoxGeometry(5, 3.5, 5);
    const roofGeometry = new THREE.ConeGeometry(4.2, 2.6, 4);
    for (const village of villages) {
      for (const i of indicesIn(village, 9)) {
        for (const side of [-1, 1]) {
          const { x, z } = beside(i, side, barrier + 7);
          if (!isClear(x, z, 5)) continue;
          const house = new THREE.Group();
          house.name = 'house';
          house.position.set(x, 0, z);
          house.rotation.y = Math.atan2(normals[i].x, normals[i].z);
          const body = new THREE.Mesh(wallGeometry, walls);
          body.position.y = 1.75;
          body.castShadow = true;
          const roof = new THREE.Mesh(roofGeometry, curbRed);
          roof.position.y = 4.8;
          roof.rotation.y = Math.PI / 4;
          roof.castShadow = true;
          house.add(body, roof);
          group.add(house);
        }
      }
    }
  }

  const arches = track.scenery?.arches ?? [];
  if (arches.length) {
    const stone = new THREE.MeshStandardMaterial({ color: 0x8d8478, roughness: 1 });
    // High enough for the chase camera to pass underneath.
    const height = 9;
    const pillarGeometry = new THREE.BoxGeometry(1.6, height, 2.4);
    const deckGeometry = new THREE.BoxGeometry(barrier * 2 + 3.6, 1.4, 3);
    for (const fraction of arches) {
      const i = Math.round(fraction * track.points.length) % track.points.length;
      const arch = new THREE.Group();
      arch.name = 'arch';
      arch.position.set(track.points[i].x, 0, track.points[i].z);
      arch.rotation.y = Math.atan2(normals[i].z, -normals[i].x);
      for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(pillarGeometry, stone);
        pillar.position.set(side * (barrier + 1), height / 2, 0);
        pillar.castShadow = true;
        arch.add(pillar);
      }
      const deck = new THREE.Mesh(deckGeometry, stone);
      deck.position.y = height + 0.7;
      deck.castShadow = true;
      arch.add(deck);
      group.add(arch);
    }
  }

  const poleGeometry = new THREE.CylinderGeometry(0.07, 0.07, 3.5, 6);
  const flagGeometry = new THREE.BoxGeometry(1.3, 0.8, 0.08);
  for (let i = 16; i < track.points.length; i += 32) {
    const point = track.points[i];
    const normal = normals[i];
    const side = (i / 32) % 2 < 1 ? 1 : -1;
    const x = point.x + normal.x * (barrier + 2.5) * side;
    const z = point.z + normal.z * (barrier + 2.5) * side;
    if (!isClear(x, z, 1.5)) continue;
    const flag = new THREE.Group();
    flag.position.set(x, 0, z);
    flag.rotation.y = Math.atan2(normal.x, normal.z);
    const pole = new THREE.Mesh(poleGeometry, dark);
    pole.position.y = 1.75;
    const banner = new THREE.Mesh(flagGeometry, curbRed);
    banner.position.set(0.65, 3, 0);
    flag.add(pole, banner);
    group.add(flag);
  }

  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const radius = horizon + (i % 3) * 12;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(20 + (i % 4) * 4, 18 + (i % 3) * 5, 7), hillMaterial);
    hill.position.set(Math.sin(angle) * radius, 6, Math.cos(angle) * radius);
    group.add(hill);
  }
  return group;
}

export function disposeTrackScene(group) {
  const geometries = new Set();
  const materials = new Set();
  group.traverse((object) => {
    if (!object.isMesh) return;
    geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
}
