import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMBO, COMBO_WINDOW, QUEUE_WINDOW, createWeaponState, requestAttack, stepWeapon,
  currentSwing, swingPose, isSwingActive, canHit, markHit, moveScale, inArc
} from '../src/ecos/logic/weapon.js';

function finishSwing(state) {
  stepWeapon(state, .2); // windup -> active
  stepWeapon(state, .2); // active -> recovery
  stepWeapon(state, .5); // recovery -> idle
}

test('ataque começa no primeiro golpe', () => {
  const state = createWeaponState();
  assert.equal(state.phase, 'idle');
  const result = requestAttack(state);
  assert.equal(result.started, true);
  assert.equal(result.combo, 0);
  assert.equal(state.phase, 'windup');
  assert.equal(currentSwing(state), COMBO[0]);
});

test('fases windup -> active -> recovery -> idle e combo avança', () => {
  const state = createWeaponState();
  requestAttack(state);
  stepWeapon(state, .12);
  assert.equal(state.phase, 'active');
  assert.equal(isSwingActive(state), true);
  assert.equal(canHit(state), true);
  stepWeapon(state, .15);
  assert.equal(state.phase, 'recovery');
  stepWeapon(state, .4);
  assert.equal(state.phase, 'idle');
  assert.equal(state.combo, 1);
});

test('fila curta encadeia o próximo golpe automaticamente', () => {
  const state = createWeaponState();
  requestAttack(state);
  stepWeapon(state, .12); // active
  stepWeapon(state, .15); // recovery
  const queued = requestAttack(state);
  assert.equal(queued.started, false);
  assert.equal(state.queued, true);
  stepWeapon(state, .25); // recovery termina dentro da janela e consome a fila
  assert.equal(state.phase, 'windup');
  assert.equal(state.combo, 1);
  assert.equal(state.queued, false);
});

test('fila expira e não dispara golpe duplicado', () => {
  const state = createWeaponState();
  requestAttack(state);
  stepWeapon(state, .12);
  requestAttack(state);
  stepWeapon(state, .15);
  stepWeapon(state, QUEUE_WINDOW + .2); // fila vence antes do fim da recuperação
  stepWeapon(state, .4);
  assert.equal(state.phase, 'idle');
  assert.equal(state.combo, 1);
});

test('combo reseta depois da janela de encadeamento', () => {
  const state = createWeaponState();
  requestAttack(state);
  finishSwing(state);
  assert.equal(state.combo, 1);
  stepWeapon(state, COMBO_WINDOW + .05);
  assert.equal(state.combo, 0);
  const result = requestAttack(state);
  assert.equal(result.combo, 0);
});

test('um golpe acerta apenas uma vez', () => {
  const state = createWeaponState();
  requestAttack(state);
  stepWeapon(state, .12);
  assert.equal(canHit(state), true);
  markHit(state);
  assert.equal(canHit(state), false);
  stepWeapon(state, .2);
  assert.equal(canHit(state), false);
});

test('arco de acerto respeita alcance e direção', () => {
  const origin = { x: 0, z: 0 };
  assert.equal(inArc({ x: 0, z: -2 }, origin, 0, 2.5, 1), true);
  assert.equal(inArc({ x: 0, z: 2 }, origin, 0, 2.5, 1), false);
  assert.equal(inArc({ x: 0, z: -3 }, origin, 0, 2.5, 1), false);
  assert.equal(inArc({ x: 2, z: -1 }, origin, 0, 2.5, 1), false);
  assert.equal(inArc({ x: 2, z: -1 }, origin, 0, 2.5, 1.2), true);
  assert.equal(inArc({ x: 0, z: 0 }, origin, 0, 2.5, 1), true);
});

test('pose e escala de movimento acompanham as fases', () => {
  const state = createWeaponState();
  assert.equal(swingPose(state), null);
  assert.equal(moveScale(state), 1);
  requestAttack(state);
  assert.equal(swingPose(state).phase, 'windup');
  assert.ok(moveScale(state) < 1);
  stepWeapon(state, .12);
  assert.equal(swingPose(state).phase, 'active');
  stepWeapon(state, .15);
  assert.equal(swingPose(state).phase, 'recovery');
});
