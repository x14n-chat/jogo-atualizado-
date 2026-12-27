import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  PLANICIE_BOUNDS, GROUND_Y, VILLAGE, HILL,
  localHeight, roadDistance, trackDistance, riversideDistance, riverDistance,
  surfaceAt, onBridge
} from './terrain.js';
import { createFallingLeaves, createPollenSystem } from './house-textures.js';
import {
  grassClump, tallGrassClump, wildflowerClump, cloverPatch, meadowTonalMix
} from './earth-vegetation.js';

// Vegetação da Planície a partir do Stylized Nature MegaKit (glTF).
// Escala real em relação ao personagem (2 m) e às casas (8-12 m de altura).

const BASE = '/models/nature/';
const BATCH_SIZE = 48;

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function weighted(rnd, table) {
  let t = rnd();
  for (const [name, w] of table) {
    t -= w;
    if (t <= 0) return name;
  }
  return table[table.length - 1][0];
}

// Todas as variantes de árvores do MegaKit (incluindo Pine_4/5, TwistedTree_4/5 e DeadTree_3/4/5).
const FOREST_TREES = [
  ['CommonTree_1', .09], ['CommonTree_2', .08], ['CommonTree_3', .08], ['CommonTree_4', .07], ['CommonTree_5', .07],
  ['TwistedTree_1', .06], ['TwistedTree_2', .05], ['TwistedTree_3', .05], ['TwistedTree_4', .04], ['TwistedTree_5', .04],
  ['Pine_1', .07], ['Pine_2', .06], ['Pine_3', .05], ['Pine_4', .05], ['Pine_5', .04],
  ['DeadTree_1', .025], ['DeadTree_2', .025], ['DeadTree_3', .02], ['DeadTree_4', .015], ['DeadTree_5', .015]
];

const FIELD_TREES = [
  ['CommonTree_1', .14], ['CommonTree_2', .12], ['CommonTree_3', .12], ['CommonTree_4', .08], ['CommonTree_5', .08],
  ['TwistedTree_1', .07], ['TwistedTree_4', .05],
  ['Pine_1', .09], ['Pine_2', .07], ['Pine_4', .06], ['Pine_5', .05],
  ['DeadTree_1', .04], ['DeadTree_3', .03]
];

const HERO_TREES = ['TwistedTree_1', 'TwistedTree_2', 'TwistedTree_4', 'CommonTree_3', 'CommonTree_4', 'Pine_4'];
const FLOWERS = [['Flower_3_Group', .35], ['Flower_4_Group', .35], ['Flower_3_Single', .15], ['Flower_4_Single', .15]];
const PETALS = [['Petal_1', .2], ['Petal_2', .2], ['Petal_3', .2], ['Petal_4', .2], ['Petal_5', .2]];
const PLANTS = [
  ['Fern_1', .24], ['Plant_1_Big', .18], ['Plant_7_Big', .14],
  ['Clover_2', .14], ['Plant_1', .08], ['Plant_7', .10], ['Clover_1', .12]
];
const PEBBLES = [['Pebble_Round_1', .3], ['Pebble_Round_2', .3], ['Pebble_Square_1', .2], ['Pebble_Square_2', .2]];

// TwistedTree vêm com 16-19u brutas; DeadTree são mais esguias.
// Com escala base 1.55–2.25×, árvores comuns ficam com 12–21 m e Twisted/Ancestrais 14–28 m.
const SCALE_TUNE = {
  TwistedTree_1: .82, TwistedTree_2: .78, TwistedTree_3: .84,
  TwistedTree_4: .82, TwistedTree_5: .82,
  DeadTree_2: 1.05, DeadTree_3: 1.08, DeadTree_4: 1.12, DeadTree_5: 1.10
};

