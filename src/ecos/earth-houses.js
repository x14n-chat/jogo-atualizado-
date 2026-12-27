import * as THREE from 'three';

export const houseBox = new THREE.BoxGeometry();
const roofShape = new THREE.Shape().moveTo(-.5, 0).lineTo(.5, 0).lineTo(0, 1).closePath();
const gable = new THREE.ExtrudeGeometry(roofShape, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5);
const archShape = new THREE.Shape().moveTo(-.5, 0).lineTo(.5, 0).lineTo(.5, .62);
archShape.quadraticCurveTo(0, 1.32, -.5, .62).closePath();
const arch = new THREE.ExtrudeGeometry(archShape, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5);
const dome = new THREE.SphereGeometry(.5, 16, 10, 0, 2 * Math.PI, 0, Math.PI / 2);
const stoneFoot = new THREE.CylinderGeometry(.48, .55, 1, 8);
const barrelGeo = new THREE.CylinderGeometry(.32, .36, .82, 8);

// Exported so earth-chunks can route each piece to textured PBR instanced buckets.
export const HOUSE_GEOS = { houseBox, gable, arch, dome, stoneFoot, barrelGeo };

const THEMES = {
  meadow: {
    wall: [0xd2be9e, 0xcab08c, 0xd8c9ad, 0xc2aa8a],
    roof: [0x934d3a, 0x7c4a39, 0x5c6d48],
    trim: 0x563f2e, base: 0x847668, glow: 0xffd18a, porch: 0x75593f,
    awning: [0xa64b3c, 0x3b6e68, 0xc28a3d], pitch: 3.1
  },
  desert: {
    wall: [0xe6c38d, 0xd49f69, 0xdeb27c],
    roof: [0xc6814e, 0xb67244],
    trim: 0x8a5b3c, base: 0xb7895c, glow: 0x99d9c8, porch: 0xa46c44,
    awning: [0xc45a3a, 0x2f7d7a, 0xd6a049], pitch: 0
  },
  coast: {
    wall: [0x9fd0ca, 0xe8d9b8, 0x9abec6, 0xdfd6c3],
    roof: [0x3d6374, 0x4b707c],
    trim: 0x4a6462, base: 0x6f7261, glow: 0xffde9c, porch: 0x9b7c4d,
    awning: [0x357899, 0xd46b4b, 0x458f74], pitch: 2.55
  },
  forest: {
    wall: [0x9c7651, 0x7c5d46, 0xb58d63],
    roof: [0x3f5b41, 0x4d6140, 0x5d4632],
    trim: 0x483223, base: 0x757268, glow: 0xffc767, porch: 0x684e38,
    awning: [0x4c7048, 0x8c5c3a], pitch: 3.8
  },
  volcanic: {
    wall: [0x54525d, 0x665f66, 0x4d4650],
    roof: [0x6f3936, 0x473a42],
    trim: 0x332b32, base: 0x5a5661, glow: 0xff9b52, porch: 0x5e4144,
    awning: [0x8c3c34, 0x4d3a42], pitch: 2.05
  }
};

