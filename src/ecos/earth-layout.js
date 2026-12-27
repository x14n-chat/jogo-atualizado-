import { GROUND_Y, PLANICIE_BOUNDS, groundHeightAt, localHeight, valleyWaterAt } from './terrain.js';

export const LAND_TILE = 148;
export const VESPERA = { x: 74, z: -242 };
export const BOSS_SITE = { x: 74, z: -286 };
export const BAY = { x: 213, z: 346, rx: 121, rz: 62, y: GROUND_Y - .78 };
export const VOLCANO = { x: 169, z: -425, radius: 57, lavaRadius: 9.5, lavaY: GROUND_Y + 30.6 };

export const LAVA_RUN = [[166,-414], [159,-410], [153,-402], [147,-397], [139,-391], [133,-386]];

export const BIOME_CITIES = [
  { ix: 2, iz: 0, x: 222, z: -94, name: 'Sol de Âmbar', biome: 'desert', label: 'Deserto' },
  { ix: 1, iz: 3, x: 74, z: 350, name: 'Baía Clara', biome: 'coast', label: 'Praia' },
  { ix: -1, iz: 1, x: -222, z: 54, name: 'Copa Verde', biome: 'forest', label: 'Floresta' },
  { ix: 1, iz: -2, x: 74, z: -390, name: 'Brasa Negra', biome: 'volcanic', label: 'Vulcão' }
];

// Rios sinuosos fora da Planície inicial ligando o continente à Baía Clara e Copa Verde.
export const EXTERIOR_RIVERS = Object.freeze([
  {
    name: 'Rio do Sul',
    width: 6.2,
    y: GROUND_Y - .92,
    points: [
      [148, 92], [172, 118], [186, 152], [192, 198], [196, 248], [204, 294], [210, 326]
    ]
  },
  {
    name: 'Riacho de Copa Verde',
    width: 4.8,
    y: GROUND_Y - .9,
    points: [
      [-310, 12], [-278, 34], [-252, 68], [-228, 94], [-194, 102], [-168, 98], [-148, 92]
    ]
  },
  {
    name: 'Afluente do Moinho',
    width: 4.2,
    y: GROUND_Y - .92,
    points: [
      [148, 92], [184, 72], [216, 46], [238, 12], [254, -22]
    ]
  }
]);

// Marcos visuais no horizonte compartilhados entre o mundo 3D e o mapa 2D.
export const WORLD_LANDMARKS = Object.freeze([
  { id: 'torre-sul', name: 'Torre de Vigia do Sul', kind: 'watchtower', x: 54, z: 162 },
  { id: 'arco-vespera', name: 'Arco dos Antigos', kind: 'arch', x: 96, z: -180 },
  { id: 'arvore-mae', name: 'Árvore Ancestral', kind: 'giantTree', x: -248, z: 22 },
  { id: 'obelisco-ambar', name: 'Obelisco Solar', kind: 'obelisk', x: 256, z: -124 },
  { id: 'farol-baia', name: 'Farol da Baía', kind: 'lighthouse', x: 122, z: 326 },
  { id: 'farol-brasa', name: 'Pira de Brasa', kind: 'beacon', x: 112, z: -366 },
  { id: 'ruina-oeste', name: 'Ruínas do Vento', kind: 'ruins', x: -186, z: -64 },
  { id: 'torre-leste', name: 'Atalaia da Areia', kind: 'watchtower', x: 192, z: -18 },
  { id: 'capela-sul', name: 'Capela da Estrada', kind: 'shrine', x: 42, z: 268 }
]);

// Locais com interior visitável para destaque no mapa.
export const INTERIOR_LOCATIONS = Object.freeze([
  { name: 'Estalagem da Aurora', x: 10, z: 7.5 },
  { name: 'Oficina de Véspera', x: VESPERA.x + 17, z: VESPERA.z }
]);

// Píer principal da Baía Clara.
export const COAST_DOCK = Object.freeze({ x: 112, z: 350, length: 24, width: 4.4 });

