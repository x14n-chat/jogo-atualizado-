import * as THREE from 'three';

const GROUND_Y = -.055;
const RIDGE_SECTIONS = 72;

function addRidge(scene, radius, height, color, phase) {
  const vertices = [], indices = [];
  for (let i = 0; i < RIDGE_SECTIONS; i++) {
    const angle = i / RIDGE_SECTIONS * Math.PI * 2;
    const x = Math.cos(angle), z = Math.sin(angle);
    const peak = height * (.58 + .18 * Math.sin(angle * 5 + phase)
      + .14 * Math.cos(angle * 9 - phase) + .08 * Math.sin(angle * 17 + phase));
    const foot = radius + 2 * Math.sin(angle * 7 + phase);
    const crest = foot + 8 + 1.5 * Math.cos(angle * 13 + phase);
    vertices.push(
      x * foot, GROUND_Y + .025, z * foot,
      x * (foot + 4), peak * .38, z * (foot + 4),
      x * crest, peak, z * crest,
      x * (crest + 8), GROUND_Y + .025, z * (crest + 8)
    );

    const current = i * 4;
    const next = ((i + 1) % RIDGE_SECTIONS) * 4;
    for (let band = 0; band < 3; band++) {
      const a = current + band, b = next + band;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 1 });
  scene.add(new THREE.Mesh(geometry, material));
}

function addGroves(scene) {
  const groveCount = 8;
  const treesPerGrove = 5;
  const count = groveCount * treesPerGrove;
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(.13, .21, 1.2, 6),
    new THREE.MeshStandardMaterial({ color: 0x5e4d41, roughness: 1 }),
    count
  );
  const crowns = new THREE.InstancedMesh(
    new THREE.ConeGeometry(.94, 2.95, 7),
    new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1 }),
    count
  );
  const tree = new THREE.Object3D();
  const dark = new THREE.Color(0x324e42);
  const light = new THREE.Color(0x627552);
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const grove = Math.floor(i / treesPerGrove);
    const angle = grove / groveCount * Math.PI * 2
      + (i % treesPerGrove - 2) * .045 + .035 * Math.sin(grove * 2.3);
    const variation = .5 + .5 * Math.sin(i * 4.37);
    // O canto do piso de 84 m está a cerca de 59,4 m da origem.
    const radius = 61.5 + 2.8 * (.5 + .5 * Math.cos(i * 2.19));
    const scale = .78 + .58 * variation;
    tree.position.set(Math.cos(angle) * radius, GROUND_Y + .6 * scale, Math.sin(angle) * radius);
    tree.rotation.y = i * 1.7;
    tree.scale.setScalar(scale);
    tree.updateMatrix();
    trunks.setMatrixAt(i, tree.matrix);

    tree.position.y = GROUND_Y + 2.24 * scale;
    tree.updateMatrix();
    crowns.setMatrixAt(i, tree.matrix);
    crowns.setColorAt(i, color.copy(dark).lerp(light, variation));
  }

  scene.add(trunks, crowns);
}

// Entorno original gerado em código, fora dos limites da área jogável.
export function addLandscape(scene) {
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(130, 72),
    new THREE.MeshStandardMaterial({ color: 0x687d59, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = GROUND_Y;
  scene.add(ground);

  addRidge(scene, 66, 13, 0x5b7070, .8);
  addRidge(scene, 80, 20, 0x77899a, 2.4);
  addRidge(scene, 97, 29, 0x8e97a4, 4.7);
  addGroves(scene);
}
