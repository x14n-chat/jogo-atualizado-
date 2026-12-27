import * as THREE from 'three';
import { getHouseTextures } from './house-textures.js';

const gableRoof = (w, d, pitch) => {
  const s = new THREE.Shape().moveTo(-w * 0.5, 0).lineTo(w * 0.5, 0).lineTo(0, pitch).closePath();
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d * 0.5);
};

// Casa real oca e explorável (axis-aligned para colisão exata com porta que abre com E).
// faceZ: +1 (porta voltada para +Z / Sul) ou -1 (porta voltada para -Z / Norte).
export function createWalkableHouse(root, {
  id = 'estalagem',
  label = 'Estalagem da Aurora',
  x = 0,
  y = 0,
  z = 0,
  width = 9.4,
  depth = 7.6,
  wallH = 4.15,
  faceZ = 1,
  wallColor = 0xd6c2a0,
  roofColor = 0x8f4d3a,
  boxes = [],
  interactables = [],
  addSmokeEmitter = null,
  style = 'inn' // 'inn' | 'workshop'
} = {}) {
  const tex = getHouseTextures();
  const wallT = 0.34;
  const doorW = 1.65;
  const doorH = 2.6;
  const baseH = 0.16;

  const group = new THREE.Group();
  group.name = label;
  group.position.set(x, y, z);
  root.add(group);

  const plasterMat = new THREE.MeshStandardMaterial({
    color: wallColor, map: tex.plasterMap, bumpMap: tex.plasterBump, bumpScale: 0.04, roughness: 0.92
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: roofColor, map: tex.roofMap, bumpMap: tex.roofBump, bumpScale: 0.09, roughness: 0.88
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x7c7468, map: tex.stoneMap, bumpMap: tex.stoneBump, bumpScale: 0.08, roughness: 0.95
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6b4b32, map: tex.woodMap, bumpMap: tex.woodBump, bumpScale: 0.05, roughness: 0.9
  });
  const woodDark = new THREE.MeshStandardMaterial({
    color: 0x412b1b, map: tex.woodMap, bumpMap: tex.woodBump, bumpScale: 0.05, roughness: 0.92
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x8a6440, map: tex.woodMap, bumpMap: tex.woodBump, bumpScale: 0.04, roughness: 0.82
  });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0x3b5866, emissive: new THREE.Color(0xffcf82), emissiveIntensity: 0.08, roughness: 0.22, metalness: 0.3,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2
  });
  const rugMat = new THREE.MeshStandardMaterial({ color: style === 'workshop' ? 0x3b5c63 : 0x8f3a36, roughness: 0.96 });
  const quiltMat = new THREE.MeshStandardMaterial({ color: 0x4f7c78, roughness: 0.92 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.55, metalness: 0.65 });

  const addBox = (mat, w, h, d, lx, ly, lz, shadow = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(lx, ly, lz);
    m.castShadow = shadow;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // Piso de tábuas e soleira de pedra
  addBox(floorMat, width - 0.1, baseH, depth - 0.1, 0, baseH * 0.5, 0, false);
  // Soleira / rampa de pedra fora da porta
  addBox(stoneMat, doorW + 1.2, 0.12, 1.35, 0, 0.06, faceZ * (depth * 0.5 + 0.58), false);

  // Paredes laterais e fundo (com colisão exata)
  const hw = width * 0.5;
  const hd = depth * 0.5;
  addBox(plasterMat, wallT, wallH, depth, -hw + wallT * 0.5, wallH * 0.5 + baseH, 0);
  addBox(plasterMat, wallT, wallH, depth, hw - wallT * 0.5, wallH * 0.5 + baseH, 0);
  addBox(plasterMat, width, wallH, wallT, 0, wallH * 0.5 + baseH, -faceZ * (hd - wallT * 0.5));

  boxes.push({ x: x - hw + wallT * 0.5, z, halfW: wallT * 0.5, halfD: hd, height: wallH + 1 });
  boxes.push({ x: x + hw - wallT * 0.5, z, halfW: wallT * 0.5, halfD: hd, height: wallH + 1 });
  boxes.push({ x, z: z - faceZ * (hd - wallT * 0.5), halfW: hw, halfD: wallT * 0.5, height: wallH + 1 });

  // Parede frontal dividida pela abertura da porta (1.65 m × 2.6 m)
  const sideW = (width - doorW) * 0.5;
  const fz = faceZ * (hd - wallT * 0.5);
  addBox(plasterMat, sideW, wallH, wallT, -(doorW * 0.5 + sideW * 0.5), wallH * 0.5 + baseH, fz);
  addBox(plasterMat, sideW, wallH, wallT, doorW * 0.5 + sideW * 0.5, wallH * 0.5 + baseH, fz);
  addBox(plasterMat, doorW + 0.1, wallH - doorH, wallT, 0, baseH + doorH + (wallH - doorH) * 0.5, fz);

  boxes.push({ x: x - (doorW * 0.5 + sideW * 0.5), z: z + fz, halfW: sideW * 0.5, halfD: wallT * 0.5, height: wallH + 1 });
  boxes.push({ x: x + (doorW * 0.5 + sideW * 0.5), z: z + fz, halfW: sideW * 0.5, halfD: wallT * 0.5, height: wallH + 1 });

  // Rodapé de pedra e vigas de enxaimel nos cantos
  for (const sx of [-hw, hw]) {
    for (const sz of [-hd, hd]) {
      addBox(woodDark, 0.42, wallH + 0.2, 0.42, sx * 0.985, wallH * 0.5 + baseH, sz * 0.985);
    }
  }
  addBox(stoneMat, width + 0.25, 0.52, 0.4, 0, 0.26, -faceZ * hd);
  for (const side of [-1, 1]) {
    addBox(stoneMat, sideW + 0.12, 0.52, 0.4, side * (doorW * 0.5 + sideW * 0.5), 0.26, faceZ * hd);
    addBox(stoneMat, 0.4, 0.52, depth + 0.2, side * hw, 0.26, 0);
  }

  // Batente, alpendre alto e placa de madeira
  addBox(woodDark, 0.18, doorH + 0.15, 0.42, -doorW * 0.5, baseH + doorH * 0.5, fz);
  addBox(woodDark, 0.18, doorH + 0.15, 0.42, doorW * 0.5, baseH + doorH * 0.5, fz);
  addBox(woodDark, doorW + 0.36, 0.2, 0.44, 0, baseH + doorH + 0.08, fz);
  addBox(roofMat, 3.2, 0.22, 1.55, 0, baseH + doorH + 0.55, fz + faceZ * 0.72);
  for (const sx of [-1.42, 1.42]) {
    addBox(woodDark, 0.16, baseH + doorH + 0.55, 0.16, sx, (baseH + doorH + 0.55) * 0.5, fz + faceZ * 1.25);
  }
  // Placa pendurada da Estalagem / Oficina
  addBox(woodDark, 0.1, 0.1, 1.15, 2.1, baseH + 3.05, fz + faceZ * 0.55);
  const signMat = new THREE.MeshStandardMaterial({ color: style === 'workshop' ? 0x3b6375 : 0x9b5a34, roughness: 0.85 });
  addBox(signMat, 0.1, 0.65, 0.86, 2.1, baseH + 2.58, fz + faceZ * 0.82);

  // Porta articulável real
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-doorW * 0.5 + 0.06, baseH, fz);
  group.add(doorPivot);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.12, doorH - 0.06, 0.12), woodMat);
  doorLeaf.position.set((doorW - 0.12) * 0.5, (doorH - 0.06) * 0.5, 0);
  doorLeaf.castShadow = true;
  doorLeaf.receiveShadow = true;
  doorPivot.add(doorLeaf);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), ironMat);
  knob.position.set(doorW - 0.34, 1.08, faceZ * 0.1);
  doorPivot.add(knob);
  const knobIn = knob.clone();
  knobIn.position.z = -faceZ * 0.1;
  doorPivot.add(knobIn);

  const doorCollider = { x, z: z + fz, halfW: doorW * 0.5, halfD: wallT * 0.5, height: doorH + 0.2 };
  boxes.push(doorCollider);

  // Janelas frontais e laterais (sincronizadas com a noite)
  for (const gx of [-width * 0.31, width * 0.31]) {
    addBox(woodDark, 1.54, 1.64, 0.4, gx, baseH + 1.95, fz);
    addBox(winMat, 1.24, 1.32, 0.5, gx, baseH + 1.95, fz, false);
    addBox(woodDark, 0.08, 1.32, 0.58, gx, baseH + 1.95, fz, false);
    addBox(woodDark, 1.24, 0.08, 0.58, gx, baseH + 1.95, fz, false);
    addBox(stoneMat, 1.64, 0.14, 0.62, gx, baseH + 1.12, fz + faceZ * 0.08);
  }
  for (const side of [-1, 1]) {
    addBox(woodDark, 0.4, 1.58, 1.5, side * (hw - wallT * 0.5), baseH + 1.95, 0);
    addBox(winMat, 0.5, 1.28, 1.2, side * (hw - wallT * 0.5), baseH + 1.95, 0, false);
  }

  // Telhado duas águas alto com beiral e chaminé
  const pitch = 3.25;
  const roof = new THREE.Mesh(gableRoof(width + 1.3, depth + 1.35, pitch), roofMat);
  roof.position.set(0, baseH + wallH, 0);
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);
  addBox(woodDark, 0.24, 0.18, depth + 1.4, 0, baseH + wallH + pitch + 0.04, 0);
  // Vigas expostas do teto interno
  for (const bz of [-depth * 0.3, 0, depth * 0.3]) {
    addBox(woodDark, width - 0.5, 0.22, 0.24, 0, baseH + wallH - 0.16, bz, false);
  }
  // Chaminé de pedra na parede traseira
  const chimX = -width * 0.26;
  const chimZ = -faceZ * (hd - 0.4);
  addBox(stoneMat, 1.1, wallH + 2.8, 0.95, chimX, (wallH + 2.8) * 0.5, chimZ);
  addBox(stoneMat, 1.38, 0.26, 1.22, chimX, wallH + 2.9, chimZ);
  addSmokeEmitter?.(x + chimX, y + wallH + 3.05, z + chimZ, 1.05);

  // --- Mobília interna acolhedora ---
  // Tapete central
  addBox(rugMat, 3.2, 0.03, 2.3, 0, baseH + 0.02, 0, false);

  // Lareira de pedra com brasa + luz quente
  const hearthZ = -faceZ * (hd - 0.85);
  addBox(stoneMat, 1.9, 1.95, 0.85, chimX, baseH + 0.97, hearthZ);
  addBox(new THREE.MeshBasicMaterial({ color: 0xff8a3d }), 0.72, 0.52, 0.28, chimX, baseH + 0.35, hearthZ + faceZ * 0.3, false);
  const fireLight = new THREE.PointLight(0xffaa58, 9, 12, 2);
  fireLight.position.set(chimX, baseH + 1.25, hearthZ + faceZ * 0.9);
  group.add(fireLight);

  // Lustre central pendurado
  addBox(ironMat, 0.05, 1.0, 0.05, 0, baseH + wallH - 0.5, 0, false);
  addBox(new THREE.MeshBasicMaterial({ color: 0xffd78c }), 0.36, 0.42, 0.36, 0, baseH + wallH - 1.1, 0, false);
  const roomLight = new THREE.PointLight(0xffd996, 5.5, 11, 2);
  roomLight.position.set(0, baseH + wallH - 1.2, 0);
  group.add(roomLight);

  if (style === 'inn') {
    // Mesa de carvalho + 2 bancos
    addBox(woodMat, 2.2, 0.1, 1.15, 1.9, baseH + 0.82, -faceZ * 0.3);
    for (const lx of [-0.9, 0.9]) for (const lz of [-0.42, 0.42]) {
      addBox(woodDark, 0.1, 0.82, 0.1, 1.9 + lx, baseH + 0.41, -faceZ * 0.3 + lz);
    }
    addBox(woodMat, 1.8, 0.08, 0.36, 1.9, baseH + 0.48, -faceZ * 1.18);
    addBox(woodMat, 1.8, 0.08, 0.36, 1.9, baseH + 0.48, faceZ * 0.58);
    // Cama com colcha
    const bx = -width * 0.3, bz = faceZ * 1.45;
    addBox(woodDark, 1.6, 0.42, 2.35, bx, baseH + 0.21, bz);
    addBox(new THREE.MeshStandardMaterial({ color: 0xf2eadc, roughness: 0.9 }), 1.45, 0.24, 2.15, bx, baseH + 0.5, bz);
    addBox(quiltMat, 1.48, 0.27, 1.4, bx, baseH + 0.52, bz + faceZ * 0.32);
    // Estante de livros
    addBox(woodDark, 1.65, 2.15, 0.46, width * 0.31, baseH + 1.07, -faceZ * (hd - 0.65));
    for (const sy of [0.65, 1.15, 1.65]) {
      addBox(new THREE.MeshStandardMaterial({ color: sy > 1.2 ? 0x9c483c : 0x3b6e68, roughness: 0.9 }), 1.35, 0.28, 0.28, width * 0.31, baseH + sy, -faceZ * (hd - 0.62));
    }
  } else {
    // Oficina: bancada de trabalho + bigorna + estante
    addBox(woodMat, 2.6, 0.12, 0.95, 2.1, baseH + 0.9, -faceZ * (hd - 1.1));
    for (const lx of [-1.1, 1.1]) addBox(woodDark, 0.14, 0.9, 0.72, 2.1 + lx, baseH + 0.45, -faceZ * (hd - 1.1));
    addBox(ironMat, 0.72, 0.55, 0.42, 2.1, baseH + 0.28, faceZ * 0.8);
    addBox(ironMat, 1.02, 0.24, 0.46, 2.1, baseH + 0.65, faceZ * 0.8);
    addBox(woodDark, 1.65, 2.15, 0.46, width * 0.31, baseH + 1.07, faceZ * (hd - 1.2));
  }

  let open = false;
  let doorAngle = 0;
  let time = 0;
  let baseFireIntensity = 9;

  const doorInteractable = {
    id: `${id}-door`,
    kind: 'door',
    x: x,
    z: z + fz + faceZ * 0.85,
    radius: 2.6,
    label: `Abrir porta · ${label}`,
    toggle() {
      open = !open;
      doorInteractable.label = open ? `Fechar porta · ${label}` : `Abrir porta · ${label}`;
      if (open) {
        doorCollider.x = 999999;
        doorCollider.z = 999999;
        doorCollider.halfW = 0;
        doorCollider.halfD = 0;
      } else {
        doorCollider.x = x;
        doorCollider.z = z + fz;
        doorCollider.halfW = doorW * 0.5;
        doorCollider.halfD = wallT * 0.5;
      }
      return open;
    }
  };
  interactables.push(doorInteractable);

  function setNight(v) {
    const n = Math.max(0, Math.min(1, Number(v) || 0));
    winMat.emissiveIntensity = 0.08 + n * 1.15;
    winMat.color.setHex(n > 0.45 ? 0xffe2a8 : 0x3b5866);
    baseFireIntensity = 7 + n * 6;
    fireLight.intensity = baseFireIntensity;
    roomLight.intensity = 3.5 + n * 5;
  }

  function update(dt) {
    time += dt;
    const target = open ? faceZ * -1.78 : 0;
    doorAngle += (target - doorAngle) * Math.min(1, dt * 8);
    doorPivot.rotation.y = doorAngle;
    fireLight.intensity = baseFireIntensity + Math.sin(time * 9.5) * 0.55 + Math.sin(time * 15.3) * 0.28;
  }

  return { group, doorInteractable, setNight, update };
}