function smooth(v) {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

// Ruído orgânico determinístico para bordas de bioma e relevo contínuo.
function organicWarp(x, z) {
  return {
    wx: x + Math.sin(z * .0095 + 1.1) * 34 + Math.cos(x * .007 - z * .008) * 22,
    wz: z + Math.cos(x * .009 - .7) * 30 + Math.sin(x * .0065 + z * .0075) * 18
  };
}

// Pesos suaves de bioma em coordenadas de mundo (zero bordas quadradas).
export function biomeWeightsAt(x, z) {
  const { wx, wz } = organicWarp(x, z);

  // Deserto a leste (em volta de Sol de Âmbar: 222, -94)
  const dDesert = Math.hypot((wx - 295) / 195, (wz + 80) / 185);
  const desert = 1 - smooth((dDesert - .62) / .48);

  // Vulcão ao norte-leste (em volta de Brasa Negra / Cratera: 120, -400)
  const dVolc = Math.hypot((wx - 150) / 205, (wz + 410) / 170);
  const volcanic = 1 - smooth((dVolc - .55) / .50);

  // Costa ao sul (em volta de Baía Clara: 170, 350)
  const dCoast = Math.hypot((wx - 175) / 225, (wz - 348) / 112);
  const coast = 1 - smooth((dCoast - .52) / .48);

  // Floresta densa a oeste (em volta de Copa Verde: -222, 54)
  const dForest = Math.hypot((wx + 295) / 210, (wz - 62) / 210);
  const forest = 1 - smooth((dForest - .60) / .52);

  // Pradaria domina o centro e qualquer sobra.
  const coreBoost = 1 - smooth((Math.hypot(x - 10, z - 10) - 90) / 95);
  const dSum = Math.max(0, desert * (1 - coreBoost * .75));
  const vSum = Math.max(0, volcanic * (1 - coreBoost * .9));
  const cSum = Math.max(0, coast * (1 - coreBoost * .85));
  const fSum = Math.max(0, forest * (1 - coreBoost * .65));

  const maxOther = Math.max(dSum, vSum, cSum, fSum);
  const meadow = Math.max(0.05, 1 - smooth((maxOther - .15) / .72));
  const total = meadow + dSum + vSum + cSum + fSum;
  return {
    meadow: meadow / total,
    desert: dSum / total,
    volcanic: vSum / total,
    coast: cSum / total,
    forest: fSum / total
  };
}

export function dominantBiomeAt(x, z) {
  const w = biomeWeightsAt(x, z);
  let best = 'meadow', val = w.meadow;
  for (const k of ['desert', 'volcanic', 'coast', 'forest']) {
    if (w[k] > val) { val = w[k]; best = k; }
  }
  return best;
}

function biomeAt(ix, iz) {
  if (ix >= 2 && iz >= -1 && iz <= 1 && ix <= 4) return 'desert';
  if (iz === 3 && ix >= 1 && ix <= 3) return 'coast';
  if (ix <= -1 && ix >= -3 && iz >= 0 && iz <= 2) return 'forest';
  if (iz <= -2 && iz >= -3 && ix >= 1 && ix <= 3) return 'volcanic';
  return 'meadow';
}

export function landTileAt(x, z) {
  return {
    ix: Math.floor((x - PLANICIE_BOUNDS.minX) / LAND_TILE),
    iz: Math.floor((z - PLANICIE_BOUNDS.minZ) / LAND_TILE)
  };
}

function tileHash(ix, iz) {
  return (Math.imul(ix, 73856093) ^ Math.imul(iz, 19349663)) >>> 0;
}

// Estradas principais ligam os grandes centros urbanos sem formar grade de planilha.
export function isPrimaryRoad(ix, iz, axis) {
  if (axis === 'z') {
    if (ix === 1 && iz >= -2 && iz <= 3) return true;
    if (ix === -1 && iz >= 0 && iz <= 1) return true;
    return false;
  }
  if (iz === 0 && ix >= 1 && ix <= 2) return true;
  if (iz === 1 && ix >= -1 && ix <= 0) return true;
  if (iz === 3 && ix === 1) return true;
  if (iz === -2 && ix === 1) return true;
  return false;
}

// Curva sinuosa garantida zero nas bordas do setor (continuidade exata entre tiles).
export function tileRoadCurves(tile) {
  const straight = tile.city || tile.village || tile.destination;
  const ampZ = straight ? 0 : (((tile.hash >> 4) % 19) - 9) * 1.15;
  const ampX = straight ? 0 : (((tile.hash >> 9) % 19) - 9) * 1.15;
  const zPath = (z) => {
    const t = clamp((z - tile.top) / LAND_TILE, 0, 1);
    return tile.cx + Math.sin(t * Math.PI) * ampZ;
  };
  const xPath = (x) => {
    const t = clamp((x - tile.left) / LAND_TILE, 0, 1);
    return tile.cz + Math.sin(t * Math.PI) * ampX;
  };
  return { zPath, xPath, ampZ, ampX };
}

export function roadDistInTile(tile, x, z) {
  if (tile.core) return { dist: Infinity, primary: Infinity, isVerticalPrimary: false, isHorizontalPrimary: false };
  const { zPath, xPath } = tileRoadCurves(tile);
  const pV = isPrimaryRoad(tile.ix, tile.iz, 'z');
  const pH = isPrimaryRoad(tile.ix, tile.iz, 'x');
  const rawV = Math.abs(x - zPath(z));
  const rawH = Math.abs(z - xPath(x));
  const showV = pV || tile.village || tile.city || tile.destination;
  const showH = pH || tile.village || tile.city || tile.destination;
  const prim = Math.min(pV ? rawV : Infinity, pH ? rawH : Infinity);
  return {
    dist: Math.min(showV ? rawV : Infinity, showH ? rawH : Infinity),
    primary: prim,
    isVerticalPrimary: pV,
    isHorizontalPrimary: pH
  };
}

export function landTile(ix, iz) {
  const left = PLANICIE_BOUNDS.minX + ix * LAND_TILE;
  const top = PLANICIE_BOUNDS.minZ + iz * LAND_TILE;
  const hash = tileHash(ix, iz);
  const core = ix >= 0 && ix <= 1 && iz >= 0 && iz <= 1;
  const city = ix === 1 && iz === -1;
  const destination = BIOME_CITIES.find(place => place.ix === ix && place.iz === iz);
  const biome = biomeAt(ix, iz);
  const village = !destination && (ix === 1 && iz === 2
    || (biome === 'meadow' && !core && !city && !(ix === 0 && iz === 2) && hash % 9 === 1));
  const cx = left + LAND_TILE / 2, cz = top + LAND_TILE / 2;

  // Lagos com posições, tamanhos, rotações e contornos orgânicos únicos por setor.
  const wantsLake = !core && !city && !village && !destination
    && (biome === 'meadow' || biome === 'forest')
    && ((ix === 0 && iz === 2) || (hash % 3 === 1));
  let lake = null;
  if (wantsLake) {
    const q = hash % 4;
    const ox = (q % 2 === 0 ? -1 : 1) * (28 + ((hash >> 3) % 12));
    const oz = (q < 2 ? -1 : 1) * (26 + ((hash >> 7) % 12));
    const rx = 14 + ((hash >> 11) % 11);
    const rz = 12 + ((hash >> 15) % 10);
    const angle = ((hash >> 19) % 314) / 100;
    const lobeA = .09 + ((hash >> 22) % 8) * .014;
    const lobeB = .06 + ((hash >> 25) % 6) * .012;
    const lobePhase = ((hash >> 2) % 628) / 100;
    const hasPier = (ix === 0 && iz === 2) || (rx + rz >= 32 && hash % 2 === 0);
    const hasIslet = rx >= 19 && rz >= 16 && (hash % 5 === 0 || (ix === 0 && iz === 2));
    lake = {
      x: cx + ox, z: cz + oz, rx, rz, angle, lobeA, lobeB, lobePhase,
      hasPier, hasIslet, y: GROUND_Y - 1.35
    };
  }
  return { ix, iz, left, top, cx, cz, hash, core, city, village, lake, biome, destination };
}

export function settlementLots(tile) {
  if (!tile.city && !tile.village && !tile.destination) return [];
  const columns = tile.destination?.biome === 'coast' ? [-42, -21, 14]
    : tile.city || tile.destination ? [-42, -21, 21, 42] : [-21, 21];
  const rows = tile.destination ? [-32, -15, 15, 32] : tile.city ? [-30, -14, 14, 30] : [-17, 17];
  return columns.flatMap(dx => rows.map(dz => ({ x: tile.cx + dx, z: tile.cz + dz, dx, dz })));
}

export function lakeRadius(lake, x, z) {
  const dx = x - lake.x;
  const dz = z - lake.z;
  if (!lake.lobeA) {
    return Math.hypot(dx / lake.rx, dz / lake.rz);
  }
  const c = Math.cos(-(lake.angle || 0));
  const s = Math.sin(-(lake.angle || 0));
  const rx = (dx * c - dz * s) / lake.rx;
  const rz = (dx * s + dz * c) / lake.rz;
  const base = Math.hypot(rx, rz);
  if (base < 1e-6) return 0;
  const theta = Math.atan2(rz, rx);
  const mod = 1
    + lake.lobeA * Math.sin(theta * 3 + lake.lobePhase)
    + lake.lobeB * Math.cos(theta * 2 - lake.lobePhase * .7);
  return base / mod;
}

function segDist(x, z, ax, az, bx, bz) {
  const abx = bx - ax, abz = bz - az;
  const len2 = abx * abx + abz * abz;
  const t = len2 > 1e-9 ? clamp(((x - ax) * abx + (z - az) * abz) / len2, 0, 1) : 0;
  return Math.hypot(x - (ax + abx * t), z - (az + abz * t));
}

export function exteriorRiverInfo(x, z) {
  let bestDist = Infinity;
  let bestRiver = null;
  for (const r of EXTERIOR_RIVERS) {
    const pts = r.points;
    for (let i = 1; i < pts.length; i++) {
      const d = segDist(x, z, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
      if (d < bestDist) {
        bestDist = d;
        bestRiver = r;
      }
    }
  }
  return { dist: bestDist, river: bestRiver };
}

export function exteriorRiverDist(x, z) {
  return exteriorRiverInfo(x, z).dist;
}

export function earthHeight(x, z) {
  const tile = landTileAt(x, z);
  if (tile.ix >= 0 && tile.ix <= 1 && tile.iz >= 0 && tile.iz <= 1) return groundHeightAt(x, z);
  const t = landTile(tile.ix, tile.iz);
  let h = GROUND_Y + localHeight(x, z);

  // Relevo contínuo em coordenadas de mundo: colinas suaves, vales, dunas e escarpas.
  const weights = biomeWeightsAt(x, z);
  const zoneFactor = smooth(Math.min(x - t.left, t.left + LAND_TILE - x, z - t.top, t.top + LAND_TILE - z) / 22);
  const distFromCore = Math.hypot(
    Math.max(0, PLANICIE_BOUNDS.minX - x, x - PLANICIE_BOUNDS.maxX),
    Math.max(0, PLANICIE_BOUNDS.minZ - z, z - PLANICIE_BOUNDS.maxZ)
  );
  const coreFade = smooth(distFromCore / 28);
  const ashPre = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  const volcFade = smooth((ashPre - VOLCANO.radius * .65) / 28);
  const hillNoise =
    Math.sin(x * .014 + .8) * Math.cos(z * .016 - .4) * 3.8 +
    Math.sin((x - z) * .009 + 1.5) * 2.6 +
    Math.cos(x * .031 + z * .027) * 1.1;
  const ridgeFactor = smooth((Math.hypot(x - 10, z - 10) - 180) / 140) * coreFade * volcFade;
  h += hillNoise * ridgeFactor * (0.42 + weights.forest * 0.72 + weights.volcanic * 1.1);

  if (weights.desert > .05) {
    const dunes = (1.5 + 2.0 * Math.sin(x * .058 - z * .042) + 0.85 * Math.cos(x * .095 + z * .065)) * weights.desert;
    const roadInfo = roadDistInTile(t, x, z);
    const awayFromStreet = smooth(Math.min(roadInfo.dist, 18) / 14);
    const outskirts = t.destination ? smooth((Math.hypot(x - t.cx, z - t.cz) - 44) / 22) : 1;
    h += dunes * zoneFactor * awayFromStreet * outskirts;
  }

  if (t.city || t.village || t.destination) {
    const settle = (1 - smooth((Math.hypot((x - t.cx) * 1.05, z - t.cz) - 52) / 18)) * zoneFactor;
    h += (GROUND_Y + 1.7 - h) * settle;
  }
  if (t.city) {
    const arena = 1 - smooth((Math.hypot(x - BOSS_SITE.x, z - BOSS_SITE.z) - 13) / 8);
    h += (GROUND_Y + 1.7 - h) * arena;
  }

  // Leito dos lagos orgânicos (com pequena ilhota central opcional).
  if (t.lake) {
    const d = lakeRadius(t.lake, x, z);
    let bank = t.lake.y + (d - 1) * 4.5;
    if (t.lake.hasIslet && d < .34) {
      bank = t.lake.y + 1.35 * (1 - smooth((d - .10) / .22));
    }
    const blend = (1 - smooth((d - 1) / .32)) * smooth(Math.min(x - t.left, t.left + LAND_TILE - x, z - t.top, t.top + LAND_TILE - z) / 12);
    h += (bank - h) * blend;
  }

  // Leito dos rios exteriores conectando o continente à Baía Clara.
  const rInfo = exteriorRiverInfo(x, z);
  if (rInfo.river && rInfo.dist < rInfo.river.width + 6) {
    const riverBed = rInfo.river.y - 1.55;
    const w = (1 - smooth((rInfo.dist - rInfo.river.width * .62) / 5.4)) * coreFade;
    h += (riverBed - h) * w;
  }

  // Baía Clara com transição suave de areia.
  const coast = lakeRadius(BAY, x, z);
  if (coast < 1.24) {
    const low = BAY.y + (coast - 1) * 11;
    h += (low - h) * (1 - smooth((coast - 1) / .24));
  }

  // Vulcão de Brasa Negra com encosta rochosa mais dramática.
  const ash = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  if (ash < VOLCANO.radius + 14) {
    const outside = 1 - smooth((ash - 11) / (VOLCANO.radius - 11));
    const crater = (1 - smooth((ash - 6) / 9)) * 15;
    const skirt = Math.sin(Math.atan2(z - VOLCANO.z, x - VOLCANO.x) * 7) * 2.0 * outside * (1 - outside) * 4;
    h += 42 * outside - crater + skirt;
  }
  return h;
}

export function earthWaterAt(x, z) {
  const { ix, iz } = landTileAt(x, z);
  const tile = landTile(ix, iz);
  if (tile.core) return valleyWaterAt(x, z);
  if (lakeRadius(BAY, x, z) < 1.005 && earthHeight(x, z) < BAY.y) return BAY.y;
  const lake = tile.lake;
  if (lake && lakeRadius(lake, x, z) < 1.014 && earthHeight(x, z) < lake.y) return lake.y;
  const rInfo = exteriorRiverInfo(x, z);
  if (rInfo.river && rInfo.dist < rInfo.river.width * 1.02 && earthHeight(x, z) < rInfo.river.y) {
    return rInfo.river.y;
  }
  return null;
}

export function earthLavaAt(x, z) {
  const distance = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  if (distance < VOLCANO.lavaRadius && earthHeight(x, z) < VOLCANO.lavaY) return true;
  if (distance > 56) return false;
  for (let i = 1; i < LAVA_RUN.length; i++) {
    const [ax, az] = LAVA_RUN[i - 1], [bx, bz] = LAVA_RUN[i];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 1.18) return true;
  }
  return false;
}
