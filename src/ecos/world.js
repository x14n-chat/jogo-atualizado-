import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  TRAM_DOCK_VESPERA, TRAM_DOCK_MAREVIA, tramPoint, tramTangent, headingYaw
} from './travel.js';
import { createPlanicie } from './planicie.js';
import {
  GROUND_Y, GROUND_START, PLANICIE_BOUNDS, PORTAL, groundHeightAt, groundBlocked, zoneAt
} from './terrain.js';

// Véspera e Marévia: cidades flutuantes ligadas por bondes e círculos de travessia.
// Geometria 100% procedural, materiais compartilhados e sem arquivos externos.
const TAU = Math.PI * 2;

export const PLAYER_START = Object.freeze({ x: 0, z: 28 });
export const CHECKPOINT = Object.freeze({ x: 0, z: -78 });
export const EXIT_POINT = Object.freeze({ x: 0, z: -126, radius: 3.4 });
export const BOSS_CORE = Object.freeze({ x: 0, z: -101 });
export const BOSS_PEDESTALS = Object.freeze([{ x: 6.5, z: -105 }, { x: -6.5, z: -105 }, { x: 0, z: -93 }]);

// Pontos da demonstração de travessia.
export const VESPERA_CIRCLE = Object.freeze({
  x: 13, z: -9, radius: 3.3,
  // Quem chega pelo círculo já fica de frente para a borda leste da ilha:
  // dali se abrem o moinho, o rio e a estrada da Planície lá embaixo.
  arrival: { x: 13, z: -9 }, target: { x: 74, z: 25 }
});
export const STATION_VESPERA = Object.freeze({
  x: 33, z: 10, radius: 3.4,
  arrival: { x: 33, z: 10 }, target: { x: 0, z: 2.5 }
});
export const MAREVIA_CENTER = Object.freeze({ x: -62, z: -148, r: 26 });
export const MAREVIA_CIRCLE = Object.freeze({
  x: -48, z: -158, radius: 3.6,
  arrival: { x: -48, z: -158 }, target: { x: -80, z: -138 }
});
export const STATION_MAREVIA = Object.freeze({
  x: -37, z: -148, radius: 3.4,
  arrival: { x: -39, z: -148 }, target: { x: -80, z: -138 }
});
export const ENEMY_SPAWNS = Object.freeze([
  { id: 'p1', type: 'sentinel', x: 8, z: -12 },
  { id: 'p2', type: 'crystal', x: -9, z: -1 },
  { id: 'g1', type: 'sentinel', x: -6, z: -44 },
  { id: 'g2', type: 'crystal', x: 7, z: -50 },
  { id: 'g3', type: 'crystal', x: 3, z: -63 }
]);

// Postos na Planície: guardam a estrada entre a chegada, a vila, os campos e
// a subida da Colina — sempre fora da vila e longe dos portais.
export const ENEMY_SPAWNS_GROUND = Object.freeze([
  { id: 'pg1', type: 'crystal', x: 10, z: 84 },
  { id: 'pg2', type: 'sentinel', x: 9, z: 64 },
  { id: 'pg3', type: 'crystal', x: 28, z: 22 },
  { id: 'pg4', type: 'sentinel', x: 44, z: 16 },
  { id: 'pg5', type: 'crystal', x: 60, z: 12 },
  { id: 'pg6', type: 'sentinel', x: 52, z: -36 },
  { id: 'pg7', type: 'crystal', x: 30, z: -75 }
]);
export const ECHO_SPOTS = Object.freeze({
  patio: { x: 0, z: -8 },
  mirante: { x: -36, z: -59 },
  ambar: { x: 37, z: -54 }
});

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const M = {
  stone: new THREE.MeshStandardMaterial({ color: 0x8a7a68, roughness: .92 }),
  stoneDark: new THREE.MeshStandardMaterial({ color: 0x4a4137, roughness: 1 }),
  stoneLight: new THREE.MeshStandardMaterial({ color: 0xb3a084, roughness: .82 }),
  stoneWarm: new THREE.MeshStandardMaterial({ color: 0xc7b08c, roughness: .8 }),
  moss: new THREE.MeshStandardMaterial({ color: 0x5c7a48, roughness: 1 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x5f8248, roughness: 1 }),
  goldLeaf: new THREE.MeshStandardMaterial({ color: 0xd9a13e, roughness: .78, emissive: 0x5a2f08, emissiveIntensity: .18 }),
  goldLeaf2: new THREE.MeshStandardMaterial({ color: 0xc47f2e, roughness: .8, emissive: 0x5a2f08, emissiveIntensity: .12 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x5a3b26, roughness: .9 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x38251a, roughness: .95 }),
  copper: new THREE.MeshStandardMaterial({ color: 0xae7a4c, metalness: .55, roughness: .42 }),
  copperDark: new THREE.MeshStandardMaterial({ color: 0x654833, metalness: .4, roughness: .6 }),
  patina: new THREE.MeshStandardMaterial({ color: 0x5f8f7c, metalness: .35, roughness: .6 }),
  terracotta: new THREE.MeshStandardMaterial({ color: 0xa85e3f, roughness: .85 }),
  turquoise: new THREE.MeshStandardMaterial({ color: 0x74e6ea, emissive: 0x1f9fb8, emissiveIntensity: 1.1, roughness: .4 }),
  rim: new THREE.MeshBasicMaterial({ color: 0x7fdbe2, transparent: true, opacity: .45 }),
  rimWarm: new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: .42 }),
  rail: new THREE.MeshBasicMaterial({ color: 0x7ff0ff, transparent: true, opacity: .5 }),
  amberGlow: new THREE.MeshBasicMaterial({ color: 0xffc36b, transparent: true, opacity: .55 }),
  darkGlass: new THREE.MeshStandardMaterial({ color: 0x1c2c33, roughness: .35, metalness: .2 }),
  water: new THREE.MeshStandardMaterial({
    color: 0x3f8f9c, emissive: 0x0d3740, emissiveIntensity: .5,
    transparent: true, opacity: .72, roughness: .18, metalness: .3
  }),
  waterfall: new THREE.MeshBasicMaterial({
    color: 0xbfeaf1, transparent: true, opacity: .26, depthWrite: false, side: THREE.DoubleSide
  }),
  cloud: new THREE.MeshBasicMaterial({
    color: 0xffe3c9, transparent: true, opacity: .24, depthWrite: false, fog: true
  }),
  cloudDeep: new THREE.MeshBasicMaterial({
    color: 0xd9b7a2, transparent: true, opacity: .32, depthWrite: false, fog: true
  }),
  farCity: new THREE.MeshBasicMaterial({ color: 0x9d7f72, fog: false }),
  farCityDim: new THREE.MeshBasicMaterial({ color: 0xb08f7d, fog: false }),
  farLight: new THREE.MeshBasicMaterial({ color: 0xffd79a, transparent: true, opacity: .8, fog: false })
};

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}

function flatten(m) { m.rotation.x = -Math.PI / 2; return m; }

