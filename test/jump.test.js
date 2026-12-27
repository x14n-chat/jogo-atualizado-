import test from 'node:test';
import assert from 'node:assert/strict';
import { JUMP, createJumpState, requestJump, stepJump, groundContact, leftGround } from '../src/physics/jump.js';

const FRAME = 1 / 60;

test('coyote time aceita salto logo após deixar o chão', () => {
  const state = createJumpState();
  leftGround(state);
  stepJump(state, 0.05, false);
  requestJump(state);
  assert.equal(stepJump(state, FRAME, true).jumped, true);
});

test('coyote time expira depois de 100 ms', () => {
  const state = createJumpState();
  leftGround(state);
  stepJump(state, 0.11, false);
  requestJump(state);
  assert.equal(stepJump(state, FRAME, true).jumped, false);
});

test('buffer de salto dispara no contato com o chão', () => {
  const state = createJumpState();
  leftGround(state);
  stepJump(state, 0.11, false); // esgota o coyote
  state.v = -3;
  requestJump(state);
  assert.equal(stepJump(state, FRAME, true).jumped, false);
  assert.equal(groundContact(state), true);
  assert.equal(stepJump(state, FRAME, true).jumped, true);
});

test('soltar o espaço cedo corta a altura do salto', () => {
  const state = createJumpState();
  requestJump(state);
  assert.equal(stepJump(state, 0, true).jumped, true);
  stepJump(state, FRAME, false);
  assert.ok(state.v <= JUMP.speed * JUMP.cut + 1e-9);
});

test('salto completo volta ao chão com aterrissagem detectada', () => {
  const state = createJumpState();
  requestJump(state);
  stepJump(state, FRAME, true);
  let y = 0, landed = false;
  for (let i = 0; i < 300 && !landed; i++) {
    stepJump(state, FRAME, true);
    y += state.v * FRAME;
    if (y <= 0) { y = 0; landed = groundContact(state); }
  }
  assert.equal(landed, true);
  assert.equal(state.grounded, true);
  assert.equal(state.v, 0);
});
