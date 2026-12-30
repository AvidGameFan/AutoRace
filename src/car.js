import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function bodyGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-2.28, 0.43);
  shape.lineTo(-1.93, 0.43);
  shape.absarc(-1.43, 0.43, 0.5, Math.PI, 0, true);
  shape.lineTo(0.9, 0.43);
  shape.absarc(1.4, 0.43, 0.5, Math.PI, 0, true);
  shape.lineTo(2.24, 0.43);
  shape.lineTo(2.24, 0.88);
  shape.lineTo(1.8, 1.02);
  shape.lineTo(-1.05, 1.02);
  shape.lineTo(-1.9, 0.89);
  shape.lineTo(-2.28, 0.72);
  shape.closePath();

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 2,
    steps: 1,
    curveSegments: 16,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.035,
    bevelSegments: 2,
  });
  geometry.translate(0, 0, -1);
  geometry.rotateY(-Math.PI / 2);
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const taper = Math.max(0, (Math.abs(positions.getZ(i)) - 1.4) / 0.9);
    positions.setX(i, positions.getX(i) * (1 - 0.08 * taper));
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function createCar() {
  const vehicle = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0xd86245, roughness: 0.48, metalness: 0.15 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x375d67, roughness: 0.3, metalness: 0.2, side: THREE.DoubleSide });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x202c2e, roughness: 0.9 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x26373a, roughness: 0.65 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xb9c6be, roughness: 0.4, metalness: 0.65 });
  const tailLight = new THREE.MeshStandardMaterial({ color: 0xd63120, emissive: 0x681006, emissiveIntensity: 0.5 });
  const headLight = new THREE.MeshStandardMaterial({ color: 0xffe6b7, emissive: 0x5d4629, emissiveIntensity: 0.4 });

  function roundedBox(width, height, depth, radius, material, x, y, z) {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 3, radius), material);
    mesh.position.set(x, y, z);
    vehicle.add(mesh);
    return mesh;
  }

  vehicle.add(new THREE.Mesh(bodyGeometry(), paint));

  const frontLeft = new THREE.Vector3(-0.84, 1.02, -1.3);
  const frontRight = new THREE.Vector3(0.84, 1.02, -1.3);
  const rearLeft = new THREE.Vector3(-0.84, 1.02, 1.1);
  const rearRight = new THREE.Vector3(0.84, 1.02, 1.1);
  const roofFrontLeft = new THREE.Vector3(-0.65, 1.55, -0.56);
  const roofFrontRight = new THREE.Vector3(0.65, 1.55, -0.56);
  const roofRearLeft = new THREE.Vector3(-0.65, 1.55, 0.43);
  const roofRearRight = new THREE.Vector3(0.65, 1.55, 0.43);

  function panel(points, material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap((point) => point.toArray()), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.computeVertexNormals();
    vehicle.add(new THREE.Mesh(geometry, material));
  }

  panel([frontLeft, roofFrontLeft, roofFrontRight, frontRight], glass);
  panel([rearRight, roofRearRight, roofRearLeft, rearLeft], glass);
  panel([frontLeft, rearLeft, roofRearLeft, roofFrontLeft], glass);
  panel([frontRight, roofFrontRight, roofRearRight, rearRight], glass);
  panel([roofFrontLeft, roofRearLeft, roofRearRight, roofFrontRight], paint);

  function pillar(from, to) {
    const direction = new THREE.Vector3().subVectors(to, from);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, direction.length(), 8), paint);
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    vehicle.add(mesh);
  }
  pillar(frontLeft, roofFrontLeft);
  pillar(frontRight, roofFrontRight);
  pillar(rearLeft, roofRearLeft);
  pillar(rearRight, roofRearRight);

  roundedBox(1.56, 0.22, 0.12, 0.045, trim, 0, 0.68, 2.23);
  for (const side of [-1, 1]) {
    roundedBox(0.57, 0.15, 0.1, 0.04, tailLight, side * 0.56, 0.87, 2.2);
    roundedBox(0.43, 0.12, 0.1, 0.04, headLight, side * 0.5, 0.77, -2.32);
    roundedBox(0.1, 0.3, 0.12, 0.035, trim, side * 0.72, 1.14, 1.72);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.18, 12), metal);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(side * 0.56, 0.53, 2.28);
    vehicle.add(exhaust);
  }
  roundedBox(2.03, 0.12, 0.34, 0.055, paint, 0, 1.32, 1.72);

  const wheels = [];
  const tireGeometry = new THREE.CylinderGeometry(0.43, 0.43, 0.3, 24);
  const hubGeometry = new THREE.CylinderGeometry(0.23, 0.23, 0.315, 20);
  for (const x of [-1.04, 1.04]) {
    for (const z of [-1.43, 1.4]) {
      const wheel = new THREE.Group();
      wheel.position.set(x, 0.43, z);
      for (const [geometry, material] of [[tireGeometry, rubber], [hubGeometry, metal]]) {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.rotation.z = Math.PI / 2;
        wheel.add(mesh);
      }
      vehicle.add(wheel);
      wheels.push(wheel);
    }
  }

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1, 32),
    new THREE.MeshBasicMaterial({ color: 0x1e302b, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.35, 2.45, 1);
  shadow.position.y = 0.035;
  vehicle.add(shadow);
  vehicle.traverse((object) => {
    if (object.isMesh && object !== shadow) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });

  return { vehicle, wheels };
}