function hashSeed(n) {
  let x = (Math.imul(n + 17, 2654435761) >>> 0);
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

// Escala real relativa à personagem (~2.0 m):
//   • Porta: 1.36 m × 2.48 m (folga confortável para câmera e cabeça)
//   • Pé-direito térreo: 3.7–4.0 m | Sobrados: 7.0–7.5 m | 3 andares na praça: ~10.4 m
//   • Planta: 8.0–9.4 m (povoados) | 9.4–12.2 m (cidades e biomas)
export function addTownHouse(part, tile, lot, baseY, variant) {
  const { x, z, dx, dz } = lot;
  const rnd = hashSeed(Math.round(x * 13 + z * 31) + variant * 97);
  const theme = THEMES[tile.biome] || THEMES.meadow;
  const town = Boolean(tile.city || tile.destination);

  const wide = town ? 9.2 + (variant % 3) * 1.15 + rnd() * 0.6 : 7.8 + rnd() * 1.2;
  const deep = town ? 7.2 + (variant % 2) * 0.7 + rnd() * 0.5 : 6.4 + rnd() * 0.7;
  const isPlazaSide = Math.abs(dz) < 20 && Math.abs(dx) < 26;
  const floors = town
    ? (isPlazaSide && variant % 4 === 1 ? 3 : variant % 3 === 0 ? 1 : 2)
    : (variant % 3 === 2 ? 2 : 1);

  const raised = tile.biome === 'coast' ? 1.02 : 0.42;
  const floorH = 3.75;
  const upperH = 3.35;
  const height = floors === 1 ? floorH + rnd() * 0.25 : floorH + (floors - 1) * upperH;
  const roofY = baseY + raised + height;

  const face = dz < 0 ? 1 : -1;
  const wall = theme.wall[variant % theme.wall.length];
  const roofColor = theme.roof[variant % theme.roof.length];
  const awningColor = theme.awning[variant % theme.awning.length];
  const faceZ = z + face * deep / 2;
  const backZ = z - face * deep / 2;

  const brick = (color, gx, y, gz, w, h, d, angle = 0, bucket = 'solid') =>
    part(houseBox, color, gx, y, gz, w, h, d, angle, bucket);
  const facade = (color, gx, y, w, h, d, offset = 0.06, bucket = 'solid') =>
    brick(color, x + gx, baseY + raised + y, faceZ + face * offset, w, h, d, 0, bucket);
  const rear = (color, gx, y, w, h, d, offset = 0.06, bucket = 'solid') =>
    brick(color, x + gx, baseY + raised + y, backZ - face * offset, w, h, d, 0, bucket);
  const chimneys = [];

  // Fundações & palafitas na Baía Clara
  if (tile.biome === 'coast') {
    for (const ox of [-wide * 0.44, 0, wide * 0.44]) {
      for (const oz of [-deep * 0.44, deep * 0.44]) {
        part(stoneFoot, theme.porch, x + ox, baseY + raised * 0.46, z + oz, 0.46, raised + 0.35, 0.46, 0, 'wood');
      }
    }
    // Deck amplo frontal de palafita
    const deckD = 2.1;
    brick(theme.porch, x, baseY + raised - 0.08, faceZ + face * (deckD / 2), wide + 0.9, 0.22, deckD, 0, 'wood');
    for (const px of [-wide * 0.48, -wide * 0.24, wide * 0.24, wide * 0.48]) {
      part(stoneFoot, theme.porch, x + px, baseY + raised * 0.45, faceZ + face * (deckD - 0.2), 0.34, raised + 0.2, 0.34, 0, 'wood');
      brick(theme.trim, x + px, baseY + raised + 0.55, faceZ + face * (deckD - 0.14), 0.13, 1.1, 0.13, 0, 'wood');
    }
    // Guarda-corpo do deck (com abertura para a escada central)
    for (const side of [-1, 1]) {
      const rw = (wide + 0.8) * 0.5 - 1.0;
      const rx = x + side * (1.0 + rw * 0.5);
      brick(theme.trim, rx, baseY + raised + 0.98, faceZ + face * (deckD - 0.14), rw, 0.11, 0.12, 0, 'wood');
      brick(theme.trim, rx, baseY + raised + 0.5, faceZ + face * (deckD - 0.14), rw, 0.08, 0.09, 0, 'wood');
    }
  } else {
    brick(theme.base, x, baseY + raised * 0.5 - 0.14, z, wide + 0.44, raised + 0.34, deep + 0.4, 0, 'stone');
  }

  // Corpo principal (reboco / adobe / pedra / madeira)
  const wallBucket = tile.biome === 'forest' ? 'wood' : tile.biome === 'volcanic' ? 'stone' : 'plaster';
  brick(wall, x, baseY + raised + height / 2, z, wide, height, deep, 0, wallBucket);
  brick(theme.trim, x, roofY - 0.12, z, wide + 0.22, 0.26, deep + 0.22, 0, 'wood');

  // Enxaimel (vigas aparentes de madeira) em vila/campo/floresta
  if (tile.biome === 'meadow' || tile.biome === 'forest') {
    for (const sx of [-wide * 0.485, -wide * 0.19, wide * 0.19, wide * 0.485]) {
      facade(theme.trim, sx, height / 2, 0.18, height, 0.14, 0.09, 'wood');
      rear(theme.trim, sx, height / 2, 0.18, height, 0.14, 0.09, 'wood');
    }
    if (floors >= 2) {
      for (const fy of [floorH, floorH + upperH]) {
        if (fy >= height - 0.4) continue;
        brick(theme.trim, x, baseY + raised + fy, z, wide + 0.26, 0.24, deep + 0.26, 0, 'wood');
      }
    }
  }

  // Contrafortes de pedra no vulcão (Brasa Negra)
  if (tile.biome === 'volcanic') {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        brick(theme.base, x + sx * (wide * 0.5 + 0.16), baseY + raised + height * 0.38, z + sz * (deep * 0.42), 0.55, height * 0.78, 0.65, 0, 'stone');
      }
    }
  }

  // Anexo lateral / puxadinho (quebra o formato de caixa)
  const hasAnnex = variant % 3 === 1 && !town ? true : variant % 4 === 2;
  if (hasAnnex) {
    const aSide = variant % 2 === 0 ? 1 : -1;
    const aw = 2.6, ad = deep * 0.62, ah = 2.85;
    const ax = x + aSide * (wide * 0.5 + aw * 0.5 - 0.08);
    brick(wall, ax, baseY + raised * 0.5 + ah * 0.5, z - face * 0.5, aw, ah, ad, 0, wallBucket);
    brick(theme.base, ax, baseY + 0.2, z - face * 0.5, aw + 0.25, 0.45, ad + 0.25, 0, 'stone');
    part(gable, roofColor, ax, baseY + raised * 0.5 + ah, z - face * 0.5, aw + 0.45, 1.35, ad + 0.5, 0, 'roof');
  }

  // Cobertura: Deserto (terraço + pérgola + cúpula) vs Outros (duas águas com beiral e caibros)
  if (tile.biome === 'desert') {
    brick(roofColor, x, roofY + 0.16, z, wide + 0.45, 0.34, deep + 0.45, 0, 'roof');
    for (const side of [-1, 1]) {
      brick(wall, x, roofY + 0.66, z + side * deep * 0.47, wide + 0.4, 0.85, 0.28, 0, 'plaster');
      brick(wall, x + side * wide * 0.47, roofY + 0.66, z, 0.28, 0.85, deep + 0.4, 0, 'plaster');
    }
    // Pérgola com tecido de sombra no terraço
    if (variant % 2 === 0) {
      for (const px of [-wide * 0.28, wide * 0.28]) {
        for (const pz of [-deep * 0.22, deep * 0.22]) {
          brick(theme.trim, x + px, roofY + 1.45, z + pz, 0.16, 2.35, 0.16, 0, 'wood');
        }
      }
      brick(awningColor, x, roofY + 2.6, z, wide * 0.66, 0.1, deep * 0.54, 0, 'awning');
    } else if (variant % 3 === 1) {
      part(dome, 0xb8ccb0, x, roofY + 0.32, z, wide * 0.48, 3.1, deep * 0.56, 0, 'plaster');
    }
  } else {
    const pitch = theme.pitch + (rnd() - 0.5) * 0.35;
    const eaveW = wide + 1.15;
    const eaveD = deep + 1.25;
    part(gable, roofColor, x, roofY, z, eaveW, pitch, eaveD, 0, 'roof');
    // Cumeeira e acabamento de beiral
    brick(theme.trim, x, roofY + pitch + 0.04, z, 0.22, 0.18, eaveD + 0.08, 0, 'wood');
    for (const ox of [-eaveW * 0.49, eaveW * 0.49]) {
      brick(theme.trim, x + ox, roofY + 0.05, z, 0.16, 0.2, eaveD + 0.04, 0, 'wood');
    }
    // Caibros aparentes sob o beiral frontal/traseiro
    const rafterCount = 5;
    for (let i = 0; i < rafterCount; i++) {
      const rx = x + (i / (rafterCount - 1) - 0.5) * (wide - 0.4);
      facade(theme.trim, rx - x, height - 0.18, 0.14, 0.18, 0.58, 0.3, 'wood');
      rear(theme.trim, rx - x, height - 0.18, 0.14, 0.18, 0.58, 0.3, 'wood');
    }
    // Água-furtada (dormer) em casas maiores
    if (town && variant % 2 === 1 && pitch > 2.3) {
      const dy = roofY + pitch * 0.38;
      const dzD = faceZ - face * 0.9;
      brick(wall, x, dy, dzD, 1.9, 1.55, 1.75, 0, wallBucket);
      part(gable, roofColor, x, dy + 0.78, dzD, 2.25, 0.95, 2.0, 0, 'roof');
      brick(theme.glow, x, dy - 0.05, dzD + face * 0.95, 0.9, 0.92, 0.14, 0, 'window');
    }
    // Chaminé robusta de pedra + emissor de fumaça
    if (variant % 2 === 0 || tile.biome === 'forest' || tile.biome === 'volcanic') {
      const cx = x - wide * 0.26;
      const cz = z - face * deep * 0.18;
      const chH = 2.6 + (floors === 3 ? 0.6 : 0);
      brick(theme.base, cx, roofY + chH * 0.42, cz, 0.86, chH, 0.86, 0, 'stone');
      brick(theme.trim, cx, roofY + chH * 0.92, cz, 1.12, 0.24, 1.12, 0, 'stone');
      chimneys.push({ x: cx, y: roofY + chH * 1.05, z: cz });
    }
  }

  // Escada real proporcional (degraus de ~0.18m)
  const stepBase = tile.biome === 'coast' ? faceZ + face * 2.0 : faceZ;
  const steps = Math.max(2, Math.round(raised / 0.2));
  for (let i = 0; i < steps; i++) {
    const sy = baseY + (i + 1) * (raised / steps);
    const sz = stepBase + face * ((steps - i) * 0.36 + 0.08);
    brick(theme.base, x, sy - (raised / steps) * 0.5, sz, 2.05, raised / steps, 0.42, 0, tile.biome === 'coast' ? 'wood' : 'stone');
  }

  // Porta em escala humana REAL (1.36 m × 2.48 m) + bandeira + alpendre alto (2.9m)
  if (tile.biome === 'desert') {
    part(arch, theme.trim, x, baseY + raised + 0.06, faceZ + face * 0.08, 1.85, 2.65, 0.28, 0, 'wood');
    part(arch, 0x4b382a, x, baseY + raised + 0.06, faceZ + face * 0.2, 1.42, 2.38, 0.14, 0, 'wood');
  } else {
    facade(theme.trim, 0, 1.28, 1.78, 2.64, 0.16, 0.06, 'wood');
    facade(theme.porch, 0, 1.24, 1.36, 2.48, 0.12, 0.16, 'wood');
    facade(theme.trim, 0, 1.24, 0.07, 2.46, 0.07, 0.24, 'wood');
    facade(theme.glow, 0.42, 1.08, 0.11, 0.11, 0.1, 0.29, 'window');
    facade(theme.glow, -0.42, 1.08, 0.11, 0.11, 0.1, 0.29, 'window');
    // Toldo/alpendre com suporte acima da cabeça
    facade(roofColor, 0, 2.95, 2.65, 0.22, 1.35, 0.62, 'roof');
    for (const px of [-1.15, 1.15]) {
      facade(theme.trim, px, 1.48, 0.14, 2.96, 0.14, 1.1, 'wood');
    }
  }

  // Toldo de comércio / placa pendurada em casas de cidade
  if (town && variant % 3 === 0) {
    facade(awningColor, wide * 0.28, 2.68, 2.7, 0.16, 1.15, 0.56, 'awning');
    facade(theme.trim, -wide * 0.34, 2.85, 0.08, 0.08, 0.9, 0.5, 'wood');
    facade(awningColor, -wide * 0.34, 2.48, 0.12, 0.55, 0.72, 0.78, 'awning');
  }

  // Janelas com profundidade, travessas, peitoril, venezianas e floreiras (frente + fundos)
  const addWindow = (gx, wy, isBack, w = 1.28, h = 1.45) => {
    const fn = isBack ? rear : facade;
    fn(theme.trim, gx, wy, w + 0.28, h + 0.28, 0.14, 0.05, 'wood');
    fn(theme.glow, gx, wy, w, h, 0.08, 0.16, 'window');
    fn(theme.trim, gx, wy, 0.08, h, 0.06, 0.23, 'wood');
    fn(theme.trim, gx, wy, w, 0.08, 0.06, 0.23, 'wood');
    fn(theme.base, gx, wy - h * 0.5 - 0.12, w + 0.36, 0.14, 0.38, 0.18, 'stone');
    if (tile.biome === 'coast' || tile.biome === 'forest' || tile.biome === 'meadow') {
      for (const s of [-1, 1]) {
        fn(theme.porch, gx + s * (w * 0.5 + 0.26), wy, 0.32, h + 0.08, 0.12, 0.18, 'wood');
      }
      if (!isBack && wy < 3) {
        fn(theme.trim, gx, wy - h * 0.5 - 0.26, w + 0.12, 0.24, 0.34, 0.24, 'wood');
        fn(0x4c7c44, gx, wy - h * 0.5 - 0.09, w - 0.08, 0.16, 0.22, 0.26, 'solid');
      }
    }
    if (tile.biome === 'volcanic') {
      for (const bar of [-0.32, 0, 0.32]) fn(0x232227, gx + bar, wy, 0.05, h, 0.06, 0.25, 'solid');
    }
  };

  for (let f = 0; f < floors; f++) {
    const wy = f === 0 ? 1.85 : floorH + (f - 1) * upperH + 1.65;
    for (const gx of [-wide * 0.31, wide * 0.31]) {
      addWindow(gx, wy, false);
      addWindow(gx, wy, true, 1.18, 1.3);
    }
    if (f > 0) addWindow(0, wy, false, 1.15, 1.38);
    // Sacada no 2º andar nas cidades
    if (town && f === 1 && variant % 2 === 0) {
      facade(theme.trim, 0, floorH + 0.06, wide * 0.54, 0.22, 1.25, 0.62, 'wood');
      facade(theme.trim, 0, floorH + 1.02, wide * 0.54, 0.11, 0.12, 1.18, 'wood');
      for (const bx of [-wide * 0.24, -wide * 0.12, 0, wide * 0.12, wide * 0.24]) {
        facade(theme.trim, bx, floorH + 0.56, 0.1, 0.94, 0.1, 1.18, 'wood');
      }
    }
  }

  // Janelas laterais (todas as 4 faces detalhadas!)
  for (const side of [-1, 1]) {
    const sx = x + side * (wide * 0.5);
    for (let f = 0; f < floors; f++) {
      const wy = baseY + raised + (f === 0 ? 1.85 : floorH + (f - 1) * upperH + 1.65);
      for (const oz of [-deep * 0.22, deep * 0.22]) {
        brick(theme.trim, sx + side * 0.05, wy, z + oz, 0.14, 1.58, 1.4, 0, 'wood');
        brick(theme.glow, sx + side * 0.16, wy, z + oz, 0.08, 1.3, 1.12, 0, 'window');
        brick(theme.trim, sx + side * 0.23, wy, z + oz, 0.06, 1.3, 0.08, 0, 'wood');
        brick(theme.trim, sx + side * 0.23, wy, z + oz, 0.06, 0.08, 1.12, 0, 'wood');
      }
    }
  }

  // Quintal / detalhes ao redor (barris, caixotes, cercadinho baixo)
  if (!town) {
    const fx = x + (dx < 0 ? wide * 0.62 : -wide * 0.62);
    const fz = faceZ + face * 0.6;
    part(barrelGeo, 0x7b5638, fx, baseY + 0.41, fz, 1, 1, 1, 0, 'wood');
    brick(0x8a6442, fx + 0.72, baseY + 0.34, fz - face * 0.4, 0.68, 0.68, 0.68, 0.3, 'wood');
    // Cerca curta lateral
    for (let i = 0; i < 3; i++) {
      const postZ = z - deep * 0.4 + i * 2.2;
      brick(theme.trim, x + (dx < 0 ? 1 : -1) * (wide * 0.5 + 1.8), baseY + 0.5, postZ, 0.14, 1.0, 0.14, 0, 'wood');
    }
    brick(theme.porch, x + (dx < 0 ? 1 : -1) * (wide * 0.5 + 1.8), baseY + 0.72, z - deep * 0.4 + 2.2, 0.09, 0.12, 4.5, 0, 'wood');
  }

  return {
    x, z,
    halfW: wide / 2 + (hasAnnex ? 1.2 : 0.15),
    halfD: deep / 2 + (tile.biome === 'coast' ? 1.1 : 0.2),
    height: raised + height + theme.pitch,
    chimneys
  };
}
