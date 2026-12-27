import * as THREE from 'three';
import { addLandscape } from './landscape.js';
import { addObstacles } from './obstacles.js';
import { isBlocked } from '../physics/collide.js';

// Praça de treino plana com obstáculos para testar movimento e câmera.
const SIZE = 84;
const HALF = SIZE / 2 - 3;

function plazaTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const scale = canvas.width / SIZE;
  // O topo da textura corresponde ao norte (-Z) no plano horizontal.
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
  const edge = SIZE / 2;
  const tileColors = ['#303b4a', '#344050', '#374353', '#3b4756'];
  ctx.fillStyle = '#293440';
  ctx.fillRect(-edge, -edge, SIZE, SIZE);
  for (let row = 0; row < SIZE / 2; row++) {
    for (let column = -1; column < SIZE / 3; column++) {
      const x = -edge + column * 3 + (row % 2) * 1.5;
      ctx.fillStyle = tileColors[((row * 13) ^ (column * 7) ^ (row >> 1)) & 3];
      ctx.fillRect(x + .035, -edge + row * 2 + .035, 2.93, 1.93);
    }
  }

  ctx.fillStyle = '#465468';
  ctx.fillRect(-HALF, -2.4, HALF * 2, 4.8);
  ctx.fillRect(-2.4, -HALF, 4.8, HALF * 2);

  // Filetes e setas marcam cada saída a partir da praça central.
  for (let direction = 0; direction < 4; direction++) {
    ctx.save();
    ctx.rotate(direction * Math.PI / 2);
    ctx.fillStyle = '#79b2b8';
    ctx.fillRect(-2.25, -HALF, .14, HALF - 4.5);
    ctx.fillRect(2.11, -HALF, .14, HALF - 4.5);
    for (const distance of [9, 20, 31]) {
      ctx.beginPath();
      ctx.moveTo(-.63, -distance + .7);
      ctx.lineTo(0, -distance - .35);
      ctx.lineTo(.63, -distance + .7);
      ctx.lineTo(0, -distance + .33);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(0, 0, 5.45, 0, 2 * Math.PI);
  ctx.fillStyle = '#273749';
  ctx.fill();
  ctx.lineWidth = .16;
  ctx.strokeStyle = '#c5a879';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 3.45, 0, 2 * Math.PI);
  ctx.lineWidth = .1;
  ctx.strokeStyle = '#79b2b8';
  ctx.stroke();

  // Rosa dos ventos gravada no piso, com o norte em dourado.
  for (let direction = 0; direction < 4; direction++) {
    ctx.save();
    ctx.rotate(direction * Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -3.15);
    ctx.lineTo(.69, -.69);
    ctx.lineTo(0, 0);
    ctx.lineTo(-.69, -.69);
    ctx.closePath();
    ctx.fillStyle = direction === 0 ? '#e1bb78' : '#91cbd0';
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = '#e6ebed';
  ctx.font = 'bold 1.25px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', 0, -4.4);
  ctx.fillText('S', 0, 4.4);
  ctx.fillText('L', 4.4, 0);
  ctx.fillText('O', -4.4, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function addRouteGates(scene, boxes) {
  const stone = new THREE.MeshStandardMaterial({ color: 0x526478, roughness: .82 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x9a8766, roughness: .65, metalness: .18 });
  const block = new THREE.BoxGeometry();
  const placard = new THREE.PlaneGeometry(2.5, .64);
  const lanternGeometry = new THREE.BoxGeometry(.48, .15, .38);
  const lanterns = [];
  const columnOffset = 3;
  const gates = [
    { x: 0, z: -23, angle: 0, label: 'NORTE', color: '#f5cc83' },
    { x: 23, z: 0, angle: -Math.PI / 2, label: 'LESTE', color: '#94ebfa' },
    { x: 0, z: 23, angle: Math.PI, label: 'SUL', color: '#8eebc3' },
    { x: -23, z: 0, angle: Math.PI / 2, label: 'OESTE', color: '#c6b2fc' }
  ];

  for (const { x, z, angle, label, color } of gates) {
    const gate = new THREE.Group();
    gate.name = 'Pórtico ' + label.toLowerCase();
    gate.position.set(x, 0, z);
    gate.rotation.y = angle;

    function addBlock(material, px, y, width, height, depth, front = 0) {
      const mesh = new THREE.Mesh(block, material);
      mesh.position.set(px, y, front);
      mesh.scale.set(width, height, depth);
      mesh.castShadow = material === stone;
      mesh.receiveShadow = true;
      gate.add(mesh);
    }

    const marker = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    for (const side of [-1, 1]) {
      const px = side * columnOffset;
      addBlock(stone, px, .19, .98, .38, .98);
      addBlock(stone, px, 2, .76, 4, .76);
      addBlock(trim, px, 3.66, .96, .2, .94);
      addBlock(marker, px, 2.26, .07, 1.45, .8);
      boxes.push({
        x: x + px * Math.cos(angle), z: z - px * Math.sin(angle),
        halfW: .49, halfD: .49, height: 4
      });
    }

    // A travessa fica acima do personagem mesmo no ponto mais alto do pulo.
    addBlock(stone, 0, 4.31, 7, .86, .72);
    addBlock(trim, 0, 4.76, 7.16, .14, .85);

    const lampMaterial = new THREE.MeshStandardMaterial({
      color: 0x627786, emissive: color, emissiveIntensity: 0, roughness: .48
    });
    const lamp = new THREE.Mesh(lanternGeometry, lampMaterial);
    lamp.position.y = 3.84;
    const light = new THREE.PointLight(color, 0, 8);
    light.position.y = 3.67;
    light.visible = false;
    gate.add(lamp, light);
    lanterns.push({ lampMaterial, light });

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#162435';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = color;
    ctx.fillRect(10, 12, 4, 40);
    ctx.fillRect(242, 12, 4, 40);
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 32);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(placard, sign);
      panel.position.set(0, 4.31, side * .366);
      panel.rotation.y = side < 0 ? Math.PI : 0;
      gate.add(panel);
    }
    scene.add(gate);
  }

  return function setRouteLighting(atmosphere) {
    const intensity = atmosphere === 'night' ? 18 : atmosphere === 'golden' ? 7 : 0;
    for (const { lampMaterial, light } of lanterns) {
      light.intensity = intensity;
      light.visible = intensity > 0;
      lampMaterial.emissiveIntensity = intensity / 12;
    }
  };
}

