// Planície de Aurora: terreno contínuo sob as Dez Cidades do Céu.
// Funções puras (sem THREE nem DOM) para jogo, colisão e testes.
//
// Convenções: y absoluto do chão = GROUND_Y + localHeight(x, z).
// O eixo +z aponta para o sul (rio) e -z para o norte (colina do portal).

export const GROUND_Y = -60;

export const PLANICIE_BOUNDS = Object.freeze({ minX: -148, maxX: 148, minZ: -168, maxZ: 128 });

// Início da jornada: estrada ao sul do rio, olhando para a vila.
export const GROUND_START = Object.freeze({ x: 8, z: 100, facing: 0 });

export const VILLAGE = Object.freeze({ x: 10, z: 30, r: 17 });
export const FIELDS = Object.freeze({ x: 68, z: 12, halfW: 40, halfD: 28 });
export const HILL = Object.freeze({ x: 0, z: -108, height: 15, radius: 7 });
export const PORTAL = Object.freeze({
  x: 0, z: -108, radius: 4.4,
  arrival: { x: 0, z: -108 }, target: { x: 10, z: 30 }
});

export const BRIDGE = Object.freeze({ x: 8, z: 74, halfW: 3.5, halfD: 7.5, deck: 2.2 });
export const RIVER_HALF = 5.4;
export const WATER_Y = GROUND_Y - .95;
export const VALLEY_LAKE = Object.freeze({ x: -34, z: 47, rx: 12, rz: 9.8, y: GROUND_Y - .55 });

function valleyLakeRadius(x, z) {
  return Math.hypot((x - VALLEY_LAKE.x) / VALLEY_LAKE.rx, (z - VALLEY_LAKE.z) / VALLEY_LAKE.rz);
}

// Polilinhas do relevo e dos caminhos (x, z).
export const RIVER_POINTS = Object.freeze([
  [-148, 92], [-100, 84], [-58, 76], [-22, 72], [8, 74], [44, 70], [88, 78], [124, 84], [148, 92]
]);
export const ROAD_POINTS = Object.freeze([
  [8, 128], [8, 104], [8, 88], [8, 74], [9, 58], [10, 42], [11, 32], [20, 24],
  [38, 18], [56, 14], [70, 10], [76, 0], [68, -18], [56, -40], [40, -62],
  [24, -82], [10, -96], [0, -104], [0, -108]
]);
export const VALLEY_ROAD = [[8, 104], [28, 109], [50, 119], [74, 128]];
export const CITY_ROAD = [[24, -82], [38, -103], [52, -124], [67, -147], [74, -168]];
export const DESERT_ROAD = [[56, -40], [82, -52], [111, -73], [148, -94]];
export const FOREST_ROAD = [[-60, 14], [-82, 20], [-107, 35], [-148, 54]];
export const TRACK_POINTS = Object.freeze([
  [10, 30], [2, 26], [-12, 24], [-30, 17], [-46, 21], [-60, 14], [-70, 10]
]);
export const RIVERSIDE_POINTS = Object.freeze([
  [12, 81], [28, 84], [48, 82], [66, 88], [88, 92]
]);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function smoothstep(a, b, v) {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function segDist(x, z, ax, az, bx, bz) {
  const abx = bx - ax, abz = bz - az;
  const len2 = abx * abx + abz * abz;
  let t = len2 > 1e-9 ? ((x - ax) * abx + (z - az) * abz) / len2 : 0;
  t = clamp(t, 0, 1);
  return Math.hypot(x - (ax + abx * t), z - (az + abz * t));
}

function polyDist(x, z, points) {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const d = segDist(x, z, points[i][0], points[i][1], points[i + 1][0], points[i + 1][1]);
    if (d < best) best = d;
  }
  return best;
}

export function roadDistance(x, z) {
  return Math.min(polyDist(x, z, ROAD_POINTS), polyDist(x, z, CITY_ROAD), polyDist(x, z, VALLEY_ROAD),
    polyDist(x, z, DESERT_ROAD), polyDist(x, z, FOREST_ROAD));
}
export function trackDistance(x, z) { return polyDist(x, z, TRACK_POINTS); }
export function riversideDistance(x, z) { return polyDist(x, z, RIVERSIDE_POINTS); }
export function riverDistance(x, z) { return polyDist(x, z, RIVER_POINTS); }

export function inBounds(x, z, margin = 4) {
  return x > PLANICIE_BOUNDS.minX + margin && x < PLANICIE_BOUNDS.maxX - margin
    && z > PLANICIE_BOUNDS.minZ + margin && z < PLANICIE_BOUNDS.maxZ - margin;
}

