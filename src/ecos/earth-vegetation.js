import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function ensureNonIndexedWithColors(geo, colorFn) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    colorFn(c, pos.getX(i), pos.getY(i), pos.getZ(i), i);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  // Remove UVs if mixed parts differ so mergeGeometries never rejects.
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}

function combine(parts) {
  const geometry = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  geometry.computeVertexNormals();
  return geometry;
}

function shadeCrown(y, minY, maxY, x, z, rScale = 0.55) {
  const t = Math.max(0, Math.min(1, (y - minY) / Math.max(0.001, maxY - minY)));
  const radial = Math.min(1, Math.hypot(x, z) / rScale);
  // Base interna mais fria/escura; topo e bordas mais quentes/iluminadas pelo sol.
  const ao = 0.48 + t * 0.42 + radial * 0.14;
  return Math.max(0.38, Math.min(1.12, ao));
}

// Pinheiro exuberante em 6 camadas irregulares com sombreamento vertical e pontas orgânicas.
function buildPineCanopy() {
  const tiers = [
    { r: 0.56, h: 0.34, y: -0.28, sides: 10, ang: 0.12, droop: 0.05 },
    { r: 0.49, h: 0.35, y: -0.11, sides: 10, ang: 0.45, droop: 0.04 },
    { r: 0.41, h: 0.35, y: 0.06, sides: 9, ang: -0.22, droop: 0.03 },
    { r: 0.32, h: 0.33, y: 0.22, sides: 9, ang: 0.58, droop: 0.025 },
    { r: 0.22, h: 0.29, y: 0.37, sides: 8, ang: -0.14, droop: 0.015 },
    { r: 0.12, h: 0.25, y: 0.50, sides: 7, ang: 0.31, droop: 0.0 }
  ];
  const parts = tiers.map(({ r, h, y, sides, ang, droop }) => {
    const c = new THREE.ConeGeometry(r, h, sides, 1);
    const pos = c.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      if (py < 0) {
        const theta = Math.atan2(pz, px);
        const jag = 1 + 0.14 * Math.sin(theta * sides * 0.5 + ang * 4);
        pos.setX(i, px * jag);
        pos.setZ(i, pz * jag);
        pos.setY(i, py - droop * (0.5 + 0.5 * Math.cos(theta * 3)));
      }
    }
    c.rotateY(ang);
    c.translate(0, y, 0);
    const out = ensureNonIndexedWithColors(c, (col, vx, vy, vz) => {
      const ao = shadeCrown(vy, -0.46, 0.63, vx, vz, r + 0.1);
      // Leve variação fria nas sombras e toque mais amarelado no topo.
      const warm = Math.max(0, Math.min(1, (vy + 0.46) / 1.09));
      col.setRGB(ao * (0.94 + warm * 0.1), ao * (0.98 + warm * 0.06), ao * (1.0 - warm * 0.08));
    });
    c.dispose();
    return out;
  });
  return combine(parts);
}

// Copa frondosa orgânica com 7 sub-copas assimétricas e sombreado interno.
function buildBroadCanopy() {
  const lobes = [
    [0, 0.19, -0.02, 0.88, 0.72, 0.86, 0.2],
    [-0.31, -0.02, 0.11, 0.64, 0.56, 0.62, 1.1],
    [0.31, 0.0, -0.09, 0.68, 0.58, 0.64, 2.3],
    [0.06, -0.14, 0.30, 0.60, 0.48, 0.58, 0.7],
    [-0.14, -0.11, -0.31, 0.58, 0.46, 0.56, 1.9],
    [0.19, 0.28, 0.14, 0.52, 0.44, 0.50, 2.8],
    [-0.20, 0.24, -0.15, 0.50, 0.42, 0.48, 0.4]
  ];
  const parts = lobes.map(([x, y, z, sx, sy, sz, rot]) => {
    const g = new THREE.IcosahedronGeometry(0.5, 1);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      const n = 1 + 0.12 * Math.sin(px * 9 + rot) * Math.cos(pz * 8 - rot * 0.5) + 0.06 * Math.sin(py * 11);
      pos.setXYZ(i, px * n, py * n, pz * n);
    }
    g.scale(sx, sy, sz);
    g.rotateY(rot);
    g.translate(x, y, z);
    const out = ensureNonIndexedWithColors(g, (col, vx, vy, vz) => {
      const ao = shadeCrown(vy, -0.38, 0.54, vx, vz, 0.55);
      const top = Math.max(0, Math.min(1, (vy + 0.38) / 0.92));
      col.setRGB(ao * (0.93 + top * 0.14), ao * (0.97 + top * 0.08), ao * (0.96 - top * 0.10));
    });
    g.dispose();
    return out;
  });
  return combine(parts);
}

