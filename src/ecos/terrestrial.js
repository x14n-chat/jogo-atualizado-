import * as THREE from 'three';
import { createPlanicie } from './planicie.js';
import { createEarthChunks } from './earth-chunks.js';
import { BOSS_SITE, VESPERA, earthHeight, earthWaterAt, earthLavaAt, landTile, landTileAt } from './earth-layout.js';
import { GROUND_START, VALLEY_LAKE, VILLAGE, zoneAt } from './terrain.js';
import { createWalkableHouse } from './house-interior.js';
import { createSmokeSystem } from './house-textures.js';

export const CHECKPOINT = { x: 74, z: -268 };
export const ENEMY_SPAWNS = [
  { id: 'river', type: 'crystal', x: 10, z: 87 },
  { id: 'road', type: 'sentinel', x: 45, z: 15 },
  { id: 'fields', type: 'crystal', x: 59, z: 11 },
  { id: 'slope', type: 'sentinel', x: 53, z: -42 },
  { id: 'approach', type: 'crystal', x: 73, z: -192 }
];

export function createTerrestrialWorld(scene) {
  const core = createPlanicie(scene);
  const world = {
    half: Infinity, area: 'ground',
    ground: {
      minX: -Infinity, maxX: Infinity, minZ: -Infinity, maxZ: Infinity,
      heightAt: earthHeight, waterAt: earthWaterAt, blocked: earthLavaAt
    },
    groundCircles: [],
    groundBoxes: []
  };
  const expansion = createEarthChunks(scene, world, core);
  const bossCore = BOSS_SITE;
  const bossPedestalsPos = [
    { x: bossCore.x - 7, z: bossCore.z + 3 },
    { x: bossCore.x + 7, z: bossCore.z + 3 },
    { x: bossCore.x, z: bossCore.z - 7 }
  ];
  world.bossCore = bossCore;
  world.bossPedestalsPos = bossPedestalsPos;
  const interactables = [...core.interactables];
  const symbols = new Map();
  const echoes = new Map();
  const stone = new THREE.MeshStandardMaterial({ color: 0xa7977e, roughness: .95 });
  const base = new THREE.CylinderGeometry(.44, .56, .95, 8);
  const gem = new THREE.OctahedronGeometry(.36);
  const charcoal = 0x65969e, gold = 0xffc37b;
  function add(geometry, material, x, y, z, parent = scene) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  function marker(it, color) {
    const y = earthHeight(it.x, it.z);
    add(base, stone, it.x, y + .43, it.z);
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .7 });
    const crystal = add(gem, mat, it.x, y + 1.27, it.z);
    if (it.kind !== 'bossPedestal') interactables.push(it);
    return crystal;
  }

  for (const [echoId, label, x, z] of [
    ['patio', 'Eco da Vila', 10, 37.9],
    ['mirante', 'Eco do Bosque', -74, 14],
    ['ambar', 'Eco da Margem', VALLEY_LAKE.x + 14.9, VALLEY_LAKE.z]
  ]) {
    echoes.set(echoId, marker({ kind: 'echo', label, echoId, x, z, radius: 2.45 }, 0x7aeeee));
  }
  const seal = marker({ kind: 'seal', label: 'Selo de Âmbar', x: VALLEY_LAKE.x + 15.8, z: VALLEY_LAKE.z - 5,
    radius: 2.5 }, gold);
  for (const [symbol, label, dx] of [['crescente', 'Crescente', -5], ['espiral', 'Espiral', 0], ['triangulo', 'Triângulo', 5]]) {
    symbols.set(symbol, marker({ kind: 'symbol', symbol, label: `Medalhão · ${label}`,
      x: VESPERA.x + dx, z: VESPERA.z - 13, radius: 2.3 }, charcoal));
  }
  interactables.push(
    { kind: 'hint', label: 'Placa dos Medalhões', x: 74, z: -250, radius: 2.7 },
    { kind: 'lore', label: 'Bússola de Véspera', discoveryKey: 'bussola', x: 76, z: -238, radius: 2.2,
      text: 'As estradas da Planície se cruzam aqui. Vire para o norte para chegar aos medalhões.' },
    { kind: 'lore', label: 'Margem do Lago', discoveryKey: 'mirante', x: -23, z: 57, radius: 2.6,
      text: 'Ao anoitecer, o Lago dos Juncos guarda a luz do vale.' },
    { kind: 'lore', label: 'Sino do Santuário', discoveryKey: 'sino', x: 71, z: -267, radius: 2.6,
      text: 'O sino anuncia a entrada do Santuário. Ative os medalhões antes de desafiar o Guardião.' },
    { kind: 'lore', label: 'Árvore do Bosque', discoveryKey: 'arvore', x: -73, z: 5, radius: 2.7,
      text: 'Esta árvore cresce junto ao caminho mais antigo da Planície.' },
    { kind: 'rest', label: 'Posto de descanso de Véspera', x: 77.3, z: -233, radius: 2.7 }
  );

  const gateZ = -211;
  const gateY = earthHeight(VESPERA.x, gateZ);
  const gateway = new THREE.BoxGeometry(1.15, 5.1, 1.12);
  const roof = new THREE.ConeGeometry(1.23, 1.28, 4);
  for (const x of [VESPERA.x - 3.85, VESPERA.x + 3.85]) {
    add(gateway, stone, x, earthHeight(x, gateZ) + 2.43, gateZ).castShadow = true;
    add(roof, stone, x, gateY + 5.39, gateZ).rotation.y = Math.PI / 4;
    core.circles.push({ x, z: gateZ, radius: .64 });
  }
  add(new THREE.BoxGeometry(8.5, .62, .94), stone, VESPERA.x, gateY + 4.36, gateZ).castShadow = true;

  const hintMat = new THREE.MeshStandardMaterial({ color: 0x765639, roughness: .95 });
  add(new THREE.BoxGeometry(.16, 1.45, .16), hintMat, 74, earthHeight(74, -250) + .78, -250);
  add(new THREE.BoxGeometry(1.25, .64, .16), hintMat, 74, earthHeight(74, -250) + 1.51, -250);

  const vesperaSmoke = createSmokeSystem(scene, 14);
  const vesperaWorkshop = createWalkableHouse(scene, {
    id: 'oficina-vespera',
    label: 'Oficina de Véspera',
    x: VESPERA.x + 17,
    y: earthHeight(VESPERA.x + 17, VESPERA.z),
    z: VESPERA.z,
    width: 9.2,
    depth: 7.4,
    wallH: 4.15,
    faceZ: 1,
    wallColor: 0xcab596,
    roofColor: 0x704338,
    boxes: core.boxes,
    interactables,
    addSmokeEmitter: (sx, sy, sz, sc) => vesperaSmoke.addEmitter(sx, sy, sz, sc),
    style: 'workshop'
  });

  const bossRoot = new THREE.Group();
  bossRoot.position.y = earthHeight(bossCore.x, bossCore.z);
  scene.add(bossRoot);
  const arenaMaterial = new THREE.MeshStandardMaterial({ color: 0x877d6f, roughness: .9 });
  const arena = add(new THREE.CylinderGeometry(12, 12.4, .24, 48), arenaMaterial,
    bossCore.x, -.08, bossCore.z, bossRoot);
  arena.receiveShadow = true;
  const crystalMaterial = new THREE.MeshStandardMaterial({ color: 0x88eddf, emissive: 0x3fcfad, emissiveIntensity: 1.5 });
  const bossGem = add(new THREE.IcosahedronGeometry(1.46, 1), crystalMaterial, bossCore.x, 2.82, bossCore.z, bossRoot);
  const pedestalGems = bossPedestalsPos.map(p => marker({ ...p, kind: 'bossPedestal' }, charcoal));
  let amber = false;

  function paint(object, color) {
    object.material.color.setHex(color);
    object.material.emissive.setHex(color);
  }

  function groundZoneAt(x, z) {
    const { ix, iz } = landTileAt(x, z);
    const t = landTile(ix, iz);
    if (t.core) return zoneAt(x, z);
    if (t.city && Math.hypot(x - bossCore.x, z - bossCore.z) < 18) return 'sanctuary';
    if (t.city) return 'vespera';
    if (t.destination) return t.destination.biome;
    if (t.village) return 'povoado';
    return t.lake && Math.hypot(x - t.lake.x, z - t.lake.z) < 43 ? 'lago' : 'campo';
  }

  return {
    world, bossRoot, bossCore, bossPedestalsPos, interactables, groundZoneAt,
    loadAround: expansion.relocate,
    updateVisibility: expansion.updateVisibility,
    spawnGround: GROUND_START,
    setEcho(id) { const object = echoes.get(id); if (object) object.visible = false; },
    isAmberStabilized() { return amber; },
    stabilizeAmber() { amber = true; paint(seal, 0x80ded1); },
    setSymbolActive(symbol, on) { paint(symbols.get(symbol), on ? gold : charcoal); },
    resetSymbols() { for (const object of symbols.values()) paint(object, charcoal); },
    solvePuzzle() { for (const object of symbols.values()) paint(object, gold); },
    setBossPhase() { paint(bossGem, gold); },
    setBossPedestal(i, on) { paint(pedestalGems[i], on ? gold : charcoal); },
    defeatBoss() { bossGem.visible = false; },
    restore(progress) {
      for (const [id, object] of echoes) object.visible = !progress.echoes.includes(id);
      amber = progress.echoes.includes('ambar');
      paint(seal, amber ? 0x80ded1 : gold);
      for (const [id, object] of symbols) paint(object, progress.symbols.includes(id) || progress.solved ? gold : charcoal);
      bossGem.visible = !progress.bossDown;
      paint(bossGem, 0x88eddf);
      for (const object of pedestalGems) paint(object, charcoal);
    },
    setNight(v) {
      core.setNight?.(v);
      expansion.setNight?.(v);
      vesperaWorkshop.setNight?.(v);
    },
    update(dt) {
      core.update(dt);
      expansion.update?.(dt);
      vesperaWorkshop.update(dt);
      vesperaSmoke.update(dt);
      bossGem.rotation.y += dt * .61;
      for (const object of echoes.values()) object.rotation.y += dt * .85;
    }
  };
}

export function facingTowardVillage(point) {
  return Math.atan2(VILLAGE.x - point.x, point.z - VILLAGE.z);
}