export function onBridge(x, z) {
  return Math.abs(x - BRIDGE.x) <= BRIDGE.halfW && Math.abs(z - BRIDGE.z) <= BRIDGE.halfD;
}

// Altura relativa do terreno (0 = nível de referência do chão).
export function localHeight(x, z) {
  // Ondulação suave do campo.
  let h = Math.sin(x * .030 + 1.2) * Math.cos(z * .026 - .8) * 1.15
    + Math.sin((x + z) * .017 + .5) * .85
    + Math.sin(x * .11 + .3) * Math.sin(z * .09 - .4) * .18;

  // Colina da Travessia: duas gaussianas largas para uma subida gentil.
  const dh = Math.hypot(x - HILL.x, z - HILL.z);
  h += 10 * Math.exp(-(dh * dh) / (2 * 44 * 44)) + 5 * Math.exp(-(dh * dh) / (2 * 80 * 80));

  // Campos do Moinho: planície reta com bordas suaves.
  const fdx = Math.max(0, Math.abs(x - FIELDS.x) - FIELDS.halfW);
  const fdz = Math.max(0, Math.abs(z - FIELDS.z) - FIELDS.halfD);
  const fw = 1 - smoothstep(2, 24, Math.hypot(fdx, fdz));
  h = h * (1 - fw) + .55 * fw;

  // Praça da vila: área genuinamente plana.
  const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  const vw = 1 - smoothstep(VILLAGE.r * .62, VILLAGE.r * 1.5, dv);
  h = h * (1 - vw) + .5 * vw;

  // Topo plano da colina para o portal.
  const tw = 1 - smoothstep(HILL.radius, HILL.radius + 9, dh);
  h = h * (1 - tw) + HILL.height * tw;

  // Leito do Rio de Vidro: canal fundo com margens baixas.
  const dr = riverDistance(x, z);
  h -= 4 * (1 - smoothstep(2.4, 9.5, dr));

  const ld = valleyLakeRadius(x, z);
  const lakeFloor = VALLEY_LAKE.y - GROUND_Y + (ld - 1) * 3.2;
  h += (lakeFloor - h) * (1 - smoothstep(1, 1.32, ld));
  return h;
}

// Altura absoluta do chão, incluindo o tabuleiro da ponte.
export function groundHeightAt(x, z) {
  const base = GROUND_Y + localHeight(x, z);
  if (onBridge(x, z)) return Math.max(base, GROUND_Y + BRIDGE.deck);
  return base;
}

// A ponte fica acima da água: o personagem continua andando no tabuleiro.
export function valleyWaterAt(x, z) {
  if (onBridge(x, z)) return null;
  if (valleyLakeRadius(x, z) <= 1.014 && groundHeightAt(x, z) < VALLEY_LAKE.y) return VALLEY_LAKE.y;
  if (riverDistance(x, z) < 6.24 && groundHeightAt(x, z) < WATER_Y) return WATER_Y;
  return null;
}

// Máscara usada pela cena legada.
export function groundBlocked(x, z) {
  return !onBridge(x, z) && (riverDistance(x, z) < RIVER_HALF + .6 || valleyLakeRadius(x, z) < 1.015);
}

export function groundPortalY() {
  return GROUND_Y + localHeight(PORTAL.x, PORTAL.z);
}

// Superfície para colorir a malha e espalhar vegetação.
export function surfaceAt(x, z) {
  if (onBridge(x, z)) return 'road';
  if (valleyLakeRadius(x, z) < 1.22) return 'gravel';
  const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  const dh = Math.hypot(x - HILL.x, z - HILL.z);
  if (dv < VILLAGE.r * .72 || dh < HILL.radius + 3) return 'stone';
  if (riverDistance(x, z) < RIVER_HALF + 2.4) return 'gravel';
  if (roadDistance(x, z) < 2.4) return 'dirt';
  if (trackDistance(x, z) < 1.5 || riversideDistance(x, z) < 1.6) return 'trail';
  if (Math.abs(x - FIELDS.x) < FIELDS.halfW && Math.abs(z - FIELDS.z) < FIELDS.halfD) return 'grassDry';
  return 'grass';
}

// Distritos da Planície para o HUD.
export function zoneAt(x, z) {
  if (valleyLakeRadius(x, z) < 1.6) return 'lago';
  if (Math.hypot(x - HILL.x, z - HILL.z) < 55 && z < -46) return 'colina';
  if (riverDistance(x, z) < 13) return 'rio';
  if (x < -26) return 'bosque';
  const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  if (dv < VILLAGE.r + 12 || (x < 34 && z > -46)) return 'vale';
  return 'campos';
}
