// Colisão 2D no plano XZ. Sem THREE: trabalha com vetores simples.
// world = { half, circles:[{x,z,radius}], boxes:[{x,z,halfW,halfD,height}],
//           walk?:{discs:[{x,z,r}], rects:[{x,z,halfW,halfD}]} }
// Área terrestre: world.area = 'ground' com world.ground = { minX,maxX,minZ,maxZ,
//   blocked(x,z) }, world.groundCircles e world.groundBoxes no lugar de walk/circles/boxes.
export const PLAYER_RADIUS = 0.45;

function hitsCircle(x, z, c, radius) {
  return Math.hypot(x - c.x, z - c.z) < c.radius + radius;
}

function hitsBox(x, z, b, radius) {
  return Math.abs(x - b.x) < b.halfW + radius && Math.abs(z - b.z) < b.halfD + radius;
}

// Regiões caminháveis: ilhas e pontes. Fora delas não há chão.
function insideWalk(x, z, walk) {
  for (const d of walk.discs || []) if (Math.hypot(x - d.x, z - d.z) <= d.r) return true;
  for (const r of walk.rects || []) if (Math.abs(x - r.x) <= r.halfW && Math.abs(z - r.z) <= r.halfD) return true;
  return false;
}

export function isBlocked(x, z, world, radius = PLAYER_RADIUS, { swim = false } = {}) {
  const half = world.half - radius;
  if (Math.abs(x) > half || Math.abs(z) > half) return true;
  if (world.area === 'ground' && world.ground) {
    const g = world.ground;
    if (x < g.minX + radius || x > g.maxX - radius || z < g.minZ + radius || z > g.maxZ - radius) return true;
    if (g.blocked?.(x, z) || (!swim && g.waterAt?.(x, z) != null)) return true;
    for (const c of world.groundCircles || []) if (hitsCircle(x, z, c, radius)) return true;
    for (const b of world.groundBoxes || []) if (hitsBox(x, z, b, radius)) return true;
    return false;
  }
  if (world.walk && !insideWalk(x, z, world.walk)) return true;
  for (const c of world.circles || []) if (hitsCircle(x, z, c, radius)) return true;
  for (const b of world.boxes || []) if (hitsBox(x, z, b, radius)) return true;
  return false;
}

// Resolve X e depois Z: encostar de lado desliza pelo obstáculo em vez de parar.
export function moveAndCollide(x, z, dx, dz, world, radius = PLAYER_RADIUS, options) {
  let nx = x + dx, nz = z, hitX = false, hitZ = false;
  if (isBlocked(nx, nz, world, radius, options)) { nx = x; hitX = true; }
  nz = z + dz;
  if (isBlocked(nx, nz, world, radius, options)) { nz = z; hitZ = true; }
  return { x: nx, z: nz, hitX, hitZ };
}

// Distância (em xz) até a entrada de uma caixa ao longo de um raio unitário.
function rayBoxDistance(ox, oz, dx, dz, b, radius) {
  const halfW = b.halfW + radius, halfD = b.halfD + radius;
  let enter = -Infinity, exit = Infinity;
  if (Math.abs(dx) < 1e-9) {
    if (ox < b.x - halfW || ox > b.x + halfW) return Infinity;
  } else {
    const a = (b.x - halfW - ox) / dx, c = (b.x + halfW - ox) / dx;
    enter = Math.max(enter, Math.min(a, c));
    exit = Math.min(exit, Math.max(a, c));
  }
  if (Math.abs(dz) < 1e-9) {
    if (oz < b.z - halfD || oz > b.z + halfD) return Infinity;
  } else {
    const a = (b.z - halfD - oz) / dz, c = (b.z + halfD - oz) / dz;
    enter = Math.max(enter, Math.min(a, c));
    exit = Math.min(exit, Math.max(a, c));
  }
  if (exit < Math.max(0, enter)) return Infinity;
  return enter > 0 ? enter : 0;
}

// Parâmetro t em [0,1] do ponto livre mais distante entre `from` e `to`.
// Circulos (pilares) bloqueiam integralmente; caixas abaixo do olho são ignoradas.
export function cameraClearDistance(from, to, world, { eyeY = Infinity, minDist = 1.2, radius = 0 } = {}) {
  const dx = to.x - from.x, dz = to.z - from.z;
  const flat = Math.hypot(dx, dz), length = Math.hypot(dx, to.y - from.y, dz);
  if (length < 1e-6) return 0;
  const minT = Math.min(1, minDist / length);
  const ground = world.area === 'ground' && world.ground;
  const circles = ground ? (world.groundCircles || []) : (world.circles || []);
  const boxes = ground ? (world.groundBoxes || []) : (world.boxes || []);
  let hit = 1;
  if (flat > 1e-6) {
    const ix = dx / flat, iz = dz / flat;
    for (const c of circles) {
      const relx = c.x - from.x, relz = c.z - from.z;
      const proj = relx * ix + relz * iz;
      const perp2 = relx * relx + relz * relz - proj * proj;
      const paddedRadius = c.radius + radius;
      if (perp2 >= paddedRadius * paddedRadius) continue;
      const enter = proj - Math.sqrt(paddedRadius * paddedRadius - perp2);
      if (enter >= 0) hit = Math.min(hit, enter / flat);
    }
    for (const b of boxes) {
      if ((b.height ?? Infinity) < eyeY) continue;
      const distance = rayBoxDistance(from.x, from.z, ix, iz, b, radius);
      if (Number.isFinite(distance)) hit = Math.min(hit, distance / flat);
    }
  }
  return Math.max(minT, Math.min(1, hit));
}