// Paletas claras que multiplicam bem sobre as texturas verdes das folhas do MegaKit.
const LEAF_TINTS = [
  0xffffff, // verde original
  0xdcf0b8, // sol/oliva claro
  0xb9dba8, // esmeralda suave
  0x9fc89a, // bosque profundo
  0xead9a4, // outono dourado leve
  0xffcb78, // âmbar outonal
  0xe7f4c8  // broto jovem
];
const BARK_TINTS = [0xffffff, 0xe8ddd0, 0xd8cec2, 0xf2e8da];
const GRASS_TINTS = [0xffffff, 0xf4fcde, 0xe5f5cb, 0xf7ecc2, 0xdcf0be, 0xedf8d2];
const WILDFLOWER_TINTS = [0xfff6dc, 0xffd166, 0xc9b4ff, 0xf69ab4, 0x9ad1ff];
const FALLING_COLORS = [0x8bb056, 0x9fc45e, 0xd8a84a, 0xc98a3b, 0x7da44f];

export function createNature(parent, circles = []) {
  const root = new THREE.Group();
  root.name = 'nature';
  parent.add(root);

  const B = PLANICIE_BOUNDS;
  const W = B.maxX - B.minX;
  const D = B.maxZ - B.minZ;
  const loader = new GLTFLoader();
  const prototypes = new Map();
  const pending = [];
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const fallingLeaves = createFallingLeaves(root, 48);
  const pollen = createPollenSystem(root, 42);
  let failures = 0;
  let animT = 0;
  let tallWindMesh = null;
  const tallWindEntries = [];

  function load(name) {
    if (!prototypes.has(name)) prototypes.set(name, loader.loadAsync(`${BASE}${name}.gltf`));
    return prototypes.get(name);
  }

  function spot(x, z, s, rot, sink = .04, tint = null, barkTint = null) {
    return { x, z, s, rot, y: GROUND_Y + localHeight(x, z) - sink, tint, barkTint };
  }

  function push(buckets, name, x, z, s, rot, sink = .04, tint = null, barkTint = null) {
    if (!buckets.has(name)) buckets.set(name, []);
    buckets.get(name).push(spot(x, z, s * (SCALE_TUNE[name] ?? 1), rot, sink, tint, barkTint));
  }

  // Agrupa cada protótipo por área para descarte por frustum eficiente.
  function place(name, spots, shadow = false, tintable = false) {
    if (!spots.length) return;
    pending.push(load(name).then((gltf) => {
      gltf.scene.updateMatrixWorld(true);
      const meshes = [];
      gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
      const cells = new Map();
      for (const sp of spots) {
        const key = `${Math.floor(sp.x / BATCH_SIZE)},${Math.floor(sp.z / BATCH_SIZE)}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(sp);
      }
      for (const source of meshes) {
        const geo = source.geometry.clone();
        geo.applyMatrix4(source.matrixWorld);
        const matName = source.material?.name || '';
        const isLeaf = /leaves|leaf|grass/i.test(matName);
        const isBark = /bark/i.test(matName);
        for (const batch of cells.values()) {
          const inst = new THREE.InstancedMesh(geo, source.material, batch.length);
          batch.forEach((sp, i) => {
            dummy.position.set(sp.x, sp.y, sp.z);
            dummy.rotation.set(0, sp.rot, 0);
            dummy.scale.setScalar(sp.s);
            dummy.updateMatrix();
            inst.setMatrixAt(i, dummy.matrix);
            if (tintable) {
              if (isLeaf && sp.tint != null) {
                inst.setColorAt(i, color.setHex(sp.tint));
              } else if (isBark && sp.barkTint != null) {
                inst.setColorAt(i, color.setHex(sp.barkTint));
              }
            }
          });
          inst.castShadow = shadow;
          inst.receiveShadow = shadow;
          inst.computeBoundingSphere();
          root.add(inst);
        }
      }
    }).catch((err) => {
      failures += 1;
      console.warn(`nature: falha ao carregar ${name}`, err);
    }));
  }

  const heroBases = [];
  const treeBases = [];

  // --- Árvores: Bosque dos Sinos + campos + 7 árvores ancestrais monumentais ---
  {
    const spots = [];
    const rnd = seeded(11);
    const tooClose = (x, z, minD) => {
      for (const other of spots) {
        if (Math.hypot(x - other[0], z - other[1]) < minD) return true;
      }
      return false;
    };

    // 7 árvores ancestrais monumentais para quebrar o horizonte (20-28 m).
    const heroAnchors = [
      [-58, -18], [-88, 22], [-46, 36], [-102, -16],
      [42, -52], [96, 38], [-18, -68]
    ];
    const heroPick = seeded(97);
    const buckets = new Map();
    heroAnchors.forEach(([hx, hz], idx) => {
      if (Math.hypot(hx - VILLAGE.x, hz - VILLAGE.z) < 28) return;
      if (roadDistance(hx, hz) < 6.5 || riverDistance(hx, hz) < 10) return;
      const name = HERO_TREES[idx % HERO_TREES.length];
      const baseScale = name.startsWith('Twisted') ? (1.32 + heroPick() * .25) : (2.35 + heroPick() * .48);
      const leafTint = idx % 3 === 1 ? 0xffcb78 : idx % 3 === 2 ? 0xdcf0b8 : 0xb9dba8;
      const barkTint = BARK_TINTS[idx % BARK_TINTS.length];
      push(buckets, name, hx, hz, baseScale, heroPick() * Math.PI * 2, .28, leafTint, barkTint);
      const tune = SCALE_TUNE[name] ?? 1;
      circles.push({ x: hx, z: hz, radius: Math.min(1.65, .72 * baseScale * tune) });
      spots.push([hx, hz, baseScale, true]);
      heroBases.push([hx, hz, baseScale * tune, leafTint]);
      const gy = GROUND_Y + localHeight(hx, hz);
      fallingLeaves.addEmitter(hx, gy + 11.5, hz, 5.2, idx % 3 === 1 ? 0xd8a84a : 0x8bb056);
    });

    // Bosque dos Sinos a oeste (escala real 1.55–2.25×, com respiro entre troncos).
    for (let i = 0; i < 340 && spots.length < 118; i++) {
      const x = -126 + rnd() * 94;
      const z = -54 + rnd() * 116;
      if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 28) continue;
      if (trackDistance(x, z) < 3.4 || roadDistance(x, z) < 6.8) continue;
      if (riverDistance(x, z) < 9.5) continue;
      if (Math.hypot(x + 70, z - 10) < 9.5) continue;
      if (tooClose(x, z, 5.2)) continue;
      spots.push([x, z, 1.55 + rnd() * .72, true]);
    }

    // Árvores soltas nos campos em escala real (1.45–2.15×).
    for (let i = 0; i < 200 && spots.length < 156; i++) {
      const x = -140 + rnd() * 280;
      const z = -140 + rnd() * 260;
      if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 32) continue;
      if (Math.hypot(x - 68, z - 12) < 46) continue;
      if (roadDistance(x, z) < 6.8 || trackDistance(x, z) < 4.0) continue;
      if (riverDistance(x, z) < 10.5 || riversideDistance(x, z) < 3.2) continue;
      if (Math.hypot(x - HILL.x, z - HILL.z) < 25) continue;
      if (tooClose(x, z, 6.2)) continue;
      if (rnd() > .48) continue;
      spots.push([x, z, 1.45 + rnd() * .68, false]);
    }

    const pick = seeded(17);
    for (let i = heroAnchors.length; i < spots.length; i++) {
      const [x, z, s, forest] = spots[i];
      const name = weighted(pick, forest ? FOREST_TREES : FIELD_TREES);
      const leafRoll = pick();
      const leafTint = leafRoll > .90 ? 0xffcb78 : leafRoll > .80 ? 0xead9a4 : LEAF_TINTS[Math.floor(pick() * 4)];
      const barkTint = BARK_TINTS[Math.floor(pick() * BARK_TINTS.length)];
      const tune = SCALE_TUNE[name] ?? 1;
      const finalS = name.startsWith('Twisted') ? Math.min(s, 1.42) : s;
      push(buckets, name, x, z, finalS, pick() * Math.PI * 2, .22, leafTint, barkTint);
      circles.push({ x, z, radius: Math.min(1.4, .52 * finalS * tune) });
      treeBases.push([x, z, finalS * tune, leafTint]);
      if (i < 16 && !name.startsWith('Dead')) {
        const gy = GROUND_Y + localHeight(x, z);
        fallingLeaves.addEmitter(x, gy + 8.5, z, 3.8, FALLING_COLORS[i % FALLING_COLORS.length]);
      }
    }
    for (const [name, list] of buckets) place(name, list, true, true);
  }

  // --- Sub-bosque rico sob as árvores ancestrais e bordas de mata ----------
  {
    const buckets = new Map();
    const rnd = seeded(113);
    for (const [hx, hz, hs] of heroBases) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + rnd() * .6;
        const r = 2.6 + rnd() * 2.8;
        const x = hx + Math.cos(a) * r, z = hz + Math.sin(a) * r;
        if (roadDistance(x, z) < 3.4) continue;
        if (i % 2 === 0) {
          push(buckets, rnd() > .45 ? 'Bush_Common_Flowers' : 'Bush_Common', x, z, .85 + rnd() * .6, rnd() * Math.PI * 2, .08);
        } else {
          push(buckets, rnd() > .4 ? 'Fern_1' : 'Plant_7_Big', x, z, .75 + rnd() * .45, rnd() * Math.PI * 2, .04);
        }
      }
      // Pétalas caídas formando tapete natural sob árvores ancestrais.
      for (let i = 0; i < 5; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 1.4 + rnd() * Math.min(4.8, hs * 2.0);
        push(buckets, weighted(rnd, PETALS), hx + Math.cos(a) * r, hz + Math.sin(a) * r, 1.1 + rnd() * .8, rnd() * Math.PI * 2, .01);
      }
    }
    // Cogumelos extras ao redor de troncos antigos no bosque.
    for (let i = 0; i < Math.min(28, treeBases.length); i++) {
      const [tx, tz] = treeBases[i];
      const a = rnd() * Math.PI * 2;
      const r = 1.4 + rnd() * 1.4;
      push(buckets, rnd() > .35 ? 'Mushroom_Common' : 'Mushroom_Laetiporus', tx + Math.cos(a) * r, tz + Math.sin(a) * r, .85 + rnd() * .65, rnd() * Math.PI * 2, .04);
    }
    for (const [name, list] of buckets) place(name, list, name.startsWith('Bush'));
  }

  // --- Arbustos ------------------------------------------------------------
  {
    const buckets = new Map();
    const rnd = seeded(29);
    let n = 0;
    for (let i = 0; i < 360 && n < 105; i++) {
      const x = -140 + rnd() * 280;
      const z = -140 + rnd() * 260;
      if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 25) continue;
      if (roadDistance(x, z) < 3.2 || trackDistance(x, z) < 2.2) continue;
      if (riverDistance(x, z) < 8) continue;
      if (Math.hypot(x - HILL.x, z - HILL.z) < HILL.radius + 4) continue;
      if (rnd() > .55) continue;
      const s = .85 + rnd() * .75;
      push(buckets, rnd() > .5 ? 'Bush_Common_Flowers' : 'Bush_Common', x, z, s, rnd() * Math.PI * 2, .08);
      circles.push({ x, z, radius: .42 * s });
      n++;
    }
    for (const [name, list] of buckets) place(name, list, true);
  }

  // --- Grama dos campos (4× mais densa, usando todas as 4 variantes + variação de cor) ---
  {
    const buckets = new Map();
    const rnd = seeded(5);
    let n = 0;
    const grassPick = [
      ['Grass_Common_Tall', .30],
      ['Grass_Wispy_Tall', .25],
      ['Grass_Common_Short', .26],
      ['Grass_Wispy_Short', .19]
    ];
    for (let i = 0; i < 16000 && n < 4200; i++) {
      const x = B.minX + rnd() * W;
      const z = B.minZ + rnd() * D;
      const surf = surfaceAt(x, z);
      if (surf !== 'grass' && surf !== 'grassDry') continue;
      if (roadDistance(x, z) < 2.25 || trackDistance(x, z) < 1.35 || riversideDistance(x, z) < 1.6) continue;
      if (riverDistance(x, z) < 7.1) continue;
      if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.r - .5) continue;
      if (Math.hypot(x - HILL.x, z - HILL.z) < HILL.radius + 1.5) continue;
      const mix = meadowTonalMix(x, z);
      if (rnd() > mix + .36) continue;
      const gName = weighted(rnd, grassPick);
      const isShort = gName.includes('Short');
      const s = isShort ? (.42 + rnd() * .34) : (.34 + rnd() * .30);
      const gTint = surf === 'grassDry' && rnd() > .38
        ? 0xf0e4a6
        : mix > .64 ? GRASS_TINTS[Math.floor(rnd() * 2)] : GRASS_TINTS[Math.floor(rnd() * GRASS_TINTS.length)];
      push(buckets, gName, x, z, s, rnd() * Math.PI * 2, .05, gTint);
      n++;
    }
    for (const [name, list] of buckets) place(name, list, false, true);
  }

  // --- Bordas densas de gramado ao longo das estradas e trilhas ---
  {
    const buckets = new Map();
    const rnd = seeded(19);
    let n = 0;
    for (let i = 0; i < 9000 && n < 850; i++) {
      const x = B.minX + rnd() * W;
      const z = B.minZ + rnd() * D;
      const dr = roadDistance(x, z);
      const dt = trackDistance(x, z);
      const nearRoad = dr > 1.85 && dr < 4.6;
      const nearTrack = dt > 1.0 && dt < 2.8;
      if (!nearRoad && !nearTrack) continue;
      if (riverDistance(x, z) < 7.2 || onBridge(x, z)) continue;
      if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.r - 1) continue;
      const gName = rnd() > .5 ? 'Grass_Common_Short' : (rnd() > .45 ? 'Grass_Wispy_Short' : 'Grass_Wispy_Tall');
      const s = gName.includes('Short') ? (.46 + rnd() * .30) : (.30 + rnd() * .24);
      push(buckets, gName, x, z, s, rnd() * Math.PI * 2, .05, GRASS_TINTS[Math.floor(rnd() * GRASS_TINTS.length)]);
      n++;
    }
    for (const [name, list] of buckets) place(name, list, false, true);
  }

  // --- Tapete procedural denso de tufos, capim alto ondulante, flores e trevos ---
  {
    const rnd = seeded(137);
    const grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .94, side: THREE.DoubleSide });
    const pose = new THREE.Object3D();
    const tuftEntries = [];
    const flowerEntries = [];
    const cloverEntries = [];

    for (let i = 0; i < 6500 && tuftEntries.length < 1850; i++) {
      const x = B.minX + rnd() * W;
      const z = B.minZ + rnd() * D;
      const surf = surfaceAt(x, z);
      if (surf !== 'grass' && surf !== 'grassDry') continue;
      if (roadDistance(x, z) < 2.2 || trackDistance(x, z) < 1.35 || riverDistance(x, z) < 7.0) continue;
      if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.r - .5) continue;
      if (Math.hypot(x - HILL.x, z - HILL.z) < HILL.radius + 1.5) continue;
      const mix = meadowTonalMix(x, z);
      const y = GROUND_Y + localHeight(x, z) - .03;
      const sc = .85 + rnd() * .78;
      tuftEntries.push({
        x, y, z,
        sx: sc * (1.2 + rnd() * .6),
        sy: sc * (.72 + rnd() * .55),
        sz: sc * (1.1 + rnd() * .6),
        rot: rnd() * Math.PI * 2,
        tint: surf === 'grassDry' ? 0xf6ebb2 : (mix > .6 ? 0xf2fad6 : 0xe0f0c2)
      });
      if (tallWindEntries.length < 220 && mix > .35 && Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 95) {
        tallWindEntries.push({
          x, y, z,
          sx: .95 + rnd() * .55,
          sy: .78 + rnd() * .58,
          sz: .95 + rnd() * .55,
          rot: rnd() * Math.PI * 2,
          phase: x * .18 + z * .15,
          tint: surf === 'grassDry' ? 0xf5e8a6 : 0xdff0b4
        });
      }
      if (flowerEntries.length < 260 && rnd() < .15) {
        flowerEntries.push({
          x: x + (rnd() - .5) * .9,
          y: GROUND_Y + localHeight(x, z) - .02,
          z: z + (rnd() - .5) * .9,
          s: .8 + rnd() * .65,
          rot: rnd() * Math.PI * 2,
          tint: WILDFLOWER_TINTS[Math.floor(rnd() * WILDFLOWER_TINTS.length)]
        });
      }
      if (cloverEntries.length < 280 && mix < .62 && rnd() < .18) {
        cloverEntries.push({
          x: x + (rnd() - .5) * 1.1,
          y: GROUND_Y + localHeight(x, z) - .02,
          z: z + (rnd() - .5) * 1.1,
          s: 1.0 + rnd() * .85,
          rot: rnd() * Math.PI * 2,
          tint: mix < .42 ? 0xaed296 : 0xcbe4aa
        });
      }
    }

    // Reforço extra bem denso ao redor da estrada inicial, placa da Baía Clara e ponte.
    for (let i = 0; i < 1600; i++) {
      const x = -24 + rnd() * 68;
      const z = 72 + rnd() * 54;
      if (roadDistance(x, z) < 2.1 || riverDistance(x, z) < 6.8 || onBridge(x, z)) continue;
      const y = GROUND_Y + localHeight(x, z) - .03;
      const sc = .78 + rnd() * .72;
      const nearRoad = roadDistance(x, z) < 4.5;
      tuftEntries.push({
        x, y, z,
        sx: sc * (nearRoad ? 1.55 : 1.3),
        sy: sc * (nearRoad ? .95 : .78),
        sz: sc * (nearRoad ? 1.55 : 1.25),
        rot: rnd() * Math.PI * 2,
        tint: nearRoad ? 0xf2f8d4 : 0xe4f3c6
      });
      if (flowerEntries.length < 380 && rnd() < .11) {
        flowerEntries.push({
          x, y: y + .01, z, s: .82 + rnd() * .55, rot: rnd() * Math.PI * 2,
          tint: WILDFLOWER_TINTS[Math.floor(rnd() * WILDFLOWER_TINTS.length)]
        });
      }
      if (tuftEntries.length >= 2550) break;
    }

    if (tuftEntries.length) {
      const mesh = new THREE.InstancedMesh(grassClump, grassMat, tuftEntries.length);
      tuftEntries.forEach((e, i) => {
        pose.position.set(e.x, e.y, e.z);
        pose.rotation.set(0, e.rot, 0);
        pose.scale.set(e.sx, e.sy, e.sz);
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
        mesh.setColorAt(i, color.setHex(e.tint));
      });
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      root.add(mesh);
    }

    if (tallWindEntries.length) {
      tallWindMesh = new THREE.InstancedMesh(tallGrassClump, grassMat, tallWindEntries.length);
      tallWindEntries.forEach((e, i) => {
        pose.position.set(e.x, e.y, e.z);
        pose.rotation.set(0, e.rot, 0);
        pose.scale.set(e.sx, e.sy, e.sz);
        pose.updateMatrix();
        tallWindMesh.setMatrixAt(i, pose.matrix);
        tallWindMesh.setColorAt(i, color.setHex(e.tint));
      });
      tallWindMesh.receiveShadow = true;
      tallWindMesh.computeBoundingSphere();
      root.add(tallWindMesh);
    }

    if (flowerEntries.length) {
      const fMesh = new THREE.InstancedMesh(wildflowerClump, grassMat, flowerEntries.length);
      flowerEntries.forEach((e, i) => {
        pose.position.set(e.x, e.y, e.z);
        pose.rotation.set(0, e.rot, 0);
        pose.scale.setScalar(e.s);
        pose.updateMatrix();
        fMesh.setMatrixAt(i, pose.matrix);
        fMesh.setColorAt(i, color.setHex(e.tint));
      });
      fMesh.receiveShadow = true;
      fMesh.computeBoundingSphere();
      root.add(fMesh);
    }

    if (cloverEntries.length) {
      const cMesh = new THREE.InstancedMesh(cloverPatch, grassMat, cloverEntries.length);
      cloverEntries.forEach((e, i) => {
        pose.position.set(e.x, e.y, e.z);
        pose.rotation.set(0, e.rot, 0);
        pose.scale.set(e.s, e.s * .85, e.s);
        pose.updateMatrix();
        cMesh.setMatrixAt(i, pose.matrix);
        cMesh.setColorAt(i, color.setHex(e.tint));
      });
      cMesh.receiveShadow = true;
      cMesh.computeBoundingSphere();
      root.add(cMesh);
    }

    // Pontos de pólen dourado flutuando suavemente sobre os campos ensolarados.
    for (const [px, pz, pr] of [[8, 92, 16], [28, 38, 18], [58, 18, 22], [-18, 12, 16], [12, -28, 18]]) {
      pollen.addEmitter(px, GROUND_Y + localHeight(px, pz), pz, pr);
    }
  }

  // --- Juncos nas margens do Rio de Vidro (dobro de densidade) --------------
  {
    const buckets = new Map();
    const rnd = seeded(23);
    let n = 0;
    for (let i = 0; i < 1400 && n < 440; i++) {
      const x = -128 + rnd() * 256;
      const z = 50 + rnd() * 54;
      const dr = riverDistance(x, z);
      if (dr < 5.9 || dr > 9.0 || onBridge(x, z)) continue;
      push(buckets, rnd() > .35 ? 'Grass_Wispy_Tall' : 'Grass_Common_Tall', x, z, .38 + rnd() * .32, rnd() * Math.PI * 2, .05, GRASS_TINTS[Math.floor(rnd() * 4)]);
      n++;
    }
    for (const [name, list] of buckets) place(name, list, false, true);
  }

  // --- Flores em manchas naturais pelo prado (3× mais denso) ---------------
  {
    const buckets = new Map();
    const rnd = seeded(41);
    const driftCenters = [];
    for (let i = 0; i < 24; i++) {
      const cx = B.minX + 18 + rnd() * (W - 36);
      const cz = B.minZ + 18 + rnd() * (D - 36);
      if (Math.hypot(cx - VILLAGE.x, cz - VILLAGE.z) < VILLAGE.r + 4) continue;
      if (riverDistance(cx, cz) < 8) continue;
      driftCenters.push([cx, cz]);
    }
    let n = 0;
    for (let i = 0; i < 1200 && n < 380; i++) {
      let x, z;
      if (driftCenters.length && rnd() < .68) {
        const [cx, cz] = driftCenters[Math.floor(rnd() * driftCenters.length)];
        const a = rnd() * Math.PI * 2;
        const r = Math.sqrt(rnd()) * 9.5;
        x = cx + Math.cos(a) * r;
        z = cz + Math.sin(a) * r;
      } else {
        x = B.minX + rnd() * W;
        z = B.minZ + rnd() * D;
      }
      const surf = surfaceAt(x, z);
      if (surf !== 'grass' && surf !== 'grassDry') continue;
      if (roadDistance(x, z) < 2.2 || trackDistance(x, z) < 1.35) continue;
      if (riverDistance(x, z) < 7) continue;
      if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.r + 1.5) continue;
      push(buckets, weighted(rnd, FLOWERS), x, z, .40 + rnd() * .36, rnd() * Math.PI * 2);
      n++;
    }
    for (const [name, list] of buckets) place(name, list);
  }

  // --- Tapetes de trevo nos prados úmidos e sombreados ----------------------
  {
    const buckets = new Map();
    const rnd = seeded(79);
    let n = 0;
    for (let i = 0; i < 1600 && n < 260; i++) {
      const x = B.minX + rnd() * W;
      const z = B.minZ + rnd() * D;
      const surf = surfaceAt(x, z);
      if (surf !== 'grass' && surf !== 'grassDry') continue;
      if (roadDistance(x, z) < 2.2 || trackDistance(x, z) < 1.35 || riverDistance(x, z) < 6.8) continue;
      if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.r + 1) continue;
      push(buckets, rnd() > .5 ? 'Clover_1' : 'Clover_2', x, z, .68 + rnd() * .55, rnd() * Math.PI * 2, .03);
      n++;
    }
    for (const [name, list] of buckets) place(name, list);
  }

  // --- Samambaias e plantas do bosque --------------------------------------
  {
    const buckets = new Map();
    const rnd = seeded(53);
    let n = 0;
    for (let i = 0; i < 2400 && n < 260; i++) {
      const x = -134 + rnd() * 284;
      const z = -134 + rnd() * 254;
      if (roadDistance(x, z) < 2.2 || trackDistance(x, z) < 1.4) continue;
      if (riverDistance(x, z) < 6.5) continue;
      if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.r + 1) continue;
      const nearWater = riverDistance(x, z) < 13 || riversideDistance(x, z) < 3.5;
      const nearForest = x < -26 && z > -62 && z < 66;
      if (!nearWater && !nearForest && rnd() > .42) continue;
      push(buckets, weighted(rnd, PLANTS), x, z, .60 + rnd() * .50, rnd() * Math.PI * 2);
      n++;
    }
    for (const [name, list] of buckets) place(name, list);
  }

  // --- Cogumelos na sombra do bosque ---------------------------------------
  {
    const buckets = new Map();
    const rnd = seeded(61);
    let n = 0;
    for (let i = 0; i < 700 && n < 70; i++) {
      const x = -125 + rnd() * 95;
      const z = -55 + rnd() * 120;
      if (trackDistance(x, z) < 1.6 || roadDistance(x, z) < 3) continue;
      if (riverDistance(x, z) < 8) continue;
      if (Math.hypot(x + 70, z - 10) < 5) continue;
      push(buckets, rnd() > .3 ? 'Mushroom_Common' : 'Mushroom_Laetiporus', x, z, .78 + rnd() * .75, rnd() * Math.PI * 2);
      n++;
    }
    for (const [name, list] of buckets) place(name, list);
  }

  // --- Pedras à beira do rio ----------------------------------------------
  {
    const buckets = new Map();
    const rnd = seeded(71);
    let n = 0;
    for (let i = 0; i < 420 && n < 34; i++) {
      const x = -110 + rnd() * 230;
      const z = 55 + rnd() * 45;
      const dr = riverDistance(x, z);
      if (dr < 1.6 || dr > 7 || onBridge(x, z)) continue;
      const name = ['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3'][Math.floor(rnd() * 3)];
      const s = .35 + rnd() * .4;
      push(buckets, name, x, z, s, rnd() * Math.PI * 2);
      circles.push({ x, z, radius: .45 * s });
      n++;
    }
    for (const [name, list] of buckets) place(name, list, true);
  }

  // --- Seixos ao longo das estradas e trilhas ------------------------------
  {
    const buckets = new Map();
    const rnd = seeded(83);
    let n = 0;
    for (let i = 0; i < 1600 && n < 80; i++) {
      const x = B.minX + rnd() * W;
      const z = B.minZ + rnd() * D;
      const nearRoad = roadDistance(x, z) > 1.8 && roadDistance(x, z) < 4.6;
      const nearTrack = trackDistance(x, z) > .9 && trackDistance(x, z) < 2.6;
      if (!nearRoad && !nearTrack) continue;
      if (riverDistance(x, z) < 7 || onBridge(x, z)) continue;
      push(buckets, weighted(rnd, PEBBLES), x, z, 1 + rnd() * 1.4, rnd() * Math.PI * 2);
      n++;
    }
    for (const [name, list] of buckets) place(name, list);
  }

  function update(dt) {
    animT += dt;
    fallingLeaves.update(dt);
    pollen.update(dt);
    if (tallWindMesh) {
      for (let i = 0; i < tallWindEntries.length; i++) {
        const e = tallWindEntries[i];
        dummy.position.set(e.x, e.y, e.z);
        dummy.rotation.set(
          Math.sin(animT * 1.9 + e.phase) * 0.11,
          e.rot,
          Math.cos(animT * 1.45 + e.phase * 1.2) * 0.08
        );
        dummy.scale.set(e.sx, e.sy, e.sz);
        dummy.updateMatrix();
        tallWindMesh.setMatrixAt(i, dummy.matrix);
      }
      tallWindMesh.instanceMatrix.needsUpdate = true;
    }
  }

  return { root, update, ready: Promise.all(pending).then(() => failures === 0) };
}
