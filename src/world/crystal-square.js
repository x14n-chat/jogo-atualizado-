import * as THREE from 'three';

const square = Object.freeze({ x: 10, z: -3.4, w: 8.6, d: 5.5 });
const planters = [-3.25, 3.25].map(offset => ({ x: square.x + offset, z: square.z + 1.3 }));
const fountainRadius = 1.35;
const planterRadius = 0.48;

export function addCrystalSquare(scene) {
  const plaza = new THREE.Group();
  plaza.name = 'Praça dos Cristais';
  scene.add(plaza);

  const paving = new THREE.MeshStandardMaterial({ color: 0xc8b9a1, roughness: 0.91 });
  const border = new THREE.MeshStandardMaterial({ color: 0x637884, roughness: 0.68 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x899ba4, roughness: 0.75 });
  const water = new THREE.MeshStandardMaterial({ color: 0x258aa4, roughness: 0.22, metalness: 0.24 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xcdb07c, roughness: 0.35, metalness: 0.62 });
  const crystal = new THREE.MeshStandardMaterial({
    color: 0x4ac7d2, emissive: 0x1f8999, emissiveIntensity: 0.42, roughness: 0.31, metalness: 0.15
  });
  const leaves = new THREE.MeshStandardMaterial({ color: 0x5b833f, roughness: 0.92 });
  const flowers = new THREE.MeshStandardMaterial({ color: 0xce7854, roughness: 0.84 });

  function mesh(geometry, material, x, y, z, castShadow = true) {
    const item = new THREE.Mesh(geometry, material);
    item.position.set(x, y, z);
    item.castShadow = castShadow;
    item.receiveShadow = true;
    plaza.add(item);
    return item;
  }
  function disc(radius, height, material, x, y, z) {
    return mesh(new THREE.CylinderGeometry(radius, radius, height, 32), material, x, y, z);
  }

  const { x, z, w, d } = square;
  mesh(new THREE.BoxGeometry(w, 0.06, d), border, x, 0.03, z, false);
  mesh(new THREE.BoxGeometry(w - 0.22, 0.025, d - 0.22), paving, x, 0.068, z, false);
  const seam = new THREE.BoxGeometry(0.025, 0.007, d - 0.26);
  for (let offset = -3.5; offset <= 3.5; offset += 1) {
    mesh(seam, border, x + offset, 0.085, z, false);
  }

  disc(fountainRadius, 0.24, stone, x, 0.19, z);
  disc(1.19, 0.025, water, x, 0.32, z);
  const rim = mesh(new THREE.TorusGeometry(1.27, 0.075, 8, 48), border, x, 0.34, z);
  rim.rotation.x = Math.PI / 2;
  disc(0.36, 0.32, border, x, 0.49, z);
  const spire = mesh(new THREE.OctahedronGeometry(0.56), crystal, x, 1.46, z);
  spire.scale.set(0.82, 1.8, 0.82);
  spire.rotation.y = Math.PI / 6;
  for (const tilt of [-0.55, 0.55]) {
    const orbit = mesh(new THREE.TorusGeometry(0.78, 0.035, 8, 40), metal, x, 1.42, z);
    orbit.rotation.set(Math.PI / 3, tilt, tilt);
  }

  const foliage = new THREE.IcosahedronGeometry(0.28, 1);
  const blossom = new THREE.IcosahedronGeometry(0.12, 0);
  for (const pot of planters) {
    disc(planterRadius, 0.38, stone, pot.x, 0.25, pot.z);
    for (const offset of [-0.21, 0, 0.21]) {
      mesh(foliage, leaves, pot.x + offset, 0.57, pot.z);
      mesh(blossom, flowers, pot.x + offset, 0.79 - Math.abs(offset) * 0.35, pot.z + 0.08);
    }
  }

  const obstacles = [{ x, z, radius: fountainRadius }, ...planters.map(pot => ({ ...pot, radius: planterRadius }))];
  const blocked = (px, pz) => obstacles.some(obstacle =>
    Math.hypot(px - obstacle.x, pz - obstacle.z) < obstacle.radius + 0.45
  );
  return { area: square, blocked };
}
