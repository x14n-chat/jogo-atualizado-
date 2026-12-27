import {
  BAY, BIOME_CITIES, BOSS_SITE, COAST_DOCK, EXTERIOR_RIVERS, INTERIOR_LOCATIONS,
  LAND_TILE, LAVA_RUN, VESPERA, VOLCANO, WORLD_LANDMARKS,
  biomeWeightsAt, earthHeight, isPrimaryRoad, lakeRadius,
  landTile, landTileAt, settlementLots, tileRoadCurves
} from './earth-layout.js';
import {
  BRIDGE, CITY_ROAD, DESERT_ROAD, FIELDS, FOREST_ROAD, GROUND_Y, HILL, RIVERSIDE_POINTS,
  RIVER_POINTS, ROAD_POINTS, TRACK_POINTS, VALLEY_LAKE, VALLEY_ROAD, VILLAGE
} from './terrain.js';

const INK = '#f4ead2';
const WATER_DEEP = '#24586a';
const WATER_MID = '#3c7a8d';
const WATER_SHALLOW = '#62a4b0';
const SAND_SHORE = '#b9a67c';
const ROAD = '#e8c488';
const ROAD_CASING = '#3a2d20';
const TRAIL = '#afa284';
const PLAYER = '#86f5ff';
const WAYPOINT_COLOR = '#ffb84d';

const places = [
  { ...VILLAGE, name: 'Vila do Vale', type: 'town', icon: 'village', priority: 10 },
  { ...VESPERA, name: 'Véspera', type: 'town', icon: 'castle', priority: 10 },
  { ...BOSS_SITE, name: 'Santuário', type: 'site', icon: 'shrine', priority: 7 },
  { x: 74, z: 202, name: 'Povoado do Sul', type: 'town', icon: 'village', priority: 8 },
  { ...BRIDGE, name: 'Ponte do Rio de Vidro', type: 'site', icon: 'bridge', priority: 5 },
  { x: 82, z: 4, name: 'Moinho', type: 'site', icon: 'windmill', priority: 6 },
  { x: -70, z: 10, name: 'Bosque dos Sinos', type: 'site', icon: 'forest', priority: 6 },
  { ...VALLEY_LAKE, name: 'Lago dos Juncos', type: 'water', icon: 'water', priority: 5 },
  { ...HILL, name: 'Colina da Travessia', type: 'site', icon: 'hill', priority: 5 },
  ...BIOME_CITIES.map(city => ({
    ...city,
    type: 'town',
    icon: city.biome === 'desert' ? 'sun' : city.biome === 'coast' ? 'anchor' : city.biome === 'forest' ? 'forest' : 'volcano',
    priority: 10
  })),
  { ...BAY, name: 'Costa de Baía Clara', type: 'water', icon: 'water', priority: 4 },
  { ...VOLCANO, name: 'Cratera', type: 'lava', icon: 'volcano', priority: 7 },
  ...WORLD_LANDMARKS.map(lm => ({
    ...lm,
    type: 'landmark',
    icon: lm.kind,
    priority: 4
  })),
  ...INTERIOR_LOCATIONS.map(inn => ({
    ...inn,
    type: 'interior',
    icon: 'door',
    priority: 6
  }))
];

export const PLACE_COORDS = Object.freeze(places.map(p => ({ name: p.name, x: p.x, z: p.z, type: p.type })));

// Cores orgânicas do atlas para cada bioma.
const BIOME_RGB = {
  meadow: [44, 78, 56],
  forest: [28, 58, 44],
  desert: [130, 102, 66],
  coast: [96, 112, 82],
  volcanic: [72, 54, 58]
};

export function regionMapView(x, z, mode = 'region') {
  if (mode === 'overview') return { x: 20, z: -22, span: 910 };
  const { ix, iz } = landTileAt(x, z);
  const tile = landTile(ix, iz);
  if (tile.destination) return { x: tile.cx, z: tile.cz, span: 186 };
  if (tile.city) return { x: tile.cx, z: tile.cz, span: 159 };
  if (tile.village) return { x: tile.cx, z: tile.cz, span: 164 };
  if (tile.core) return { x, z, span: 208 };
  return { x: tile.cx, z: tile.cz, span: 182 };
}

export function mapProjection(view, width, height) {
  const scale = Math.min(width, height) / view.span;
  return {
    scale,
    toX: x => width / 2 + (x - view.x) * scale,
    toY: z => height / 2 + (z - view.z) * scale,
    toWorldX: sx => view.x + (sx - width / 2) / scale,
    toWorldZ: sy => view.z + (sy - height / 2) / scale,
    west: view.x - width / (2 * scale),
    east: view.x + width / (2 * scale),
    north: view.z - height / (2 * scale),
    south: view.z + height / (2 * scale)
  };
}

