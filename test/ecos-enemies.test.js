import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ENEMY_TYPES, createEnemy, stepEnemy, hurtEnemy, separateEnemies
} from '../src/ecos/logic/enemies.js';

const free = { player: { x: 0, z: 0, alive: true }, isBlocked: null };

test('inimigos nascem com vida e sem agressividade', () => {
  const sentinel = createEnemy({ id: 1, type: 'sentinel', x: 4, z: 0 });
  const crystal = createEnemy({ id: 2, type: 'crystal', x: 0, z: 4 });
  assert.equal(sentinel.hp, ENEMY_TYPES.sentinel.hp);
  assert.equal(crystal.hp, ENEMY_TYPES.crystal.hp);
  assert.equal(sentinel.aggro, false);
  assert.equal(crystal.alive, true);
});

test('sentinela acorda por proximidade e persegue o jogador', () => {
  const e = createEnemy({ id: 1, type: 'sentinel', x: 4, z: 0 });
  stepEnemy(e, .05, free);
  assert.equal(e.aggro, true);
  const before = Math.hypot(e.x, e.z);
  stepEnemy(e, .5, free);
  const after = Math.hypot(e.x, e.z);
  assert.ok(after < before);
});

test('inimigo distante fica inerte', () => {
  const e = createEnemy({ id: 1, type: 'sentinel', x: 30, z: 0 });
  stepEnemy(e, .2, { player: { x: 0, z: 0, alive: true }, isBlocked: null });
  assert.equal(e.aggro, false);
  assert.equal(e.x, 30);
});

test('windup anuncia o golpe e só então causa dano', () => {
  const e = createEnemy({ id: 1, type: 'sentinel', x: 1.8, z: 0 });
  const player = { x: 0, z: 0, alive: true };
  stepEnemy(e, .01, { player, isBlocked: null }); // acorda
  stepEnemy(e, .01, { player, isBlocked: null }); // entra em windup
  assert.equal(e.state, 'windup');
  const early = stepEnemy(e, .2, { player, isBlocked: null });
  assert.equal(early.length, 0);
  const late = stepEnemy(e, ENEMY_TYPES.sentinel.windup, { player, isBlocked: null });
  assert.equal(late.length, 1);
  assert.equal(late[0].type, 'hitPlayer');
  assert.equal(late[0].dmg, ENEMY_TYPES.sentinel.dmg);
  assert.equal(e.state, 'recover');
});

test('jogador invulnerável não é atingido (evento ainda é anunciado)', () => {
  const e = createEnemy({ id: 1, type: 'crystal', x: 1.7, z: 0 });
  const player = { x: 0, z: 0, alive: true };
  stepEnemy(e, .01, { player, isBlocked: null });
  stepEnemy(e, .01, { player, isBlocked: null });
  const events = stepEnemy(e, ENEMY_TYPES.crystal.windup, { player, isBlocked: null });
  assert.equal(events.length, 1);
});

test('obstáculos impedem o deslocamento', () => {
  const e = createEnemy({ id: 1, type: 'sentinel', x: 4, z: 0 });
  const blocked = () => true;
  stepEnemy(e, .01, { player: { x: 0, z: 0, alive: true }, isBlocked: blocked });
  stepEnemy(e, .5, { player: { x: 0, z: 0, alive: true }, isBlocked: blocked });
  assert.equal(e.x, 4);
  assert.equal(e.z, 0);
});

test('dano atordoa, empurra e pode matar', () => {
  const e = createEnemy({ id: 1, type: 'crystal', x: 2, z: 0 });
  const result = hurtEnemy(e, 20, 0, 0, 5);
  assert.equal(result.hit, true);
  assert.equal(result.killed, false);
  assert.equal(e.hp, 25);
  assert.equal(e.state, 'stunned');
  assert.ok(e.knockX > 0);
  e.aggro = true;
  const dead = hurtEnemy(e, 50, 0, 0, 5);
  assert.equal(dead.killed, true);
  assert.equal(e.alive, false);
});

test('knockback decai com o tempo', () => {
  const e = createEnemy({ id: 1, type: 'crystal', x: 2, z: 0 });
  e.aggro = true;
  hurtEnemy(e, 5, 0, 0, 6);
  const initial = Math.hypot(e.knockX, e.knockZ);
  for (let i = 0; i < 12; i++) {
    stepEnemy(e, .05, { player: { x: 0, z: 0, alive: true }, isBlocked: null });
  }
  assert.ok(Math.hypot(e.knockX, e.knockZ) < initial * .2);
});

test('separação afasta inimigos sobrepostos', () => {
  const a = createEnemy({ id: 1, type: 'sentinel', x: 0, z: 0 });
  const b = createEnemy({ id: 2, type: 'sentinel', x: .3, z: 0 });
  const before = Math.hypot(a.x - b.x, a.z - b.z);
  separateEnemies([a, b]);
  const after = Math.hypot(a.x - b.x, a.z - b.z);
  assert.ok(after > before);
  assert.ok(after >= a.radius + b.radius + .17);
});
