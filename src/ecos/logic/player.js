// Vitais, esquiva e magia carregada da guardiã. Puro: sem THREE e sem DOM.
export const VITALS = Object.freeze({
  maxHp: 100,
  maxEnergy: 100,
  regen: 9,
  dodgeDuration: .18,
  dodgeIframe: .26,
  dodgeCooldown: .6,
  hurtIframe: .7,
  magicCost: 35,
  magicChargeMin: .35,
  magicChargeMax: 1.15
});

export function createVitals() {
  return {
    hp: VITALS.maxHp, maxHp: VITALS.maxHp,
    energy: VITALS.maxEnergy, maxEnergy: VITALS.maxEnergy,
    invuln: 0, dodgeT: 0, dodgeI: 0, dodgeCd: 0,
    charge: 0, dead: false
  };
}

export function stepVitals(v, dt) {
  v.invuln = Math.max(0, v.invuln - dt);
  v.dodgeT = Math.max(0, v.dodgeT - dt);
  v.dodgeI = Math.max(0, v.dodgeI - dt);
  v.dodgeCd = Math.max(0, v.dodgeCd - dt);
  if (!v.dead) v.energy = Math.min(v.maxEnergy, v.energy + VITALS.regen * dt);
}

export function canDodge(v) {
  return !v.dead && v.dodgeCd <= 0;
}

export function startDodge(v) {
  if (!canDodge(v)) return false;
  v.dodgeT = VITALS.dodgeDuration;
  v.dodgeI = VITALS.dodgeIframe;
  v.dodgeCd = VITALS.dodgeCooldown;
  v.charge = 0;
  return true;
}

export function isInvulnerable(v) {
  return v.dead || v.invuln > 0 || v.dodgeI > 0;
}

export function damagePlayer(v, amount) {
  if (isInvulnerable(v)) return { applied: false, died: false };
  v.hp = Math.max(0, v.hp - Math.max(0, amount));
  v.invuln = VITALS.hurtIframe;
  const died = v.hp === 0;
  if (died) { v.dead = true; v.charge = 0; }
  return { applied: true, died };
}

export function healPlayer(v, amount) {
  if (v.dead) return false;
  const before = v.hp;
  v.hp = Math.min(v.maxHp, v.hp + Math.max(0, amount));
  return v.hp > before;
}

export function addCharge(v, dt) {
  if (v.dead) return;
  v.charge = Math.min(VITALS.magicChargeMax, v.charge + dt);
}

export function resetCharge(v) {
  v.charge = 0;
}

export function canCastMagic(v) {
  return !v.dead && v.energy >= VITALS.magicCost;
}

// Solta a magia apenas se carregou o mínimo e há energia. Sempre limpa a carga.
export function releaseMagic(v) {
  const charged = v.charge >= VITALS.magicChargeMin;
  v.charge = 0;
  if (v.dead || !charged || v.energy < VITALS.magicCost) return false;
  v.energy -= VITALS.magicCost;
  return true;
}