export function createWorld(scene) {
  addLandscape(scene);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(SIZE, SIZE),
    new THREE.MeshStandardMaterial({ map: plazaTexture(), roughness: .96 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Faixas do limite da área jogável.
  const edgeMaterial = new THREE.MeshStandardMaterial({
    color: 0x2e3f52, emissive: 0x1b6f8a, emissiveIntensity: .8, roughness: .5
  });
  for (const side of [-1, 1]) {
    const horizontal = new THREE.Mesh(new THREE.BoxGeometry(SIZE, .12, .16), edgeMaterial);
    horizontal.position.set(0, .06, side * (HALF + .08));
    scene.add(horizontal);
    const vertical = new THREE.Mesh(new THREE.BoxGeometry(.16, .12, SIZE), edgeMaterial);
    vertical.position.set(side * (HALF + .08), .06, 0);
    scene.add(vertical);
  }

  // Pilares nos cantos (fora da área) dão noção de profundidade.
  const pillarMaterial = new THREE.MeshStandardMaterial({ color: 0x55606e, roughness: .6 });
  const capMaterial = new THREE.MeshBasicMaterial({ color: 0x6fe6ff });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * (HALF + .6), z = sz * (HALF + .6);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(.18, .22, 2.4, 10), pillarMaterial);
      pillar.position.set(x, 1.2, z);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      scene.add(pillar);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(.16, 10, 8), capMaterial);
      cap.position.set(x, 2.45, z);
      scene.add(cap);
    }
  }

  const colliders = addObstacles(scene);
  const setRouteLighting = addRouteGates(scene, colliders.boxes);
  const world = { half: HALF, circles: colliders.circles, boxes: colliders.boxes };
  function blocked(x, z) { return isBlocked(x, z, world); }
  return { blocked, world, size: SIZE, setRouteLighting };
}
