// Fases do Guardião da Bússola. Puro: vida, escudo e pedestais.
export const BOSS = Object.freeze({
  maxHp: 320,
  phaseThreshold: 160,
  pedestals: 3,
  dmgWave: 16,
  dmgSlam: 20
});

export function createBossState() {
  return {
    hp: BOSS.maxHp, maxHp: BOSS.maxHp,
    phase: 1, shield: false, alive: true,
    pedestals: [false, false, false], coreDown: false
  };
}

export function damageBoss(state, amount) {
  if (!state.alive) return { applied: false, blocked: false, died: false, phaseChanged: false };
  if (state.phase === 2 && state.shield) {
    return { applied: false, blocked: true, died: false, phaseChanged: false };
  }
  state.hp = Math.max(0, state.hp - Math.max(0, amount));
  let phaseChanged = false;
  if (state.phase === 1 && state.hp <= BOSS.phaseThreshold) {
    state.phase = 2;
    state.shield = true;
    phaseChanged = true;
  }
  const died = state.hp <= 0;
  if (died) {
    state.alive = false;
    state.shield = false;
    state.coreDown = true;
  }
  return { applied: true, blocked: false, died, phaseChanged };
}

export function activateBossPedestal(state, index) {
  if (!state.alive || state.phase !== 2 || !state.shield) {
    return { activated: false, opened: false };
  }
  if (index < 0 || index >= state.pedestals.length || state.pedestals[index]) {
    return { activated: false, opened: false };
  }
  state.pedestals[index] = true;
  const opened = state.pedestals.every(Boolean);
  if (opened) {
    state.shield = false;
    state.coreDown = true;
  }
  return { activated: true, opened };
}

export function bossActiveCount(state) {
  return state.pedestals.filter(Boolean).length;
}

export function bossBarValue(state) {
  return Math.max(0, Math.min(1, state.hp / state.maxHp));
}
