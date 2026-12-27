import * as THREE from 'three';
import {
  LAND_TILE, BAY, VOLCANO, LAVA_RUN, EXTERIOR_RIVERS, WORLD_LANDMARKS, COAST_DOCK,
  biomeWeightsAt, earthHeight, exteriorRiverInfo, isPrimaryRoad, lakeRadius,
  landTile, landTileAt, roadDistInTile, settlementLots, tileRoadCurves
} from './earth-layout.js';
import { VALLEY_LAKE } from './terrain.js';
import { addTownHouse, houseBox, HOUSE_GEOS } from './earth-houses.js';
import { getHouseTextures, createSmokeSystem, createFallingLeaves, createPollenSystem } from './house-textures.js';
import {
  pineCanopy, broadCanopy, shrubCanopy, treeTrunk, branchCrown, deadTreeGeo, stumpGeo, fallenLeavesDisc,
  grassClump, tallGrassClump, wildflowerClump, cloverPatch, reedClump, palmCanopy, meadowColor, meadowTonalMix
} from './earth-vegetation.js';

const houseTex = getHouseTextures();
const sectorGrassMap = houseTex.grassGroundMap?.clone() || null;
const sectorGrassBump = houseTex.grassGroundBump?.clone() || null;
if (sectorGrassMap) {
  sectorGrassMap.wrapS = sectorGrassMap.wrapT = THREE.RepeatWrapping;
  sectorGrassMap.repeat.set(12, 12);
  sectorGrassMap.needsUpdate = true;
}
if (sectorGrassBump) {
  sectorGrassBump.wrapS = sectorGrassBump.wrapT = THREE.RepeatWrapping;
  sectorGrassBump.repeat.set(12, 12);
  sectorGrassBump.needsUpdate = true;
}
const terrainMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  map: sectorGrassMap,
  bumpMap: sectorGrassBump,
  bumpScale: 0.08,
  roughness: .96
});
const solid = new THREE.MeshStandardMaterial({ roughness: .9 });
const plasterMat = new THREE.MeshStandardMaterial({
  map: houseTex.plasterMap, bumpMap: houseTex.plasterBump, bumpScale: 0.04, roughness: .92
});
const roofMat = new THREE.MeshStandardMaterial({
  map: houseTex.roofMap, bumpMap: houseTex.roofBump, bumpScale: 0.09, roughness: .88
});
const stoneMat = new THREE.MeshStandardMaterial({
  map: houseTex.stoneMap, bumpMap: houseTex.stoneBump, bumpScale: 0.08, roughness: .95
});
const woodMat = new THREE.MeshStandardMaterial({
  map: houseTex.woodMap, bumpMap: houseTex.woodBump, bumpScale: 0.05, roughness: .9
});
const awningMat = new THREE.MeshStandardMaterial({ roughness: .86 });
const windowMat = new THREE.MeshStandardMaterial({
  color: 0x3b5866,
  emissive: new THREE.Color(0xffc878),
  emissiveIntensity: 0.08,
  roughness: 0.22,
  metalness: 0.3,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -2
});
const emberMat = new THREE.MeshStandardMaterial({
  color: 0xff8f4d,
  emissive: new THREE.Color(0xff6b26),
  emissiveIntensity: 1.25,
  roughness: 0.35
});
const foamMat = new THREE.MeshBasicMaterial({
  color: 0xe6f8f8, transparent: true, opacity: .48, depthWrite: false, side: THREE.DoubleSide
});
const palmMaterial = new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide, vertexColors: true });
const barkMat = new THREE.MeshStandardMaterial({
  map: houseTex.barkMap, bumpMap: houseTex.barkBump, bumpScale: 0.14, roughness: .94
});
const foliageMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .90 });
const leafDiscMat = new THREE.MeshStandardMaterial({
  roughness: .96, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
});
const grassMaterial = new THREE.MeshStandardMaterial({
  roughness: 1, side: THREE.DoubleSide, vertexColors: true
});
const water = new THREE.MeshStandardMaterial({
  color: 0x3e899c, roughness: .22, metalness: .14, transparent: true, opacity: .84, depthWrite: false
});
const glint = new THREE.MeshBasicMaterial({ color: 0x9fdad6, transparent: true, opacity: .62, depthWrite: false });
const box = houseBox;
const crown = new THREE.IcosahedronGeometry(.5);
const coconutGeo = new THREE.SphereGeometry(.18, 7, 6);
const cone = new THREE.ConeGeometry(.5, 1, 4);
const roundCone = new THREE.ConeGeometry(.5, 1, 10);
const trunk = new THREE.CylinderGeometry(.34, .5, 1, 6);
const pillar = new THREE.CylinderGeometry(.42, .48, 1, 10);
const emberStone = new THREE.OctahedronGeometry(.5);
const stoneStem = new THREE.CylinderGeometry(.45, .50, 1, 7);
const round = new THREE.CircleGeometry(1, 52).rotateX(-Math.PI / 2);
const foamRing = new THREE.RingGeometry(.94, 1.01, 64).rotateX(-Math.PI / 2);
const wave = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

// Casters próximos podem projetar sombras na tela mesmo fora do enquadramento.
const SHADOW_KEEP_DISTANCE = 85;
const volcanicRock = new THREE.Color(0x4b4248);
const desertSand = new THREE.Color(0xd2a467);
const coastSand = new THREE.Color(0xe3c894);
const forestMoss = new THREE.Color(0x3f6541);
const roadPrimaryColor = new THREE.Color(0xa68960);
const roadStoneColor = new THREE.Color(0xaba08b);
const roadEdgeColor = new THREE.Color(0x887454);
const shoreColor = new THREE.Color(0xc2b285);

