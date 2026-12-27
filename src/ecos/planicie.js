import * as THREE from 'three';
import {
  PLANICIE_BOUNDS, GROUND_Y, WATER_Y, VILLAGE, PORTAL, BRIDGE,
  RIVER_POINTS, ROAD_POINTS, TRACK_POINTS, RIVERSIDE_POINTS, CITY_ROAD, VALLEY_ROAD, DESERT_ROAD, FOREST_ROAD,
  localHeight, groundHeightAt, groundPortalY, surfaceAt, roadDistance, trackDistance, riversideDistance
} from './terrain.js';
import { createNature } from './nature.js';
import { meadowColor } from './earth-vegetation.js';
import { addPlanicieDetails } from './planicie-details.js';
import { getHouseTextures, createSmokeSystem } from './house-textures.js';
import { createWalkableHouse } from './house-interior.js';

// Visual da Planície de Aurora: a região inicial do continente.
// Terreno procedural com vegetação estilizada do Nature MegaKit (glTF instanciado).
const houseTex = getHouseTextures();
const planicieGrassMap = houseTex.grassGroundMap?.clone() || null;
const planicieGrassBump = houseTex.grassGroundBump?.clone() || null;
if (planicieGrassMap) {
  planicieGrassMap.wrapS = planicieGrassMap.wrapT = THREE.RepeatWrapping;
  planicieGrassMap.repeat.set(24, 24);
  planicieGrassMap.needsUpdate = true;
}
if (planicieGrassBump) {
  planicieGrassBump.wrapS = planicieGrassBump.wrapT = THREE.RepeatWrapping;
  planicieGrassBump.repeat.set(24, 24);
  planicieGrassBump.needsUpdate = true;
}
const S = {
  terrain: new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: planicieGrassMap,
    bumpMap: planicieGrassBump,
    bumpScale: 0.08,
    roughness: 0.96
  }),
  road: new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: houseTex.roadMap,
    bumpMap: houseTex.roadBump,
    bumpScale: 0.09,
    roughness: 0.96,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  }),
  trail: new THREE.MeshStandardMaterial({
    color: 0xe6d6b5,
    map: houseTex.roadMap,
    bumpMap: houseTex.roadBump,
    bumpScale: 0.06,
    roughness: 0.96,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  }),
  stone: new THREE.MeshStandardMaterial({ color: 0x9a9182, map: houseTex.stoneMap, bumpMap: houseTex.stoneBump, bumpScale: 0.08, roughness: .95 }),
  stoneDark: new THREE.MeshStandardMaterial({ color: 0x6f685c, map: houseTex.stoneMap, bumpMap: houseTex.stoneBump, bumpScale: 0.08, roughness: 1 }),
  rock: new THREE.MeshStandardMaterial({ color: 0x5d6b58, roughness: 1, side: THREE.DoubleSide }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6b482e, map: houseTex.woodMap, bumpMap: houseTex.woodBump, bumpScale: 0.05, roughness: .92 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x3f2a1c, map: houseTex.woodMap, bumpMap: houseTex.woodBump, bumpScale: 0.05, roughness: .96 }),
  plaster: new THREE.MeshStandardMaterial({ color: 0xd4c2a3, map: houseTex.plasterMap, bumpMap: houseTex.plasterBump, bumpScale: 0.04, roughness: .92 }),
  plasterWarm: new THREE.MeshStandardMaterial({ color: 0xc5a782, map: houseTex.plasterMap, bumpMap: houseTex.plasterBump, bumpScale: 0.04, roughness: .92 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x934f38, map: houseTex.roofMap, bumpMap: houseTex.roofBump, bumpScale: 0.09, roughness: .88 }),
  roofMoss: new THREE.MeshStandardMaterial({ color: 0x5d6f47, map: houseTex.roofMap, bumpMap: houseTex.roofBump, bumpScale: 0.09, roughness: .92 }),
  window: new THREE.MeshStandardMaterial({
    color: 0x3b5866, emissive: new THREE.Color(0xffcd7e), emissiveIntensity: 0.08, roughness: 0.22, metalness: 0.3,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2
  }),
  water: new THREE.MeshStandardMaterial({
    color: 0x4f97a8, transparent: true, opacity: .8, roughness: .16, metalness: .25,
    emissive: 0x0c2e36, emissiveIntensity: .4
  }),
  glow: new THREE.MeshBasicMaterial({ color: 0xffd79a }),
  glowGreen: new THREE.MeshBasicMaterial({ color: 0x9fe08a, transparent: true, opacity: .85 })
};

