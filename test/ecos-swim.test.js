import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayerController } from '../src/ecos/player-controller.js';
import { earthHeight, earthWaterAt } from '../src/ecos/earth-layout.js';
import { BRIDGE, VALLEY_LAKE, WATER_Y } from '../src/ecos/terrain.js';
import { isBlocked } from '../src/physics/collide.js';

function createSwimmer() {
  const world = {
    half: Infinity, area: 'ground',
    ground: { heightAt: earthHeight, waterAt: earthWaterAt }
  };
  const avatar = { position: { set(x, y, z) { Object.assign(this, { x, y, z }); } }, rotation: {} };
  let animation;
  const player = { avatar, animate(...args) { animation = args.at(-1); } };
  const camera = { forward: () => ({ x: 0, z: -1 }), right: () => ({ x: 1, z: 0 }) };
  const effects = { pulse() {} };
  const audio = { play() {} };
  return { world, avatar, pc: createPlayerController({ world, camera, player, effects, audio }),
    get animation() { return animation; } };
}

test('a personagem entra pela margem, flutua parada e volta a andar do outro lado', () => {
  const { pc, world, avatar } = createSwimmer();
  pc.reset(VALLEY_LAKE.x, VALLEY_LAKE.z + 13);
  const step = moveZ => pc.update(.025, { moveX: 0, moveZ, run: true });
  for (let i = 0; i < 115 && !pc.swimming; i++) step(1);
  assert.equal(pc.swimming, true);
  assert.equal(isBlocked(pc.x, pc.z, world), true);
  assert.equal(isBlocked(pc.x, pc.z, world, undefined, { swim: true }), false);
  for (let i = 0; i < 45; i++) step(0);
  assert.equal(pc.swimming, true);
  assert.ok(avatar.position.y < VALLEY_LAKE.y);
  assert.ok(avatar.position.y > pc.groundY);
  for (let i = 0; i < 330; i++) step(1);
  assert.equal(pc.swimming, false);
  assert.equal(avatar.position.y, pc.groundY);
  assert.ok(pc.z < VALLEY_LAKE.z - VALLEY_LAKE.rz);
});

test('a ponte usa a altura do tabuleiro, enquanto o rio ao lado permite nadar', () => {
  const fixture = createSwimmer();
  const { pc, avatar } = fixture;
  const controls = { moveX: 0, moveZ: 0 };
  pc.reset(BRIDGE.x, BRIDGE.z);
  pc.update(.025, controls);
  assert.equal(pc.swimming, false);
  assert.ok(avatar.position.y > WATER_Y);
  pc.reset(BRIDGE.x + 5, BRIDGE.z);
  pc.update(.025, controls);
  assert.equal(pc.swimming, true);
  assert.equal(fixture.animation.swimming, true);
  assert.equal(fixture.animation.airborne, false);
});
