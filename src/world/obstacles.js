import * as THREE from 'three';

// Obstáculos sólidos de teste. As alturas passam do alcance do pulo (~1.1),
// então a colisão 2D full-height continua coerente com o que se vê.
export function addObstacles(scene) {
  const circles = [], boxes = [];
  const postMaterial = new THREE.MeshStandardMaterial({ color: 0x5a6678, roughness: .6 });
  const capMaterial = new THREE.MeshBasicMaterial({ color: 0x6fe6ff });
  const crateMaterial = new THREE.MeshStandardMaterial({ color: 0x9a6f47, roughness: .82 });
  const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x7a8798, roughness: .7 });

  const postGeometry = new THREE.CylinderGeometry(.5, .5, 2.4, 16);
  const capGeometry = new THREE.SphereGeometry(.24, 12, 10);
  const cubeGeometry = new THREE.BoxGeometry(1, 1, 1);

  function solid(mesh) {
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  for (const x of [-6, 6]) {
    for (const z of [-3, 3]) {
      const post = solid(new THREE.Mesh(postGeometry, postMaterial));
      post.position.set(x, 1.2, z);
      const cap = new THREE.Mesh(capGeometry, capMaterial);
      cap.position.set(x, 2.5, z);
      scene.add(cap);
      circles.push({ x, z, radius: .5 });
    }
  }

  for (const { x, z } of [{ x: 9.5, z: 5.5 }, { x: 9.5, z: 6.7 }, { x: 8.3, z: 6.7 }]) {
    const crate = solid(new THREE.Mesh(cubeGeometry, crateMaterial));
    crate.scale.setScalar(1.2);
    crate.position.set(x, .6, z);
    boxes.push({ x, z, halfW: .6, halfD: .6, height: 1.2 });
  }

  const wall = solid(new THREE.Mesh(cubeGeometry, wallMaterial));
  wall.scale.set(6, 1.4, .5);
  wall.position.set(0, .7, -14);
  boxes.push({ x: 0, z: -14, halfW: 3, halfD: .25, height: 1.4 });

  return { circles, boxes };
}