function randomFor(seed) {
  let n = seed;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

// Malha orgânica que acompanha exatamente a borda lobulada de cada lago.
function buildLakeGeometry(lake, segments = 48) {
  if (!lake.lobeA) return round;
  const vertices = [0, 0, 0];
  const indices = [];
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const mod = 1
      + lake.lobeA * Math.sin(theta * 3 + lake.lobePhase)
      + lake.lobeB * Math.cos(theta * 2 - lake.lobePhase * .7);
    const lx = Math.cos(theta) * lake.rx * mod * 1.02;
    const lz = Math.sin(theta) * lake.rz * mod * 1.02;
    const c = Math.cos(lake.angle || 0);
    const s = Math.sin(lake.angle || 0);
    vertices.push(lx * c - lz * s, 0, lx * s + lz * c);
    if (i > 0) indices.push(0, i + 1, i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function terrain(tile) {
  const geometry = new THREE.PlaneGeometry(LAND_TILE, LAND_TILE, 65, 65).rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const colors = [];
  const color = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const x = tile.cx + positions.getX(i), z = tile.cz + positions.getZ(i);
    const lake = tile.lake;
    const rInfo = roadDistInTile(tile, x, z);
    const riv = exteriorRiverInfo(x, z);
    const lakeD = lake ? lakeRadius(lake, x, z) : Infinity;

    // #11 Mistura suave de biomas sem bordas retas entre setores.
    meadowColor(color, x, z);
    const w = biomeWeightsAt(x, z);
    if (w.desert > .005) color.lerp(desertSand, w.desert);
    if (w.forest > .005) color.lerp(forestMoss, w.forest);
    if (w.coast > .005) color.lerp(coastSand, w.coast);
    if (w.volcanic > .005) color.lerp(volcanicRock, w.volcanic);

    // Proximidade do vulcão e da Baía Clara reforçam pedra vulcânica e areia.
    const ash = 1 - Math.min(1, Math.hypot(x - VOLCANO.x, z - VOLCANO.z) / (VOLCANO.radius + 10));
    if (ash > 0) color.lerp(volcanicRock, Math.min(1, ash * 2.4));
    const coast = lakeRadius(BAY, x, z);
    if (coast < 1.26) color.lerp(coastSand, Math.min(1, (1.26 - coast) * 3.6));

    // Margens de lagos e rios exteriores.
    if (lakeD < 1.22 && (!lake.hasIslet || lakeD > .24)) {
      color.lerp(shoreColor, Math.min(1, (1.22 - lakeD) * 4.5));
    }
    if (riv.river && riv.dist < riv.river.width + 2.6) {
      color.lerp(shoreColor, Math.min(1, (riv.river.width + 2.6 - riv.dist) * .5));
    }

    // #13 Estradas sinuosas com borda e calçamento nas cidades.
    const roadHalf = tile.city || tile.destination ? 3.5 : rInfo.primary < 10 ? 3.15 : 2.1;
    if (rInfo.dist < roadHalf + 1.1 && (lakeD > 1.08)) {
      const targetRoad = tile.city ? roadStoneColor : rInfo.dist > roadHalf - .45 ? roadEdgeColor : roadPrimaryColor;
      const blend = Math.max(0, Math.min(1, (roadHalf + 1.1 - rInfo.dist) / 1.1));
      color.lerp(targetRoad, blend);
    }

    const shade = .93 + .09 * Math.sin(x * .27 + z * .63) ** 2;
    positions.setY(i, earthHeight(x, z));
    colors.push(color.r * shade, color.g * shade, color.b * shade);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, terrainMaterial);
  mesh.position.set(tile.cx, 0, tile.cz);
  mesh.receiveShadow = true;
  return mesh;
}

function lakeScene(lake, root, rnd, extraDisposables, circles) {
  const geo = buildLakeGeometry(lake);
  if (geo !== round && extraDisposables) extraDisposables.push(geo);
  const surface = new THREE.Mesh(geo, water);
  surface.position.set(lake.x, lake.y, lake.z);
  if (geo === round) surface.scale.set(lake.rx * 1.014, 1, lake.rz * 1.014);
  root.add(surface);

  const ripples = new THREE.InstancedMesh(wave, glint, 28);
  const pose = new THREE.Object3D();
  for (let i = 0; i < ripples.count; i++) {
    const angle = rnd() * Math.PI * 2;
    const r = (lake.hasIslet ? .36 : .08) + Math.sqrt(rnd()) * (lake.hasIslet ? .50 : .78);
    const mod = lake.lobeA ? (1 + lake.lobeA * Math.sin(angle * 3 + lake.lobePhase) + lake.lobeB * Math.cos(angle * 2 - lake.lobePhase * .7)) : 1;
    const lx = Math.cos(angle) * r * lake.rx * mod;
    const lz = Math.sin(angle) * r * lake.rz * mod;
    const c = Math.cos(lake.angle || 0), s = Math.sin(lake.angle || 0);
    pose.position.set(lake.x + lx * c - lz * s, lake.y + .08, lake.z + lx * s + lz * c);
    pose.scale.set(.56 + rnd() * 1.85, 1, .07 + rnd() * .09);
    pose.rotation.y = -.22 + (rnd() - .5) * .25;
    pose.updateMatrix();
    ripples.setMatrixAt(i, pose.matrix);
  }
  ripples.renderOrder = 1;
  root.add(ripples);

  // Juncos e pedras ao longo da margem irregular.
  const reeds = new THREE.InstancedMesh(reedClump, grassMaterial, 46);
  const color = new THREE.Color();
  for (let i = 0; i < reeds.count; i++) {
    const angle = (i / reeds.count) * Math.PI * 2 + rnd() * .14;
    const mod = lake.lobeA ? (1 + lake.lobeA * Math.sin(angle * 3 + lake.lobePhase) + lake.lobeB * Math.cos(angle * 2 - lake.lobePhase * .7)) : 1;
    const r = 1.03 + rnd() * .14;
    const lx = Math.cos(angle) * lake.rx * mod * r;
    const lz = Math.sin(angle) * lake.rz * mod * r;
    const c = Math.cos(lake.angle || 0), s = Math.sin(lake.angle || 0);
    const x = lake.x + lx * c - lz * s;
    const z = lake.z + lx * s + lz * c;
    const height = .48 + rnd() * 1.1;
    pose.position.set(x, earthHeight(x, z) - .035, z);
    pose.scale.set(.75, height, .75);
    pose.rotation.y = angle;
    pose.updateMatrix();
    reeds.setMatrixAt(i, pose.matrix);
    reeds.setColorAt(i, color.setHex(i % 3 === 0 ? 0xf7e8a9 : 0xaec97e));
  }
  root.add(reeds);

  // #14 Píer rústico de madeira nos lagos maiores.
  if (lake.hasPier) {
    const pierAngle = lake.angle || 0;
    const px = lake.x + Math.cos(pierAngle) * (lake.rx * .96);
    const pz = lake.z + Math.sin(pierAngle) * (lake.rz * .96);
    const pier = new THREE.Group();
    pier.position.set(px, lake.y + .42, pz);
    pier.rotation.y = -pierAngle + Math.PI;
    const deck = new THREE.Mesh(box, woodMat);
    deck.scale.set(6.4, .22, 2.2);
    deck.position.set(2.2, 0, 0);
    deck.castShadow = deck.receiveShadow = true;
    pier.add(deck);
    for (const dx of [-.6, 2.2, 5.0]) {
      for (const dz of [-.95, .95]) {
        const post = new THREE.Mesh(trunk, woodMat);
        post.scale.set(.26, 2.2, .26);
        post.position.set(dx, -.45, dz);
        post.castShadow = true;
        pier.add(post);
      }
    }
    root.add(pier);
  }

  // #14 Árvore frondosa em escala real na ilhota central do lago.
  if (lake.hasIslet) {
    const iy = earthHeight(lake.x, lake.z);
    if (iy > lake.y + .1) {
      const h = 13.5;
      const stem = new THREE.Mesh(treeTrunk, barkMat);
      stem.scale.set(1.65, h * .56, 1.65);
      stem.position.set(lake.x, iy + h * .25 - .22, lake.z);
      stem.castShadow = stem.receiveShadow = true;
      const limbs = new THREE.Mesh(branchCrown, barkMat);
      limbs.scale.set(h * .36, h * .34, h * .36);
      limbs.position.set(lake.x, iy + h * .46, lake.z);
      limbs.castShadow = true;
      const top = new THREE.Mesh(broadCanopy, foliageMat);
      top.material = foliageMat.clone();
      top.material.color.setHex(0x639452);
      if (extraDisposables) extraDisposables.push(top.material);
      top.scale.set(h * .72, h * .64, h * .70);
      top.position.set(lake.x, iy + h * .71, lake.z);
      top.castShadow = top.receiveShadow = true;
      const matDisc = new THREE.Mesh(fallenLeavesDisc, leafDiscMat);
      matDisc.scale.set(h * .36, 1, h * .36);
      matDisc.position.set(lake.x, iy + .02, lake.z);
      matDisc.receiveShadow = true;
      root.add(stem, limbs, top, matDisc);
      if (circles) circles.push({ x: lake.x, z: lake.z, radius: .88 });
    }
  }
}

function buildRiverRibbon(river) {
  const pts = river.points;
  const vertices = [], indices = [];
  let row = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const d = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / d, dz = (bz - az) / d;
    const steps = Math.max(2, Math.ceil(d / 3.8));
    for (let j = i === 1 ? 0 : 1; j <= steps; j++) {
      const t = j / steps;
      const cx = ax + (bx - ax) * t, cz = az + (bz - az) * t;
      const hw = river.width * (1.06 + .1 * Math.sin(row * .4));
      vertices.push(cx - dz * hw, river.y, cz + dx * hw);
      vertices.push(cx + dz * hw, river.y, cz - dx * hw);
      if (row > 0) {
        const a = row * 2;
        indices.push(a - 2, a, a - 1, a, a + 1, a - 1);
      }
      row++;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, water);
  mesh.name = river.name;
  return mesh;
}

function lavaRibbon() {
  const vertices = [], indices = [], colors = [];
  const glow = new THREE.Color(0xff7132), hot = new THREE.Color(0xffac48);
  let row = 0;
  for (let i = 1; i < LAVA_RUN.length; i++) {
    const [ax, az] = LAVA_RUN[i - 1], [bx, bz] = LAVA_RUN[i];
    const d = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / d, dz = (bz - az) / d;
    const samples = Math.ceil(d / .52);
    for (let j = i === 1 ? 0 : 1; j <= samples; j++) {
      const x = ax + dx * d * j / samples, z = az + dz * d * j / samples;
      const width = .95 + .15 * Math.sin(row * .43) + .08 * Math.sin(row * .19);
      for (const offset of [-width, 0, width]) {
        const px = x - dz * offset, pz = z + dx * offset;
        vertices.push(px, earthHeight(px, pz) + .21, pz);
        colors.push(...(offset === 0 ? hot : glow).toArray());
      }
      if (row) {
        const a = 3 * row;
        indices.push(a - 3, a, a - 2, a, a + 1, a - 2, a - 2, a + 1, a - 1, a + 1, a + 2, a - 1);
      }
      row++;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

// #17 Marcos visuais monumentais para orientação natural no horizonte.
function addLandmark(part, lm, circles, smokePoints, leafPoints) {
  const y = earthHeight(lm.x, lm.z);
  const { x, z } = lm;
  switch (lm.kind) {
    case 'watchtower':
      part(box, 0x8f8576, x, y + 4.8, z, 3.6, 9.6, 3.6, 0, 'stone');
      part(box, 0x6e523a, x, y + 10.1, z, 4.4, .8, 4.4, 0, 'wood');
      part(cone, 0x6b3a34, x, y + 12.2, z, 4.8, 3.4, 4.8, Math.PI / 4, 'roof');
      part(box, 0xffd27a, x, y + 9.2, z + 1.85, .5, 1.0, .2, 0, 'window');
      part(box, 0xffd27a, x, y + 9.2, z - 1.85, .5, 1.0, .2, 0, 'window');
      circles.push({ x, z, radius: 2.3 });
      break;
    case 'arch':
      part(box, 0xa89d8b, x - 3.6, y + 3.8, z, 1.8, 7.6, 1.8, 0, 'stone');
      part(box, 0xa89d8b, x + 3.6, y + 3.8, z, 1.8, 7.6, 1.8, 0, 'stone');
      part(box, 0x9c907e, x, y + 7.9, z, 9.6, 1.6, 2.2, 0, 'stone');
      part(emberStone, 0x7aeae4, x, y + 9.3, z, 1.1, 1.1, 1.1, 0, 'window');
      circles.push({ x: x - 3.6, z, radius: 1.1 }, { x: x + 3.6, z, radius: 1.1 });
      break;
    case 'giantTree':
      // Árvore Ancestral monumental (~32 m de altura) com raízes, galhos, 4 copas e tapete de folhas.
      part(treeTrunk, 0x785c42, x, y + 9.0, z, 6.2, 19.2, 6.2, 0.2, 'bark');
      part(branchCrown, 0x6b5038, x, y + 14.8, z, 12.5, 11.5, 12.5, 0.4, 'bark');
      part(broadCanopy, 0x4f8344, x, y + 22.8, z, 22.5, 16.5, 22.0, 0.3, 'foliage');
      part(broadCanopy, 0x639850, x + 7.2, y + 19.2, z - 4.8, 15.0, 11.2, 14.8, 1.4, 'foliage');
      part(broadCanopy, 0x578946, x - 7.4, y + 18.6, z + 4.4, 14.5, 10.6, 14.2, 2.1, 'foliage');
      part(broadCanopy, 0x77a455, x + 1.2, y + 26.8, z + 2.4, 13.0, 9.5, 12.6, 0.9, 'foliage');
      part(fallenLeavesDisc, 0x738e49, x, y + .02, z, 11.2, 1, 11.0, 0.5, 'leafDisc');
      for (const [bx, bz, s] of [[-4.8, 2.2, 2.4], [4.5, -2.6, 2.1], [2.2, 5.1, 1.8]]) {
        part(crown, 0x6a7a62, x + bx, y + .55, z + bz, s, s * .65, s * .9, bx, 'stone');
        part(shrubCanopy, 0x568443, x + bx * 1.3, y, z + bz * 1.25, 2.6, 2.1, 2.5, bz, 'foliage');
      }
      if (leafPoints) leafPoints.push({ x, y: y + 21.5, z, radius: 9.5, colorHex: 0x8bb056 });
      circles.push({ x, z, radius: 2.65 });
      break;
    case 'obelisk':
      part(box, 0xc9a973, x, y + 1.0, z, 3.8, 2.0, 3.8, 0, 'stone');
      part(pillar, 0xd9b87a, x, y + 7.2, z, 2.1, 11.0, 2.1, 0, 'stone');
      part(emberStone, 0xffd27a, x, y + 13.6, z, 1.35, 1.8, 1.35, 0, 'window');
      circles.push({ x, z, radius: 2.1 });
      break;
    case 'lighthouse':
      part(pillar, 0xe8e0d0, x, y + 6.8, z, 3.8, 13.6, 3.8, 0, 'plaster');
      part(pillar, 0xa8473c, x, y + 8.5, z, 3.92, 2.4, 3.92, 0, 'plaster');
      part(box, 0xffe49c, x, y + 14.2, z, 2.4, 2.2, 2.4, 0, 'window');
      part(roundCone, 0x465258, x, y + 16.5, z, 3.6, 2.8, 3.6, 0, 'roof');
      circles.push({ x, z, radius: 2.1 });
      break;
    case 'beacon':
      part(box, 0x4f4348, x, y + 2.2, z, 4.4, 4.4, 4.4, 0, 'stone');
      part(pillar, 0x3b3336, x, y + 5.8, z, 2.6, 3.4, 2.6, 0, 'stone');
      part(emberStone, 0xff7b34, x, y + 8.2, z, 2.1, 2.6, 2.1, 0, 'ember');
      if (smokePoints) smokePoints.push({ x, y: y + 8.8, z, scale: 1.8 });
      circles.push({ x, z, radius: 2.3 });
      break;
    case 'ruins':
      for (const [ox, oz, h, a] of [[-4, -2, 4.2, .1], [4, -2, 3.1, -.2], [-2, 4, 2.4, .5], [3, 4, 5.1, 0]]) {
        part(box, 0x999183, x + ox, y + h / 2, z + oz, 1.4, h, 1.4, a, 'stone');
        circles.push({ x: x + ox, z: z + oz, radius: .9 });
      }
      part(box, 0x8f8779, x, y + 4.3, z - 2, 9.5, .9, 1.4, 0, 'stone');
      break;
    case 'shrine':
      part(box, 0xc7beac, x, y + 1.8, z, 4.6, 3.6, 4.2, 0, 'plaster');
      part(cone, 0x6b4f3d, x, y + 4.8, z, 6.2, 2.6, 6.2, Math.PI / 4, 'roof');
      part(box, 0xffd27a, x, y + 1.7, z + 2.15, 1.1, 1.9, .18, 0, 'window');
      circles.push({ x, z, radius: 2.4 });
      break;
  }
}

// #19 Doca principal e barcos ancorados em Baía Clara.
function buildCoastDock(root) {
  const dock = new THREE.Group();
  dock.position.set(COAST_DOCK.x, BAY.y + .48, COAST_DOCK.z);
  const deck = new THREE.Mesh(box, woodMat);
  deck.scale.set(COAST_DOCK.length, .28, COAST_DOCK.width);
  deck.position.set(COAST_DOCK.length * .35, 0, 0);
  deck.castShadow = deck.receiveShadow = true;
  dock.add(deck);
  for (let i = 0; i < 5; i++) {
    const px = -2 + i * 5.2;
    for (const pz of [-1.85, 1.85]) {
      const post = new THREE.Mesh(trunk, woodMat);
      post.scale.set(.34, 2.6, .34);
      post.position.set(px, -.55, pz);
      post.castShadow = true;
      dock.add(post);
    }
  }
  // Dois pequenos barcos de pesca atracados perto do píer.
  for (const [bx, bz, rot] of [[12, 4.8, .12], [19, -4.6, -.18]]) {
    const boat = new THREE.Group();
    boat.position.set(bx, -.32, bz);
    boat.rotation.y = rot;
    const hull = new THREE.Mesh(box, woodMat);
    hull.scale.set(4.8, .75, 1.8);
    hull.castShadow = true;
    const mast = new THREE.Mesh(trunk, woodMat);
    mast.scale.set(.12, 3.2, .12);
    mast.position.set(.4, 1.8, 0);
    const sail = new THREE.Mesh(box, plasterMat);
    sail.scale.set(.08, 1.8, 1.4);
    sail.position.set(.46, 2.0, 0);
    boat.add(hull, mast, sail);
    dock.add(boat);
  }
  root.add(dock);
}

// #20 Vida na estrada: carroças, fogueiras, placas e marcos de distância.
function addRoadLife(part, tile, rnd, circles, smokePoints) {
  const { zPath, xPath } = tileRoadCurves(tile);
  const pV = isPrimaryRoad(tile.ix, tile.iz, 'z');
  const pH = isPrimaryRoad(tile.ix, tile.iz, 'x');
  if (!pV && !pH && !tile.village && !tile.city && !tile.destination) return;

  // Placa direcional nos entroncamentos de setores.
  if (pV || pH) {
    const sx = tile.cx + 5.2, sz = tile.cz + 5.2;
    const sy = earthHeight(sx, sz);
    part(trunk, 0x5c422c, sx, sy + 1.35, sz, .18, 2.7, .18, 0, 'wood');
    part(box, 0x8a6440, sx + .6, sy + 2.35, sz, 1.45, .36, .12, .1, 'wood');
    part(box, 0x8a6440, sx - .4, sy + 1.9, sz + .35, 1.35, .36, .12, 1.4, 'wood');
    circles.push({ x: sx, z: sz, radius: .25 });
  }

  // Carroça de suprimentos estacionada na beira da estrada principal.
  if (pV && !tile.city && !tile.destination && rnd() > .35) {
    const cz = tile.top + 38 + rnd() * 54;
    const cx = zPath(cz) + (rnd() > .5 ? 6.2 : -6.2);
    const cy = earthHeight(cx, cz);
    if (lakeRadius(BAY, cx, cz) > 1.15 && (!tile.lake || lakeRadius(tile.lake, cx, cz) > 1.25)) {
      part(box, 0x7c5737, cx, cy + .95, cz, 2.2, 1.1, 3.6, .08, 'wood');
      part(box, 0xd8c9a8, cx, cy + 1.9, cz, 2.1, 1.0, 3.1, .08, 'plaster');
      for (const ox of [-1.2, 1.2]) {
        for (const oz of [-1.1, 1.1]) {
          part(trunk, 0x4b3523, cx + ox, cy + .52, cz + oz, .22, 1.05, .95, Math.PI / 2, 'wood');
        }
      }
      circles.push({ x: cx, z: cz, radius: 1.5 });
    }
  }

  // Pequena fogueira de acampamento com toras de descanso.
  if (!tile.city && !tile.destination && rnd() > .45) {
    const fz = tile.top + 28 + rnd() * 88;
    const fx = (pV ? zPath(fz) : tile.cx) + (rnd() > .5 ? 12 : -12);
    const fy = earthHeight(fx, fz);
    if (lakeRadius(BAY, fx, fz) > 1.18 && (!tile.lake || lakeRadius(tile.lake, fx, fz) > 1.28)) {
      part(emberStone, 0xff8a38, fx, fy + .25, fz, .65, .6, .65, 0, 'ember');
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        part(crown, 0x6f6860, fx + Math.cos(a) * .95, fy + .14, fz + Math.sin(a) * .95, .42, .32, .42, a, 'stone');
      }
      part(trunk, 0x694a30, fx + 1.9, fy + .26, fz + .5, .36, 2.1, .36, .6, 'wood');
      if (smokePoints) smokePoints.push({ x: fx, y: fy + .8, z: fz, scale: .85 });
      circles.push({ x: fx, z: fz, radius: .5 });
    }
  }

  // Pequeno santuário ou ruína antiga no meio do campo.
  if (!tile.city && !tile.village && !tile.destination && tile.hash % 4 === 2) {
    const rx = tile.cx + (((tile.hash >> 5) % 2) ? 32 : -32);
    const rz = tile.cz + (((tile.hash >> 8) % 2) ? 28 : -28);
    if ((!tile.lake || lakeRadius(tile.lake, rx, rz) > 1.32) && lakeRadius(BAY, rx, rz) > 1.2) {
      const ry = earthHeight(rx, rz);
      part(box, 0x948c7f, rx - 1.9, ry + 1.4, rz, .85, 2.8, .85, 0, 'stone');
      part(box, 0x948c7f, rx + 1.9, ry + 1.1, rz, .85, 2.2, .85, .1, 'stone');
      part(box, 0x898174, rx, ry + .3, rz + 1.8, 3.6, .6, .75, .05, 'stone');
      circles.push({ x: rx - 1.9, z: rz, radius: .55 }, { x: rx + 1.9, z: rz, radius: .55 });
    }
  }
}

function populate(tile, root, circles, boxes, groundCover, chimneys, leafPoints, tallWind) {
  const rnd = randomFor(tile.hash);
  const buckets = new Map();
  const isMeadowGeo = (g) => g === grassClump || g === tallGrassClump || g === wildflowerClump || g === cloverPatch;
  function part(geometry, tint, x, y, z, width, height, depth, angle = 0, bucket = 'solid') {
    const key = isMeadowGeo(geometry)
      ? `meadow:${geometry.uuid}:${Math.floor((x - tile.left) / 37)},${Math.floor((z - tile.top) / 37)}`
      : `${bucket}:${geometry.uuid}`;
    if (!buckets.has(key)) buckets.set(key, { geometry, bucket, entries: [] });
    buckets.get(key).entries.push({ tint, x, y, z, width, height, depth, angle });
  }

  if (tile.city || tile.village || tile.destination) {
    for (const [variant, lot] of settlementLots(tile).entries()) {
      const info = addTownHouse(part, tile, lot, earthHeight(lot.x, lot.z), variant + tile.hash % 3);
      boxes.push(info);
      if (info.chimneys && chimneys) chimneys.push(...info.chimneys);
    }
    for (const offset of [-18, 0, 18]) {
      const x = tile.cx + 7.5, z = tile.cz + offset;
      const y = earthHeight(x, z);
      part(trunk, 0x574638, x, y + 1.8, z, .26, 3.6, .26, 0, 'wood');
      part(box, 0xffbf6b, x, y + 3.55, z, .42, .62, .42, 0, 'window');
      part(cone, 0x444543, x, y + 4.0, z, .88, .44, .88, Math.PI / 4, 'stone');
      circles.push({ x, z, radius: .2 });
    }
  }

  if (tile.destination) {
    for (const [ox, oz] of [[-8, -22], [8, 22], [-10, 9], [8.5, -10]]) {
      const x = tile.cx + ox, z = tile.cz + oz;
      const y = earthHeight(x, z);
      const type = tile.biome;
      if (type === 'forest' || type === 'coast') {
        const coast = type === 'coast', h = coast ? 11.8 : 14.2;
        part(treeTrunk, coast ? 0xa38559 : 0x82664a, x, y + h * .41 - .2, z, coast ? .95 : 1.75, h * .82, coast ? .95 : 1.75, oz, 'bark');
        if (coast) {
          part(palmCanopy, 0xffffff, x, y + h * .82, z, h * .60, h * .48, h * .60, oz, 'palm');
          for (let c = 0; c < 3; c++) {
            const ca = oz + c * 2.1;
            part(coconutGeo, 0x523c24, x + Math.cos(ca) * .42, y + h * .77, z + Math.sin(ca) * .42, 1.1, 1.2, 1.1, 0, 'solid');
          }
          circles.push({ x, z, radius: .52 });
        } else {
          part(branchCrown, 0x74583f, x, y + h * .50, z, h * .34, h * .32, h * .34, oz, 'bark');
          part(broadCanopy, 0x5d8d4a, x, y + h * .74, z, h * .70, h * .64, h * .70, oz, 'foliage');
          part(fallenLeavesDisc, 0x6f8a48, x, y + .02, z, h * .33, 1, h * .33, oz, 'leafDisc');
          circles.push({ x, z, radius: .82 });
        }
      } else {
        part(stoneStem, type === 'desert' ? 0x9c5f45 : 0x554950, x, y + .51, z, .64, 1.04, .64);
        part(emberStone, type === 'desert' ? 0x83b6a4 : 0xff9a57, x, y + 1.21, z, .40, .47, .40, 0, type === 'volcanic' ? 'ember' : 'window');
        circles.push({ x, z, radius: .33 });
      }
    }
  }

  // #17 Marcos visuais que pertencem a este setor.
  for (const lm of WORLD_LANDMARKS) {
    if (lm.x >= tile.left && lm.x < tile.left + LAND_TILE && lm.z >= tile.top && lm.z < tile.top + LAND_TILE) {
      addLandmark(part, lm, circles, chimneys, leafPoints);
    }
  }

  // #20 Carroças, placas, fogueiras e pequenas ruínas.
  addRoadLife(part, tile, rnd, circles, chimneys);

  // Paletas ricas de folhagem: verdes variados, toques de outono e árvores floridas.
  const PINE_GREENS = [0x4c7849, 0x54825a, 0x648853, 0x456e4d];
  const BROAD_GREENS = [0x66984d, 0x7aa453, 0x5b8948, 0x75964e];
  const AUTUMN_TINTS = [0xd9963c, 0xc97336, 0xe0b44e];
  const BLOSSOM_TINTS = [0xe8a8bc, 0xf2d179, 0xdca2be];
  let leafEmitterCount = 0;

  // #18 Vegetação em escala real agrupada em manchas naturais (florestas densas + clareiras).
  for (let i = 0; i < 185; i++) {
    const x = tile.left + 2 + rnd() * (LAND_TILE - 4);
    const z = tile.top + 2 + rnd() * (LAND_TILE - 4);
    const rInfo = roadDistInTile(tile, x, z);
    if (rInfo.dist < 6.8) continue;
    if ((tile.city || tile.village || tile.destination) && Math.hypot(x - tile.cx, z - tile.cz) < 68) continue;
    const shore = tile.lake ? lakeRadius(tile.lake, x, z) : Infinity;
    if (shore < 1.08 || lakeRadius(BAY, x, z) < 1.08) continue;
    const riv = exteriorRiverInfo(x, z);
    if (riv.river && riv.dist < riv.river.width + 2.8) continue;

    const y = earthHeight(x, z);
    const t = rnd();
    const w = biomeWeightsAt(x, z);
    const groveNoise = Math.sin(x * .038 + 1.2) * Math.cos(z * .041 - .6) + Math.sin((x + z) * .022) * .5;
    const inGrove = groveNoise > -.15;

    if (w.desert > .52) {
      if (i < 54) {
        part(stoneStem, 0x6a8761, x, y + .82, z, .42, 1.72, .42, t);
        part(stoneStem, 0x7a936a, x + .24, y + .59, z, .24, .82, .29, t);
      } else if (t > .6) part(crown, 0xae845d, x, y + .27, z, 1.2, .72, .9, t * 6);
    } else if (w.volcanic > .48) {
      if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) > 15) {
        if (t > .74 && i < 65) {
          const dh = 6.5 + rnd() * 6.5;
          part(deadTreeGeo, 0x453d40, x, y - .2, z, dh * .52, dh, dh * .52, t * 6, 'bark');
          circles.push({ x, z, radius: .68 });
        } else if (t > .28) {
          part(crown, i % 4 === 0 ? 0x806054 : 0x4b444c, x, y + .5, z, 1.7, 1.35 + t * 1.1, 1.3, t * 6, 'stone');
          if (t > .91 && chimneys) chimneys.push({ x, y: y + .9, z, scale: .75 });
        }
      }
    } else if (w.coast > .45 && i < 62) {
      // Palmeiras costeiras mais altas (9.5–15 m) com cocos sob a copa.
      const height = 9.5 + t * 5.5;
      part(treeTrunk, 0xa88a5e, x, y + height * .43 - .2, z, .88, height * .88, .88, t * 6, 'bark');
      part(palmCanopy, 0xffffff, x, y + height * .86, z, height * .56, height * .46, height * .56, t * 6, 'palm');
      for (let c = 0; c < 3; c++) {
        const ca = t * 6 + c * 2.1;
        part(coconutGeo, 0x523c24, x + Math.cos(ca) * .42, y + height * .81, z + Math.sin(ca) * .42, 1.05, 1.15, 1.05, 0, 'solid');
      }
      circles.push({ x, z, radius: .48 });
    } else if ((w.forest > .35 || inGrove) && i < (w.forest > .35 ? 128 : 80) && shore > 1.22) {
      const champion = t > .945;
      const pine = !champion && t > .46 && t <= .88;
      const height = champion ? (22 + rnd() * 6) : pine ? (12.5 + rnd() * 9.5) : (10.5 + rnd() * 8.5);
      const trunkW = height * (pine ? .13 : champion ? .19 : .17);
      const barkTint = champion ? 0x735940 : pine ? 0x7e644b : 0x8b6e52;

      part(treeTrunk, barkTint, x, y + height * .28 - .22, z, trunkW, height * .60, trunkW, t * 6, 'bark');

      let canopyTint;
      let isSpecial = false;
      if (pine) {
        canopyTint = PINE_GREENS[i % PINE_GREENS.length];
        part(pineCanopy, canopyTint, x, y + height * .63, z, height * .56, height * .76, height * .56, t * 6, 'foliage');
      } else {
        part(branchCrown, barkTint, x, y + height * .48, z, height * .34, height * .32, height * .34, t * 6, 'bark');
        const roll = (i * 0.37 + t) % 1;
        if (roll > .91) {
          canopyTint = BLOSSOM_TINTS[i % BLOSSOM_TINTS.length];
          isSpecial = true;
        } else if (roll > .76) {
          canopyTint = AUTUMN_TINTS[i % AUTUMN_TINTS.length];
          isSpecial = true;
        } else {
          canopyTint = BROAD_GREENS[i % BROAD_GREENS.length];
        }
        const cw = height * (champion ? .74 : .68);
        const ch = height * (champion ? .64 : .60);
        part(broadCanopy, canopyTint, x, y + height * .69, z, cw, ch, cw * .96, t * 6, 'foliage');
        if (champion) {
          part(broadCanopy, canopyTint, x + height * .19, y + height * .60, z - height * .14, cw * .68, ch * .65, cw * .66, t * 3.1, 'foliage');
        }
        if (champion || isSpecial || height > 15.5) {
          part(fallenLeavesDisc, canopyTint, x, y + .02, z, height * .33, 1, height * .33, t * 6, 'leafDisc');
        }
        if (leafPoints && (champion || isSpecial) && leafEmitterCount < 5) {
          leafPoints.push({ x, y: y + height * .66, z, radius: height * .28, colorHex: canopyTint });
          leafEmitterCount++;
        }
      }

      circles.push({ x, z, radius: champion ? 1.38 : Math.min(1.05, Math.max(.68, height * .055)) });

      // Sub-bosque rico: arbustos, tocos, troncos caídos e pedras musgosas junto às árvores.
      if (t > .78) {
        part(shrubCanopy, 0x628c4b, x + 2.4, y, z - 1.6, 1.85, 1.45, 1.75, t * 4, 'foliage');
      }
      if (t > .89) {
        part(treeTrunk, 0x6b5239, x + 2.8, y + .28, z + 1.8, .55, 3.6, .55, t * 5, 'bark');
      } else if (t > .83 && t <= .87) {
        part(stumpGeo, 0x7e6246, x - 2.6, y - .08, z + 2.0, .95, .72, .95, t * 6, 'bark');
      }
      if (t < .12) {
        part(crown, 0x6e7d67, x - 2.1, y + .38, z + 1.1, 1.65, .95, 1.35, t * 6, 'stone');
      }
    } else {
      if (t < .26) {
        part(shrubCanopy, 0x668f4e, x, y, z, 1.38, 1.08, 1.28, t * 6, 'foliage');
      } else {
        part(grassClump, 0xd4e5aa, x, y, z, 1, 1.12, 1, t * 6);
      }
      if (t > .78) part(crown, t > .88 ? 0xe6bf75 : 0xaba4da, x, y + .68, z, .22, .27, .22);
    }
  }

  // Tapete denso de gramado, capim alto ondulante, flores silvestres e trevos com cores por bioma.
  const WILDFLOWERS = [0xfff6dc, 0xffd166, 0xc9b4ff, 0xf69ab4, 0x9ad1ff];
  const grassGrid = tile.biome === 'desert' || tile.biome === 'volcanic' ? 0
    : tile.biome === 'coast' ? 22 : 44;
  for (let row = 0; row < grassGrid; row++) {
    for (let column = 0; column < grassGrid; column++) {
      const x = tile.left + (column + .10 + rnd() * .80) * LAND_TILE / grassGrid;
      const z = tile.top + (row + .10 + rnd() * .80) * LAND_TILE / grassGrid;
      const rd = roadDistInTile(tile, x, z).dist;
      if (rd < 4.5) continue;
      if ((tile.city || tile.village || tile.destination) && Math.hypot(x - tile.cx, z - tile.cz) < 60) continue;
      if ((tile.lake && lakeRadius(tile.lake, x, z) < 1.09) || lakeRadius(BAY, x, z) < 1.09) continue;
      const riv = exteriorRiverInfo(x, z);
      if (riv.river && riv.dist < riv.river.width + 1.5) continue;
      const richness = meadowTonalMix(x, z);
      if (rnd() > richness + .46) continue;
      const w = biomeWeightsAt(x, z);
      const y = earthHeight(x, z) - .025;
      const isRoadEdge = rd < 7.2;

      let tint = richness > .58 ? 0xe6f4c2 : richness > .38 ? 0xcfe6ab : 0xb2d496;
      if (w.desert > .22) tint = 0xf2df96;
      else if (w.coast > .26) tint = 0xdbe8a8;
      else if (w.forest > .42) tint = richness > .5 ? 0xb4da96 : 0x96c282;

      const scale = (.78 + rnd() * .68) * (isRoadEdge ? 1.12 : 1.0);
      part(grassClump, tint, x, y, z, scale * 2.1, scale * (.92 + rnd() * .42), scale * 1.9, rnd() * 6);

      // Capim alto em prados abertos (um subconjunto animado suavemente pela brisa).
      const roll = rnd();
      if (w.forest < .6 && roll < .22) {
        const tsx = scale * 1.15, tsy = scale * (.85 + rnd() * .45), tsz = scale * 1.1;
        const rot = rnd() * 6.28;
        if (tallWind && tallWind.length < 110 && tile.biome !== 'coast') {
          tallWind.push({ x, y, z, sx: tsx, sy: tsy, sz: tsz, rot, phase: x * .19 + z * .16, tint });
        } else {
          part(tallGrassClump, tint, x + (rnd() - .5) * .6, y, z + (rnd() - .5) * .6, tsx, tsy, tsz, rot);
        }
      } else if (roll > .87 && w.desert < .3) {
        // Flores silvestres coloridas em pequenos tufos naturais.
        const fc = WILDFLOWERS[Math.floor(rnd() * WILDFLOWERS.length)];
        part(wildflowerClump, fc, x + (rnd() - .5) * .8, y, z + (rnd() - .5) * .8, .85 + rnd() * .6, .85 + rnd() * .5, .85 + rnd() * .6, rnd() * 6);
      } else if (roll > .78 && w.desert < .2 && richness < .62) {
        // Trevos baixos preenchendo sombras e áreas úmidas.
        part(cloverPatch, tint, x + (rnd() - .5) * .9, y, z + (rnd() - .5) * .9, 1.1 + rnd() * .8, .85, 1.1 + rnd() * .8, rnd() * 6);
      }
    }
  }

  const pose = new THREE.Object3D(), color = new THREE.Color();
  const MAT_MAP = {
    plaster: plasterMat,
    roof: roofMat,
    stone: stoneMat,
    wood: woodMat,
    bark: barkMat,
    foliage: foliageMat,
    leafDisc: leafDiscMat,
    palm: palmMaterial,
    awning: awningMat,
    window: windowMat,
    ember: emberMat,
    solid
  };
  for (const { geometry, bucket, entries } of buckets.values()) {
    const material = isMeadowGeo(geometry) ? grassMaterial
      : geometry === palmCanopy ? palmMaterial
      : (MAT_MAP[bucket] || solid);
    const mesh = new THREE.InstancedMesh(geometry, material, entries.length);
    entries.forEach(({ tint, x, y, z, width, height, depth, angle }, i) => {
      pose.position.set(x, y, z);
      pose.scale.set(width, height, depth);
      pose.rotation.y = angle;
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
      mesh.setColorAt(i, color.setHex(tint));
    });
    mesh.receiveShadow = true;
    mesh.castShadow = geometry === box || geometry === HOUSE_GEOS.gable || geometry === pineCanopy
      || geometry === broadCanopy || geometry === treeTrunk || geometry === branchCrown
      || geometry === deadTreeGeo || geometry === trunk || geometry === palmCanopy || geometry === pillar;
    if (isMeadowGeo(geometry)) {
      mesh.computeBoundingSphere();
      groundCover.push(mesh);
    }
    root.add(mesh);
  }
}

export function createEarthChunks(scene, world, core) {
  const sectors = new Map();
  let centerKey = '';
  let animT = 0;
  const view = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();
  const eye = new THREE.Vector3();
  const coreWater = new THREE.Group();
  coreWater.name = 'Lago dos Juncos';
  lakeScene(VALLEY_LAKE, coreWater, randomFor(1498), null, core.circles);
  const lakeCanopies = [];
  const lakeColors = [0x689a4e, 0x56894a, 0x76a354, 0xd8a248, 0x62914c];
  [[-51, 46, 15.2], [-47, 56, 12.2], [-52, 57, 14.0], [-40, 61, 14.8], [-21, 62, 12.8]].forEach(([x, z, h], idx) => {
    const y = earthHeight(x, z);
    const stem = new THREE.Mesh(treeTrunk, barkMat);
    stem.position.set(x, y + h * .28 - .22, z);
    stem.scale.set(h * .16, h * .60, h * .16);
    const limbs = new THREE.Mesh(branchCrown, barkMat);
    limbs.position.set(x, y + h * .48, z);
    limbs.scale.set(h * .34, h * .32, h * .34);
    const topMat = foliageMat.clone();
    topMat.color.setHex(lakeColors[idx % lakeColors.length]);
    const top = new THREE.Mesh(broadCanopy, topMat);
    top.position.set(x, y + h * .70, z);
    top.scale.set(h * .68, h * .62, h * .66);
    const disc = new THREE.Mesh(fallenLeavesDisc, leafDiscMat);
    disc.position.set(x, y + .02, z);
    disc.scale.set(h * .32, 1, h * .32);
    disc.receiveShadow = true;
    stem.castShadow = stem.receiveShadow = true;
    limbs.castShadow = true;
    top.castShadow = top.receiveShadow = true;
    coreWater.add(stem, limbs, top, disc);
    lakeCanopies.push({ mesh: top, phase: idx * 1.37 });
    core.circles.push({ x, z, radius: Math.max(.75, h * .058) });
  });
  scene.add(coreWater);

  // #19 Baía Clara com anel de espuma animada e píer com barcos.
  const bay = new THREE.Mesh(round, water);
  bay.name = 'Baía Clara';
  bay.position.set(BAY.x, BAY.y, BAY.z);
  bay.scale.set(BAY.rx * 1.005, 1, BAY.rz * 1.005);
  coreWater.add(bay);

  const bayFoam = new THREE.Mesh(foamRing, foamMat);
  bayFoam.position.set(BAY.x, BAY.y + .11, BAY.z);
  bayFoam.scale.set(BAY.rx * 1.01, 1, BAY.rz * 1.01);
  coreWater.add(bayFoam);
  buildCoastDock(coreWater);

  // #15 Rios exteriores contínuos.
  for (const river of EXTERIOR_RIVERS) {
    coreWater.add(buildRiverRibbon(river));
  }

  // Vulcão e rio de lava.
  const crater = new THREE.Mesh(round, new THREE.MeshBasicMaterial({ color: 0xff733b }));
  crater.name = 'Cratera de Brasa Negra';
  crater.position.set(VOLCANO.x, VOLCANO.lavaY, VOLCANO.z);
  crater.scale.set(VOLCANO.lavaRadius, 1, VOLCANO.lavaRadius);
  coreWater.add(crater, lavaRibbon());

  const smoke = createSmokeSystem(scene, 56);
  const fallingLeaves = createFallingLeaves(scene, 72);
  const pollen = createPollenSystem(scene, 36);
  const swayPose = new THREE.Object3D();
  const swayColor = new THREE.Color();

  function rebuildSmokeEmitters() {
    smoke.clear();
    // Fumaça constante subindo da cratera do vulcão.
    smoke.addEmitter(VOLCANO.x, VOLCANO.lavaY + 1.2, VOLCANO.z, 3.2);
    for (const sector of sectors.values()) {
      for (const ch of sector.chimneys) {
        smoke.addEmitter(ch.x, ch.y, ch.z, ch.scale || 1.0);
      }
    }
  }

  function rebuildLeafEmitters() {
    fallingLeaves.clear();
    pollen.clear();
    for (const sector of sectors.values()) {
      for (const lf of sector.leafPoints) {
        fallingLeaves.addEmitter(lf.x, lf.y, lf.z, lf.radius, lf.colorHex);
      }
      if (sector.pollenCenter) {
        pollen.addEmitter(sector.pollenCenter.x, sector.pollenCenter.y, sector.pollenCenter.z, 26);
      }
    }
  }

  function relocate(x, z) {
    const { ix, iz } = landTileAt(x, z);
    const key = `${ix},${iz}`;
    if (centerKey === key) return;
    centerKey = key;
    const keep = new Set();
    const circles = [...core.circles], boxes = [...core.boxes];
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const t = landTile(ix + dx, iz + dz);
        if (t.core) continue;
        const id = `${t.ix},${t.iz}`;
        keep.add(id);
        if (!sectors.has(id)) {
          const root = new THREE.Group();
          root.name = t.destination?.name || (t.city ? 'Véspera em terra firme' : t.village ? 'Povoado' : 'Setor rural');
          const ground = terrain(t);
          root.add(ground);
          const extraDisposables = [];
          const tallWind = [];
          const sector = {
            root, ground, circles: [], boxes: [], groundCover: [], chimneys: [], leafPoints: [],
            tallWind, tallWindMesh: null,
            pollenCenter: (t.biome === 'meadow' || t.biome === 'forest')
              ? { x: t.cx, y: earthHeight(t.cx, t.cz), z: t.cz }
              : null,
            extraDisposables
          };
          if (t.lake) lakeScene(t.lake, root, randomFor(t.hash), extraDisposables, sector.circles);
          populate(t, root, sector.circles, sector.boxes, sector.groundCover, sector.chimneys, sector.leafPoints, tallWind);
          if (tallWind.length) {
            const windMesh = new THREE.InstancedMesh(tallGrassClump, grassMaterial, tallWind.length);
            tallWind.forEach((e, i) => {
              swayPose.position.set(e.x, e.y, e.z);
              swayPose.rotation.set(0, e.rot, 0);
              swayPose.scale.set(e.sx, e.sy, e.sz);
              swayPose.updateMatrix();
              windMesh.setMatrixAt(i, swayPose.matrix);
              windMesh.setColorAt(i, swayColor.setHex(e.tint));
            });
            windMesh.receiveShadow = true;
            windMesh.computeBoundingSphere();
            sector.tallWindMesh = windMesh;
            sector.groundCover.push(windMesh);
            root.add(windMesh);
          }
          scene.add(root);
          sector.bounds = new THREE.Box3().setFromObject(root).expandByScalar(2);
          sectors.set(id, sector);
        }
        circles.push(...sectors.get(id).circles);
        boxes.push(...sectors.get(id).boxes);
      }
    }
    for (const [id, sector] of sectors) {
      if (keep.has(id)) continue;
      scene.remove(sector.root);
      sector.ground.geometry.dispose();
      for (const d of sector.extraDisposables) d.dispose();
      sector.root.traverse(object => { if (object.isInstancedMesh) object.dispose(); });
      sectors.delete(id);
    }
    rebuildSmokeEmitters();
    rebuildLeafEmitters();
    world.groundCircles = circles;
    world.groundBoxes = boxes;
  }

  function setNight(v) {
    const n = Math.max(0, Math.min(1, Number(v) || 0));
    windowMat.emissiveIntensity = 0.08 + n * 1.15;
    windowMat.color.setHex(n > 0.45 ? 0xffe2a8 : 0x3b5866);
  }

  function update(dt) {
    animT += dt;
    smoke.update(dt);
    fallingLeaves.update(dt);
    pollen.update(dt);
    // Brisa contínua no capim alto apenas dos setores visíveis próximos.
    for (const sector of sectors.values()) {
      if (!sector.root.visible || !sector.tallWindMesh || !sector.tallWindMesh.visible) continue;
      const list = sector.tallWind;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        swayPose.position.set(e.x, e.y, e.z);
        swayPose.rotation.set(
          Math.sin(animT * 1.85 + e.phase) * 0.11,
          e.rot,
          Math.cos(animT * 1.4 + e.phase * 1.2) * 0.08
        );
        swayPose.scale.set(e.sx, e.sy, e.sz);
        swayPose.updateMatrix();
        sector.tallWindMesh.setMatrixAt(i, swayPose.matrix);
      }
      sector.tallWindMesh.instanceMatrix.needsUpdate = true;
    }
    // Leve balanço de brisa nas copas das árvores do Lago dos Juncos.
    for (const lc of lakeCanopies) {
      lc.mesh.rotation.z = Math.sin(animT * 0.9 + lc.phase) * 0.022;
      lc.mesh.rotation.x = Math.cos(animT * 0.72 + lc.phase) * 0.014;
    }
    // Suave pulso das ondas na borda da Baía Clara.
    const pulse = 1 + Math.sin(animT * 1.35) * .018;
    bayFoam.scale.set(BAY.rx * 1.008 * pulse, 1, BAY.rz * 1.008 * pulse);
    foamMat.opacity = .36 + Math.sin(animT * 1.35) * .14;
  }

  function updateVisibility(camera, shadowsEnabled) {
    camera.updateWorldMatrix(true, false);
    eye.setFromMatrixPosition(camera.matrixWorld);
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    view.setFromProjectionMatrix(viewProjection, camera.coordinateSystem, camera.reversedDepth);
    for (const { root, bounds, groundCover } of sectors.values()) {
      const castsNearby = shadowsEnabled && bounds.distanceToPoint(eye) < SHADOW_KEEP_DISTANCE;
      root.visible = castsNearby || view.intersectsBox(bounds);
      if (!root.visible) continue;
      for (const patch of groundCover) {
        const { center, radius } = patch.boundingSphere;
        patch.visible = center.distanceToSquared(eye) < (108 + radius) ** 2;
      }
    }
  }

  return { relocate, updateVisibility, setNight, update, get sectorCount() { return sectors.size; } };
}