// Gera polígono lobulado suave para cada lago orgânico (sem ovais copiados).
function traceLakePath(ctx, lake, toX, toY, scale, expand = 1) {
  const segments = lake.lobeA ? 36 : 28;
  ctx.beginPath();
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const mod = lake.lobeA
      ? (1 + lake.lobeA * Math.sin(theta * 3 + lake.lobePhase) + lake.lobeB * Math.cos(theta * 2 - lake.lobePhase * .7))
      : 1;
    const lx = Math.cos(theta) * lake.rx * mod * expand;
    const lz = Math.sin(theta) * lake.rz * mod * expand;
    const c = Math.cos(lake.angle || 0), s = Math.sin(lake.angle || 0);
    const px = toX(lake.x + lx * c - lz * s);
    const py = toY(lake.z + lx * s + lz * c);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

// Rasteriza o terreno com transição suave de biomas, relevo sombreado (hillshade) e curvas de nível.
function createTerrainRaster(doc, projection, width, height, overview) {
  if (!doc || typeof doc.createElement !== 'function') return null;
  const step = overview ? 3 : 4;
  const rw = Math.max(24, Math.ceil(width / step));
  const rh = Math.max(24, Math.ceil(height / step));
  const off = doc.createElement('canvas');
  off.width = rw;
  off.height = rh;
  const octx = off.getContext?.('2d');
  if (!octx || typeof octx.createImageData !== 'function') return null;

  const img = octx.createImageData(rw, rh);
  if (!img || !img.data) return null;
  const data = img.data;
  const { west, north, scale } = projection;
  const eps = Math.max(2.5, (step / scale) * .85);
  const contourInterval = overview ? 4.8 : 3.2;

  for (let py = 0; py < rh; py++) {
    const wz = north + (py * step + step * .5) / scale;
    for (let px = 0; px < rw; px++) {
      const wx = west + (px * step + step * .5) / scale;
      const w = biomeWeightsAt(wx, wz);
      let r = w.meadow * BIOME_RGB.meadow[0] + w.forest * BIOME_RGB.forest[0]
        + w.desert * BIOME_RGB.desert[0] + w.coast * BIOME_RGB.coast[0] + w.volcanic * BIOME_RGB.volcanic[0];
      let g = w.meadow * BIOME_RGB.meadow[1] + w.forest * BIOME_RGB.forest[1]
        + w.desert * BIOME_RGB.desert[1] + w.coast * BIOME_RGB.coast[1] + w.volcanic * BIOME_RGB.volcanic[1];
      let b = w.meadow * BIOME_RGB.meadow[2] + w.forest * BIOME_RGB.forest[2]
        + w.desert * BIOME_RGB.desert[2] + w.coast * BIOME_RGB.coast[2] + w.volcanic * BIOME_RGB.volcanic[2];

      // Textura suave orgânica (manchas de floresta/pergaminho).
      const grain = Math.sin(wx * .045 + wz * .038) * Math.cos(wx * .031 - wz * .052);
      r += grain * 6.5;
      g += grain * 7.5;
      b += grain * 5.0;

      // Hillshade + curvas de nível usando earthHeight.
      const h = earthHeight(wx, wz);
      const hx = earthHeight(wx + eps, wz);
      const hz = earthHeight(wx, wz + eps);
      const dx = (hx - h) / eps;
      const dz = (hz - h) / eps;
      // Luz vinda de noroeste (-0.65, -0.65).
      const light = (-dx * .68 - dz * .68);
      const shade = Math.max(.68, Math.min(1.32, 1 + light * 1.45));
      r *= shade;
      g *= shade;
      b *= shade;

      // Curvas de nível discretas em marrom-sépia/verde escuro.
      const relH = h - GROUND_Y;
      const frac = Math.abs(((relH / contourInterval) % 1 + 1) % 1);
      if (relH > 1.2 && (frac < .07 || frac > .93)) {
        r *= .84;
        g *= .84;
        b *= .82;
      }

      // Areia clara nas bordas da Baía Clara e rocha próxima ao vulcão.
      const bayD = lakeRadius(BAY, wx, wz);
      if (bayD >= .98 && bayD < 1.24) {
        const s = 1 - (bayD - .98) / .26;
        r = r + (192 - r) * s * .85;
        g = g + (170 - g) * s * .85;
        b = b + (122 - b) * s * .85;
      }

      const idx = (py * rw + px) * 4;
      data[idx] = Math.max(0, Math.min(255, r));
      data[idx + 1] = Math.max(0, Math.min(255, g));
      data[idx + 2] = Math.max(0, Math.min(255, b));
      data[idx + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return off;
}

// Mini ícones ilustrados de atlas para cada tipo de local.
function drawPlaceIcon(ctx, icon, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#142322';
  ctx.fillStyle = color;
  ctx.lineWidth = 1.6;
  switch (icon) {
    case 'windmill': {
      ctx.beginPath();
      ctx.moveTo(-size * .45, size * .6);
      ctx.lineTo(0, -size * .6);
      ctx.lineTo(size * .45, size * .6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#fff5dc';
      ctx.lineWidth = 1.4;
      for (const a of [.4, 1.97, 3.54, 5.11]) {
        ctx.beginPath();
        ctx.moveTo(0, -size * .18);
        ctx.lineTo(Math.cos(a) * size * .85, -size * .18 + Math.sin(a) * size * .85);
        ctx.stroke();
      }
      break;
    }
    case 'volcano': {
      ctx.beginPath();
      ctx.moveTo(-size * .9, size * .6);
      ctx.lineTo(-size * .28, -size * .55);
      ctx.lineTo(size * .28, -size * .55);
      ctx.lineTo(size * .9, size * .6);
      ctx.closePath();
      ctx.fillStyle = '#5c4144';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -size * .55, size * .3, 0, Math.PI * 2);
      ctx.fillStyle = '#ff9248';
      ctx.fill();
      break;
    }
    case 'lighthouse':
    case 'anchor': {
      ctx.beginPath();
      ctx.moveTo(-size * .35, size * .65);
      ctx.lineTo(-size * .2, -size * .55);
      ctx.lineTo(size * .2, -size * .55);
      ctx.lineTo(size * .35, size * .65);
      ctx.closePath();
      ctx.fillStyle = '#f2e8d4';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -size * .62, size * .26, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe28c';
      ctx.fill();
      break;
    }
    case 'forest':
    case 'giantTree': {
      for (const [ox, oy, r] of [[-size * .42, .05 * size, .44], [size * .42, .05 * size, .44], [0, -size * .35, .5]]) {
        ctx.beginPath();
        ctx.arc(ox, oy, size * r, 0, Math.PI * 2);
        ctx.fillStyle = '#5ca365';
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case 'sun':
    case 'obelisk': {
      ctx.beginPath();
      ctx.moveTo(0, -size * .85);
      ctx.lineTo(size * .32, size * .65);
      ctx.lineTo(-size * .32, size * .65);
      ctx.closePath();
      ctx.fillStyle = '#f2cf7e';
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'castle': {
      ctx.fillStyle = color;
      ctx.fillRect(-size * .6, -size * .35, size * 1.2, size * .95);
      ctx.strokeRect(-size * .6, -size * .35, size * 1.2, size * .95);
      ctx.fillRect(-size * .65, -size * .65, size * .32, size * .32);
      ctx.fillRect(size * .33, -size * .65, size * .32, size * .32);
      ctx.fillRect(-size * .16, -size * .72, size * .32, size * .38);
      break;
    }
    case 'watchtower':
    case 'arch': {
      ctx.fillStyle = '#d8cbb0';
      ctx.fillRect(-size * .38, -size * .5, size * .76, size * 1.1);
      ctx.strokeRect(-size * .38, -size * .5, size * .76, size * 1.1);
      ctx.beginPath();
      ctx.moveTo(-size * .55, -size * .45);
      ctx.lineTo(0, -size * .9);
      ctx.lineTo(size * .55, -size * .45);
      ctx.closePath();
      ctx.fillStyle = '#b45c4b';
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'door': {
      ctx.beginPath();
      ctx.moveTo(-size * .6, size * .55);
      ctx.lineTo(-size * .6, -size * .1);
      ctx.lineTo(0, -size * .68);
      ctx.lineTo(size * .6, -size * .1);
      ctx.lineTo(size * .6, size * .55);
      ctx.closePath();
      ctx.fillStyle = '#f2c07a';
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'village':
    case 'shrine': {
      ctx.beginPath();
      ctx.moveTo(-size * .55, size * .55);
      ctx.lineTo(-size * .55, -size * .05);
      ctx.lineTo(0, -size * .62);
      ctx.lineTo(size * .55, -size * .05);
      ctx.lineTo(size * .55, size * .55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    default: {
      ctx.beginPath();
      ctx.arc(0, 0, size * .48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCompassRose(ctx, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(12, 26, 28, .72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(244, 234, 210, .42)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Pontos secundários.
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate(Math.PI / 4 + i * Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -r * .65);
    ctx.lineTo(r * .14, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = 'rgba(244, 234, 210, .55)';
    ctx.fill();
    ctx.restore();
  }
  // Pontos cardeais.
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate(i * Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -r * .92);
    ctx.lineTo(r * .19, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = i === 0 ? '#ffd285' : '#f4ead2';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -r * .92);
    ctx.lineTo(-r * .19, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = i === 0 ? '#a87d44' : '#7b7462';
    ctx.fill();
    ctx.restore();
  }
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#ffe2a3';
  ctx.fillText('N', 0, -r * 1.12);
  ctx.restore();
}

function paintTerrain(ctx, projection, width, height, labels, overview = false, options = {}) {
  const {
    discoveredSet = null,
    hitPins = null,
    doc = null,
    showFog = false,
    visitedCells = null,
    playerPos = null,
    echoes = null,
    quests = null,
    waypoint = null,
    zoom = 1
  } = options;

  const { toX, toY, scale, west, east, north, south } = projection;
  const { ix: i0, iz: j0 } = landTileAt(west, north);
  const { ix: i1, iz: j1 } = landTileAt(east, south);

  // Mantém uma ÚNICA chamada fillRect(0, 0, ...) para compatibilidade com testes de cache do minimapa.
  ctx.fillStyle = '#203b36';
  ctx.fillRect(0, 0, width, height);

  // #1/#2 Terreno contínuo orgânico com relevo sombreado e curvas de nível.
  const raster = createTerrainRaster(doc, projection, width, height, overview);
  if (raster) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(raster, 0, 0, width, height);
    ctx.restore();
  }

  function rect(x, z, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(toX(x), toY(z), w * scale, h * scale);
  }
  function ellipse(x, z, rx, rz, color) {
    ctx.beginPath();
    ctx.ellipse(toX(x), toY(z), rx * scale, rz * scale, 0, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function strokePath(points, color, w, dashed = false) {
    if (points.length < 2) return;
    ctx.beginPath();
    points.forEach(([x, z], i) => i ? ctx.lineTo(toX(x), toY(z)) : ctx.moveTo(toX(x), toY(z)));
    ctx.lineWidth = Math.max(dashed ? 1 : 1.4, w * scale);
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash(dashed ? [4, 5] : []);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function doubleRoad(points, w, mainColor = ROAD) {
    strokePath(points, ROAD_CASING, w + 1.8);
    strokePath(points, mainColor, w);
  }

  // #18/#4 Manchas de bosque orgânicas em setores florestais.
  for (let iz = j0; iz <= j1; iz++) {
    for (let ix = i0; ix <= i1; ix++) {
      const tile = landTile(ix, iz);
      if (tile.core) continue;
      if (tile.biome === 'forest' || (tile.biome === 'meadow' && tile.hash % 3 === 0)) {
        const count = tile.biome === 'forest' ? 5 : 2;
        for (let k = 0; k < count; k++) {
          const sx = tile.left + 20 + (((tile.hash >> (k * 3)) % 108));
          const sz = tile.top + 20 + (((tile.hash >> (k * 3 + 4)) % 108));
          if (tile.lake && lakeRadius(tile.lake, sx, sz) < 1.3) continue;
          const r = 11 + ((tile.hash >> (k + 2)) % 9);
          ellipse(sx, sz, r, r * .88, tile.biome === 'forest' ? 'rgba(26, 54, 38, .55)' : 'rgba(38, 70, 46, .35)');
        }
      }
    }
  }

  // #4 Lagos orgânicos com margem de areia e profundidade.
  for (let iz = j0; iz <= j1; iz++) {
    for (let ix = i0; ix <= i1; ix++) {
      const tile = landTile(ix, iz);
      if (tile.core || !tile.lake) continue;
      const lake = tile.lake;
      traceLakePath(ctx, lake, toX, toY, scale, 1.15);
      ctx.fillStyle = SAND_SHORE;
      ctx.fill();
      traceLakePath(ctx, lake, toX, toY, scale, 1.02);
      ctx.fillStyle = WATER_SHALLOW;
      ctx.fill();
      traceLakePath(ctx, lake, toX, toY, scale, .78);
      ctx.fillStyle = WATER_MID;
      ctx.fill();
      traceLakePath(ctx, lake, toX, toY, scale, .45);
      ctx.fillStyle = WATER_DEEP;
      ctx.fill();
      if (lake.hasIslet) {
        ellipse(lake.x, lake.z, lake.rx * .16, lake.rz * .16, '#4f7a4d');
      }
    }
  }

  // #4/#15 Rios contínuos exteriores com borda suave.
  for (const r of EXTERIOR_RIVERS) {
    strokePath(r.points, SAND_SHORE, r.width * 2.15);
    strokePath(r.points, WATER_SHALLOW, r.width * 1.65);
    strokePath(r.points, WATER_MID, r.width * 1.05);
  }

  // Planície inicial (rio, lago, estradas e campos).
  const coreInView = west < 148 && east > -148 && north < 128 && south > -168;
  if (coreInView) {
    ellipse(-70, 10, 34, 23, 'rgba(30, 62, 44, .58)');
    ellipse(HILL.x, HILL.z, 26, 26, 'rgba(48, 72, 54, .55)');
    rect(FIELDS.x - FIELDS.halfW + 8, FIELDS.z - 17, 69, 35, 'rgba(130, 118, 72, .45)');
    ellipse(VILLAGE.x, VILLAGE.z, 13, 13, 'rgba(116, 108, 86, .62)');

    // Lago dos Juncos com profundidade.
    traceLakePath(ctx, VALLEY_LAKE, toX, toY, scale, 1.15);
    ctx.fillStyle = SAND_SHORE; ctx.fill();
    traceLakePath(ctx, VALLEY_LAKE, toX, toY, scale, 1.0);
    ctx.fillStyle = WATER_SHALLOW; ctx.fill();
    traceLakePath(ctx, VALLEY_LAKE, toX, toY, scale, .65);
    ctx.fillStyle = WATER_DEEP; ctx.fill();

    // Rio de Vidro.
    strokePath(RIVER_POINTS, SAND_SHORE, 15.2);
    strokePath(RIVER_POINTS, WATER_SHALLOW, 12.6);
    strokePath(RIVER_POINTS, WATER_MID, 8.2);
    strokePath(TRACK_POINTS, TRAIL, 1.9, true);
    strokePath(RIVERSIDE_POINTS, TRAIL, 1.8, true);
    for (const route of [ROAD_POINTS, CITY_ROAD, VALLEY_ROAD, DESERT_ROAD, FOREST_ROAD]) {
      doubleRoad(route, 3.3);
    }
    rect(BRIDGE.x - BRIDGE.halfW, BRIDGE.z - BRIDGE.halfD, 7, 15, '#e8d7aa');
  }

  // Baía Clara com margem de areia e profundidade oceânica.
  if (west < BAY.x + BAY.rx * 1.25 && east > BAY.x - BAY.rx * 1.25
      && north < BAY.z + BAY.rz * 1.25 && south > BAY.z - BAY.rz * 1.25) {
    ellipse(BAY.x, BAY.z, BAY.rx * 1.12, BAY.rz * 1.14, '#cbb484');
    ellipse(BAY.x, BAY.z, BAY.rx * 1.01, BAY.rz * 1.01, WATER_SHALLOW);
    ellipse(BAY.x, BAY.z, BAY.rx * .82, BAY.rz * .8, WATER_MID);
    ellipse(BAY.x, BAY.z, BAY.rx * .55, BAY.rz * .52, WATER_DEEP);
    // Doca da Baía Clara.
    rect(COAST_DOCK.x - 2, COAST_DOCK.z - COAST_DOCK.width / 2, COAST_DOCK.length, COAST_DOCK.width, '#b58d5e');
  }

  // Vulcão e rio de lava.
  if (west < VOLCANO.x + VOLCANO.radius * 1.2 && east > VOLCANO.x - VOLCANO.radius * 1.2
      && north < VOLCANO.z + VOLCANO.radius * 1.2 && south > VOLCANO.z - VOLCANO.radius * 1.2) {
    ellipse(VOLCANO.x, VOLCANO.z, VOLCANO.radius * .92, VOLCANO.radius * .92, 'rgba(66, 44, 48, .85)');
    ellipse(VOLCANO.x, VOLCANO.z, VOLCANO.radius * .62, VOLCANO.radius * .62, 'rgba(92, 58, 56, .9)');
    ellipse(VOLCANO.x, VOLCANO.z, VOLCANO.lavaRadius * 1.25, VOLCANO.lavaRadius * 1.25, 'rgba(255, 118, 50, .45)');
    ellipse(VOLCANO.x, VOLCANO.z, VOLCANO.lavaRadius, VOLCANO.lavaRadius, '#ff8d44');
    strokePath(LAVA_RUN, '#ff7d3a', 2.8);
  }

  // #3 Estradas sinuosas exteriores (apenas rotas principais com borda dupla — sem grade `+`).
  const townMarkers = [];
  for (let iz = j0; iz <= j1; iz++) {
    for (let ix = i0; ix <= i1; ix++) {
      const tile = landTile(ix, iz);
      if (tile.core) continue;
      const { zPath, xPath } = tileRoadCurves(tile);
      const pV = isPrimaryRoad(ix, iz, 'z');
      const pH = isPrimaryRoad(ix, iz, 'x');
      if (pV || tile.city || tile.village || tile.destination) {
        const pts = [];
        for (let k = 0; k <= 8; k++) {
          const z = tile.top + (LAND_TILE * k) / 8;
          pts.push([zPath(z), z]);
        }
        if (pV) doubleRoad(pts, overview ? 3.5 : 3.9);
        else strokePath(pts, TRAIL, 1.9, true);
      }
      if (pH || tile.city || tile.village || tile.destination) {
        const pts = [];
        for (let k = 0; k <= 8; k++) {
          const x = tile.left + (LAND_TILE * k) / 8;
          pts.push([x, xPath(x)]);
        }
        if (pH) doubleRoad(pts, overview ? 3.5 : 3.9);
        else strokePath(pts, TRAIL, 1.9, true);
      }

      // #5 Plantas reais das cidades/povoados.
      if (tile.city || tile.village || tile.destination) {
        ellipse(tile.cx, tile.cz, 48, 44, 'rgba(90, 92, 68, .42)');
        for (const lot of settlementLots(tile)) {
          const w = tile.city || tile.destination ? 9.2 : 6.4;
          const d = tile.city || tile.destination ? 7.0 : 5.8;
          ctx.fillStyle = '#3d3025';
          ctx.fillRect(toX(lot.x - w * .5) - .8, toY(lot.z - d * .5) - .8, w * scale + 1.6, d * scale + 1.6);
          rect(lot.x - w * .5, lot.z - d * .5, w, d, '#cbb997');
        }
        if (tile.village && !(ix === 1 && iz === 2)) {
          townMarkers.push({ x: tile.cx, z: tile.cz, name: 'Povoado', type: 'town', icon: 'village', priority: 3 });
        }
      }
    }
  }

  // #7 Névoa de exploração estilo pergaminho (opcional e só no mapa completo).
  if (showFog && labels && ctx.createRadialGradient) {
    ctx.save();
    const fogSpots = [];
    if (playerPos) fogSpots.push({ x: toX(playerPos.x), y: toY(playerPos.z), r: Math.max(95, 115 * scale) });
    if (discoveredSet) {
      for (const p of places) {
        if (discoveredSet.has(p.name)) {
          fogSpots.push({ x: toX(p.x), y: toY(p.z), r: Math.max(70, (p.type === 'town' ? 120 : 82) * scale) });
        }
      }
    }
    if (visitedCells) {
      for (const key of visitedCells) {
        const [cx, cz] = key.split(',').map(Number);
        fogSpots.push({ x: toX(cx), y: toY(cz), r: Math.max(58, 72 * scale) });
      }
    }
    // Cria uma máscara offscreen para não escurecer áreas já reveladas.
    if (doc && typeof doc.createElement === 'function') {
      const fogCanvas = doc.createElement('canvas');
      fogCanvas.width = width;
      fogCanvas.height = height;
      const fctx = fogCanvas.getContext?.('2d');
      if (fctx) {
        fctx.fillStyle = 'rgba(20, 32, 31, .56)';
        fctx.fillRect(0, 0, width, height);
        fctx.globalCompositeOperation = 'destination-out';
        for (const s of fogSpots) {
          const g = fctx.createRadialGradient(s.x, s.y, s.r * .25, s.x, s.y, s.r);
          g.addColorStop(0, 'rgba(0,0,0,1)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          fctx.fillStyle = g;
          fctx.beginPath();
          fctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          fctx.fill();
        }
        ctx.drawImage(fogCanvas, 0, 0);
      }
    }
    ctx.restore();
  }

  // #10 Marcadores de Ecos ainda não coletados e missões ativas.
  if (labels && Array.isArray(echoes)) {
    for (const ec of echoes) {
      const ex = toX(ec.x), ey = toY(ec.z);
      if (ex < 8 || ex > width - 8 || ey < 8 || ey > height - 8) continue;
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#7bf5ff';
      ctx.strokeStyle = '#0e2224';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-4.5, -4.5, 9, 9);
      ctx.strokeRect(-4.5, -4.5, 9, 9);
      ctx.restore();
      if (hitPins) hitPins.push({ name: ec.label || 'Eco', x: ec.x, z: ec.z, sx: ex, sy: ey, type: 'echo', fastTravel: false });
    }
  }
  if (labels && Array.isArray(quests)) {
    for (const q of quests) {
      const qx = toX(q.x), qy = toY(q.z);
      if (qx < 8 || qx > width - 8 || qy < 8 || qy > height - 8) continue;
      ctx.save();
      ctx.beginPath();
      ctx.arc(qx, qy, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffc95c';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#2a1d0b';
      ctx.stroke();
      ctx.font = 'bold 11px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#241808';
      ctx.fillText('!', qx, qy + .5);
      ctx.restore();
      if (hitPins) hitPins.push({ name: q.title || 'Missão', x: q.x, z: q.z, sx: qx, sy: qy, type: 'quest', fastTravel: false });
    }
  }

  // #5/#6 Renderiza ícones ilustrados e posiciona textos sem sobreposição!
  const allPlaces = [...places, ...townMarkers].sort((a, b) => (b.priority || 1) - (a.priority || 1));
  const placedBoxes = [];
  const pinCircles = [];

  for (const place of allPlaces) {
    const x = toX(place.x), y = toY(place.z);
    if (x < 8 || x > width - 8 || y < 8 || y > height - 8) continue;
    const isDiscovered = labels && discoveredSet && discoveredSet.has(place.name);
    const isTown = place.type === 'town';
    const isInterior = place.type === 'interior';
    const isLandmark = place.type === 'landmark';
    if (overview && zoom < 1.35 && !isDiscovered && isLandmark) continue;
    if (overview && zoom < 1.5 && isInterior) continue;

    if (isDiscovered) {
      ctx.beginPath();
      ctx.arc(x, y, isTown ? 10.5 : 8.2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(134, 245, 255, .9)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, isTown ? 13.8 : 11.2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 215, 154, .48)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    const iconSize = isTown ? 8.2 : isInterior ? 6.5 : isLandmark ? 6.2 : 6.0;
    const color = place.type === 'water' ? '#b0e8ed'
      : place.type === 'lava' ? '#ff9e52'
      : isDiscovered ? '#8cf7ff' : INK;
    drawPlaceIcon(ctx, place.icon, x, y, iconSize, color);
    pinCircles.push({ x, y, r: isTown ? 12 : 8 });

    if (hitPins) {
      hitPins.push({
        name: place.name,
        x: place.x,
        z: place.z,
        sx: x,
        sy: y,
        type: place.type,
        fastTravel: Boolean(isDiscovered)
      });
    }
  }

  // #6 Passagem separada de rótulos com evasão automática de colisão.
  if (labels) {
    for (const place of allPlaces) {
      const x = toX(place.x), y = toY(place.z);
      if (x < 10 || x > width - 10 || y < 10 || y > height - 10) continue;
      const isDiscovered = discoveredSet && discoveredSet.has(place.name);
      const isTown = place.type === 'town';
      const isInterior = place.type === 'interior';
      const isLandmark = place.type === 'landmark';
      if (overview && zoom < 1.35 && !isDiscovered && !isTown && place.type !== 'lava') continue;
      if (overview && zoom < 1.45 && place.name === 'Povoado') continue;
      if (overview && zoom < 1.5 && isInterior) continue;
      if (overview && zoom < 1.4 && isLandmark) continue;

      const font = isTown ? 'bold 12.5px Georgia, system-ui' : '600 11px system-ui';
      ctx.font = font;
      const tw = ctx.measureText?.(place.name)?.width ?? place.name.length * 6.5;
      const th = isTown ? 15 : 13;

      const offsets = [
        [0, -18, 'center'],
        [0, 18, 'center'],
        [14, -10, 'left'],
        [-14, -10, 'right'],
        [14, 11, 'left'],
        [-14, 11, 'right'],
        [0, -29, 'center'],
        [0, 29, 'center']
      ];

      let chosen = null;
      for (const [ox, oy, align] of offsets) {
        const lx = x + ox;
        const ly = y + oy;
        const left = align === 'center' ? lx - tw / 2 - 3 : align === 'left' ? lx - 3 : lx - tw - 3;
        const right = left + tw + 6;
        const top = ly - th / 2 - 2;
        const bottom = top + th + 4;
        if (left < 4 || right > width - 4 || top < 4 || bottom > height - 4) continue;
        const hitsLabel = placedBoxes.some(b => left < b.right && right > b.left && top < b.bottom && bottom > b.top);
        const hitsPin = pinCircles.some(p => {
          if (Math.hypot(p.x - x, p.y - y) < 2) return false;
          const cx = Math.max(left, Math.min(p.x, right));
          const cy = Math.max(top, Math.min(p.y, bottom));
          return Math.hypot(p.x - cx, p.y - cy) < p.r;
        });
        if (!hitsLabel && !hitsPin) {
          chosen = { lx, ly, align, box: { left, right, top, bottom } };
          break;
        }
      }
      if (!chosen) continue;
      placedBoxes.push(chosen.box);

      ctx.textAlign = chosen.align;
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(13, 24, 24, .92)';
      ctx.strokeText(place.name, chosen.lx, chosen.ly);
      ctx.fillStyle = isDiscovered ? '#eaffff' : isTown ? '#fff4d8' : '#e6dcc5';
      ctx.fillText(place.name, chosen.lx, chosen.ly);
    }
  }

  // #9 Pino de destino personalizado (waypoint).
  if (waypoint) {
    const wx = toX(waypoint.x), wy = toY(waypoint.z);
    if (wx >= 6 && wx <= width - 6 && wy >= 6 && wy <= height - 6) {
      drawWaypointPin(ctx, wx, wy, 1);
    }
  }

  // Moldura sutil do atlas no mapa principal.
  if (labels) {
    ctx.strokeStyle = 'rgba(244, 234, 210, .28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, width - 8, height - 8);
    drawCompassRose(ctx, width - 36, 40, 18);
  }
}

function drawWaypointPin(ctx, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-7, -14);
  ctx.arc(0, -15, 7, Math.PI, 0, false);
  ctx.closePath();
  ctx.fillStyle = WAYPOINT_COLOR;
  ctx.strokeStyle = '#1f1506';
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -15, 2.7, 0, Math.PI * 2);
  ctx.fillStyle = '#fff8df';
  ctx.fill();
  ctx.restore();
}

function playerMarker(ctx, x, y, yaw, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(yaw);
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(-size * .63, size * .63);
  ctx.lineTo(0, size * .35);
  ctx.lineTo(size * .63, size * .63);
  ctx.closePath();
  ctx.fillStyle = PLAYER;
  ctx.strokeStyle = '#0f2324';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

function northMarker(ctx, x, y) {
  ctx.font = 'bold 11px Georgia, system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe5ab';
  ctx.fillText('N', x, y);
}

export function createEarthMaps(minimap, fullMap) {
  const mini = minimap.getContext('2d');
  const full = fullMap.getContext('2d');
  const doc = minimap.ownerDocument;
  const buffer = doc.createElement('canvas');
  buffer.width = 352;
  buffer.height = 352;
  const cached = buffer.getContext('2d');
  const miniSpan = 116;
  const discovered = new Set(['Vila do Vale', 'Ponte do Rio de Vidro']);
  const visitedCells = new Set();
  let hitPins = [];
  let cacheKey = '';
  let cacheView;
  let lastPose;
  let waypoint = null;
  let lastProjection = null;
  let cameraState = { mode: 'region', zoom: 1, panX: 0, panZ: 0 };

  function markDiscovered(name) {
    if (!name) return false;
    const match = places.find(p => p.name.toLowerCase() === String(name).toLowerCase());
    if (!match || discovered.has(match.name)) return false;
    discovered.add(match.name);
    return true;
  }

  function revealAt(x, z) {
    const cellX = Math.round(x / 40) * 40;
    const cellZ = Math.round(z / 40) * 40;
    visitedCells.add(`${cellX},${cellZ}`);
  }

  function getDiscovered() {
    return [...discovered];
  }

  function setWaypoint(x, z) {
    waypoint = { x, z };
    return waypoint;
  }

  function clearWaypoint() {
    waypoint = null;
  }

  function getWaypoint() {
    return waypoint ? { ...waypoint } : null;
  }

  function setZoom(nextZoom) {
    cameraState.zoom = Math.max(.5, Math.min(4.2, nextZoom));
    return cameraState.zoom;
  }

  function panBy(dxPx, dyPx) {
    if (!lastProjection) return;
    cameraState.panX -= dxPx / lastProjection.scale;
    cameraState.panZ -= dyPx / lastProjection.scale;
  }

  function resetView() {
    cameraState.zoom = 1;
    cameraState.panX = 0;
    cameraState.panZ = 0;
  }

  function screenToWorld(sx, sy) {
    if (!lastProjection) return null;
    return { x: lastProjection.toWorldX(sx), z: lastProjection.toWorldZ(sy) };
  }

  function pickPlace(clientX, clientY) {
    let best = null;
    let bestDist = 26;
    for (const pin of hitPins) {
      const d = Math.hypot(clientX - pin.sx, clientY - pin.sy);
      if (d <= bestDist) {
        bestDist = d;
        best = pin;
      }
    }
    return best;
  }

  function drawMini(position, yaw, options = {}) {
    if (!mini || !cached) return;
    const wp = options.waypoint !== undefined ? options.waypoint : waypoint;
    if (lastPose && Math.hypot(position.x - lastPose.x, position.z - lastPose.z) < .25
        && Math.abs(yaw - lastPose.yaw) < .025 && options.force !== true) return;
    lastPose = { x: position.x, z: position.z, yaw };
    revealAt(position.x, position.z);
    const { ix, iz } = landTileAt(position.x, position.z);
    const key = `${ix},${iz}`;
    if (key !== cacheKey) {
      const tile = landTile(ix, iz);
      cacheView = mapProjection({ x: tile.cx, z: tile.cz, span: LAND_TILE + miniSpan + 4 }, buffer.width, buffer.height);
      paintTerrain(cached, cacheView, buffer.width, buffer.height, false, false, { doc });
      cacheKey = key;
    }
    const size = miniSpan * cacheView.scale;
    const { width, height } = minimap;
    mini.drawImage(buffer, cacheView.toX(position.x) - size / 2, cacheView.toY(position.z) - size / 2,
      size, size, 0, 0, width, height);

    // Mostra o pino de destino dentro ou preso na borda do minimapa.
    if (wp) {
      const miniScale = width / miniSpan;
      const dx = (wp.x - position.x) * miniScale;
      const dy = (wp.z - position.z) * miniScale;
      const half = width / 2 - 11;
      const dist = Math.hypot(dx, dy);
      const clamped = dist > half ? { x: width / 2 + (dx / dist) * half, y: height / 2 + (dy / dist) * half }
        : { x: width / 2 + dx, y: height / 2 + dy };
      drawWaypointPin(mini, clamped.x, clamped.y, .72);
    }

    northMarker(mini, width / 2, 12);
    playerMarker(mini, width / 2, height / 2, yaw, 9.5);
  }

  function drawFull(position, yaw, mode, options = {}) {
    if (!full) return false;
    if (options.discovered) {
      for (const name of options.discovered) discovered.add(name);
    }
    if (mode !== cameraState.mode) {
      cameraState.mode = mode;
      cameraState.zoom = 1;
      cameraState.panX = 0;
      cameraState.panZ = 0;
    }
    const width = fullMap.clientWidth || 620;
    const height = fullMap.clientHeight || 390;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    fullMap.width = Math.round(width * dpr);
    fullMap.height = Math.round(height * dpr);
    full.setTransform(dpr, 0, 0, dpr, 0, 0);
    hitPins = [];
    const baseView = regionMapView(position.x, position.z, mode);
    const view = {
      x: baseView.x + cameraState.panX,
      z: baseView.z + cameraState.panZ,
      span: baseView.span / cameraState.zoom
    };
    const projection = mapProjection(view, width, height);
    lastProjection = projection;
    paintTerrain(full, projection, width, height, true, mode === 'overview', {
      discoveredSet: discovered,
      hitPins,
      doc,
      showFog: options.showFog !== false,
      visitedCells,
      playerPos: position,
      echoes: options.echoes,
      quests: options.quests,
      waypoint,
      zoom: cameraState.zoom
    });
    const x = projection.toX(position.x), z = projection.toY(position.z);
    const inside = x >= 0 && z >= 0 && x <= width && z <= height;
    if (inside) {
      playerMarker(full, Math.max(11, Math.min(width - 11, x)),
        Math.max(11, Math.min(height - 11, z)), yaw, 11);
    }
    return inside;
  }

  return {
    drawMini, drawFull, markDiscovered, getDiscovered, pickPlace,
    revealAt, setWaypoint, clearWaypoint, getWaypoint,
    setZoom, panBy, resetView, screenToWorld,
    get zoom() { return cameraState.zoom; }
  };
}
