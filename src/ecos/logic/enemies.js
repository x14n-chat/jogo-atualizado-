// IA pura dos inimigos de Véspera. Sentinela lenta e criatura de cristal ágil.
// Sem THREE: posição 2D, estados e eventos.
export const ENEMY_TYPES = Object.freeze({
  sentinel: Object.freeze({ name: 'Sentinela de Pedra', hp: 70, speed: 1.6, range: 2.1, windup: .85, dmg: 14, cooldown: 2.1, radius: .78, aggro: 10 }),
  crystal: Object.freeze({ name: 'Criatura de Cristal', hp: 45, speed: 3.2, range: 1.8, windup: .45, dmg: 9, cooldown: 1.3, radius: .55, aggro: 11 })
});

export function createEnemy({ id, type = 'sentinel', x = 0, z = 0, homeX = x, homeZ = z }) {
  const def = ENEMY_TYPES[type] || ENEMY_TYPES.sentinel;
  return {
    id, type, x, z, homeX, homeZ,
    hp: def.hp, maxHp: def.hp, radius: def.radius,
    alive: true, aggro: false, state: 'idle', t: 0, cooldown: 0,
    flash: 0, knockX: 0, knockZ: 0
  };
}

function moveEnemy(e, dx, dz, blocked) {
  if (!blocked) { e.x += dx; e.z += dz; return; }
  if (!blocked(e.x + dx, e.z, e.radius)) e.x += dx;
  if (!blocked(e.x, e.z + dz, e.radius)) e.z += dz;
}

// Retorna eventos de golpe no jogador; a arena aplica dano e i-frames.
export function stepEnemy(e, dt, ctx) {
  const events = [];
  if (!e.alive) return events;
  const def = ENEMY_TYPES[e.type] || ENEMY_TYPES.sentinel;
  const player = ctx.player;
  e.flash = Math.max(0, e.flash - dt);

  // Knockback integrado com decaimento exponencial.
  if (e.knockX || e.knockZ) {
    moveEnemy(e, e.knockX * dt, e.knockZ * dt, ctx.isBlocked);
    const decay = Math.exp(-8 * dt);
    e.knockX *= decay;
    e.knockZ *= decay;
    if (Math.hypot(e.knockX, e.knockZ) < .04) { e.knockX = 0; e.knockZ = 0; }
  }

  e.cooldown = Math.max(0, e.cooldown - dt);
  const dx = player.x - e.x, dz = player.z - e.z;
  const dist = Math.hypot(dx, dz);

  if (!e.aggro) {
    if (player.alive && dist <= def.aggro) e.aggro = true;
    return events;
  }
  if (!player.alive) return events;

  if (e.state === 'stunned') {
    e.t += dt;
    if (e.t >= .32) { e.state = 'seek'; e.t = 0; }
    return events;
  }
  if (e.state === 'recover') {
    e.t += dt;
    if (e.t >= .5) { e.state = 'seek'; e.t = 0; }
    return events;
  }
  if (e.state === 'windup') {
    e.t += dt;
    if (e.t >= def.windup) {
      if (dist <= def.range + .75) events.push({ type: 'hitPlayer', dmg: def.dmg });
      e.state = 'recover';
      e.t = 0;
      e.cooldown = def.cooldown;
    }
    return events;
  }

  // seek (e estado inicial após acordar)
  if (e.state === 'idle') e.state = 'seek';
  if (dist > def.range) {
    const inv = dist > 1e-5 ? 1 / dist : 0;
    const step = def.speed * dt;
    moveEnemy(e, dx * inv * step, dz * inv * step, ctx.isBlocked);
  } else if (e.cooldown <= 0) {
    e.state = 'windup';
    e.t = 0;
  }
  return events;
}

export function hurtEnemy(e, dmg, fromX, fromZ, impulse = 4) {
  if (!e.alive) return { hit: false, killed: false };
  e.hp = Math.max(0, e.hp - Math.max(0, dmg));
  e.flash = .14;
  let dx = e.x - fromX, dz = e.z - fromZ;
  const len = Math.hypot(dx, dz);
  if (len < 1e-5) { dx = 0; dz = 1; }
  else { dx /= len; dz /= len; }
  e.knockX += dx * impulse;
  e.knockZ += dz * impulse;
  // Mesmo adormecido, levar um golpe desperta e atordoa.
  e.aggro = true;
  e.state = 'stunned';
  e.t = 0;
  e.cooldown = Math.max(e.cooldown, .4);
  if (e.hp === 0) { e.alive = false; return { hit: true, killed: true }; }
  return { hit: true, killed: false };
}

export function separateEnemies(enemies) {
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j];
      if (!b.alive) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const min = a.radius + b.radius + .18;
      if (dist >= min || dist < 1e-5) continue;
      const push = (min - dist) / 2;
      const nx = dx / dist, nz = dz / dist;
      a.x -= nx * push; a.z -= nz * push;
      b.x += nx * push; b.z += nz * push;
    }
  }
}
