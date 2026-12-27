// Combate da Lâmina de Aurora: três golpes com silhuetas distintas,
// fila curta de comandos e arco de acerto. Puro: sem THREE e sem DOM.
export const COMBO = Object.freeze([
  Object.freeze({ dmg: 18, range: 2.3, halfAngle: 1.05, windup: .09, active: .12, recovery: .22, knock: 3.2, trail: .75 }),
  Object.freeze({ dmg: 22, range: 2.5, halfAngle: 1.24, windup: .11, active: .14, recovery: .24, knock: 4.4, trail: 1.1 }),
  Object.freeze({ dmg: 34, range: 2.7, halfAngle: 1.38, windup: .15, active: .16, recovery: .34, knock: 6.5, trail: 1.5 })
]);
export const COMBO_WINDOW = .55;
export const QUEUE_WINDOW = .3;

export function createWeaponState() {
  return { phase: 'idle', t: 0, combo: 0, idleT: 0, queued: false, queueT: 0, hitDone: false, swings: 0 };
}

function startSwing(state) {
  state.phase = 'windup';
  state.t = 0;
  state.hitDone = false;
  state.queued = false;
  state.queueT = 0;
  state.swings += 1;
  return { started: true, combo: state.combo };
}

// Durante um golpe, o pedido fica na fila por 300 ms. Um único slot evita
// ações duplicadas quando o jogador clica várias vezes.
export function requestAttack(state) {
  if (state.phase === 'idle') return startSwing(state);
  state.queued = true;
  state.queueT = QUEUE_WINDOW;
  return { started: false, combo: state.combo };
}

export function stepWeapon(state, dt) {
  if (state.queueT > 0) state.queueT = Math.max(0, state.queueT - dt);
  if (state.phase === 'idle') {
    state.idleT += dt;
    if (state.idleT > COMBO_WINDOW) state.combo = 0;
    if (state.queued && state.queueT > 0) return startSwing(state);
    return { started: false, combo: state.combo };
  }
  const move = COMBO[state.combo];
  state.t += dt;
  if (state.phase === 'windup' && state.t >= move.windup) {
    state.phase = 'active';
    state.t -= move.windup;
  } else if (state.phase === 'active' && state.t >= move.active) {
    state.phase = 'recovery';
    state.t -= move.active;
  } else if (state.phase === 'recovery' && state.t >= move.recovery) {
    state.phase = 'idle';
    state.idleT = 0;
    state.t = 0;
    state.combo = (state.combo + 1) % COMBO.length;
    if (state.queued && state.queueT > 0) return startSwing(state);
  }
  return { started: false, combo: state.combo };
}

export function currentSwing(state) {
  return state.phase === 'idle' ? null : COMBO[state.combo];
}

export function swingPose(state) {
  if (state.phase === 'idle') return null;
  const move = COMBO[state.combo];
  return { combo: state.combo, phase: state.phase, t: Math.min(1, state.t / move[state.phase]) };
}

export function isSwingActive(state) {
  return state.phase === 'active';
}

export function canHit(state) {
  return state.phase === 'active' && !state.hitDone;
}

export function markHit(state) {
  state.hitDone = true;
}

// Multiplicador de velocidade enquanto ataca: golpe quase planta o passo;
// a recuperação libera um avanço curto.
export function moveScale(state) {
  if (state.phase === 'windup') return .12;
  if (state.phase === 'active') return .06;
  if (state.phase === 'recovery') return .3;
  return 1;
}

// O alvo está no arco? `range` já deve incluir o raio do alvo.
export function inArc(target, origin, yaw, range, halfAngle) {
  const dx = target.x - origin.x;
  const dz = target.z - origin.z;
  const dist = Math.hypot(dx, dz);
  if (dist > range) return false;
  if (dist < 1e-5) return true;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const dot = (dx * fx + dz * fz) / dist;
  return dot >= Math.cos(halfAngle);
}
