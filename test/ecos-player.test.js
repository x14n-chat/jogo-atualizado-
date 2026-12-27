import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VITALS, createVitals, stepVitals, canDodge, startDodge, isInvulnerable,
  damagePlayer, healPlayer, addCharge, resetCharge, canCastMagic, releaseMagic
} from '../src/ecos/logic/player.js';

test('energia regenera com o tempo', () => {
  const v = createVitals();
  v.energy = 50;
  stepVitals(v, 1);
  assert.ok(Math.abs(v.energy - (50 + VITALS.regen)) < 1e-9);
});

test('esquiva tem duração, i-frames e cooldown', () => {
  const v = createVitals();
  assert.equal(startDodge(v), true);
  assert.equal(canDodge(v), false);
  assert.equal(isInvulnerable(v), true);
  stepVitals(v, .3);
  assert.equal(isInvulnerable(v), false);
  assert.equal(canDodge(v), false);
  stepVitals(v, .35);
  assert.equal(canDodge(v), true);
});

test('esquiva impede dano; dano aplica invulnerabilidade curta', () => {
  const v = createVitals();
  startDodge(v);
  assert.equal(damagePlayer(v, 20).applied, false);
  assert.equal(v.hp, 100);
  stepVitals(v, .3);
  const first = damagePlayer(v, 20);
  assert.equal(first.applied, true);
  assert.equal(v.hp, 80);
  assert.equal(damagePlayer(v, 20).applied, false);
  stepVitals(v, VITALS.hurtIframe + .01);
  assert.equal(damagePlayer(v, 20).applied, true);
  assert.equal(v.hp, 60);
});

test('vida chega a zero e marca a morte', () => {
  const v = createVitals();
  const result = damagePlayer(v, 500);
  assert.equal(result.applied, true);
  assert.equal(result.died, true);
  assert.equal(v.dead, true);
  assert.equal(v.hp, 0);
  assert.equal(startDodge(v), false);
});

test('cura respeita o máximo', () => {
  const v = createVitals();
  v.hp = 40;
  assert.equal(healPlayer(v, 35), true);
  assert.equal(v.hp, 75);
  assert.equal(healPlayer(v, 100), true);
  assert.equal(v.hp, 100);
  assert.equal(healPlayer(v, 10), false);
});

test('magia exige carga mínima e energia', () => {
  const v = createVitals();
  addCharge(v, .2);
  assert.equal(releaseMagic(v), false);
  assert.equal(v.charge, 0);
  assert.equal(v.energy, 100);

  addCharge(v, .5);
  assert.equal(releaseMagic(v), true);
  assert.equal(v.energy, 100 - VITALS.magicCost);

  v.energy = 10;
  addCharge(v, .6);
  assert.equal(canCastMagic(v), false);
  assert.equal(releaseMagic(v), false);
  assert.equal(v.charge, 0);
});

test('carga é limitada e pode ser cancelada', () => {
  const v = createVitals();
  addCharge(v, 5);
  assert.equal(v.charge, VITALS.magicChargeMax);
  resetCharge(v);
  assert.equal(v.charge, 0);
});