// Arbusto denso de 5 lóbulos com gradiente vertical suave.
function buildShrubCanopy() {
  const lobes = [
    [0, 0.26, 0, 0.72, 0.60, 0.62],
    [-0.28, 0.19, 0.14, 0.52, 0.44, 0.48],
    [0.26, 0.18, -0.16, 0.56, 0.46, 0.50],
    [-0.12, 0.17, -0.24, 0.44, 0.38, 0.42],
    [0.18, 0.20, 0.22, 0.46, 0.40, 0.44]
  ];
  const parts = lobes.map(([x, y, z, sx, sy, sz]) => {
    const g = new THREE.IcosahedronGeometry(0.5, 1);
    g.scale(sx, sy, sz).translate(x, y, z);
    const out = ensureNonIndexedWithColors(g, (col, vx, vy, vz) => {
      const ao = shadeCrown(vy, 0.0, 0.56, vx, vz, 0.45);
      col.setRGB(ao, ao * 1.02, ao * 0.92);
    });
    g.dispose();
    return out;
  });
  return combine(parts);
}

// Tronco com raízes alargadas (sapopembas), afilamento natural e leve curvatura orgânica.
function buildTreeTrunk() {
  const geo = new THREE.CylinderGeometry(0.22, 0.42, 1, 9, 5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = y + 0.5; // 0 na base, 1 no topo
    const theta = Math.atan2(z, x);
    // Sapopembas fortes na base abrindo no chão.
    const rootFlare = Math.pow(Math.max(0, 1 - t / 0.28), 2.1);
    const buttress = 1 + rootFlare * (0.55 + 0.45 * Math.cos(theta * 5));
    // Leve curva natural do fuste.
    const bendX = Math.sin(t * Math.PI) * 0.055;
    const bendZ = Math.sin(t * Math.PI * 1.15 + 0.8) * 0.03;
    // Afilamento extra próximo ao topo.
    const taper = 1 - 0.14 * t * t;
    pos.setXYZ(i, x * buttress * taper + bendX, y, z * buttress * taper + bendZ);
  }
  geo.computeVertexNormals();
  return geo;
}

// Galhos principais que se abrem sob as copas frondosas (visíveis ao olhar para cima).
function buildBranchCrown() {
  const parts = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + (i % 2) * 0.22;
    const len = 0.52 + (i % 3) * 0.08;
    const limb = new THREE.CylinderGeometry(0.05, 0.14, len, 6);
    limb.translate(0, len * 0.46, 0);
    limb.rotateZ(0.68 + (i % 2) * 0.14);
    limb.rotateY(a);
    parts.push(limb);
  }
  const geo = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  geo.computeVertexNormals();
  return geo;
}

// Árvore seca / queimada dramática para Brasa Negra e encostas rochosas.
function buildDeadTree() {
  const parts = [];
  const main = new THREE.CylinderGeometry(0.10, 0.46, 1, 7, 4);
  const pos = main.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = y + 0.5;
    const flare = 1 + Math.pow(Math.max(0, 1 - t / 0.24), 2) * 0.7;
    pos.setXYZ(i, x * flare + Math.sin(t * 3.1) * 0.14, y, z * flare + Math.cos(t * 2.4) * 0.08);
  }
  main.translate(0, 0.5, 0);
  parts.push(main);
  const branches = [
    [0.62, 0.36, 0.85, 0.2, 0.04, 0.11],
    [0.72, 0.32, -0.78, 2.3, 0.035, 0.095],
    [0.54, 0.28, 0.92, 4.1, 0.035, 0.09],
    [0.84, 0.24, 0.52, 1.4, 0.028, 0.07],
    [0.82, 0.20, -0.58, 3.6, 0.025, 0.065]
  ];
  for (const [by, len, tilt, yaw, rTop, rBot] of branches) {
    const b = new THREE.CylinderGeometry(rTop, rBot, len, 5);
    b.translate(0, len * 0.48, 0);
    b.rotateZ(tilt);
    b.rotateY(yaw);
    b.translate(0, by, 0);
    parts.push(b);
  }
  const geo = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  geo.computeVertexNormals();
  return geo;
}

// Toco cortado com raiz alargada para clareiras e beiras de estrada.
function buildStumpGeo() {
  const g = new THREE.CylinderGeometry(0.42, 0.64, 1, 9, 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y < 0) {
      const th = Math.atan2(z, x);
      const flare = 1 + 0.22 * Math.cos(th * 5);
      pos.setXYZ(i, x * flare, y, z * flare);
    }
  }
  g.translate(0, 0.5, 0);
  g.computeVertexNormals();
  return g;
}

