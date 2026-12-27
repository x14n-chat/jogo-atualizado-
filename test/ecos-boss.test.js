import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOSS, createBossState, damageBoss, activateBossPedestal, bossActiveCount, bossBarValue
} from '../src/ecos/logic/boss.js';

test('escudo só existe na fase 2 e bloqueia dano', () => {
  const boss = createBossState();
  assert.equal(boss.phase, 1);
  assert.equal(damageBoss(boss, 100).applied, true);
  assert.equal(boss.hp, 220);

  const transition = damageBoss(boss, 70);
  assert.equal(transition.applied, true);
  assert.equal(transition.phaseChanged, true);
  assert.equal(boss.phase, 2);
  assert.equal(boss.shield, true);

  const blocked = damageBoss(boss, 50);
  assert.equal(blocked.applied, false);
  assert.equal(blocked.blocked, true);
  assert.equal(boss.hp, 150);
});

test('três pedestais derrubam o escudo', () => {
  const boss = createBossState();
  damageBoss(boss, 200); // entra na fase 2
  assert.equal(activateBossPedestal(boss, 0).activated, true);
  assert.equal(activateBossPedestal(boss, 0).activated, false); // não reativa
  assert.equal(activateBossPedestal(boss, 1).activated, true);
  assert.equal(bossActiveCount(boss), 2);
  const third = activateBossPedestal(boss, 2);
  assert.equal(third.activated, true);
  assert.equal(third.opened, true);
  assert.equal(boss.shield, false);
  assert.equal(boss.coreDown, true);
});

test('pedestais não funcionam na fase 1', () => {
  const boss = createBossState();
  const result = activateBossPedestal(boss, 0);
  assert.equal(result.activated, false);
  assert.equal(boss.pedestals[0], false);
});

test('dano após o escudo cai e derrota o guardião', () => {
  const boss = createBossState();
  damageBoss(boss, 200);
  activateBossPedestal(boss, 0);
  activateBossPedestal(boss, 1);
  activateBossPedestal(boss, 2);
  const result = damageBoss(boss, 500);
  assert.equal(result.applied, true);
  assert.equal(result.died, true);
  assert.equal(boss.alive, false);
  assert.equal(damageBoss(boss, 10).applied, false);
});

test('barra reflete a vida restante', () => {
  const boss = createBossState();
  assert.equal(bossBarValue(boss), 1);
  damageBoss(boss, BOSS.maxHp / 4);
  assert.equal(bossBarValue(boss), .75);
});