const SURFACE_TINT = {
  grass: [0x5d8242, 0x779b50],
  grassDry: [0x8ea04e, 0xa8b05b],
  dirt: [0x8a6844, 0x94714b],
  trail: [0xa3916f, 0xb09d79],
  gravel: [0x958a74, 0xa1967f],
  stone: [0x9a9182, 0xa59c8c],
  road: [0x8a6844, 0x94714b]
};

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hash01(i) {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

function addMesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// Faixa contínua com UVs e pontas afiladas sobre o terreno seguindo uma polilinha.
function ribbonGeometry(points, width, lift, taperStart = false, taperEnd = false) {
  const samples = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(len / 1.5));
    for (let k = (i === 0 ? 0 : 1); k <= n; k++) {
      const t = k / n;
      samples.push([ax + (bx - ax) * t, az + (bz - az) * t]);
    }
  }
  const verts = [], uvs = [], idx = [];
  let accDist = 0;
  const dists = [0];
  for (let i = 1; i < samples.length; i++) {
    accDist += Math.hypot(samples[i][0] - samples[i - 1][0], samples[i][1] - samples[i - 1][1]);
    dists.push(accDist);
  }
  const totalLen = Math.max(0.001, accDist);
  for (let i = 0; i < samples.length; i++) {
    const [x, z] = samples[i];
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(samples.length - 1, i + 1)];
    let dx = next[0] - prev[0], dz = next[1] - prev[1];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    let fade = 1;
    if (taperStart) fade = Math.min(fade, Math.min(1, dists[i] / 5.5));
    if (taperEnd) fade = Math.min(fade, Math.min(1, (totalLen - dists[i]) / 5.5));
    const half = (width * 0.5) * (0.28 + 0.72 * fade);
    const y = GROUND_Y + localHeight(x, z) + lift;
    verts.push(x - dz * half, y, z + dx * half, x + dz * half, y, z - dx * half);
    const v = dists[i] / 7.0;
    uvs.push(0, v, 1, v);
    if (i < samples.length - 1) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Traços cônicos acompanham as curvas do leito em uma única malha.
