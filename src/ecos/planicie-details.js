import * as THREE from 'three';
import { VILLAGE, PORTAL, WATER_Y, groundHeightAt } from './terrain.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const prism = new THREE.CylinderGeometry(.5, .5, 1, 6);
const rock = new THREE.DodecahedronGeometry(.5);
const spike = new THREE.ConeGeometry(.5, 1, 5);
const hoop = new THREE.TorusGeometry(.5, .035, 6, 48).rotateX(-Math.PI / 2);
const colors = {
  chalk: 0xc9bba1, slate: 0x645f59, timber: 0x704929, iron: 0x42352d,
  red: 0xb34e46, flower: 0xffc66d, leaf: 0x698448, wheat: 0xd6a84c,
  hay: 0xb38b42, moss: 0x809271, blue: 0x448a96, glow: 0xffcf89,
  rune: 0xadeaca, bronze: 0xa97945
};

// Detalhes do cenário construídas com formas próprias e agrupadas por geometria.
export function addPlanicieDetails(root, circles, portalY) {
  const batches = new Map();
  const parent = new THREE.Group();
  parent.name = 'Detalhes da Planície de Aurora';
  root.add(parent);
  const pose = new THREE.Object3D();
  const tint = new THREE.Color();
  function part(shape, color, x, y, z, sx, sy, sz, angle = 0) {
    pose.position.set(x, y, z);
    pose.rotation.y = angle;
    pose.scale.set(sx, sy, sz);
    pose.updateMatrix();
    const isGlow = color === 'glow' || color === 'rune';
    const key = shape.uuid + (isGlow ? ':glow' : '');
    if (!batches.has(key)) batches.set(key, { shape, isGlow, entries: [] });
    batches.get(key).entries.push({ matrix: pose.matrix.clone(), color: colors[color] });
  }
  const floor = (shape, color, x, z, sx, sy, sz, lift, angle = 0) =>
    part(shape, color, x, groundHeightAt(x, z) + lift, z, sx, sy, sz, angle);
  const scatter = (count, action) => {
    for (let i = 0; i < count; i++) action(i, i / count * Math.PI * 2);
  };

  // Vila do Vale: inlays, assentos, jardineiras e marcação do braseiro.
  const { x: vx, z: vz } = VILLAGE;
  const plazaY = groundHeightAt(vx, vz);
  part(hoop, 'chalk', vx, plazaY + .137, vz, 17.7, .6, 17.7);
  scatter(8, (_, a) => {
    part(box, 'slate', vx + Math.cos(a) * 7.15, plazaY + .136,
      vz + Math.sin(a) * 7.15, 1.62, .036, .25, -a);
  });
  for (const x of [3.8, 16.2]) {
    part(box, 'timber', x, plazaY + .64, vz, .55, .15, 1.9);
    for (const offset of [-.61, .61]) {
      part(box, 'slate', x, plazaY + .36, vz + offset, .49, .48, .28);
    }
    circles.push({ x, z: vz, radius: .65 });
  }
  for (const [x, z] of [[4.8, 24.5], [15.2, 35.5]]) {
    part(prism, 'red', x, plazaY + .36, z, .75, .48, .75);
    part(prism, 'leaf', x, plazaY + .6, z, .67, .09, .67);
    scatter(5, (_, a) => {
      part(rock, 'flower', x + Math.cos(a) * .23, plazaY + .72,
        z + Math.sin(a) * .23, .18, .27, .18);
    });
    circles.push({ x, z, radius: .38 });
  }
  scatter(10, (_, a) => {
    floor(prism, 'bronze', 16.6 + Math.cos(a) * 1.26,
      24.4 + Math.sin(a) * 1.26, .27, .07, .27, .04, a);
  });

  // Campos do Moinho: sulcos, trigo, fardos, cerca com segunda travessa e portão.
  const wheatEntries = [];
  for (let row = 0; row < 5; row++) {
    const z = 11 + row * 1.05;
    for (let column = 0; column < 16; column++) {
      const x = 85 + column * .92;
      floor(box, 'timber', x, z, .94, .06, .51, .032);
      const h = .69 + (row + column) % 4 * .11;
      const y = groundHeightAt(x, z) + .032;
      wheatEntries.push({ x, y, z, h, phase: x * .45 + z * .32 });
    }
  }
  const wheatGeo = spike.clone();
  wheatGeo.translate(0, .5, 0);
  const wheatMesh = new THREE.InstancedMesh(
    wheatGeo,
    new THREE.MeshStandardMaterial({ color: colors.wheat, roughness: .92 }),
    wheatEntries.length
  );
  wheatMesh.receiveShadow = true;
  parent.add(wheatMesh);
  for (const [x, z] of [[87.9, 5.2], [89.2, 5.4], [88.6, 6.5]]) {
    floor(box, 'hay', x, z, 1.04, .78, .75, .37, .23);
    floor(box, 'timber', x, z, .07, .80, .77, .37, .23);
    circles.push({ x, z, radius: .5 });
  }
  for (let i = 0; i < 8; i++) {
    floor(box, 'timber', 89.2 + i * 2.4, -6, 2.42, .08, .08, .45);
  }
  for (const x of [87.8, 108.4]) {
    floor(box, 'iron', x, -6, .2, 1.39, .2, .69);
    floor(prism, 'chalk', x, -6, .36, .16, .36, 1.4);
  }

  // Bosque dos Sinos: caminho, balizas e o desenho ritual da clareira.
  const bx = -70, bz = 10;
  const woodlandY = groundHeightAt(bx, bz);
  for (let i = 0; i < 6; i++) {
    floor(rock, 'chalk', -60.2 - i * .95, bz + Math.sin(i * .7) * .6,
      1.03, .20, .76, .037, i * .9);
  }
  for (const z of [7, 13]) {
    floor(prism, 'moss', -63.4, z, .53, .86, .53, .43);
    floor(rock, 'rune', -63.4, z, .28, .40, .28, .98);
    circles.push({ x: -63.4, z, radius: .26 });
  }
  part(hoop, 'bronze', bx, woodlandY + .104, bz, 7.95, .34, 7.95);
  scatter(8, (_, a) => {
    part(prism, 'chalk', bx + Math.cos(a) * 3.15, woodlandY + .116,
      bz + Math.sin(a) * 3.15, .64, .075, .34, -a);
  });
  part(box, 'timber', bx, woodlandY + 3.88, bz, 4.15, .29, .95);
  part(rock, 'bronze', bx, woodlandY + 2.15, bz, .28, .45, .28);

  // Colina: mosaico central, marcas radiais, degraus e luzes de entrada.
  const { x: px, z: pz } = PORTAL;
  part(hoop, 'bronze', px, portalY + .095, pz, 6.13, .35, 6.13);
  scatter(8, (_, a) => {
    part(box, 'chalk', px + Math.cos(a) * 2.2, portalY + .08,
      pz + Math.sin(a) * 2.2, 1.1, .044, .13, -a);
  });
  scatter(4, (_, a) => {
    part(prism, 'rune', px + Math.cos(a) * 4.3, portalY + .09,
      pz + Math.sin(a) * 4.3, .42, .08, .42, a);
  });
  for (const x of [-2.85, 2.85]) {
    for (let i = 0; i < 3; i++) {
      part(box, 'bronze', px + x, portalY - .178 - i * .22,
        pz + 7 - i * 1.15, .49, .025, .11);
    }
    floor(prism, 'slate', px + x * 1.6, pz + 6.65, .68, 1.24, .68, .62);
    floor(spike, 'rune', px + x * 1.6, pz + 6.65, .39, .56, .39, 1.48);
    circles.push({ x: px + x * 1.6, z: pz + 6.65, radius: .35 });
  }

  // Rio de Vidro: seixos, juncos, flores, pedras no leito e bússola da lenda.
  for (let i = 0; i < 15; i++) {
    const x = 15 + i * 1.46;
    const z = 81 - (x - 15) * .093 + Math.sin(i * 1.9) * .44;
    floor(rock, 'chalk', x, z + 1.05, .32, .22, .44, .073, i);
    floor(spike, 'leaf', x, z, .19, .91, .26, .38, i);
    floor(spike, 'hay', x + .18, z + .04, .16, .55, .16, .71);
    floor(rock, 'blue', x + .27, z + 1.58, .19, .28, .19, .32);
    part(rock, 'moss', x, WATER_Y - .07, z - 5, .58, .29, .43, i);
  }
  const compassY = WATER_Y - .035;
  part(hoop, 'chalk', 30, compassY, 73.5, 3.1, .4, 3.1);
  part(box, 'chalk', 30, compassY, 73.5, .13, .04, 2.56);
  part(box, 'chalk', 30, compassY, 73.5, 1.99, .036, .13);
  part(prism, 'chalk', 30, compassY, 72.24, .44, .042, .52, Math.PI / 2);

  for (const { shape, isGlow, entries } of batches.values()) {
    const surface = isGlow
      ? new THREE.MeshBasicMaterial()
      : new THREE.MeshStandardMaterial({ roughness: .95 });
    const mesh = new THREE.InstancedMesh(shape, surface, entries.length);
    entries.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, tint.setHex(color));
    });
    mesh.receiveShadow = !isGlow;
    parent.add(mesh);
  }

  function updateWind(time) {
    for (let i = 0; i < wheatEntries.length; i++) {
      const w = wheatEntries[i];
      pose.position.set(w.x, w.y, w.z);
      pose.rotation.set(
        Math.sin(time * 2.1 + w.phase) * 0.14,
        0,
        Math.cos(time * 1.7 + w.phase * 1.3) * 0.11
      );
      pose.scale.set(.26, w.h, .32);
      pose.updateMatrix();
      wheatMesh.setMatrixAt(i, pose.matrix);
    }
    wheatMesh.instanceMatrix.needsUpdate = true;
  }
  updateWind(0);
  return { updateWind };
}
