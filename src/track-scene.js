import * as THREE from 'three';

export function createTrackScene(track) {
  const group = new THREE.Group();
  const grass = new THREE.MeshStandardMaterial({ color: 0x84a570, flatShading: true });
  const road = new THREE.MeshStandardMaterial({ color: 0x555f60, side: THREE.DoubleSide });
  const runoff = new THREE.MeshStandardMaterial({ color: 0xa59c79, side: THREE.DoubleSide });
  const rail = new THREE.MeshStandardMaterial({ color: 0xe7d7b6, side: THREE.DoubleSide });
  const white = new THREE.MeshStandardMaterial({ color: 0xf0e3c9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x293d3d });
  const checkpoint = new THREE.MeshStandardMaterial({ color: 0x9dc8b6 });
  const bark = new THREE.MeshStandardMaterial({ color: 0x7d6951, flatShading: true });
  const foliage = new THREE.MeshStandardMaterial({ color: 0x4f8063, flatShading: true });

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), grass);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  group.add(ground);

  const normals = track.points.map((point, i) => {
    const previous = track.points[(i + track.points.length - 1) % track.points.length];
    const next = track.points[(i + 1) % track.points.length];
    const length = Math.hypot(next.x - previous.x, next.z - previous.z);
    return { x: -(next.z - previous.z) / length, z: (next.x - previous.x) / length };
  });

  function strip(inner, outer, height, material) {
    const positions = [];
    const indices = [];
    for (let i = 0; i < track.points.length; i++) {
      const point = track.points[i];
      const normal = normals[i];
      for (const offset of [inner, outer]) positions.push(point.x + normal.x * offset, height, point.z + normal.z * offset);
      const next = (i + 1) % track.points.length;
      indices.push(i * 2, i * 2 + 1, next * 2, i * 2 + 1, next * 2 + 1, next * 2);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    group.add(new THREE.Mesh(geometry, material));
  }

  const barrier = track.halfWidth + track.runoffWidth;
  strip(-barrier, barrier, -0.06, runoff);
  strip(-track.halfWidth, track.halfWidth, 0, road);
  strip(-track.halfWidth, -track.halfWidth + 0.2, 0.015, white);
  strip(track.halfWidth - 0.2, track.halfWidth, 0.015, white);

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
    group.add(new THREE.Mesh(geometry, rail));
  }

  const start = track.gates[0];
  const tileCount = 12;
  for (let i = 0; i < tileCount; i++) {
    for (let row = 0; row < 2; row++) {
      const tile = new THREE.Mesh(new THREE.BoxGeometry(track.roadWidth / tileCount, 0.03, 0.7), (i + row) % 2 ? dark : white);
      const across = -track.halfWidth + (i + 0.5) * track.roadWidth / tileCount;
      const along = (row - 0.5) * 0.7;
      tile.position.set(start.x - start.tz * across + start.tx * along, 0.025, start.z + start.tx * across + start.tz * along);
      tile.rotation.y = Math.atan2(-start.tx, -start.tz);
      group.add(tile);
    }
  }

  for (const gate of track.gates.slice(1)) {
    const marker = new THREE.Mesh(new THREE.BoxGeometry(track.roadWidth, 0.025, 0.3), checkpoint);
    marker.position.set(gate.x, 0.02, gate.z);
    marker.rotation.y = Math.atan2(-gate.tx, -gate.tz);
    group.add(marker);
  }

  const trunkGeometry = new THREE.CylinderGeometry(0.45, 0.6, 3, 10);
  const crownGeometry = new THREE.ConeGeometry(3, 6, 10);
  for (let i = 0; i < track.points.length; i += 12) {
    const point = track.points[i];
    const normal = normals[i];
    const distance = barrier + 7 + (i % 3) * 2;
    const x = point.x + normal.x * distance;
    const z = point.z + normal.z * distance;
    const trunk = new THREE.Mesh(trunkGeometry, bark);
    trunk.position.set(x, 1.5, z);
    const crown = new THREE.Mesh(crownGeometry, foliage);
    crown.position.set(x, 6, z);
    group.add(trunk, crown);
  }
  return group;
}