export function createEcosWorld(scene) {
  const root = new THREE.Group();
  scene.add(root);

  const world = {
    half: 220,
    area: 'sky',
    circles: [],
    boxes: [],
    walk: { discs: [], rects: [] },
    ground: null,
    groundCircles: [],
    groundBoxes: []
  };
  const discs = world.walk.discs;
  const rects = world.walk.rects;

  // Isômeros compartilhados.
  const geos = {
    pillar: new THREE.CylinderGeometry(.55, .7, 2.6, 10),
    crate: new THREE.BoxGeometry(1.4, 1.1, 1.4),
    rock: new THREE.DodecahedronGeometry(.5, 0),
    post: new THREE.CylinderGeometry(.09, .12, 2.8, 8)
  };

  function addRock(x, z, s = 1, mat = M.stone) {
    const r = mesh(geos.rock, mat, x, .28 * s, z);
    r.scale.setScalar(s);
    r.rotation.set(s * .7, s * 2.1, s * 1.3);
    r.castShadow = true;
    root.add(r);
  }

  // --- Ilhas ----------------------------------------------------------------
  function buildIsland(x, z, r, edge = M.rim) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const top = mesh(new THREE.CylinderGeometry(r, r * .96, 1.4, 56), M.stone, 0, -.7, 0);
    top.receiveShadow = true;
    g.add(top);
    const under = mesh(new THREE.ConeGeometry(r * .96, 7, 56, 1), M.stoneDark, 0, -4.9, 0);
    under.rotation.x = Math.PI;
    g.add(under);
    const rim = mesh(new THREE.TorusGeometry(r - .12, .075, 8, 72), edge, 0, .03, 0);
    rim.rotation.x = -Math.PI / 2;
    g.add(rim);
    root.add(g);
    return g;
  }

  // Pátio → Jardim → Santuário
  buildIsland(0, 0, 21);
  buildIsland(0, -54, 20);
  buildIsland(0, -101, 16);
  // Marévia, a cidade dos canais, ocupa o plano médio a sudoeste.
  buildIsland(MAREVIA_CENTER.x, MAREVIA_CENTER.z, MAREVIA_CENTER.r, M.rimWarm);

  discs.push({ x: 0, z: 0, r: 21 });
  discs.push({ x: 0, z: -54, r: 20 });
  discs.push({ x: 0, z: -101, r: 16 });
  discs.push({ x: MAREVIA_CENTER.x, z: MAREVIA_CENTER.z, r: MAREVIA_CENTER.r });

  // Musgo espalhado nas ilhas.
  const rand = seeded(7);
  for (const [cx, cz, cr] of [[0, 0, 21], [0, -54, 20], [0, -101, 16]]) {
    for (let i = 0; i < 9; i++) {
      const a = rand() * TAU, d = Math.sqrt(rand()) * (cr - 3.5);
      const patch = mesh(new THREE.IcosahedronGeometry(1.5, 0), M.moss, cx + Math.cos(a) * d, .02, cz + Math.sin(a) * d);
      patch.scale.set(1 + rand() * .8, .05, 1 + rand() * .8);
      patch.rotation.y = rand() * TAU;
      root.add(patch);
    }
  }

  // --- Passarelas -----------------------------------------------------------
  function buildWalkway(cx, cz, width, length, along = 'z', mat = M.stone) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const w = width, l = length;
    const floor = along === 'z'
      ? mesh(new THREE.BoxGeometry(w, .32, l), mat, 0, -.16, 0)
      : mesh(new THREE.BoxGeometry(l, .32, w), mat, 0, -.16, 0);
    floor.receiveShadow = true;
    g.add(floor);
    const railGeo = along === 'z' ? new THREE.BoxGeometry(.22, .46, l) : new THREE.BoxGeometry(l, .46, .22);
    for (const side of [-1, 1]) {
      const rail = mesh(railGeo, M.copperDark, along === 'z' ? side * (w / 2 - .12) : 0, .3, along === 'z' ? 0 : side * (w / 2 - .12));
      g.add(rail);
      const strip = mesh(
        along === 'z' ? new THREE.BoxGeometry(.05, .05, l - .4) : new THREE.BoxGeometry(l - .4, .05, .05),
        M.rail, along === 'z' ? side * (w / 2 - .3) : 0, .56, along === 'z' ? 0 : side * (w / 2 - .3)
      );
      g.add(strip);
    }
    root.add(g);
    return g;
  }

  // Ponte do Pátio (z -19.8 .. -34.2)
  buildWalkway(0, -27, 6, 14.4, 'z');
  rects.push({ x: 0, z: -27, halfW: 3, halfD: 7.2 });

  // Passarela oeste até o mirante + laço de volta.
  buildWalkway(-25, -54, 4.4, 16.4, 'x');
  rects.push({ x: -25, z: -54, halfW: 8.2, halfD: 2.2 });
  buildWalkway(-35.25, -58.5, 5.5, 7, 'z');
  rects.push({ x: -35.25, z: -58.5, halfW: 2.75, halfD: 3.5 });
  buildWalkway(-25.5, -62, 4.4, 19, 'x');
  rects.push({ x: -25.5, z: -62, halfW: 9.5, halfD: 2.2 });

  // Plataforma do mirante.
  {
    const g = new THREE.Group();
    g.position.set(-36, 0, -56);
    const top = mesh(new THREE.CylinderGeometry(6.4, 6.2, 1.2, 40), M.stone, 0, -.6, 0);
    top.receiveShadow = true;
    g.add(top);
    const under = mesh(new THREE.ConeGeometry(6.2, 5, 40), M.stoneDark, 0, -3.7, 0);
    under.rotation.x = Math.PI;
    g.add(under);
    const rim = mesh(new THREE.TorusGeometry(6.28, .07, 8, 56), M.rim, 0, .03, 0);
    rim.rotation.x = -Math.PI / 2;
    g.add(rim);
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * .95 + i * .27;
      const post = mesh(new THREE.CylinderGeometry(.07, .09, 1.0, 6), M.copperDark, Math.cos(a) * 5.9, .5, Math.sin(a) * 5.9);
      g.add(post);
    }
    root.add(g);
    discs.push({ x: -36, z: -56, r: 6 });
  }

  // Alcova leste (além da ponte de âmbar).
  {
    const g = new THREE.Group();
    g.position.set(36, 0, -54);
    const top = mesh(new THREE.CylinderGeometry(5.6, 5.4, 1.1, 36), M.stone, 0, -.55, 0);
    top.receiveShadow = true;
    g.add(top);
    const under = mesh(new THREE.ConeGeometry(5.4, 4.5, 36), M.stoneDark, 0, -3.3, 0);
    under.rotation.x = Math.PI;
    g.add(under);
    root.add(g);
    discs.push({ x: 36, z: -54, r: 5.6 });
    // Arco de pedra da alcova.
    const arch = new THREE.Group();
    arch.position.set(39.4, 0, -54);
    for (const s of [-1, 1]) arch.add(mesh(new THREE.BoxGeometry(.7, 3.4, .7), M.stoneLight, 0, 1.7, s * 1.7));
    arch.add(mesh(new THREE.BoxGeometry(.8, .6, 4.6), M.stoneLight, 0, 3.5, 0));
    arch.rotation.y = Math.PI / 2;
    root.add(arch);
  }

  // --- Corredor de abertura -------------------------------------------------
  // Pedra escura, arcos quebrados e raízes. Ao sair, o céu recorta as três
  // profundidades: a praça, as ilhas do meio e a Torre do Horizonte.
  {
    const g = new THREE.Group();
    const floor = mesh(new THREE.BoxGeometry(5.4, .34, 13.2), M.stoneDark, 0, -.17, 27.1);
    floor.receiveShadow = true;
    g.add(floor);
    for (const s of [-1, 1]) {
      let z = 21.4;
      let i = 0;
      while (z < 33) {
        const h = 2.6 + ((i * 7 + (s > 0 ? 3 : 0)) % 5) * .34;
        const wall = mesh(new THREE.BoxGeometry(.72, h, 2.55), i % 2 ? M.stone : M.stoneDark, s * 2.78, h / 2, z);
        wall.castShadow = true;
        wall.receiveShadow = true;
        g.add(wall);
        if (i === 1 || i === 3) {
          const cap = mesh(new THREE.BoxGeometry(1.0, .4, 2.8), M.stone, s * 2.78, h + .18, z);
          cap.rotation.z = s * .05;
          g.add(cap);
        }
        z += 2.75;
        i++;
      }
      // Raízes atravessando o corredor.
      for (let r = 0; r < 3; r++) {
        const root = mesh(new THREE.CylinderGeometry(.09, .16, 6.4, 6), M.woodDark, 0, 3.05 + r * .16, 23 + r * 3.6);
        root.rotation.z = Math.PI / 2 + (r % 2 ? .1 : -.08);
        root.rotation.y = .18 * (r % 2 ? 1 : -1);
        g.add(root);
        for (let v = 0; v < 3; v++) {
          const vine = mesh(new THREE.CylinderGeometry(.028, .018, .9 + v * .5, 4), M.moss, -2 + v * 2, 2.65, 23.4 + r * 3.5 + v * .3);
          g.add(vine);
        }
      }
    }
    // Arcos: um íntegro, um tombado.
    for (const [az, tilt] of [[21.9, 0], [30.6, .22]]) {
      const arch = new THREE.Group();
      arch.position.set(0, 0, az);
      for (const s of [-1, 1]) {
        arch.add(mesh(new THREE.BoxGeometry(.9, 3.4, 1.0), M.stoneDark, s * 2.4, 1.7, 0));
      }
      const lintel = mesh(new THREE.BoxGeometry(5.6, .72, 1.0), M.stoneDark, 0, 3.55, 0);
      lintel.rotation.z = tilt;
      lintel.position.y = 3.55 - Math.abs(tilt) * 1.2;
      arch.add(lintel);
      arch.add(mesh(new THREE.BoxGeometry(1.2, .5, 1.1), M.stone, tilt ? -2.1 : 2.1, 4.25, 0));
      g.add(arch);
    }
    // Teto parcial: frestas de céu entre as lajes.
    for (const [tz, tw, rot] of [[23.4, 1.7, .04], [26.8, 1.5, -.05], [30.2, 1.6, .03]]) {
      const slab = mesh(new THREE.BoxGeometry(2.4, .22, tw), M.stoneDark, .9, 3.95, tz);
      slab.rotation.z = rot;
      slab.castShadow = true;
      g.add(slab);
    }
    // Degraus soltos na saída.
    for (let i = 0; i < 3; i++) {
      g.add(mesh(new THREE.BoxGeometry(4.6, .12, .7), M.stone, 0, .05 + i * .015, 20.4 + i * .62));
    }
    root.add(g);
    rects.push({ x: 0, z: 27.1, halfW: 2.35, halfD: 6.6 });
  }

  // --- Pátio das Lanternas ---------------------------------------------------
  // Anéis de cobre na praça.
  for (const [ri, ro] of [[6.4, 6.6], [13.4, 13.65]]) {
    const ring = mesh(new THREE.RingGeometry(ri, ro, 72), M.copper, 0, .02, 0);
    ring.rotation.x = -Math.PI / 2;
    root.add(ring);
  }

  // Bússola de Véspera.
  const compass = new THREE.Group();
  compass.position.set(0, 0, 2.5);
  compass.add(mesh(new THREE.CylinderGeometry(1.15, 1.35, .8, 24), M.stoneLight, 0, .4, 0));
  const compassRing = mesh(new THREE.TorusGeometry(1.3, .09, 10, 48), M.copper, 0, .84, 0);
  compassRing.rotation.x = -Math.PI / 2;
  compass.add(compassRing);
  const needle = new THREE.Group();
  needle.position.y = .92;
  const needleBody = mesh(new THREE.BoxGeometry(.16, .05, 2.3), M.copper, 0, 0, 0);
  needle.add(needleBody);
  needle.add(mesh(new THREE.ConeGeometry(.18, .5, 6), M.turquoise, 0, 0, -1.32));
  needle.rotation.y = -2.4;
  compass.add(needle);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    compass.add(mesh(new THREE.ConeGeometry(.1, .28, 4), M.copperDark, Math.cos(a) * 1.52, .06, Math.sin(a) * 1.52));
  }
  root.add(compass);
  world.circles.push({ x: 0, z: 2.5, radius: 1.25 });

  // Lanternas do pátio (apagam com a queda da luz, acendem com o primeiro eco).
  const lanterns = [];
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8 + Math.PI / 8;
    const x = Math.cos(a) * 15, z = Math.sin(a) * 15;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const post = mesh(geos.post, M.copperDark, 0, 1.4, 0);
    post.castShadow = true;
    g.add(post);
    g.add(mesh(new THREE.CylinderGeometry(.34, .2, .12, 8), M.copper, 0, 2.82, 0));
    const cage = mesh(new THREE.BoxGeometry(.4, .56, .4), M.darkGlass, 0, 2.5, 0);
    g.add(cage);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0x9fe9f0, emissive: 0x35d7e8, emissiveIntensity: .06, roughness: .3
    });
    const orb = mesh(new THREE.SphereGeometry(.17, 10, 8), orbMat, 0, 2.5, 0);
    g.add(orb);
    g.add(mesh(new THREE.ConeGeometry(.34, .3, 4), M.copper, 0, 3.0, 0));
    root.add(g);
    lanterns.push({ orb, mat: orbMat, mix: 0, delay: 0, x, z, phase: a });
  }
  // Uma única luz para todo o pátio: cada PointLight encarece todos os pixels.
  const plazaLights = [new THREE.PointLight(0x5fe7ff, 0, 40, 1.5)];
  plazaLights[0].position.set(0, 5, -4);
  root.add(plazaLights[0]);

  // Colunas e caixotes para ensinar colisão.
  for (const [x, z] of [[7, -4], [-8, -6]]) {
    const p = mesh(geos.pillar, M.stoneLight, x, 1.3, z);
    p.castShadow = true;
    root.add(p);
    world.circles.push({ x, z, radius: .85 });
  }
  const crate = mesh(geos.crate, M.wood, 4.5, .55, 4.5);
  crate.rotation.y = .3;
  crate.castShadow = true;
  root.add(crate);
  world.boxes.push({ x: 4.5, z: 4.5, halfW: .8, halfD: .8, height: 1.1 });

  // Iara, a guardiã de memórias.
  const iara = new THREE.Group();
  iara.position.set(-6, 0, 6);
  iara.add(mesh(new THREE.CylinderGeometry(.16, .52, 1.5, 10), new THREE.MeshStandardMaterial({ color: 0x225b5c, roughness: .85 }), 0, .75, 0));
  iara.add(mesh(new THREE.SphereGeometry(.22, 12, 10), new THREE.MeshStandardMaterial({ color: 0xc9a98c, roughness: .8 }), 0, 1.66, 0));
  iara.add(mesh(new THREE.TorusGeometry(.24, .06, 8, 16, Math.PI * 1.2), new THREE.MeshStandardMaterial({ color: 0x2d4a3f, roughness: .9 }), 0, 1.74, 0));
  const staff = mesh(new THREE.CylinderGeometry(.035, .045, 2.1, 6), M.wood, .42, 1.05, .06);
  iara.add(staff);
  iara.add(mesh(new THREE.OctahedronGeometry(.13, 0), M.turquoise, .42, 2.16, .06));
  iara.rotation.y = .5;
  root.add(iara);

  // Braseiro de descanso: luz quente no pátio.
  {
    const brazier = new THREE.Group();
    brazier.position.set(-3, 0, 8);
    brazier.add(mesh(new THREE.CylinderGeometry(.5, .72, .7, 12), M.stoneLight, 0, .35, 0));
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xffd9a0, emissive: 0xff9d3c, emissiveIntensity: 1.6, roughness: .5
    });
    brazier.add(mesh(new THREE.ConeGeometry(.3, .5, 8), emberMat, 0, 1.0, 0));
    const warm = new THREE.PointLight(0xffb066, 3.2, 10, 1.8);
    warm.position.set(0, 1.5, 0);
    brazier.add(warm);
    root.add(brazier);
    world.circles.push({ x: -3, z: 8, radius: .62 });
  }

  // --- Bandeiras e árvores douradas -----------------------------------------
  const flags = [];
  const goldTrees = [];
  function makeFlag(x, z, color, height = 3.1) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const pole = mesh(new THREE.CylinderGeometry(.05, .075, height, 6), M.copperDark, 0, height / 2, 0);
    pole.castShadow = true;
    g.add(pole);
    g.add(mesh(new THREE.SphereGeometry(.08, 8, 6), M.copper, 0, height + .03, 0));
    const clothMat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const cloth = mesh(new THREE.PlaneGeometry(1.0, .58, 6, 2), clothMat, .52, height - .3, 0);
    g.add(cloth);
    root.add(g);
    flags.push({ cloth, phase: x * .4 + z * .23, base: (x + z) * .05 });
    world.circles.push({ x, z, radius: .22 });
  }
  for (const [x, z, c] of [
    [-16.5, 9, 0xc4663c], [16, 10.5, 0xe0b45a], [-18, -11, 0x4f7d5c],
    [17.6, -2, 0xc4663c], [-12.5, -15.5, 0xe0b45a], [11, 16.5, 0x4f7d5c]
  ]) makeFlag(x, z, c);

  function makeGoldTree(x, z, scale = 1) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const trunk = mesh(new THREE.CylinderGeometry(.24 * scale, .42 * scale, 2.6 * scale, 8), M.wood, 0, 1.3 * scale, 0);
    trunk.castShadow = true;
    g.add(trunk);
    const crown = new THREE.Group();
    crown.position.y = 3.0 * scale;
    for (const [bx, by, bz, br, mat] of [
      [0, .8, 0, 1.55, M.goldLeaf], [1.05, .35, .4, 1.0, M.goldLeaf2],
      [-.95, .45, -.5, 1.05, M.goldLeaf], [.2, .1, 1.0, .95, M.goldLeaf2],
      [-.3, 1.0, -.8, .85, M.goldLeaf]
    ]) {
      const blob = mesh(new THREE.IcosahedronGeometry(br * scale, 1), mat, bx * scale, by * scale, bz * scale);
      blob.scale.y = .7;
      blob.castShadow = true;
      crown.add(blob);
    }
    g.add(crown);
    root.add(g);
    goldTrees.push({ crown, phase: x * .17 + z * .11 });
    world.circles.push({ x, z, radius: .5 * scale });
  }
  makeGoldTree(-17, 2, 1.05);
  makeGoldTree(16.5, 3.5, .95);
  makeGoldTree(-13, -47.5, .9);
  makeGoldTree(13, -47.5, 1);
  makeGoldTree(12, -58.5, .85);

  // --- Estação das Marés (plataforma do bonde) ------------------------------
  buildWalkway(22.6, 10, 4.2, 13.2, 'x');
  rects.push({ x: 22.6, z: 10, halfW: 6.6, halfD: 2.1 });
  {
    const g = new THREE.Group();
    g.position.set(33, 0, 10);
    const deck = mesh(new THREE.CylinderGeometry(5.6, 5.3, 1.1, 40), M.stoneWarm, 0, -.55, 0);
    deck.receiveShadow = true;
    g.add(deck);
    const under = mesh(new THREE.ConeGeometry(5.3, 4.6, 40), M.stoneDark, 0, -3.3, 0);
    under.rotation.x = Math.PI;
    g.add(under);
    const rim = mesh(new THREE.TorusGeometry(5.52, .08, 8, 56), M.rimWarm, 0, .04, 0);
    rim.rotation.x = -Math.PI / 2;
    g.add(rim);
    // Marquise de cobre.
    for (const [px, pz] of [[-3.4, -2.6], [3.4, -2.6], [-3.4, 2.6], [3.4, 2.6]]) {
      g.add(mesh(new THREE.CylinderGeometry(.09, .11, 3.2, 6), M.copperDark, px, 1.6, pz));
    }
    const canopy = mesh(new THREE.BoxGeometry(8.2, .2, 6.4), M.copper, 0, 3.3, 0);
    canopy.rotation.z = .03;
    canopy.castShadow = true;
    g.add(canopy);
    g.add(mesh(new THREE.BoxGeometry(7.6, .55, .16), M.woodDark, 0, 2.4, -3.0));
    // Relógio da estação.
    const clock = mesh(new THREE.CylinderGeometry(.55, .55, .16, 20), M.stoneLight, 0, 4.3, 0);
    clock.rotation.x = Math.PI / 2;
    g.add(clock);
    g.add(mesh(new THREE.TorusGeometry(.58, .06, 8, 24), M.copper, 0, 4.3, .1));
    g.add(mesh(new THREE.BoxGeometry(.06, .38, .04), M.copperDark, 0, 4.44, .2));
    g.add(mesh(new THREE.BoxGeometry(.3, .05, .04), M.copperDark, .1, 4.3, .2));
    // Lanterna âmbar.
    const lamp = new THREE.MeshStandardMaterial({ color: 0xffe0a8, emissive: 0xffa94a, emissiveIntensity: 1.4, roughness: .4 });
    g.add(mesh(new THREE.SphereGeometry(.16, 10, 8), lamp, 2.6, 2.9, 2.2));
    root.add(g);
    discs.push({ x: 33, z: 10, r: 5.35 });
  }

  // --- Círculos de travessia ------------------------------------------------
  const travelCircles = [];
  function buildCityEmblem(city, mat) {
    const g = new THREE.Group();
    if (city === 'planicie') {
      const ring = mesh(new THREE.TorusGeometry(.86, .05, 6, 36), mat, 0, .02, 0);
      ring.rotation.x = -Math.PI / 2;
      g.add(ring);
      for (const [px, pz, r] of [[-.42, .08, .24], [0, -.14, .32], [.42, .08, .24]]) {
        const hill = mesh(new THREE.CircleGeometry(r, 14), mat, px, .025, pz);
        hill.rotation.x = -Math.PI / 2;
        g.add(hill);
      }
      const sun = mesh(new THREE.RingGeometry(.1, .17, 16), mat, 0, .025, .52);
      sun.rotation.x = -Math.PI / 2;
      g.add(sun);
      const line = mesh(new THREE.BoxGeometry(.96, .02, .05), mat, 0, .02, .3);
      g.add(line);
    } else if (city === 'marevia') {
      const ring = mesh(new THREE.TorusGeometry(.78, .06, 6, 36), mat, 0, .02, 0);
      ring.rotation.x = -Math.PI / 2;
      g.add(ring);
      for (let i = 0; i < 8; i++) {
        const a = i * TAU / 8;
        const spoke = mesh(new THREE.BoxGeometry(.06, .02, 1.5), mat, 0, .02, 0);
        spoke.rotation.y = a;
        g.add(spoke);
      }
      g.add(mesh(new THREE.CylinderGeometry(.16, .16, .04, 12), mat, 0, .02, 0));
    } else {
      const ring = mesh(new THREE.TorusGeometry(.8, .055, 6, 36), mat, 0, .02, 0);
      ring.rotation.x = -Math.PI / 2;
      g.add(ring);
      const needle = mesh(new THREE.BoxGeometry(.1, .02, 1.7), mat, 0, .03, 0);
      needle.rotation.y = -.7;
      g.add(needle);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        g.add(mesh(new THREE.ConeGeometry(.08, .24, 4), mat, Math.cos(a) * .95, .02, Math.sin(a) * .95));
      }
    }
    g.position.y = .06;
    return g;
  }

  function makeTravelCircle(city, x, z, accent, active, baseY = 0, ground = false) {
    const g = new THREE.Group();
    g.position.set(x, baseY, z);
    const base = mesh(new THREE.CylinderGeometry(3.5, 3.7, .4, 36), M.stoneWarm, 0, -.17, 0);
    base.receiveShadow = true;
    g.add(base);
    const ringMats = [];
    for (const [ri, ro] of [[1.05, 1.28], [1.85, 2.02], [2.62, 2.8]]) {
      const mat = new THREE.MeshBasicMaterial({
        color: accent, transparent: true, opacity: active ? .42 : .12, side: THREE.DoubleSide, depthWrite: false
      });
      const ring = mesh(new THREE.RingGeometry(ri, ro, 56), mat, 0, .42, 0);
      ring.rotation.x = -Math.PI / 2;
      g.add(ring);
      ringMats.push(mat);
    }
    const emblemMat = new THREE.MeshBasicMaterial({
      color: accent, transparent: true, opacity: active ? .85 : .22, depthWrite: false
    });
    const emblem = buildCityEmblem(city, emblemMat);
    g.add(emblem);
    const colMats = [];
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const px = Math.cos(a) * 3.05, pz = Math.sin(a) * 3.05;
      const col = mesh(new THREE.CylinderGeometry(.2, .27, 1.5, 8), M.stoneLight, px, .75, pz);
      col.castShadow = true;
      g.add(col);
      const mat = new THREE.MeshStandardMaterial({
        color: accent, emissive: accent, emissiveIntensity: active ? 1.3 : .1, roughness: .35
      });
      const sigil = mesh(new THREE.OctahedronGeometry(.2, 0), mat, px, 1.66, pz);
      g.add(sigil);
      colMats.push(mat);
      (ground ? world.groundCircles : world.circles).push({ x: x + px, z: z + pz, radius: .3 });
    }
    root.add(g);
    const circle = { city, group: g, emblem, ringMats, colMats, emblemMat, active, x, z, phase: city.length };
    travelCircles.push(circle);
    return circle;
  }
  makeTravelCircle('vespera', VESPERA_CIRCLE.x, VESPERA_CIRCLE.z, 0xffd28a, true);
  const mareviaCircle = makeTravelCircle('marevia', MAREVIA_CIRCLE.x, MAREVIA_CIRCLE.z, 0x8fe6df, false);

  // --- Planície de Aurora ---------------------------------------------------
  // Região terrestre contínua sob as ilhas, com colisão e altura próprias.
  const planicie = createPlanicie(root);
  world.ground = {
    minX: PLANICIE_BOUNDS.minX, maxX: PLANICIE_BOUNDS.maxX,
    minZ: PLANICIE_BOUNDS.minZ, maxZ: PLANICIE_BOUNDS.maxZ,
    heightAt: groundHeightAt,
    blocked: groundBlocked
  };
  world.groundCircles = planicie.circles;
  world.groundBoxes = planicie.boxes;
  makeTravelCircle('planicie', PORTAL.x, PORTAL.z, 0x9fe08a, false, planicie.portalY, true);

  // Portão 1: só atravessa depois do primeiro eco.
  function makeArch(x, z, width, height, withBarrier = true) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    for (const s of [-1, 1]) {
      const post = mesh(new THREE.BoxGeometry(.95, height, 1.3), M.stoneLight, s * (width / 2), height / 2, 0);
      post.castShadow = true;
      g.add(post);
      g.add(mesh(new THREE.BoxGeometry(1.25, .35, 1.6), M.copperDark, s * (width / 2), height, 0));
    }
    g.add(mesh(new THREE.BoxGeometry(width + 1.6, .8, 1.5), M.stoneLight, 0, height + .35, 0));
    g.add(mesh(new THREE.OctahedronGeometry(.24, 0), M.turquoise, 0, height + .35, .82));
    let barrier = null, barrierMat = null;
    if (withBarrier) {
      barrierMat = new THREE.MeshBasicMaterial({
        color: 0x74f0ff, transparent: true, opacity: .32, side: THREE.DoubleSide, depthWrite: false
      });
      barrier = mesh(new THREE.PlaneGeometry(width - .6, height - .6), barrierMat, 0, height / 2, 0);
      g.add(barrier);
    }
    g.userData = { barrier, barrierMat, open: !withBarrier, fade: 0 };
    root.add(g);
    return g;
  }

  const gatePatio = makeArch(0, -20.5, 6.8, 4.4);
  const gateGarden = makeArch(0, -73.8, 7.2, 4.8);
  const gateExit = makeArch(0, -116.5, 6.8, 4.6);
  const boxes = {
    patio: { x: 0, z: -20.5, halfW: 3.4, halfD: .4, height: 5 },
    garden: { x: 0, z: -73.8, halfW: 3.6, halfD: .4, height: 5.2 },
    exit: { x: 0, z: -116.5, halfW: 3.4, halfD: .4, height: 5 }
  };
  world.boxes.push(boxes.patio, boxes.garden, boxes.exit);

  function openGate(gate, box) {
    gate.userData.open = true;
    const i = world.boxes.indexOf(box);
    if (i >= 0) world.boxes.splice(i, 1);
  }

  // --- Ecos ----------------------------------------------------------------
  function makeEchoPedestal(id, x, z, color, emissive) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const base = mesh(new THREE.CylinderGeometry(1.0, 1.2, .5, 18), M.stoneLight, 0, .25, 0);
    base.castShadow = true;
    g.add(base);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x7ff0fa, transparent: true, opacity: .7 });
    const ring = mesh(new THREE.TorusGeometry(.95, .06, 8, 40), ringMat, 0, .52, 0);
    ring.rotation.x = -Math.PI / 2;
    g.add(ring);
    const haloMat = new THREE.MeshBasicMaterial({ color: emissive, transparent: true, opacity: .28, side: THREE.DoubleSide });
    const halo = mesh(new THREE.RingGeometry(.55, .62, 32), haloMat, 0, 1.35, 0);
    g.add(halo);
    const crystalMat = new THREE.MeshStandardMaterial({
      color, emissive, emissiveIntensity: 1.5, roughness: .2, metalness: .1
    });
    const crystal = mesh(new THREE.OctahedronGeometry(.4, 0), crystalMat, 0, 1.35, 0);
    g.add(crystal);
    root.add(g);
    return { id, group: g, crystal, crystalMat, ringMat, halo, haloMat, collected: false, baseY: 1.35, phase: x * .13 + z * .07 };
  }

  const echoPedestals = {
    patio: makeEchoPedestal('patio', ECHO_SPOTS.patio.x, ECHO_SPOTS.patio.z, 0xa8f6ff, 0x2fd4f2),
    mirante: makeEchoPedestal('mirante', ECHO_SPOTS.mirante.x, ECHO_SPOTS.mirante.z, 0xa8f6ff, 0x2fd4f2),
    ambar: makeEchoPedestal('ambar', ECHO_SPOTS.ambar.x, ECHO_SPOTS.ambar.z, 0xffe0ad, 0xff9d3c)
  };

  // --- Jardim Suspenso ------------------------------------------------------
  // Árvore suspensa.
  const tree = new THREE.Group();
  tree.position.set(0, 0, -56);
  const trunk = mesh(new THREE.CylinderGeometry(.95, 1.5, 6.4, 10), M.wood, 0, 3.2, 0);
  trunk.castShadow = true;
  tree.add(trunk);
  for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4 + .4;
    const rootVine = mesh(new THREE.CylinderGeometry(.16, .3, 2.6, 6), M.wood, Math.cos(a) * 1.1, .9, Math.sin(a) * 1.1);
    rootVine.rotation.z = Math.cos(a) * .7;
    rootVine.rotation.x = -Math.sin(a) * .7;
    tree.add(rootVine);
  }
  const canopy = new THREE.Group();
  const blobs = [
    [0, 7.3, 0, 3.3], [2.2, 6.7, .6, 2.1], [-2.1, 6.9, -.7, 2.2], [.4, 6.5, 2.0, 1.8], [-.5, 7.6, -1.9, 1.7]
  ];
  for (const [bx, by, bz, br] of blobs) {
    const blob = mesh(new THREE.IcosahedronGeometry(br, 1), M.leaf, bx, by, bz);
    blob.scale.y = .62;
    blob.castShadow = true;
    canopy.add(blob);
  }
  const podMat = new THREE.MeshBasicMaterial({ color: 0x8ff3ff });
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5 + .8;
    const vine = mesh(new THREE.CylinderGeometry(.025, .025, 1.6, 4), M.moss, Math.cos(a) * 2.4, 5.9, Math.sin(a) * 2.4);
    tree.add(vine);
    tree.add(mesh(new THREE.SphereGeometry(.11, 8, 6), podMat, Math.cos(a) * 2.4, 5.05, Math.sin(a) * 2.4));
  }
  tree.add(canopy);
  root.add(tree);
  world.circles.push({ x: 0, z: -56, radius: 1.65 });

  // Placa com pistas do enigma.
  {
    const g = new THREE.Group();
    g.position.set(0, 0, -45);
    for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(.28, 1.2, .28), M.stoneLight, s * 1.3, .6, 0));
    const slab = mesh(new THREE.BoxGeometry(3.4, 1.9, .3), M.stoneLight, 0, 1.55, 0);
    slab.castShadow = true;
    g.add(slab);
    const embMat = new THREE.MeshStandardMaterial({ color: 0x8fb9c0, emissive: 0x2f8fa0, emissiveIntensity: .7 });
    const seq = ['crescente', 'espiral', 'triangulo'];
    seq.forEach((sym, i) => {
      const em = buildEmblem(sym, embMat);
      em.scale.setScalar(.85);
      em.position.set((i - 1) * .95, 1.55, .19);
      g.add(em);
      if (i < 2) {
        const arrow = mesh(new THREE.ConeGeometry(.07, .16, 5), M.copper, (i - .5) * .95, 1.55, .19);
        arrow.rotation.z = -Math.PI / 2;
        g.add(arrow);
      }
    });
    root.add(g);
  }

  // Pedestais dos símbolos.
  function buildEmblem(symbol, mat) {
    const g = new THREE.Group();
    if (symbol === 'crescente') {
      const t = mesh(new THREE.TorusGeometry(.25, .055, 8, 24, Math.PI * 1.35), mat);
      t.rotation.z = Math.PI * .325;
      g.add(t);
    } else if (symbol === 'espiral') {
      const pts = [];
      for (let i = 0; i <= 44; i++) {
        const a = (i / 44) * Math.PI * 3.4;
        const r = .035 + a * .07;
        pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
      }
      const tube = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 44, .035, 6, false), mat);
      g.add(tube);
    } else {
      const tri = [
        new THREE.Vector3(0, .27, 0), new THREE.Vector3(.24, -.14, 0), new THREE.Vector3(-.24, -.14, 0)
      ];
      for (let i = 0; i < 3; i++) {
        const a = tri[i], b = tri[(i + 1) % 3];
        const mid = a.clone().add(b).multiplyScalar(.5);
        const bar = mesh(new THREE.BoxGeometry(a.distanceTo(b), .055, .055), mat, mid.x, mid.y, 0);
        bar.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
        g.add(bar);
      }
    }
    return g;
  }

  const symbolPedestals = {};
  const symbolPositions = {
    crescente: { x: -8, z: -65 }, espiral: { x: 0, z: -68 }, triangulo: { x: 8, z: -65 }
  };
  for (const [symbol, pos] of Object.entries(symbolPositions)) {
    const g = new THREE.Group();
    g.position.set(pos.x, 0, pos.z);
    const col = mesh(new THREE.CylinderGeometry(.5, .65, 1.15, 10), M.stoneLight, 0, .575, 0);
    col.castShadow = true;
    g.add(col);
    const top = mesh(new THREE.CylinderGeometry(.62, .62, .16, 10), M.stone, 0, 1.22, 0);
    g.add(top);
    const mat = new THREE.MeshStandardMaterial({ color: 0x9bbcc4, emissive: 0x2f8fa0, emissiveIntensity: .65 });
    const emblem = buildEmblem(symbol, mat);
    emblem.position.set(0, 1.75, 0);
    g.add(emblem);
    root.add(g);
    symbolPedestals[symbol] = { group: g, mat, emblem, active: false, x: pos.x, z: pos.z };
    world.circles.push({ x: pos.x, z: pos.z, radius: .8 });
  }

  // --- Ponte de âmbar instável (alcova leste) ------------------------------
  const amberSegments = [];
  const amberGroup = new THREE.Group();
  amberGroup.position.set(0, 0, 0);
  for (let i = 0; i < 8; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffc36b, transparent: true, opacity: .22, depthWrite: false });
    const seg = mesh(new THREE.BoxGeometry(2.0, .12, 4.2), mat, 19 + i * 2.05, .06, -54);
    amberGroup.add(seg);
    amberSegments.push({ seg, mat, phase: i * .9 });
  }
  const amberRailMat = new THREE.MeshBasicMaterial({ color: 0xffd79a, transparent: true, opacity: 0 });
  for (const s of [-1, 1]) {
    amberGroup.add(mesh(new THREE.BoxGeometry(16, .05, .08), amberRailMat, 26, .22, -54 + s * 2.05));
  }
  root.add(amberGroup);
  const amberRect = { x: 26, z: -54, halfW: 8, halfD: 2.2 };
  let amberStabilized = false;

  // --- Ponte final (Jardim → Santuário, nasce do enigma) -------------------
  const finalBridge = new THREE.Group();
  const finalSegments = [];
  for (let i = 0; i < 8; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x7ef3ff, transparent: true, opacity: .55, depthWrite: false });
    const seg = mesh(new THREE.BoxGeometry(5.9, .14, 1.62), mat, 0, .05, -73.8 - i * 1.7);
    finalBridge.add(seg);
    finalSegments.push({ mat, phase: i * .55, seg });
  }
  for (const s of [-1, 1]) {
    const railMat = new THREE.MeshBasicMaterial({ color: 0x9ff7ff, transparent: true, opacity: .65 });
    finalBridge.add(mesh(new THREE.BoxGeometry(.07, .05, 13.2), railMat, s * 2.8, .3, -79.7));
  }
  finalBridge.visible = false;
  root.add(finalBridge);
  const finalRect = { x: 0, z: -79.6, halfW: 2.95, halfD: 6.5 };

  // --- Mirante: telescópio e visão do santuário -----------------------------
  {
    const g = new THREE.Group();
    g.position.set(-38, 0, -53);
    for (let i = 0; i < 3; i++) {
      const a = i * TAU / 3;
      const leg = mesh(new THREE.CylinderGeometry(.04, .06, 1.25, 5), M.copperDark, Math.cos(a) * .35, .55, Math.sin(a) * .35);
      leg.rotation.z = Math.cos(a) * .35;
      leg.rotation.x = -Math.sin(a) * .35;
      g.add(leg);
    }
    const barrel = mesh(new THREE.CylinderGeometry(.13, .18, 1.3, 10), M.copper, 0, 1.28, 0);
    barrel.rotation.x = -1.05;
    barrel.rotation.y = .5;
    g.add(barrel);
    g.add(mesh(new THREE.SphereGeometry(.12, 8, 6), M.turquoise, 0, 1.05, -.45));
    root.add(g);
  }

  // --- Santuário da Aurora ---------------------------------------------------
  // Arena e sigilos do chão.
  const arenaRings = [];
  for (const [ri, ro] of [[4.6, 4.85], [7.2, 7.4], [9.9, 10.05]]) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x5fd8e8, transparent: true, opacity: .32 });
    const ring = mesh(new THREE.RingGeometry(ri, ro, 64), mat, 0, .03, -101);
    ring.rotation.x = -Math.PI / 2;
    root.add(ring);
    arenaRings.push(mat);
  }

  // Colunas quebradas.
  for (const deg of [15, 65, 115, 165, 215, 265, 315]) {
    const a = deg * Math.PI / 180;
    const x = Math.cos(a) * 13.2, z = -101 + Math.sin(a) * 13.2;
    const h = 2.4 + ((deg * 7) % 20) / 10;
    const col = mesh(new THREE.CylinderGeometry(.45, .55, h, 9), M.stoneLight, x, h / 2, z);
    col.castShadow = true;
    root.add(col);
    addRock(x + .5, z + .4, .5, M.stoneDark);
  }

  // Guardião da Bússola: núcleo e três anéis.
  const boss = new THREE.Group();
  boss.position.set(BOSS_CORE.x, 3.5, BOSS_CORE.z);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xbdfbff, emissive: 0x27c4e0, emissiveIntensity: 1.8, roughness: .2, metalness: .15
  });
  const core = mesh(new THREE.IcosahedronGeometry(1.05, 1), coreMat, 0, 0, 0);
  boss.add(core);
  const rings = [];
  const ringRadii = [2.3, 3.0, 3.7];
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x6d747e, emissive: 0x2a7d8c, emissiveIntensity: .45, roughness: .6, metalness: .25
    });
    const ring = mesh(new THREE.TorusGeometry(ringRadii[i], .17, 10, 48), mat);
    ring.rotation.set(Math.PI / 2, i * 1.15, .35 * i);
    boss.add(ring);
    rings.push({
      mesh: ring, mat, base: ring.rotation.clone(),
      speed: .18 + i * .12, bob: i * 2.1
    });
  }
  root.add(boss);
  const bossLight = new THREE.PointLight(0x64e6ff, 6, 34, 1.5);
  bossLight.position.set(BOSS_CORE.x, 7, BOSS_CORE.z);
  root.add(bossLight);
  let bossPhase = 1, bossSpread = 0, bossDead = false;

  // Pedestais do chefe.
  const bossPedestals = [];
  for (let i = 0; i < BOSS_PEDESTALS.length; i++) {
    const p = BOSS_PEDESTALS[i];
    const g = new THREE.Group();
    g.position.set(p.x, 0, p.z);
    const col = mesh(new THREE.CylinderGeometry(.55, .7, 1.0, 10), M.stoneLight, 0, .5, 0);
    col.castShadow = true;
    g.add(col);
    const plateMat = new THREE.MeshStandardMaterial({ color: 0x8fb9c0, emissive: 0x2f8fa0, emissiveIntensity: .5 });
    const plate = mesh(new THREE.TorusGeometry(.4, .08, 8, 24), plateMat, 0, 1.08, 0);
    plate.rotation.x = -Math.PI / 2;
    g.add(plate);
    const sigil = mesh(new THREE.OctahedronGeometry(.18, 0), plateMat, 0, 1.35, 0);
    g.add(sigil);
    root.add(g);
    bossPedestals.push({ group: g, mat: plateMat, sigil, active: false, x: p.x, z: p.z });
    world.circles.push({ x: p.x, z: p.z, radius: .7 });
  }

  // Sino.
  {
    const g = new THREE.Group();
    g.position.set(6, 0, -90);
    for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(.08, .1, 2.6, 6), M.copperDark, s * .55, 1.3, 0));
    g.add(mesh(new THREE.BoxGeometry(1.4, .14, .14), M.copperDark, 0, 2.62, 0));
    const bell = mesh(new THREE.CylinderGeometry(.2, .5, .62, 12, 1, true), M.copper, 0, 2.16, 0);
    g.add(bell);
    g.add(mesh(new THREE.SphereGeometry(.1, 8, 6), M.copperDark, 0, 1.82, 0));
    root.add(g);
  }

  // Ponte de saída (aparece após a vitória).
  const exitBridge = new THREE.Group();
  const exitMats = [];
  for (let i = 0; i < 5; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: .6, depthWrite: false });
    exitBridge.add(mesh(new THREE.BoxGeometry(5.6, .14, 1.6), mat, 0, .05, -116.9 - i * 1.62));
    exitMats.push(mat);
  }
  exitBridge.visible = false;
  root.add(exitBridge);
  const exitRect = { x: 0, z: -120.9, halfW: 2.8, halfD: 4.2 };
  const exitPlatform = { x: 0, z: -126.8, r: 4.4 };
  let exitOpen = false;
  const exitLight = new THREE.PointLight(0xffd9a0, 0, 30, 1.6);

  // --- Marévia: canais, aqueduto, roda d'água e doca ------------------------
  const waterStrips = [];
  const mareviaLamps = [];
  const hangingCars = [];
  let mareviaWheel = null;
  let apiPast = null;
  {
    const c = MAREVIA_CENTER;
    // Espelhos d'água em cruz, com bordas de pedra.
    const canals = [
      { w: 3.2, l: 44, x: c.x, z: c.z + 2, alongZ: true },
      { w: 40, l: 3.2, x: c.x - 2, z: c.z + 4, alongZ: false }
    ];
    for (const canal of canals) {
      const water = mesh(new THREE.BoxGeometry(canal.w, .1, canal.l), M.water, canal.x, .06, canal.z);
      water.userData.baseY = .06;
      root.add(water);
      waterStrips.push(water);
      for (const s of [-1, 1]) {
        const edge = canal.alongZ
          ? mesh(new THREE.BoxGeometry(.26, .22, canal.l), M.stoneLight, canal.x + s * (canal.w / 2 + .13), .11, canal.z)
          : mesh(new THREE.BoxGeometry(canal.w, .22, .26), M.stoneLight, canal.x, .11, canal.z + s * (canal.l / 2 + .13));
        root.add(edge);
      }
    }
    // Aqueduto a oeste.
    for (let i = 0; i < 5; i++) {
      const z = c.z - 16 + i * 7;
      const leg = mesh(new THREE.BoxGeometry(1.1, 4.2, 1.1), M.stoneLight, c.x - 21, 2.1, z);
      leg.castShadow = true;
      root.add(leg);
      const arch = mesh(new THREE.BoxGeometry(1.1, 1.0, 2.2), M.stone, c.x - 20.4, 3.4, z + 3.2);
      root.add(arch);
    }
    const channel = mesh(new THREE.BoxGeometry(2.4, .8, 34), M.stoneWarm, c.x - 21, 4.7, c.z - 2);
    channel.castShadow = true;
    root.add(channel);
    const channelWater = mesh(new THREE.BoxGeometry(1.8, .08, 33), M.water, c.x - 21, 5.12, c.z - 2);
    channelWater.userData.baseY = 5.12;
    root.add(channelWater);
    waterStrips.push(channelWater);

    // Roda d'água gigante (marco de chegada).
    const wheel = new THREE.Group();
    wheel.position.set(c.x - 18, 3.9, c.z + 6);
    const rimMat = M.copper;
    wheel.add(mesh(new THREE.TorusGeometry(3.9, .22, 10, 48), rimMat));
    wheel.add(mesh(new THREE.TorusGeometry(2.4, .1, 8, 36), rimMat));
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12;
      const spoke = mesh(new THREE.BoxGeometry(.12, 7.6, .12), M.woodDark, 0, 0, 0);
      spoke.rotation.z = a;
      wheel.add(spoke);
      const paddle = mesh(new THREE.BoxGeometry(.9, .5, 1.0), M.wood, Math.cos(a) * 3.9, Math.sin(a) * 3.9, 0);
      paddle.rotation.z = a;
      wheel.add(paddle);
    }
    for (const s of [-1, 1]) {
      const hub = mesh(new THREE.CylinderGeometry(.2, .2, 2.2, 8), M.copperDark, 0, 0, s * 1.3);
      hub.rotation.x = Math.PI / 2;
      wheel.add(hub);
    }
    root.add(wheel);
    mareviaWheel = wheel;
    // Estrutura de apoio.
    for (const s of [-1, 1]) {
      const beam = mesh(new THREE.BoxGeometry(.5, 6.4, .5), M.woodDark, c.x - 18, 3.2, c.z + 6 + s * 1.8);
      root.add(beam);
    }
    world.circles.push({ x: c.x - 18, z: c.z + 6, radius: 4.4 });

    // Casas de terraços com telhados de cobre ao norte.
    const houses = [
      [-10, 14, 2.9, 2.6, -.18], [0, 18, 3.4, 3.1, .12], [11, 14, 2.6, 2.4, .3], [17, 5, 3.0, 2.8, -.4]
    ];
    for (const [hx, hz, hw, hh, rot] of houses) {
      const g = new THREE.Group();
      g.position.set(c.x + hx, 0, c.z + hz);
      g.rotation.y = rot;
      const base = mesh(new THREE.BoxGeometry(hw * 2, hh, hw * 1.7), M.stoneWarm, 0, hh / 2, 0);
      base.castShadow = true;
      g.add(base);
      const roof = mesh(new THREE.ConeGeometry(hw * 1.65, 1.5, 4), M.copper, 0, hh + .7, 0);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      g.add(roof);
      const winMat = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xff9d3c, emissiveIntensity: 1.1, roughness: .5 });
      for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(.5, .7, .08), winMat, s * hw * .45, hh * .55, hw * .86));
      g.add(mesh(new THREE.BoxGeometry(.9, 1.5, .1), M.woodDark, 0, .75, hw * .86));
      root.add(g);
      world.boxes.push({ x: c.x + hx, z: c.z + hz, halfW: hw * .86, halfD: hw * .72, height: hh });
    }

    // Lanternas de Marévia.
    const lampGlow = new THREE.MeshStandardMaterial({ color: 0xffe6b8, emissive: 0xffa94a, emissiveIntensity: 1.5, roughness: .4 });
    for (const [lx, lz] of [[-8, -10], [6, -10], [-16, 2], [14, -2], [-44, 14]]) {
      const g = new THREE.Group();
      g.position.set(c.x + lx, 0, c.z + lz);
      g.add(mesh(new THREE.CylinderGeometry(.06, .09, 2.6, 6), M.copperDark, 0, 1.3, 0));
      g.add(mesh(new THREE.SphereGeometry(.16, 10, 8), lampGlow, 0, 2.7, 0));
      g.add(mesh(new THREE.ConeGeometry(.2, .22, 4), M.copper, 0, 2.9, 0));
      root.add(g);
      mareviaLamps.push({ phase: lx * .3 + lz * .17 });
    }
    // Doca leste: onde o bonde atraca.
    {
      const g = new THREE.Group();
      g.position.set(STATION_MAREVIA.x + 2, 0, STATION_MAREVIA.z);
      const deck = mesh(new THREE.CylinderGeometry(4.8, 4.5, 1.0, 36), M.stoneWarm, 0, -.5, 0);
      deck.receiveShadow = true;
      g.add(deck);
      const under = mesh(new THREE.ConeGeometry(4.5, 4.2, 36), M.stoneDark, 0, -3.0, 0);
      under.rotation.x = Math.PI;
      g.add(under);
      const rim = mesh(new THREE.TorusGeometry(4.72, .07, 8, 48), M.rimWarm, 0, .04, 0);
      rim.rotation.x = -Math.PI / 2;
      g.add(rim);
      for (const [px, pz] of [[-2.6, -2.2], [2.6, -2.2], [-2.6, 2.2], [2.6, 2.2]]) {
        g.add(mesh(new THREE.CylinderGeometry(.08, .1, 2.8, 6), M.copperDark, px, 1.4, pz));
      }
      const canopy = mesh(new THREE.BoxGeometry(6.2, .16, 5.4), M.patina, 0, 2.9, 0);
      g.add(canopy);
      g.add(mesh(new THREE.BoxGeometry(3.6, .5, .12), M.woodDark, 0, 2.2, -2.4));
      g.add(mesh(new THREE.SphereGeometry(.14, 8, 6), lampGlow, 1.4, 2.3, 1.4));
      root.add(g);
      discs.push({ x: STATION_MAREVIA.x + 2, z: STATION_MAREVIA.z, r: 4.7 });
      rects.push({ x: c.x + 14, z: c.z, halfW: 12.5, halfD: 2.4 });
    }

    // Bondinho suspenso decorativo sobre o canal.
    for (const [hx, hz, hp] of [[-4, -2, 1.2], [10, -12, 2.8]]) {
      const car = new THREE.Group();
      car.position.set(c.x + hx, 6.4, c.z + hz);
      const body = mesh(new THREE.BoxGeometry(1.5, 1.1, 1.0), M.patina, 0, 0, 0);
      car.add(body);
      car.add(mesh(new THREE.BoxGeometry(1.6, .12, 1.1), M.copper, 0, .62, 0));
      car.add(mesh(new THREE.BoxGeometry(.1, 2.2, .1), M.copperDark, -.5, 1.7, 0));
      car.add(mesh(new THREE.BoxGeometry(.1, 2.2, .1), M.copperDark, .5, 1.7, 0));
      root.add(car);
      // Cabo entre as duas torres do canal.
      const cable = mesh(new THREE.BoxGeometry(16, .035, .035), M.copperDark, c.x + 4, 7.0, c.z + 2);
      cable.rotation.z = .02;
      root.add(cable);
      hangingCars.push({ car, baseY: 6.4, phase: hp });
    }

    // Cachoeiras que somem no mar de nuvens.
    for (const [wx, wz, ww] of [[-62, -171, 5.5], [-42, -169, 4.1], [-83, -160, 3.4]]) {
      const fall = mesh(new THREE.PlaneGeometry(ww, 16), M.waterfall, wx, -8.5, wz);
      fall.rotation.x = -.08;
      root.add(fall);
      const mist = mesh(new THREE.SphereGeometry(ww * .8, 12, 8), M.cloud, wx, -17, wz);
      mist.scale.y = .35;
      root.add(mist);
    }

    // Costura do Tempo: uma fenda vertical que revela a estação antiga.
    {
      const seamMat = new THREE.MeshBasicMaterial({
        color: 0xbfeaf1, transparent: true, opacity: .34, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
      });
      const seam = new THREE.Group();
      seam.position.set(c.x - 6, 2.6, c.z + 12);
      for (let i = 0; i < 3; i++) {
        const sliver = mesh(new THREE.PlaneGeometry(.5 + i * .3, 3.4 - i * .5), seamMat, (i - 1) * .55, 0, 0);
        sliver.rotation.y = (i - 1) * .35;
        seam.add(sliver);
      }
      root.add(seam);
      const ghostMat = new THREE.MeshBasicMaterial({ color: 0x9fe6ea, transparent: true, opacity: 0, depthWrite: false });
      const ghost = new THREE.Group();
      ghost.position.set(c.x + 4, 0, c.z + 4);
      for (const s of [-1, 1]) ghost.add(mesh(new THREE.BoxGeometry(.4, 3.0, .4), ghostMat, s * 3.2, 1.5, 0));
      ghost.add(mesh(new THREE.BoxGeometry(7.2, .4, 1.2), ghostMat, 0, 3.2, 0));
      ghost.add(mesh(new THREE.BoxGeometry(2.4, .2, 1.4), ghostMat, 0, 1.1, 0));
      ghost.add(mesh(new THREE.TorusGeometry(1.2, .08, 6, 28), ghostMat, 0, 2.4, 0));
      root.add(ghost);
      // Guardado para a API/update.
      apiPast = { seam, seamMat, ghostMat };
    }
  }

  // --- Torre do Horizonte e as oito cidades distantes -----------------------
  const towerRings = [];
  {
    const towerMat = new THREE.MeshBasicMaterial({ color: 0xb58f74, fog: false });
    const towerDark = new THREE.MeshBasicMaterial({ color: 0x6f584a, fog: false });
    const towerTop = new THREE.MeshBasicMaterial({ color: 0xe3b98c, fog: false });
    const tower = new THREE.Group();
    tower.position.set(58, 0, -150);
    const base = mesh(new THREE.CylinderGeometry(8, 10.5, 26, 12), towerDark, 0, 0, 0);
    base.position.y = 2;
    tower.add(base);
    const shaft = mesh(new THREE.CylinderGeometry(4.3, 6.6, 66, 12), towerMat, 0, 47, 0);
    tower.add(shaft);
    const crown = mesh(new THREE.CylinderGeometry(2.2, 4.6, 20, 12), towerTop, 0, 90, 0);
    tower.add(crown);
    tower.add(mesh(new THREE.ConeGeometry(3.2, 10, 12), towerTop, 0, 105, 0));
    for (let i = 0; i < 4; i++) {
      const y = 28 + i * 17;
      const ringMat = new THREE.MeshBasicMaterial({
        color: i % 2 ? 0xd8ad82 : 0x9a7a68, transparent: true, opacity: .78, fog: false, side: THREE.DoubleSide
      });
      const ring = mesh(new THREE.TorusGeometry(15 - i * 2.6, .55, 6, 40), ringMat, 0, y, 0);
      ring.rotation.x = Math.PI / 2;
      tower.add(ring);
      towerRings.push({ ring, phase: i * 1.7, speed: .05 + i * .03 });
    }
    // Ponte quebrada rumo à torre.
    for (let i = 0; i < 4; i++) {
      const seg = mesh(new THREE.BoxGeometry(6, .5, 1.8), towerDark, -8 - i * 8, 10 + i * 1.5, -126 + i * 2.5);
      seg.rotation.z = -.06 * i;
      tower.add(seg);
    }
    root.add(tower);
    world.towerT = towerRings;
  }

  function farCity(kind, x, y, z, s) {
    const mat = M.farCity;
    const dim = M.farCityDim;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const island = mesh(new THREE.CylinderGeometry(10 * s, 9 * s, 1.4, 16), dim, 0, 0, 0);
    g.add(island);
    const under = mesh(new THREE.ConeGeometry(9 * s, 9 * s, 16), mat, 0, -5 * s, 0);
    under.rotation.x = Math.PI;
    g.add(under);
    if (kind === 'leaf') {
      for (let i = 0; i < 3; i++) g.add(mesh(new THREE.ConeGeometry(2.6 * s, 9 * s, 6), mat, (i - 1) * 3.4 * s, 3.4 * s, 1.2 * s));
    } else if (kind === 'fort') {
      for (let i = 0; i < 4; i++) g.add(mesh(new THREE.BoxGeometry(3.2 * s, 7 * s, 3.2 * s), mat, (i - 1.5) * 3.4 * s, 3 * s, 0));
    } else if (kind === 'gold') {
      g.add(mesh(new THREE.ConeGeometry(3.6 * s, 12 * s, 8), mat, 0, 6 * s, 0));
      g.add(mesh(new THREE.SphereGeometry(1.2 * s, 10, 8), M.farLight, 0, 12.5 * s, 0));
    } else if (kind === 'crystal') {
      for (let i = 0; i < 5; i++) {
        const shard = mesh(new THREE.ConeGeometry(1.1 * s, 6 + i * 1.4 * s, 5), dim, (i - 2) * 2.4 * s, 3 * s, (i % 2) * s);
        g.add(shard);
      }
    } else if (kind === 'inverted') {
      const spike = mesh(new THREE.ConeGeometry(7 * s, 12 * s, 8), mat, 0, -7 * s, 0);
      g.add(spike);
      for (let i = 0; i < 3; i++) g.add(mesh(new THREE.BoxGeometry(2.4 * s, 5 * s, 2.4 * s), dim, (i - 1) * 3 * s, -5 * s, 0));
    } else if (kind === 'orbit') {
      for (let i = 0; i < 3; i++) {
        const ring = mesh(new THREE.TorusGeometry((4 + i * 2) * s, .2 * s, 5, 28), mat, 0, 6 * s + i, 0);
        ring.rotation.x = Math.PI / 2.2;
        g.add(ring);
      }
      g.add(mesh(new THREE.CylinderGeometry(1.4 * s, 2 * s, 12 * s, 8), dim, 0, 6 * s, 0));
    } else if (kind === 'aurora') {
      g.add(mesh(new THREE.ConeGeometry(3 * s, 14 * s, 6), mat, 0, 7 * s, 0));
      const veil = mesh(new THREE.PlaneGeometry(16 * s, 7 * s), new THREE.MeshBasicMaterial({
        color: 0x9fe6c8, transparent: true, opacity: .28, fog: false, side: THREE.DoubleSide, depthWrite: false
      }), 0, 12 * s, 0);
      veil.rotation.y = .4;
      g.add(veil);
    } else if (kind === 'beacon') {
      g.add(mesh(new THREE.CylinderGeometry(1.6 * s, 2.6 * s, 14 * s, 8), dim, 0, 6 * s, 0));
      g.add(mesh(new THREE.SphereGeometry(1.1 * s, 10, 8), M.farLight, 0, 14 * s, 0));
    }
    root.add(g);
  }
  farCity('leaf', -140, 6, -40, 1.1);
  farCity('fort', -115, 20, 60, 1);
  farCity('gold', 120, 2, -40, 1);
  farCity('crystal', 95, 28, 90, .9);
  farCity('inverted', -26, -16, 120, 1);
  farCity('orbit', 140, 26, 40, .8);
  farCity('aurora', 30, 44, 150, .8);
  farCity('beacon', 150, 4, -70, .9);

  // Bonde distante: uma das poucas silhuetas em movimento.
  const farTram = new THREE.Group();
  farTram.position.set(-100, 24, -30);
  farTram.add(mesh(new THREE.BoxGeometry(4.2, 1.4, 1.6), M.farCity, 0, 0, 0));
  farTram.add(mesh(new THREE.BoxGeometry(4.4, .2, 1.8), M.farCityDim, 0, .8, 0));
  farTram.add(mesh(new THREE.SphereGeometry(.22, 6, 4), M.farLight, 1.9, .2, 0));
  root.add(farTram);
  const farCable = mesh(new THREE.BoxGeometry(210, .05, .05), M.farCityDim, 12, 24.9, 22);
  farCable.rotation.y = -.25;
  root.add(farCable);

  // --- Bonde principal entre Véspera e Marévia ------------------------------
  function buildRideTram() {
    const g = new THREE.Group();
    const floor = mesh(new THREE.BoxGeometry(3.6, .18, 2.5), M.woodDark, 0, .09, 0);
    g.add(floor);
    const roof = mesh(new THREE.BoxGeometry(3.8, .16, 2.7), M.copper, 0, 2.42, 0);
    roof.castShadow = true;
    g.add(roof);
    for (const [px, pz] of [[-1.65, -1.1], [1.65, -1.1], [-1.65, 1.1], [1.65, 1.1]]) {
      g.add(mesh(new THREE.BoxGeometry(.12, 2.3, .12), M.copperDark, px, 1.25, pz));
    }
    // Painéis baixos deixam as janelas abertas para as ilhas passarem.
    for (const s of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(3.4, .55, .1), M.patina, 0, .45, s * 1.18));
      g.add(mesh(new THREE.BoxGeometry(.1, .55, 2.2), M.patina, s * 1.72, .45, 0));
    }
    for (const s of [-1, 1]) {
      const bench = mesh(new THREE.BoxGeometry(2.7, .14, .5), M.wood, 0, .62, s * .72);
      g.add(bench);
    }
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xffe0a8, emissive: 0xffa94a, emissiveIntensity: 1.6, roughness: .4 });
    g.add(mesh(new THREE.SphereGeometry(.13, 8, 6), lampMat, 0, 2.26, 0));
    // Braço e roda no cabo.
    g.add(mesh(new THREE.BoxGeometry(.12, .8, .12), M.copperDark, 0, 2.86, 0));
    const wheel = mesh(new THREE.TorusGeometry(.22, .05, 6, 16), M.copper, 0, 3.22, 0);
    wheel.rotation.y = Math.PI / 2;
    g.add(wheel);
    g.userData.wheel = wheel;
    return g;
  }
  const tram = buildRideTram();
  tram.position.set(TRAM_DOCK_VESPERA.x, TRAM_DOCK_VESPERA.y, TRAM_DOCK_VESPERA.z);
  root.add(tram);

  // Cabo suspenso entre as docas.
  {
    const pts = [];
    for (let i = 0; i <= 32; i++) {
      const p = tramPoint(i / 32);
      pts.push(new THREE.Vector3(p.x, p.y + 3.3, p.z));
    }
    const cableGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, .07, 5, false);
    const cable = new THREE.Mesh(cableGeo, M.copperDark);
    root.add(cable);
    for (const dock of [TRAM_DOCK_VESPERA, TRAM_DOCK_MAREVIA]) {
      const mast = mesh(new THREE.CylinderGeometry(.18, .25, 7, 8), M.copperDark, dock.x, dock.y + 3, dock.z);
      root.add(mast);
      const arm = mesh(new THREE.BoxGeometry(.16, .16, 2.4), M.copper, dock.x, dock.y + 6.4, dock.z + 1.1);
      root.add(arm);
    }
  }
  let tramPose = 0;

  // --- Mar de nuvens em camadas ---------------------------------------------
  const cloudGroups = [];
  {
    const cr = seeded(91);
    const blobGeo = new THREE.IcosahedronGeometry(1, 1);
    const makeLayer = (mat, count, yBase, rMin, rMax, sMin, sMax) => {
      const layer = new THREE.Group();
      // Todos os blobs da camada viram uma única malha: 3 draw calls no lugar de 78.
      const geos = [];
      const blob = new THREE.Object3D();
      for (let i = 0; i < count; i++) {
        const a = cr() * TAU;
        const r = rMin + Math.sqrt(cr()) * (rMax - rMin);
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const y = yBase + (cr() - .5) * 3;
        const s = sMin + cr() * (sMax - sMin);
        blob.position.set(x, y, z);
        blob.scale.set(s, s * .24, s * .8);
        blob.rotation.set(0, cr() * TAU, 0);
        blob.updateMatrix();
        geos.push(blobGeo.clone().applyMatrix4(blob.matrix));
      }
      const merged = mergeGeometries(geos);
      geos.forEach((g) => g.dispose());
      layer.add(new THREE.Mesh(merged, mat));
      root.add(layer);
      cloudGroups.push({ group: layer, speed: .006 + cr() * .004 });
    };
    makeLayer(M.cloud, 34, -12, 34, 150, 6, 16);
    makeLayer(M.cloudDeep, 26, -21, 30, 155, 9, 22);
    makeLayer(M.cloud, 18, -8, 24, 55, 4, 9);
  }

  // --- Céu e partículas ------------------------------------------------------
  {
    const sr = seeded(31);
    // Poeira dourada suspensa sobre a cidade.
    const motePos = new Float32Array(260 * 3);
    for (let i = 0; i < 260; i++) {
      motePos[i * 3] = (sr() - .5) * 120;
      motePos[i * 3 + 1] = .4 + sr() * 8;
      motePos[i * 3 + 2] = 24 - sr() * 190;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({
      color: 0xffd9a0, size: .15, transparent: true, opacity: .5, fog: false, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    root.add(motes);
    root.userData.motes = motes;
  }
  const farTramA = { x: -89.7, y: 24.4, z: -3.9 };
  const farTramB = { x: 113.7, y: 24.4, z: 47.9 };

  // --- Interativos ----------------------------------------------------------
  const interactables = [
    // Demonstração de travessia.
    { id: 'circulo_vespera', kind: 'travel', city: 'vespera', x: VESPERA_CIRCLE.x, z: VESPERA_CIRCLE.z, radius: 3.9, label: 'Círculo de Travessia' },
    { id: 'circulo_marevia', kind: 'travel', city: 'marevia', x: MAREVIA_CIRCLE.x, z: MAREVIA_CIRCLE.z, radius: 4.1, label: 'Círculo de Travessia de Marévia' },
    { id: 'estacao_vespera', kind: 'tram', direction: 'toMarevia', x: STATION_VESPERA.x, z: STATION_VESPERA.z, radius: 3.6, label: 'Bonde para Marévia' },
    { id: 'estacao_marevia', kind: 'tram', direction: 'toVespera', x: STATION_MAREVIA.x, z: STATION_MAREVIA.z, radius: 3.6, label: 'Bonde para Véspera' },
    {
      id: 'costura_tempo', kind: 'seam', x: -68, z: -136, radius: 3.2, label: 'Costura do Tempo'
    },
    {
      id: 'roda_marévia', kind: 'lore', x: -80, z: -142, radius: 3.4, label: 'Roda d’Água de Marévia',
      text: 'A roda gira mesmo sem rio. Os canais trazem água do próprio céu, condensada nas pás ao amanhecer. Marévia nunca secou.'
    },
    { id: 'iara', kind: 'npc', x: -6, z: 6, radius: 2.6, label: 'Iara, vigia da praça' },
    { id: 'descanso', kind: 'rest', x: -3, z: 8, radius: 2.4, label: 'Braseiro de descanso' },
    {
      id: 'bussola', kind: 'lore', x: 0, z: 2.5, radius: 2.8, label: 'Bússola de Véspera', discoveryKey: 'bussola',
      text: 'Sem os ecos, a agulha de cobre esqueceu o norte. A cidade guarda a memória nos três distritos: o Pátio, o Jardim e o Santuário.'
    },
    { id: 'eco_patio', kind: 'echo', echoId: 'patio', x: 0, z: -8, radius: 2.6, label: 'Eco da Lanterna' },
    {
      id: 'arvore', kind: 'lore', x: 0, z: -53.6, radius: 2.9, label: 'Árvore Suspensa', discoveryKey: 'arvore',
      text: 'A árvore sustenta Véspera pelo alto. Suas raízes bebem a luz que resta — e cada folha guarda um fragmento da cidade.'
    },
    { id: 'placa', kind: 'hint', x: 0, z: -45, radius: 2.6, label: 'Placa antiga' },
    { id: 'simbolo_crescente', kind: 'symbol', symbol: 'crescente', x: -8, z: -65, radius: 2.3, label: 'Pedestal do Crescente' },
    { id: 'simbolo_espiral', kind: 'symbol', symbol: 'espiral', x: 0, z: -68, radius: 2.3, label: 'Pedestal da Espiral' },
    { id: 'simbolo_triangulo', kind: 'symbol', symbol: 'triangulo', x: 8, z: -65, radius: 2.3, label: 'Pedestal do Triângulo' },
    {
      id: 'telescopio', kind: 'lore', x: -38, z: -53, radius: 2.6, label: 'Telescópio do mirante', discoveryKey: 'mirante',
      text: 'Daqui se vê o Santuário da Aurora. As três pedras do enigma marcam o caminho até ele — crescente, espiral e triângulo.'
    },
    { id: 'eco_mirante', kind: 'echo', echoId: 'mirante', x: -36, z: -59, radius: 2.6, label: 'Eco do Mirante' },
    { id: 'selo_ambar', kind: 'seal', x: 18.4, z: -54, radius: 2.4, label: 'Selo de Âmbar' },
    { id: 'eco_ambar', kind: 'echo', echoId: 'ambar', x: 37, z: -54, radius: 2.6, label: 'Eco da Passarela' },
    {
      id: 'sino', kind: 'lore', x: 6, z: -90, radius: 2.5, label: 'Sino do Santuário', discoveryKey: 'sino',
      text: 'O sino está mudo desde a queda da luz. Quando a Aurora voltar, seu toque anunciará a nova manhã de Véspera.'
    }
  ];
  interactables.push(...planicie.interactables);

  // --- Estado e API ---------------------------------------------------------
  let time = 0;
  let compassActive = false, compassT = 0;
  let patioLit = false;
  let pastRevealed = false;
  let tramRiding = false;

  function setEchoVisual(id, collected, instant = false) {
    const p = echoPedestals[id];
    if (!p) return;
    p.collected = collected;
    if (instant) {
      p.crystal.scale.setScalar(collected ? .001 : 1);
      p.ringMat.opacity = collected ? .15 : .7;
      p.haloMat.opacity = collected ? 0 : .28;
      if (collected) p.crystalMat.emissiveIntensity = .25;
    }
  }

  function lightLanterns(instant = false) {
    patioLit = true;
    lanterns.forEach((l, i) => {
      l.delay = instant ? 0 : .12 * i;
      if (instant) l.mix = 1;
    });
    plazaLights.forEach((l) => { if (instant) l.intensity = 11; });
  }

  function fogOnEmblem(ped, on, instant = false) {
    const mat = ped.mat;
    mat.color.setHex(on ? 0xffe2b0 : 0x9bbcc4);
    mat.emissive.setHex(on ? 0xff9d3c : 0x2f8fa0);
    mat.emissiveIntensity = on ? 2.1 : .65;
    ped.active = on;
  }

  function openPatioAccess(instant = false) {
    openGate(gatePatio, boxes.patio);
    lightLanterns(instant);
    compassActive = true;
    if (instant) compassT = 4;
  }

  function solvePuzzleFx(instant = false) {
    openGate(gateGarden, boxes.garden);
    finalBridge.visible = true;
    if (!rects.includes(finalRect)) rects.push(finalRect);
    if (instant) finalSegments.forEach((s) => { s.mat.opacity = .6; });
  }

  function stabilizeAmberFx(instant = false) {
    if (amberStabilized) return;
    amberStabilized = true;
    if (!rects.includes(amberRect)) rects.push(amberRect);
    amberSegments.forEach((s) => {
      s.mat.color.setHex(0xffd79a);
      s.mat.opacity = instant ? .9 : .25;
    });
    amberRailMat.opacity = .7;
  }

  function openExit(instant = false) {
    exitOpen = true;
    exitBridge.visible = true;
    if (!rects.includes(exitRect)) rects.push(exitRect);
    if (!discs.includes(exitPlatform)) discs.push(exitPlatform);
    openGate(gateExit, boxes.exit);
    if (instant) {
      exitMats.forEach((m) => { m.opacity = .7; });
      exitLight.intensity = 10;
    }
  }

  const api = {
    world,
    interactables,
    spawn: PLAYER_START,
    checkpoint: CHECKPOINT,
    exit: EXIT_POINT,
    bossCore: BOSS_CORE,
    bossPedestalsPos: BOSS_PEDESTALS,
    echoSpots: ECHO_SPOTS,
    travelPoints: { vespera: VESPERA_CIRCLE, marevia: MAREVIA_CIRCLE, planicie: PORTAL },
    stationPoints: { toMarevia: STATION_VESPERA, toVespera: STATION_MAREVIA },
    mareviaCenter: MAREVIA_CENTER,
    tramDocks: { vespera: TRAM_DOCK_VESPERA, marevia: TRAM_DOCK_MAREVIA },
    spawnGround: GROUND_START,
    groundBaseY: GROUND_Y,
    planiciePortal: PORTAL,
    groundZoneAt: zoneAt,

    setArea(area) {
      world.area = area === 'ground' ? 'ground' : 'sky';
      return world.area;
    },
    get area() { return world.area; },

    setEcho(id) { setEchoVisual(id, true); },
    openPatioAccess(instant = false) { openPatioAccess(instant); },
    setSymbolActive(symbol, on) { const p = symbolPedestals[symbol]; if (p) fogOnEmblem(p, on); },
    resetSymbols() { for (const p of Object.values(symbolPedestals)) fogOnEmblem(p, false); },
    solvePuzzle(instant = false) { solvePuzzleFx(instant); },
    isAmberStabilized() { return amberStabilized; },
    stabilizeAmber(instant = false) { stabilizeAmberFx(instant); },
    setBossPhase(phase) {
      bossPhase = phase;
      const spread = phase === 2 ? 1.7 : 1;
      bossSpread = spread;
      arenaRings.forEach((m) => { m.color.setHex(phase === 2 ? 0xffc36b : 0x5fd8e8); m.opacity = phase === 2 ? .6 : .32; });
    },
    setBossPedestal(i, on = true) {
      const p = bossPedestals[i];
      if (!p) return;
      p.active = on;
      p.mat.color.setHex(on ? 0xffe2b0 : 0x8fb9c0);
      p.mat.emissive.setHex(on ? 0xff9d3c : 0x2f8fa0);
      p.mat.emissiveIntensity = on ? 2.2 : .5;
    },
    resetBossVisuals() {
      bossPhase = 1; bossSpread = 0; bossDead = false;
      boss.visible = true;
      core.scale.setScalar(1);
      coreMat.emissiveIntensity = 1.8;
      rings.forEach((r) => { r.mat.emissiveIntensity = .45; });
      arenaRings.forEach((m) => { m.color.setHex(0x5fd8e8); m.opacity = .32; });
      bossPedestals.forEach((p, i) => api.setBossPedestal(i, false));
      bossLight.color.setHex(0x64e6ff);
      bossLight.intensity = 6;
    },
    defeatBoss() {
      bossDead = true;
      bossSpread = 0;
      coreMat.emissiveIntensity = .6;
      rings.forEach((r) => { r.mat.emissiveIntensity = 1.1; });
      bossLight.color.setHex(0xffe2b0);
      bossLight.intensity = 10;
      openExit();
    },

    setCircleActive(city, on) {
      for (const c of travelCircles) {
        if (c.city !== city) continue;
        c.active = on;
        c.ringMats.forEach((m) => { m.opacity = on ? .42 : .12; });
        c.emblemMat.opacity = on ? .85 : .22;
        c.colMats.forEach((m) => { m.emissiveIntensity = on ? 1.3 : .1; });
      }
    },
    isPastRevealed() { return pastRevealed; },
    revealPast() { pastRevealed = true; },
    setTramDocked(city) {
      tramRiding = false;
      const dock = city === 'marevia' ? TRAM_DOCK_MAREVIA : TRAM_DOCK_VESPERA;
      const tan = tramTangent(city === 'marevia' ? 1 : 0);
      tram.position.set(dock.x, dock.y, dock.z);
      tram.rotation.y = headingYaw(tan);
      tramPose = city === 'marevia' ? 1 : 0;
    },
    setTramRide(t) {
      const k = Math.max(0, Math.min(1, Number(t) || 0));
      const p = tramPoint(k);
      const tan = tramTangent(k);
      tram.position.set(p.x, p.y, p.z);
      tram.rotation.y = headingYaw(tan);
      tramPose = k;
      tramRiding = true;
      return p;
    },

    // Devolve Véspera ao estado inicial (Jogar de novo / Continuar / Sair).
    resetAll() {
      patioLit = false;
      lanterns.forEach((l) => { l.mix = 0; l.delay = 0; });
      plazaLights.forEach((l) => { l.intensity = 0; });
      compassActive = false;
      compassT = 0;
      needle.rotation.y = -2.4;
      compassRing.rotation.z = 0;

      for (const id of Object.keys(echoPedestals)) {
        const p = echoPedestals[id];
        setEchoVisual(id, false, true);
        p.crystal.position.y = p.baseY;
        p.crystal.rotation.set(0, 0, 0);
        p.crystalMat.emissiveIntensity = 1.5;
        p.ringMat.opacity = .7;
        p.haloMat.opacity = .28;
      }

      for (const [gate, box] of [[gatePatio, boxes.patio], [gateGarden, boxes.garden], [gateExit, boxes.exit]]) {
        gate.userData.open = false;
        if (gate.userData.barrier) gate.userData.barrier.visible = true;
        if (gate.userData.barrierMat) gate.userData.barrierMat.opacity = .32;
        if (!world.boxes.includes(box)) world.boxes.push(box);
      }

      for (const p of Object.values(symbolPedestals)) fogOnEmblem(p, false);

      amberStabilized = false;
      const ai = rects.indexOf(amberRect);
      if (ai >= 0) rects.splice(ai, 1);
      amberSegments.forEach((s) => {
        s.mat.color.setHex(0xffc36b);
        s.mat.opacity = .22;
        s.seg.position.y = .06;
      });
      amberRailMat.opacity = 0;

      const fi = rects.indexOf(finalRect);
      if (fi >= 0) rects.splice(fi, 1);
      finalBridge.visible = false;
      finalSegments.forEach((s) => { s.mat.opacity = .55; });

      const ei = rects.indexOf(exitRect);
      if (ei >= 0) rects.splice(ei, 1);
      const di = discs.indexOf(exitPlatform);
      if (di >= 0) discs.splice(di, 1);
      exitOpen = false;
      exitBridge.visible = false;
      exitMats.forEach((m) => { m.opacity = .6; });
      exitLight.intensity = 0;

      pastRevealed = false;
      if (apiPast) {
        apiPast.seamMat.opacity = .34;
        apiPast.ghostMat.opacity = 0;
        apiPast.seam.rotation.y = 0;
      }
      travelCircles.forEach((c) => api.setCircleActive(c.city, false));
      api.setTramDocked('vespera');

      api.resetBossVisuals();
    },

    // Restaura o cenário a partir do progresso salvo (Continuar / checkpoint).
    applyProgress(p) {
      if (!p) return;
      const echoes = new Set(p.echoes || []);
      setEchoVisual('patio', echoes.has('patio'), true);
      setEchoVisual('mirante', echoes.has('mirante'), true);
      setEchoVisual('ambar', echoes.has('ambar'), true);
      for (const ped of Object.values(symbolPedestals)) fogOnEmblem(ped, false, true);
      for (const sym of p.symbols || []) api.setSymbolActive(sym, true);
      if (echoes.has('patio')) openPatioAccess(true);
      if (echoes.has('ambar')) stabilizeAmberFx(true);
      if (p.solved) solvePuzzleFx(true);
    },

    update(dt) {
      time += dt;
      const t = time;

      // Lanternas.
      for (const l of lanterns) {
        if (l.delay > 0) { l.delay -= dt; continue; }
        const target = patioLit ? 1 : 0;
        l.mix += (target - l.mix) * Math.min(1, dt * 1.8);
        const glow = l.mix * (2.0 + Math.sin(t * 2.1 + l.phase) * .25);
        l.mat.emissiveIntensity = .06 + Math.max(0, glow);
        l.orb.scale.setScalar(1 + l.mix * .12 + Math.sin(t * 1.7 + l.phase) * .02 * l.mix);
      }
      const plazaLevel = lanterns.reduce((a, l) => a + l.mix, 0) / lanterns.length;
      plazaLights.forEach((l) => { l.intensity += (plazaLevel * 11 - l.intensity) * Math.min(1, dt * .8); });

      // Bússola: depois do eco, gira e aponta para o norte.
      if (compassActive) {
        compassT += dt;
        const settle = Math.min(1, compassT / 2.4);
        const eased = 1 - Math.pow(1 - settle, 3);
        needle.rotation.y = -2.4 + (2.4 * eased) + Math.sin(t * 1.3) * .025 * settle;
        compassRing.rotation.z += dt * .12 * (1 - settle);
      }

      // Portões: fade da barreira.
      for (const gate of [gatePatio, gateGarden, gateExit]) {
        const d = gate.userData;
        if (d.open && d.barrierMat && d.barrierMat.opacity > 0) {
          d.barrierMat.opacity = Math.max(0, d.barrierMat.opacity - dt * .55);
          if (d.barrierMat.opacity <= .01) d.barrier.visible = false;
        } else if (!d.open && d.barrierMat) {
          d.barrierMat.opacity = .3 + Math.sin(t * 2.2) * .07;
        }
      }

      // Cristais de eco.
      for (const p of Object.values(echoPedestals)) {
        const targetScale = p.collected ? .001 : 1;
        p.crystal.scale.x += (targetScale - p.crystal.scale.x) * Math.min(1, dt * 5);
        p.crystal.scale.y = p.crystal.scale.z = p.crystal.scale.x;
        if (!p.collected) {
          p.crystal.position.y = p.baseY + Math.sin(t * 1.6 + p.phase) * .13;
          p.crystal.rotation.y += dt * 1.3;
          p.ringMat.opacity = .55 + Math.sin(t * 2 + p.phase) * .15;
          p.haloMat.opacity = .22 + Math.sin(t * 2.6 + p.phase) * .1;
          p.halo.rotation.y = Math.sin(t * .6 + p.phase) * .35;
        }
      }

      // Ponte de âmbar oscilante (até ser selada).
      for (const s of amberSegments) {
        if (!amberStabilized) {
          s.mat.opacity = .16 + Math.max(0, Math.sin(t * 6 + s.phase)) * .18;
          s.seg.position.y = .06 + Math.sin(t * 2 + s.phase) * .03;
        } else {
          s.mat.opacity += (.88 - s.mat.opacity) * Math.min(1, dt * 3);
          s.seg.position.y += (.06 - s.seg.position.y) * Math.min(1, dt * 3);
        }
      }
      if (amberStabilized) amberRailMat.opacity += (.7 - amberRailMat.opacity) * Math.min(1, dt * 3);

      // Ponte final e de saída: brilho suave.
      for (const s of finalSegments) s.mat.opacity = .5 + Math.sin(t * 1.8 + s.phase) * .1;
      if (exitOpen) for (const m of exitMats) m.opacity = .55 + Math.sin(t * 1.6) * .12;
      const exitTarget = exitOpen ? 10 : 0;
      exitLight.intensity += (exitTarget - exitLight.intensity) * Math.min(1, dt * 1.2);

      // Árvore e copa.
      canopy.rotation.z = Math.sin(t * .4) * .025;
      canopy.rotation.x = Math.cos(t * .33) * .02;

      // Guardião.
      if (!bossDead) {
        core.rotation.y += dt * .5;
        core.position.y = Math.sin(t * 1.2) * .15;
        rings.forEach((r, i) => {
          r.mesh.rotation.x += dt * r.speed * (bossPhase === 2 ? 2.1 : 1);
          r.mesh.rotation.z += dt * r.speed * .6;
          const s = 1 + bossSpread * (.18 + i * .12);
          r.mesh.scale.setScalar(s);
          r.mesh.position.y = Math.sin(t * .9 + r.bob) * .12 * bossSpread;
          r.mat.emissiveIntensity = (bossPhase === 2 ? .75 : .45) + Math.sin(t * 2.4 + i) * .1;
        });
        coreMat.emissiveIntensity = (bossPhase === 2 ? 2.2 : 1.8) + Math.sin(t * 3) * .2;
        bossLight.intensity = (bossPhase === 2 ? 9 : 6) + Math.sin(t * 2.2) * .6;
      } else {
        core.rotation.y += dt * .15;
        core.position.y += (-.9 - core.position.y) * Math.min(1, dt * .8);
        core.scale.setScalar(core.scale.x + (1.35 - core.scale.x) * Math.min(1, dt * .7));
        rings.forEach((r) => {
          r.mesh.rotation.x += dt * .08;
          r.mesh.scale.x += (1 - r.mesh.scale.x) * Math.min(1, dt * .8);
          r.mesh.scale.y = r.mesh.scale.z = r.mesh.scale.x;
          r.mesh.position.y += (0 - r.mesh.position.y) * Math.min(1, dt * .8);
        });
      }

      // Partículas: deriva lenta.
      const motes = root.userData.motes;
      if (motes) motes.rotation.y = t * .012;

      // Cristais ativos dos símbolos pulsam.
      for (const p of Object.values(symbolPedestals)) {
        if (p.active) p.mat.emissiveIntensity = 1.8 + Math.sin(t * 3.2) * .5;
      }

      // Bandeiras: cada uma ondula no seu ritmo.
      for (const f of flags) {
        f.cloth.rotation.y = Math.sin(t * 1.6 + f.phase) * .22;
        f.cloth.rotation.z = Math.sin(t * 2.1 + f.base * 9) * .05;
        f.cloth.position.z = Math.sin(t * 1.9 + f.phase) * .04;
      }

      // Copas douradas balançam devagar.
      for (const tr of goldTrees) {
        tr.crown.rotation.z = Math.sin(t * .55 + tr.phase) * .03;
        tr.crown.rotation.x = Math.cos(t * .43 + tr.phase) * .025;
      }

      // Água: brilho ondula.
      M.water.opacity = .66 + Math.sin(t * .9) * .06;
      for (const w of waterStrips) {
        w.position.y = w.userData.baseY + Math.sin(t * 1.2 + w.position.x * .3) * .012;
      }

      // Bondinhos suspensos de Marévia.
      for (const h of hangingCars) {
        h.car.rotation.z = Math.sin(t * .7 + h.phase) * .045;
        h.car.position.y = h.baseY + Math.sin(t * .9 + h.phase) * .08;
      }

      // Círculos de travessia: emblema gira, anéis e colunas pulsam.
      for (const c of travelCircles) {
        const level = c.active ? 1 : .35;
        c.emblem.rotation.y += dt * (c.active ? .35 : .12);
        c.ringMats.forEach((m, i) => {
          m.opacity = (c.active ? .34 : .1) + Math.sin(t * (.5 + i * .3) + c.phase) * .09 * level;
        });
        c.colMats.forEach((m, i) => {
          m.emissiveIntensity = (c.active ? 1.3 : .1) + Math.sin(t * 2.4 + i) * .25 * level;
        });
      }

      // Roda d'água de Marévia.
      if (mareviaWheel) mareviaWheel.rotation.z += dt * .35;

      // Costura do Tempo e a estação antiga.
      if (apiPast) {
        if (pastRevealed) {
          apiPast.seamMat.opacity = Math.min(1, apiPast.seamMat.opacity + dt * .9);
          apiPast.ghostMat.opacity = Math.min(.55, apiPast.ghostMat.opacity + dt * .3);
        } else {
          apiPast.seamMat.opacity = .3 + Math.sin(t * 2.6) * .12;
        }
        apiPast.seam.rotation.y = Math.sin(t * .5) * .16;
      }

      // Anéis suspensos da Torre do Horizonte.
      for (const r of towerRings) {
        r.ring.rotation.z = Math.sin(t * r.speed * 2 + r.phase) * .14;
        r.ring.position.y = Math.sin(t * r.speed * 3 + r.phase) * .7;
      }

      // Bonde distante cruzando o céu.
      {
        const u = (t * .012) % 1;
        const tri = u < .5 ? u * 2 : 2 - u * 2;
        farTram.position.x = farTramA.x + (farTramB.x - farTramA.x) * tri;
        farTram.position.z = farTramA.z + (farTramB.z - farTramA.z) * tri;
        farTram.position.y = farTramA.y + Math.sin(tri * Math.PI) * 1.4;
        farTram.rotation.y = u < .5
          ? headingYaw({ x: farTramB.x - farTramA.x, z: farTramB.z - farTramA.z })
          : headingYaw({ x: farTramA.x - farTramB.x, z: farTramA.z - farTramB.z });
      }

      // Roda do bonde principal.
      if (tram.userData.wheel) tram.userData.wheel.rotation.z += dt * (tramRiding ? 5 : .3);

      // Nuvens derivam em camadas.
      for (const c of cloudGroups) c.group.rotation.y = t * c.speed;

      // Planície: moinho, águas, bandeiras, névoa e portal.
      planicie.update(dt);
    }
  };

  // Guarda luzes e nomes úteis para depuração leve.
  api.debug = { lanterns, gatePatio, gateGarden, gateExit, boss, rings, bossLight, compass, needle };

  return api;
}