function createRiverGlints() {
  const random = seeded(2718);
  const vertices = [];
  const y = WATER_Y + .08;
  for (let i = 1; i < RIVER_POINTS.length; i++) {
    const [ax, az] = RIVER_POINTS[i - 1];
    const [bx, bz] = RIVER_POINTS[i];
    const distance = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / distance;
    const dz = (bz - az) / distance;
    for (let along = 2; along < distance - 2; along += 1.1 + random() * 1.4) {
      const across = (random() - .5) * 8;
      const x = ax + dx * along - dz * across;
      const z = az + dz * along + dx * across;
      const length = .55 + random() * 1.25;
      const width = .035 + random() * .055;
      const start = [x - dx * length, y, z - dz * length];
      const end = [x + dx * length, y, z + dz * length];
      vertices.push(
        ...start, x - dz * width, y, z + dx * width, ...end,
        ...start, ...end, x + dz * width, y, z - dx * width
      );
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  const material = new THREE.MeshBasicMaterial({
    color: 0xa3e9ed, transparent: true, opacity: .52, depthWrite: false
  });
  const glints = new THREE.Mesh(geometry, material);
  glints.renderOrder = 1;
  return glints;
}

function addRoadSigns(root, circles) {
  const placements = [
    { x: 29, z: 25, angle: Math.PI, label: 'Campos do Moinho' },
    { x: 74, z: 8, angle: Math.PI / 2, label: 'Colina da Travessia' },
    { x: 51, z: -41, angle: Math.PI / 3, label: 'Rota de Véspera' },
    { x: 26, z: -78, angle: .22, label: 'Véspera ↗' },
    { x: 14, z: 106, angle: -.3, label: 'Povoado do Sul →' },
    { x: -7, z: 38, angle: .7, label: '← Lago dos Juncos' },
    { x: 62, z: -38, angle: .2, label: 'Sol de Âmbar →' },
    { x: -71, z: 21, angle: .55, label: '← Copa Verde' },
    { x: 66, z: 124, angle: .15, label: 'Baía Clara · Sul' }
  ];
  const post = new THREE.BoxGeometry(.22, 2.55, .22);
  const board = new THREE.BoxGeometry(3.65, .86, .14);
  const face = new THREE.PlaneGeometry(3.49, .72);

  for (const { x, z, angle, label } of placements) {
    const sign = new THREE.Group();
    sign.name = label;
    sign.position.set(x, groundHeightAt(x, z), z);
    sign.rotation.y = angle;
    root.add(sign);

    addMesh(sign, post, S.woodDark, 0, 1.275, 0).castShadow = true;
    addMesh(sign, board, S.wood, 0, 2.26, 0);
    circles.push({ x, z, radius: .17 });

    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 80;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#30251d';
    ctx.fillRect(0, 0, 384, 80);
    ctx.strokeStyle = '#c6a46b';
    ctx.lineWidth = 2;
    ctx.strokeRect(5, 5, 374, 70);
    ctx.fillStyle = '#fff2d4';
    ctx.font = 'bold 29px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(label, 192, 40, 350);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({ map: texture });
    addMesh(sign, face, material, 0, 2.26, .073);
    addMesh(sign, face, material, 0, 2.26, -.073).rotation.y = Math.PI;
  }
}

export function createPlanicie(scene) {
  const root = new THREE.Group();
  scene.add(root);

  const circles = [];
  const boxes = [];
  const anim = { bladeGroups: [], flags: [], orbs: [], beam: null, halos: [], nightLights: [], riverGlints: null, details: null };
  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 64;
  haloCanvas.height = 64;
  const hctx = haloCanvas.getContext('2d');
  const hgrad = hctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  hgrad.addColorStop(0, 'rgba(255, 226, 158, 0.95)');
  hgrad.addColorStop(0.35, 'rgba(255, 184, 96, 0.42)');
  hgrad.addColorStop(1, 'rgba(255, 150, 60, 0)');
  hctx.fillStyle = hgrad;
  hctx.fillRect(0, 0, 64, 64);
  const haloTex = new THREE.CanvasTexture(haloCanvas);
  haloTex.colorSpace = THREE.SRGBColorSpace;
  function addHalo(parent, x, y, z, scale = 3.2, color = 0xffc878) {
    const mat = new THREE.SpriteMaterial({
      map: haloTex, color, transparent: true, opacity: 0.22,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(scale);
    parent.add(sprite);
    anim.halos.push({ sprite, mat, baseScale: scale, phase: x * 0.19 + z * 0.13 });
    return sprite;
  }
  const portalY = groundPortalY();

  // --- Terreno -------------------------------------------------------------
  const cx = (PLANICIE_BOUNDS.minX + PLANICIE_BOUNDS.maxX) / 2;
  const cz = (PLANICIE_BOUNDS.minZ + PLANICIE_BOUNDS.maxZ) / 2;
  const w = PLANICIE_BOUNDS.maxX - PLANICIE_BOUNDS.minX;
  const d = PLANICIE_BOUNDS.maxZ - PLANICIE_BOUNDS.minZ;
  const geo = new THREE.PlaneGeometry(w, d, 130, 130);
  geo.rotateX(-Math.PI / 2);
  geo.translate(cx, 0, cz);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const color = new THREE.Color();
  const roadShoulder = new THREE.Color(0x9b8e5e);
  const roadSand = new THREE.Color(0xb29a6e);
  const gravelTint = new THREE.Color(0xa69b82);
  const dryMeadow = new THREE.Color(0x99a959);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, GROUND_Y + localHeight(x, z));
    const surface = surfaceAt(x, z);
    meadowColor(color, x, z);
    if (surface === 'grassDry') {
      color.lerp(dryMeadow, 0.45);
    } else if (surface === 'gravel') {
      color.lerp(gravelTint, 0.85);
    } else if (surface === 'stone') {
      const tint = SURFACE_TINT.stone;
      color.setHex(hash01(i) > .5 ? tint[0] : tint[1]);
    }
    // Transição suave das estradas e trilhas direto na cor do chão (sem faixas serrilhadas).
    if (surface !== 'stone') {
      const dr = roadDistance(x, z);
      const dt = Math.min(trackDistance(x, z), riversideDistance(x, z));
      if (dr < 4.2) {
        const k = 1 - Math.min(1, Math.max(0, (dr - 1.1) / 3.1));
        const smooth = k * k * (3 - 2 * k);
        color.lerp(dr < 2.2 ? roadSand : roadShoulder, smooth * 0.72);
      } else if (dt < 2.6) {
        const k = 1 - Math.min(1, Math.max(0, (dt - 0.6) / 2.0));
        const smooth = k * k * (3 - 2 * k);
        color.lerp(roadShoulder, smooth * 0.52);
      }
    }
    const shade = .96 + hash01(i * 7.3) * .08;
    colors[i * 3] = color.r * shade;
    colors[i * 3 + 1] = color.g * shade;
    colors[i * 3 + 2] = color.b * shade;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, S.terrain);
  terrain.receiveShadow = true;
  root.add(terrain);

  // Estradas com textura de terra batida, bordas suaves transparentes e pontas afiladas.
  const road = new THREE.Mesh(ribbonGeometry(ROAD_POINTS, 4.9, .065), S.road);
  road.receiveShadow = true;
  road.renderOrder = 1;
  root.add(road);
  [CITY_ROAD, VALLEY_ROAD, DESERT_ROAD, FOREST_ROAD].forEach((route, i) => {
    const branch = new THREE.Mesh(ribbonGeometry(route, 4.5, .055 + i * .003, true, false), S.road);
    branch.receiveShadow = true;
    branch.renderOrder = 1;
    root.add(branch);
  });
  addRoadSigns(root, circles);
  const trackMesh = new THREE.Mesh(ribbonGeometry(TRACK_POINTS, 2.5, .048, true, true), S.trail);
  trackMesh.receiveShadow = true;
  trackMesh.renderOrder = 1;
  const sideMesh = new THREE.Mesh(ribbonGeometry(RIVERSIDE_POINTS, 2.8, .050, true, true), S.trail);
  sideMesh.receiveShadow = true;
  sideMesh.renderOrder = 1;
  root.add(trackMesh, sideMesh);

  // Rio de Vidro: lâmina d'água contínua no leito.
  {
    const riverGeo = ribbonGeometry(RIVER_POINTS, 12.8, 0);
    const p = riverGeo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, WATER_Y);
    // Inverta a face da faixa para que a água seja visível de cima.
    const indices = riverGeo.index.array;
    for (let i = 0; i < indices.length; i += 3) {
      const second = indices[i + 1];
      indices[i + 1] = indices[i + 2];
      indices[i + 2] = second;
    }
    riverGeo.computeVertexNormals();
    const river = new THREE.Mesh(riverGeo, S.water);
    const glints = createRiverGlints();
    anim.riverGlints = glints;
    root.add(river, glints);
  }

  // --- Vegetação -----------------------------------------------------------
  // Árvores, arbustos, grama, flores, pedras e cogumelos do Nature MegaKit.
  const nature = createNature(root, circles);

  // --- Vila do Vale --------------------------------------------------------
  const villageY = (x, z) => GROUND_Y + localHeight(x, z);

  // Fonte da praça.
  {
    const fx = VILLAGE.x, fz = VILLAGE.z, fy = villageY(fx, fz);
    const plaza = addMesh(root, new THREE.CylinderGeometry(9.5, 9.8, .18, 36), S.stone, fx, fy + .02, fz);
    plaza.receiveShadow = true;
    addMesh(root, new THREE.CylinderGeometry(2.9, 3.1, .55, 20), S.stoneDark, fx, fy + .27, fz);
    const water = addMesh(root, new THREE.CylinderGeometry(2.5, 2.5, .1, 20), S.water, fx, fy + .56, fz);
    water.receiveShadow = false;
    addMesh(root, new THREE.CylinderGeometry(.55, .8, 1.5, 10), S.stone, fx, fy + 1.3, fz);
    addMesh(root, new THREE.CylinderGeometry(1.35, .9, .4, 14), S.stone, fx, fy + 2.15, fz);
    const orb = addMesh(root, new THREE.SphereGeometry(.26, 10, 8), S.glow, fx, fy + 2.55, fz);
    orb.castShadow = false;
    addHalo(root, fx, fy + 2.55, fz, 3.8, 0xffe0a0);
    circles.push({ x: fx, z: fz, radius: 3.1 });
  }

  const villageSmoke = createSmokeSystem(root, 32);
  const walkableHouses = [];
  const houseInteractables = [];

  // Casas em escala real ao redor da praça + Estalagem da Aurora (interior explorável).
  {
    const rnd = seeded(37);
    const roofShape = new THREE.Shape().moveTo(-.5, 0).lineTo(.5, 0).lineTo(0, 1).closePath();
    const gableGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5);
    const joinery = new THREE.BoxGeometry(1, 1, 1);

    // Estalagem da Aurora (oca, porta abre com E, lareira e mobília completa)
    walkableHouses.push(createWalkableHouse(root, {
      id: 'estalagem-vale',
      label: 'Estalagem da Aurora',
      x: VILLAGE.x,
      y: villageY(VILLAGE.x, 7.5),
      z: 7.5,
      width: 9.8,
      depth: 7.6,
      wallH: 4.15,
      faceZ: 1,
      wallColor: 0xd6c3a3,
      roofColor: 0x934c38,
      boxes,
      interactables: houseInteractables,
      addSmokeEmitter: (sx, sy, sz, sc) => villageSmoke.addEmitter(sx, sy, sz, sc),
      style: 'inn'
    }));

    // Casas em torno da praça em escala real (portas 1.36 × 2.48 m, paredes 3.75–7.1 m)
    const angles = [28, 125, 162, 198, 232, 305];
    angles.forEach((deg, i) => {
      const a = (deg * Math.PI) / 180;
      const r = 29 + rnd() * 2.5;
      const x = VILLAGE.x + Math.cos(a) * r;
      const z = VILLAGE.z + Math.sin(a) * r;
      const y = villageY(x, z);
      const twoStory = i % 3 === 1;
      const w = 7.8 + rnd() * 1.8;
      const d = 6.4 + rnd() * 1.1;
      const hw = w * 0.5, hd = d * 0.5;
      const hh = twoStory ? 6.8 + rnd() * 0.5 : 3.75 + rnd() * 0.35;
      const raised = 0.42;
      const roofMat = i % 3 === 0 ? S.roofMoss : S.roof;

      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = Math.atan2(VILLAGE.x - x, VILLAGE.z - z) + (rnd() - 0.5) * 0.08;
      root.add(g);

      const addBox = (mat, bw, bh, bd, lx, ly, lz, shadow = true) => {
        const m = addMesh(g, joinery, mat, lx, ly, lz);
        m.scale.set(bw, bh, bd);
        m.castShadow = shadow;
        m.receiveShadow = true;
        return m;
      };
      const front = (mat, bw, bh, bd, lx, ly, off) => addBox(mat, bw, bh, bd, lx, raised + ly, hd + off, false);
      const back = (mat, bw, bh, bd, lx, ly, off) => addBox(mat, bw, bh, bd, lx, raised + ly, -hd - off, false);

      // Fundação de pedra e escada real (2 degraus proporcionais)
      addBox(S.stoneDark, w + 0.5, raised + 0.3, d + 0.45, 0, raised * 0.5 - 0.12, 0);
      addBox(S.stone, 2.05, raised * 0.5, 0.45, 0, raised * 0.25, hd + 0.62);
      addBox(S.stone, 2.05, raised, 0.45, 0, raised * 0.5, hd + 0.22);
      // Caminho de pedras na entrada
      for (let s = 1; s <= 3; s++) {
        addBox(S.stone, 1.15 - s * 0.08, 0.08, 0.68, (rnd() - 0.5) * 0.25, 0.04, hd + 0.8 + s * 0.95, false);
      }

      // Corpo principal + enxaimel
      addBox(i % 2 ? S.plaster : S.plasterWarm, w, hh, d, 0, raised + hh * 0.5, 0);
      for (const sx of [-hw + 0.12, -hw * 0.34, hw * 0.34, hw - 0.12]) {
        front(S.woodDark, 0.18, hh, 0.16, sx, hh * 0.5, 0.05);
        back(S.woodDark, 0.18, hh, 0.16, sx, hh * 0.5, 0.05);
      }
      front(S.woodDark, w + 0.15, 0.22, 0.18, 0, hh - 0.08, 0.05);
      if (twoStory) {
        addBox(S.woodDark, w + 0.24, 0.22, d + 0.24, 0, raised + 3.65, 0);
      }

      // Anexo lateral (lenheiro) em algumas casas
      if (i % 2 === 0) {
        addBox(S.wood, 2.2, 2.6, d * 0.58, -hw - 1.0, raised * 0.5 + 1.3, -0.4);
        const sRoof = addMesh(g, gableGeo, roofMat, -hw - 1.0, raised * 0.5 + 2.6, -0.4);
        sRoof.scale.set(2.55, 1.15, d * 0.64);
        sRoof.castShadow = true;
      }

      // Telhado duas águas realista com beirais, cumeeira, caibros e chaminé
      const pitch = 2.65 + rnd() * 0.7;
      const roof = addMesh(g, gableGeo, roofMat, 0, raised + hh, 0);
      roof.scale.set(w + 1.15, pitch, d + 1.25);
      roof.castShadow = true;
      roof.receiveShadow = true;
      addBox(S.woodDark, 0.22, 0.18, d + 1.32, 0, raised + hh + pitch + 0.04, 0, false);
      for (let rIdx = 0; rIdx < 5; rIdx++) {
        const rx = (rIdx / 4 - 0.5) * (w - 0.4);
        front(S.woodDark, 0.14, 0.16, 0.55, rx, hh - 0.15, 0.28);
      }
      // Chaminé + emissor de fumaça
      const chimX = -hw * 0.5, chimZ = -hd * 0.28;
      const chH = 2.55;
      addBox(S.stoneDark, 0.88, chH, 0.88, chimX, raised + hh + chH * 0.42, chimZ);
      addBox(S.stone, 1.14, 0.22, 1.14, chimX, raised + hh + chH * 0.92, chimZ);
      const localChim = new THREE.Vector3(chimX, raised + hh + chH * 1.05, chimZ).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y);
      villageSmoke.addEmitter(x + localChim.x, y + localChim.y, z + localChim.z, 0.95);

      // Porta REAL (1.36 m × 2.48 m) + toldo alto (2.92 m) + pilares
      front(S.woodDark, 1.78, 2.62, 0.16, 0, 1.31, 0.06);
      front(S.wood, 1.36, 2.48, 0.12, 0, 1.24, 0.16);
      front(S.stone, 0.11, 0.11, 0.09, 0.42, 1.12, 0.27);
      front(roofMat, 2.65, 0.22, 1.32, 0, 2.94, 0.6);
      for (const px of [-1.15, 1.15]) front(S.woodDark, 0.14, 2.92, 0.14, px, 1.46, 1.08);

      // Janelas nas 4 faces com floreiras e venezianas (brilho noturno sincronizado!)
      const floors = twoStory ? [1.9, 5.2] : [1.9];
      for (const wy of floors) {
        for (const ox of [-hw * 0.58, hw * 0.58]) {
          for (const fn of [front, back]) {
            fn(S.woodDark, 1.5, 1.64, 0.14, ox, wy, 0.05);
            fn(S.window, 1.2, 1.32, 0.08, ox, wy, 0.16);
            fn(S.woodDark, 0.075, 1.32, 0.06, ox, wy, 0.23);
            fn(S.woodDark, 1.2, 0.075, 0.06, ox, wy, 0.23);
            fn(S.stone, 1.58, 0.14, 0.36, ox, wy - 0.84, 0.17);
          }
          if (wy < 3) {
            front(S.wood, 1.3, 0.24, 0.34, ox, wy - 1.0, 0.24);
            front(S.roofMoss, 1.12, 0.16, 0.22, ox, wy - 0.84, 0.25);
          }
          for (const s of [-1, 1]) {
            front(S.wood, 0.3, 1.42, 0.12, ox + s * 0.84, wy, 0.17);
          }
        }
        // Laterais
        for (const s of [-1, 1]) {
          addBox(S.woodDark, 0.14, 1.58, 1.4, s * (hw + 0.05), raised + wy, 0, false);
          addBox(S.window, 0.08, 1.3, 1.12, s * (hw + 0.16), raised + wy, 0, false);
        }
      }

      // Barril e cerca de madeira do quintal
      const bar = addMesh(g, new THREE.CylinderGeometry(0.32, 0.35, 0.85, 8), S.wood, hw * 0.72, 0.42, hd + 0.65);
      bar.castShadow = true;
      for (const side of [-1, 1]) {
        for (let fp = 0; fp < 2; fp++) {
          addBox(S.woodDark, 0.14, 0.95, 0.14, side * (hw + 0.9 + fp * 1.4), 0.47, hd + 0.5);
        }
        addBox(S.wood, 1.55, 0.1, 0.08, side * (hw + 1.6), 0.72, hd + 0.5);
      }

      const c = Math.abs(Math.cos(g.rotation.y)), s = Math.abs(Math.sin(g.rotation.y));
      boxes.push({ x, z, halfW: (hw + 0.2) * c + (hd + 0.2) * s, halfD: (hw + 0.2) * s + (hd + 0.2) * c, height: raised + hh + pitch });
    });
  }

  // Bandeiras, barracas e braseiro de descanso.
  {
    const cloth = [0xffd79a, 0x7fe6df, 0x9fe08a, 0xe8a87a];
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2;
      const x = VILLAGE.x + Math.cos(a) * 8.5;
      const z = VILLAGE.z + Math.sin(a) * 8.5;
      const y = villageY(x, z);
      addMesh(root, new THREE.CylinderGeometry(.05, .07, 3.6, 6), S.woodDark, x, y + 1.8, z);
      const clothGeo = new THREE.PlaneGeometry(1.4, .8, 6, 1);
      const mat = new THREE.MeshStandardMaterial({ color: cloth[i], roughness: 1, side: THREE.DoubleSide });
      const flag = addMesh(root, clothGeo, mat, x, y + 3.1, z);
      flag.castShadow = false;
      anim.flags.push({ mesh: flag, phase: i * 1.7 });
    }
    const stall = (x, z, rot) => {
      const y = villageY(x, z);
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = rot;
      root.add(g);
      for (const sx of [-1.1, 1.1]) for (const sz of [-.7, .7]) {
        addMesh(g, new THREE.CylinderGeometry(.05, .05, 2.3, 5), S.woodDark, sx, 1.15, sz);
      }
      const canopy = addMesh(g, new THREE.BoxGeometry(2.7, .12, 1.9), S.roof, 0, 2.35, 0);
      canopy.rotation.z = .1;
      addMesh(g, new THREE.BoxGeometry(2.2, .7, 1.3), S.wood, 0, .55, 0);
      circles.push({ x, z, radius: 1.35 });
    };
    stall(18.5, 38.5, -.5);
    stall(1.5, 20.5, 2.6);

    const bx = 16.6, bz = 24.4, by = villageY(bx, bz);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      addMesh(root, new THREE.DodecahedronGeometry(.26, 0), S.stoneDark,
        bx + Math.cos(a) * .85, by + .18, bz + Math.sin(a) * .85);
    }
    const ember = addMesh(root, new THREE.ConeGeometry(.5, .55, 7), new THREE.MeshBasicMaterial({ color: 0xff9a55 }), bx, by + .45, bz);
    const fire = new THREE.PointLight(0xff9a55, 5, 10, 2);
    fire.position.set(bx, by + 1.2, bz);
    root.add(fire);
    addHalo(root, bx, by + 0.9, bz, 4.4, 0xffaa55);
    anim.nightLights.push({ light: fire, base: 5, nightBoost: 8 });
    anim.ember = ember;
    circles.push({ x: bx, z: bz, radius: .8 });
  }

  // Moradores.
  {
    const figure = (x, z, rot, robe, hat) => {
      const y = villageY(x, z);
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = rot;
      root.add(g);
      const cloth = new THREE.MeshStandardMaterial({ color: robe, roughness: .95 });
      addMesh(g, new THREE.CylinderGeometry(.3, .42, 1.15, 7), cloth, 0, .82, 0);
      addMesh(g, new THREE.SphereGeometry(.24, 9, 7), S.plasterWarm, 0, 1.62, 0);
      if (hat) addMesh(g, new THREE.ConeGeometry(.38, .34, 8), S.roofMoss, 0, 1.86, 0);
      return g;
    };
    figure(24, 26.5, -2.1, 0x9a6a45, true);
    figure(2, 36.5, .7, 0x5f7c8f, false);
    circles.push({ x: 24, z: 26.5, radius: .4 });
    circles.push({ x: 2, z: 36.5, radius: .4 });
  }

  // --- Campos do Moinho (escala monumental real) ----------------------------
  {
    const mx = 82, mz = 4;
    const y = villageY(mx, mz);
    const g = new THREE.Group();
    g.position.set(mx, y, mz);
    root.add(g);
    const tower = addMesh(g, new THREE.CylinderGeometry(2.8, 3.8, 12.2, 14), S.stone, 0, 6.1, 0);
    tower.castShadow = true;
    tower.receiveShadow = true;
    addMesh(g, new THREE.ConeGeometry(3.6, 3.2, 14), S.roofMoss, 0, 13.7, 0).castShadow = true;
    addMesh(g, new THREE.BoxGeometry(1.55, 2.55, .28), S.woodDark, 0, 1.28, 3.68);
    addMesh(g, new THREE.BoxGeometry(1.25, 2.38, .18), S.wood, 0, 1.24, 3.76);
    addMesh(g, new THREE.BoxGeometry(.95, 1.1, .18), S.window, 1.9, 8.2, 2.95).rotation.y = Math.PI / 2;
    const shed = addMesh(g, new THREE.BoxGeometry(7.2, 3.6, 4.8), S.wood, 5.2, 1.8, .9);
    shed.castShadow = true;
    shed.receiveShadow = true;
    addMesh(g, new THREE.BoxGeometry(7.8, .48, 5.4), S.roof, 5.2, 3.8, .9).castShadow = true;
    const blades = new THREE.Group();
    blades.position.set(0, 10.6, 3.65);
    g.add(blades);
    addMesh(blades, new THREE.CylinderGeometry(.55, .55, .65, 10), S.woodDark, 0, 0, .1).rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI) / 2;
      blades.add(arm);
      const sail = addMesh(arm, new THREE.BoxGeometry(1.25, 7.2, .16), S.plaster, 0, 3.85, 0);
      sail.castShadow = true;
      for (let k = 0; k < 3; k++) {
        addMesh(arm, new THREE.BoxGeometry(.11, 7.2, .24), S.woodDark, -.56 + k * .56, 3.85, 0);
      }
    }
    anim.bladeGroups.push(blades);
    circles.push({ x: mx, z: mz, radius: 4.1 });
    // Cerca curta do pasto ao lado do moinho.
    for (let i = 0; i < 9; i++) {
      const fx = 88 + i * 2.4;
      const fz = -6;
      addMesh(root, new THREE.CylinderGeometry(.07, .09, 1.1, 5), S.woodDark, fx, villageY(fx, fz) + .55, fz);
    }
    addMesh(root, new THREE.BoxGeometry(21, .09, .09), S.wood, 97, villageY(97, -6) + .85, -6);
  }

  // --- Ponte de pedra sobre o Rio de Vidro --------------------------------
  {
    const deckY = GROUND_Y + BRIDGE.deck;
    const deck = addMesh(root, new THREE.BoxGeometry(7.2, .5, 15.4), S.stone, BRIDGE.x, deckY - .25, BRIDGE.z);
    deck.receiveShadow = true;

    const rows = 12;
    const columns = 5;
    const pavers = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.25, .06, 1.21),
      new THREE.MeshStandardMaterial({ roughness: .95 }),
      rows * columns
    );
    const stoneColors = [0xb4a68f, 0xac9d88, 0xa49787, 0x989084].map(c => new THREE.Color(c));
    const random = seeded(638);
    const tile = new THREE.Matrix4();
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const index = row * columns + column;
        tile.makeTranslation(
          BRIDGE.x + (column - (columns - 1) / 2) * 1.32,
          deckY + .025,
          BRIDGE.z + (row - (rows - 1) / 2) * 1.27
        );
        pavers.setMatrixAt(index, tile);
        pavers.setColorAt(index, stoneColors[Math.floor(random() * stoneColors.length)]);
      }
    }
    pavers.receiveShadow = true;
    root.add(pavers);

    const pedestal = new THREE.BoxGeometry(.78, 1.26, .83);
    const lantern = new THREE.BoxGeometry(.42, .58, .42);
    const lanternRoof = new THREE.ConeGeometry(.44, .31, 4);
    const frame = new THREE.BoxGeometry(.064, .61, .064);
    for (const sx of [-3.55, 3.55]) {
      const x = BRIDGE.x + sx;
      addMesh(root, new THREE.BoxGeometry(.5, .95, 15.4), S.stoneDark, x, deckY + .45, BRIDGE.z);
      for (const sz of [-6.9, 6.9]) {
        const z = BRIDGE.z + sz;
        addMesh(root, pedestal, S.stone, x, deckY + .63, z);
        addMesh(root, lantern, S.glow, x, deckY + 1.55, z);
        addHalo(root, x, deckY + 1.55, z, 3.3, 0xffcb78);
        addMesh(root, lanternRoof, S.woodDark, x, deckY + 2, z).rotation.y = Math.PI / 4;
        for (const ox of [-.22, .22]) {
          for (const oz of [-.22, .22]) {
            addMesh(root, frame, S.woodDark, x + ox, deckY + 1.55, z + oz);
          }
        }
      }
    }
    // Pilares dentro do rio.
    for (const pz of [BRIDGE.z - 3.6, BRIDGE.z + 3.6]) {
      addMesh(root, new THREE.BoxGeometry(2.1, 4.6, 1.5), S.stoneDark, BRIDGE.x, deckY - 2.6, pz);
    }
    // Degraus de entrada.
    for (const sz of [-1, 1]) {
      addMesh(root, new THREE.BoxGeometry(5.4, .25, 1.1), S.stone,
        BRIDGE.x, GROUND_Y + BRIDGE.deck - .35, BRIDGE.z + sz * 8.1);
    }
  }

  // --- Bosque dos Sinos: a clareira escondida ------------------------------
  {
    const bx = -70, bz = 10, by = villageY(bx, bz);
    addMesh(root, new THREE.CylinderGeometry(5.6, 5.8, .16, 24), S.stoneDark, bx, by + .02, bz);
    for (const sx of [-1.5, 1.5]) {
      addMesh(root, new THREE.BoxGeometry(.55, 3.4, .55), S.stone, bx + sx, by + 1.7, bz);
    }
    addMesh(root, new THREE.BoxGeometry(3.7, .5, .7), S.stone, bx, by + 3.5, bz);
    const bell = addMesh(root, new THREE.LatheGeometry([
      new THREE.Vector2(.57, -.43), new THREE.Vector2(.48, -.31),
      new THREE.Vector2(.34, .08), new THREE.Vector2(.24, .34),
      new THREE.Vector2(.07, .44), new THREE.Vector2(0, .44)
    ], 16), new THREE.MeshStandardMaterial({
      color: 0xb98a3f, roughness: .5, metalness: .4, emissive: 0x5a3d10, emissiveIntensity: .4
    }), bx, by + 2.75, bz);
    bell.castShadow = false;
    anim.bell = bell;
    for (let i = 0; i < 3; i++) {
      const orb = addMesh(root, new THREE.SphereGeometry(.11, 8, 6), S.glowGreen,
        bx + Math.cos(i * 2.1) * 2.6, by + 1.6 + i * .35, bz + Math.sin(i * 2.1) * 2.6);
      anim.orbs.push({ mesh: orb, y: orb.position.y, phase: i * 2.4 });
    }
  }

  // --- Colina da Travessia: plataforma do portal --------------------------
  {
    const px = PORTAL.x, pz = PORTAL.z;
    const platform = addMesh(root, new THREE.CylinderGeometry(6.6, 7.1, .5, 30), S.stone, px, portalY - .2, pz);
    platform.receiveShadow = true;
    addMesh(root, new THREE.TorusGeometry(5.95, .07, 6, 40), S.glowGreen, px, portalY + .28, pz)
      .rotation.x = -Math.PI / 2;
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2;
      const mx = px + Math.cos(a) * 6.4;
      const mz = pz + Math.sin(a) * 6.4;
      const mono = addMesh(root, new THREE.BoxGeometry(1.1, 3.8, .8), S.stoneDark, mx, portalY + 1.9, mz);
      mono.rotation.y = -a;
      mono.rotation.z = .045;
      const rune = addMesh(root, new THREE.SphereGeometry(.16, 8, 6), S.glowGreen,
        mx - Math.cos(a) * .32, portalY + 2.6, mz - Math.sin(a) * .32);
      rune.castShadow = false;
      circles.push({ x: mx, z: mz, radius: .75 });
    }
    // Escadaria pelo lado sul.
    for (let i = 0; i < 3; i++) {
      addMesh(root, new THREE.BoxGeometry(6.6, .22, 1.2), S.stone,
        px, portalY - .3 - i * .22, pz + 7 - i * 1.15);
    }
    const beamGeo = new THREE.CylinderGeometry(1.7, 2.1, 26, 14, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xa8e58a, transparent: true, opacity: .07, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    });
    const beam = addMesh(root, beamGeo, beamMat, px, portalY + 13, pz);
    anim.beam = { mesh: beam, mat: beamMat };
  }

  anim.details = addPlanicieDetails(root, circles, portalY);

  // --- Interativos da região ----------------------------------------------
  const interactables = [
    { id: 'marco_colina', kind: 'lore', area: 'ground', x: PORTAL.x, z: PORTAL.z, radius: PORTAL.radius, label: 'Marco da Colina', text: 'Véspera fica a nordeste. Desça pela estrada dos Campos do Moinho e siga a rota que vira para o norte.' },
    { id: 'fonte_vale', kind: 'lore', area: 'ground', x: 10, z: 35.5, radius: 3, label: 'Fonte da Vila', text: 'A água da fonte vem do Rio de Vidro. Dizem que ela guarda o reflexo das primeiras luzes de Véspera.' },
    { id: 'moinho', kind: 'lore', area: 'ground', x: 78, z: 7.5, radius: 3.2, label: 'Moinho dos Campos', text: 'As pás giram mesmo sem vento. O moinho mói grão para a vila e óleo para os lanternins de Véspera.' },
    { id: 'sino_bosque', kind: 'lore', area: 'ground', x: -70, z: 10, radius: 3, label: 'Sino do Bosque', text: 'O sino da clareira toca sozinho quando alguém se perde. Basta segui-lo para voltar à estrada.' },
    { id: 'rio_vidro', kind: 'lore', area: 'ground', x: 30, z: 82, radius: 3.2, label: 'Rio de Vidro', text: 'A água corre lisa como vidro. No fundo, pedras claras formam o desenho de uma bússola.' },
    { id: 'descanso_vale', kind: 'rest', area: 'ground', x: 16.6, z: 24.4, radius: 2.3, label: 'Braseiro da vila' },
    {
      id: 'dina', kind: 'npc', area: 'ground', x: 24, z: 26.5, radius: 2.6, label: 'Dina, moleira',
      lines: [
        'Para chegar a Véspera, siga pela estrada dos Campos do Moinho. Na subida depois da grande curva, pegue o caminho a nordeste.',
        'O Lago dos Juncos fica a sudoeste da praça. Dá para voltar à vila pela margem.'
      ]
    },
    {
      id: 'teo', kind: 'npc', area: 'ground', x: 2, z: 36.5, radius: 2.6, label: 'Téo, violeiro',
      lines: [
        'Atravesse a praça e você verá o moinho a leste. As ruas de Véspera começam depois dos campos.',
        'A Estalagem da Aurora fica logo ao norte da fonte — entre lá para se aquecer junto à lareira!'
      ]
    },
    ...houseInteractables
  ];

  let time = 0;
  let nightFactor = 0;

  function setNight(value) {
    nightFactor = Math.max(0, Math.min(1, Number(value) || 0));
    S.window.emissiveIntensity = 0.08 + nightFactor * 1.15;
    S.window.color.setHex(nightFactor > 0.45 ? 0xffe2a8 : 0x3b5866);
    for (const wh of walkableHouses) wh.setNight(nightFactor);
    for (const nl of anim.nightLights) {
      nl.light.intensity = nl.base + nl.nightBoost * nightFactor;
    }
  }

  function update(dt) {
    time += dt;
    villageSmoke.update(dt);
    nature.update?.(dt);
    for (const wh of walkableHouses) wh.update(dt);
    for (const blades of anim.bladeGroups) blades.rotation.z -= dt * .85;
    if (anim.ember) anim.ember.scale.setScalar(1 + Math.sin(time * 9) * .12);
    for (const flag of anim.flags) {
      flag.mesh.rotation.y = Math.sin(time * 2.2 + flag.phase) * .14;
      flag.mesh.rotation.z = Math.sin(time * 3.1 + flag.phase) * .05;
    }
    S.water.opacity = .74 + Math.sin(time * 1.1) * .06;
    if (anim.riverGlints) {
      anim.riverGlints.material.opacity = .36 + Math.sin(time * 2.3) * .16 + nightFactor * .1;
      anim.riverGlints.position.x = Math.sin(time * .85) * .16;
      anim.riverGlints.position.z = ((time * .65) % 1.4) - .7;
    }
    for (const h of anim.halos) {
      const flick = 0.92 + Math.sin(time * 4.5 + h.phase) * 0.08;
      h.mat.opacity = (0.14 + nightFactor * 0.56) * flick;
      h.sprite.scale.setScalar(h.baseScale * (0.9 + nightFactor * 0.45) * flick);
    }
    anim.details?.updateWind?.(time);

    for (const orb of anim.orbs) {
      orb.mesh.position.y = orb.y + Math.sin(time * 1.3 + orb.phase) * .18;
      orb.mesh.material.opacity = .6 + Math.sin(time * 2.1 + orb.phase) * .25;
    }
    if (anim.bell) anim.bell.rotation.y = Math.sin(time * .8) * .05;
    if (anim.beam) anim.beam.mat.opacity = .055 + Math.sin(time * 1.1) * .02;
  }

  return {
    root,
    circles,
    boxes,
    interactables,
    portalY,
    nature,
    setNight,
    update
  };
}