// Tapete raso de folhas/pétalas caídas sob árvores frondosas e floridas.
function buildFallenLeavesDisc() {
  const g = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 1; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const th = Math.atan2(z, x);
    const mod = 0.86 + 0.16 * Math.sin(th * 3) + 0.1 * Math.cos(th * 5);
    pos.setXYZ(i, x * mod, 0.03 + 0.01 * Math.sin(th * 4), z * mod);
  }
  g.computeVertexNormals();
  return g;
}

// Palmeiras com 10 frondes curvas em 3 segmentos e gradiente de cor do talo até a ponta.
function palmLeaves() {
  const vertices = [];
  const colors = [];
  const inner = new THREE.Color(0x3a6434);
  const outer = new THREE.Color(0x8bb056);
  const fronds = 10;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + (i % 2) * 0.12;
    const dx = Math.cos(a), dz = Math.sin(a);
    const sx = -dz, sz = dx;
    const droopMod = i % 2 === 0 ? 1.0 : 0.72;
    const segs = [
      { r: 0.0, y: 0.02, w: 0.04, t: 0.0 },
      { r: 0.34, y: 0.24 * droopMod, w: 0.14, t: 0.35 },
      { r: 0.68, y: 0.12 * droopMod - 0.06, w: 0.13, t: 0.72 },
      { r: 1.04, y: -0.34 * droopMod - 0.08, w: 0.0, t: 1.0 }
    ];
    for (let s = 0; s < segs.length - 1; s++) {
      const p0 = segs[s], p1 = segs[s + 1];
      const l0 = [dx * p0.r - sx * p0.w, p0.y, dz * p0.r - sz * p0.w];
      const r0 = [dx * p0.r + sx * p0.w, p0.y, dz * p0.r + sz * p0.w];
      const l1 = [dx * p1.r - sx * p1.w, p1.y, dz * p1.r - sz * p1.w];
      const r1 = [dx * p1.r + sx * p1.w, p1.y, dz * p1.r + sz * p1.w];
      const c0 = inner.clone().lerp(outer, p0.t).toArray();
      const c1 = inner.clone().lerp(outer, p1.t).toArray();
      vertices.push(...l0, ...l1, ...r0, ...r0, ...l1, ...r1);
      colors.push(...c0, ...c1, ...c0, ...c0, ...c1, ...c1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function blades(shape, rootHex = 0x3f6532, midHex = 0x7ea64a, tipHex = 0xdee492) {
  const vertices = [];
  const colors = [];
  const root = new THREE.Color(rootHex);
  const midC = new THREE.Color(midHex);
  const tip = new THREE.Color(tipHex);
  const rArr = root.toArray();
  const mArr = midC.toArray();
  const tArr = tip.toArray();
  for (const [x, z, height, width, bend, angle] of shape) {
    const sine = Math.sin(angle), cosine = Math.cos(angle);
    const left = [x - cosine * width, 0, z - sine * width];
    const right = [x + cosine * width, 0, z + sine * width];
    const mid = [x + sine * bend * .38, height * .56, z - cosine * bend * .38];
    const midL = [mid[0] - cosine * width * .58, mid[1], mid[2] - sine * width * .58];
    const midR = [mid[0] + cosine * width * .58, mid[1], mid[2] + sine * width * .58];
    const apex = [x + sine * bend, height, z - cosine * bend];
    vertices.push(...left, ...right, ...midR, ...left, ...midR, ...midL, ...midL, ...midR, ...apex);
    colors.push(
      ...rArr, ...rArr, ...mArr,
      ...rArr, ...mArr, ...mArr,
      ...mArr, ...mArr, ...tArr
    );
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Tufo de flores silvestres: folhas baixas + 3 hastes com pequenas pétalas.
function buildWildflowerClump() {
  const parts = [];
  const leafGeo = blades([
    [-.08, -.06, .34, .052, .12, .4],
    [.1, -.04, .32, .05, .14, 2.1],
    [.0, .1, .36, .048, .12, -1.1]
  ], 0x3b6332, 0x628c45, 0x89aa52);
  parts.push(leafGeo);

  const heads = [
    [-.14, .44, -.06, .11, 0.3],
    [.13, .52, .08, .12, -0.4],
    [.02, .48, -.16, .10, 0.9]
  ];
  for (const [hx, hy, hz, r, yaw] of heads) {
    const stem = new THREE.CylinderGeometry(0.012, 0.018, hy, 4);
    stem.translate(hx, hy * 0.5, hz);
    parts.push(ensureNonIndexedWithColors(stem, (c) => c.setHex(0x4b7438)));
    stem.dispose();

    const petals = new THREE.CylinderGeometry(r, r * 0.25, 0.055, 6);
    petals.rotateZ(0.18 * Math.sin(yaw));
    petals.rotateY(yaw);
    petals.translate(hx, hy + 0.02, hz);
    parts.push(ensureNonIndexedWithColors(petals, (c, vx, vy, vz) => {
      const dist = Math.hypot(vx - hx, vz - hz);
      // Miolo quente branco-amarelado, bordas claras para receber instanceColor vibrante.
      if (dist < r * 0.42) c.setRGB(1.0, 0.94, 0.62);
      else c.setRGB(1.0, 1.0, 1.0);
    }));
    petals.dispose();
  }
  return combine(parts);
}

// Tapete baixo de trevos/folhas largas para bordas de sombra e barrancos úmidos.
function buildCloverPatch() {
  const parts = [];
  const leaves = [
    [0, 0.14, 0, 0.34, 0.14, 0.30, 0],
    [-0.24, 0.11, 0.16, 0.26, 0.12, 0.24, 1.1],
    [0.24, 0.12, -0.14, 0.28, 0.12, 0.25, 2.2],
    [-0.12, 0.10, -0.22, 0.22, 0.11, 0.20, 0.7],
    [0.16, 0.13, 0.22, 0.24, 0.12, 0.22, 2.8]
  ];
  for (const [x, y, z, sx, sy, sz, rot] of leaves) {
    const g = new THREE.IcosahedronGeometry(0.5, 1);
    g.scale(sx, sy, sz).rotateY(rot).translate(x, y, z);
    parts.push(ensureNonIndexedWithColors(g, (col, vx, vy, vz) => {
      const ao = shadeCrown(vy, 0.02, 0.24, vx, vz, 0.35);
      col.setRGB(ao * 0.90, ao * 1.05, ao * 0.85);
    }));
    g.dispose();
  }
  return combine(parts);
}

export const pineCanopy = buildPineCanopy();
export const broadCanopy = buildBroadCanopy();
export const shrubCanopy = buildShrubCanopy();
export const treeTrunk = buildTreeTrunk();
export const branchCrown = buildBranchCrown();
export const deadTreeGeo = buildDeadTree();
export const stumpGeo = buildStumpGeo();
export const fallenLeavesDisc = buildFallenLeavesDisc();
export const palmCanopy = palmLeaves();
export const wildflowerClump = buildWildflowerClump();
export const cloverPatch = buildCloverPatch();

// Gramado cheio com 9 lâminas curvas em alturas variadas e gradiente raiz -> ponta dourada.
export const grassClump = blades([
  [-.18, -.10, .58, .062, .20, .65],
  [.14, -.16, .46, .064, .18, 2.15],
  [.0, .09, .74, .056, .18, -.68],
  [-.24, .14, .42, .052, .22, 1.48],
  [.21, .13, .56, .060, .25, -2.05],
  [-.06, -.22, .64, .050, .16, 1.12],
  [.08, .22, .48, .054, .21, -.18],
  [-.28, -.03, .36, .048, .17, 2.75],
  [.27, -.05, .62, .054, .24, -1.25]
]);

// Capim alto de prado (plumas ondulantes de 0.85-1.32 m).
export const tallGrassClump = blades([
  [-.16, -.10, 1.12, .055, .36, .52],
  [.14, -.12, 1.28, .052, .42, 2.04],
  [.0, .12, 1.05, .058, .34, -.78],
  [-.22, .11, .92, .048, .30, 1.62],
  [.20, .14, 1.22, .052, .40, -2.2],
  [-.04, -.20, 1.34, .048, .44, 1.0],
  [.08, .02, .88, .054, .28, -.25]
], 0x4b6e32, 0x8fad4e, 0xe8d98c);

// Juncos altos e esguios (7 hastes) nas margens de rios e lagos.
export const reedClump = blades([
  [-.22, .09, .86, .036, .20, .86],
  [.14, .01, 1.18, .036, .23, -.7],
  [.05, -.16, 1.42, .044, .12, 2.5],
  [-.06, .12, 1.24, .038, .16, 1.54],
  [.20, .13, .98, .034, .18, -.15],
  [-.14, -.15, 1.32, .040, .15, 2.05],
  [.02, .04, 1.08, .036, .19, .35]
], 0x416635, 0x7a9e4e, 0xd8d388);

const meadowDark = new THREE.Color(0x5b8444);
const meadowMid = new THREE.Color(0x80ab52);
const meadowLight = new THREE.Color(0xb8ce6e);

// O padrão usa posição global para continuar na junção de dois setores.
export function meadowTonalMix(x, z) {
  const broad = Math.sin(x * .056 + z * .018) * Math.cos(z * .077);
  const local = Math.cos(x * .25 - z * .16) * Math.sin(z * .23 + x * .11);
  return Math.max(0, Math.min(1, .53 + .25 * broad + .17 * local));
}

export function meadowColor(color, x, z) {
  const m = meadowTonalMix(x, z);
  if (m < 0.55) return color.copy(meadowDark).lerp(meadowMid, m / 0.55);
  return color.copy(meadowMid).lerp(meadowLight, (m - 0.55) / 0.45);
}

