import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { addObstacles } from '../src/world/obstacles.js';
import { JUMP } from '../src/physics/jump.js';

const HALF = 39;
const SPAWN = { x: 0, z: 6 };

test('obstáculos de teste ficam dentro dos limites', () => {
  const { circles, boxes } = addObstacles(new THREE.Scene());
  assert.ok(circles.length >= 4);
  assert.ok(boxes.length >= 4);
  for (const c of circles) {
    assert.ok(Math.abs(c.x) + c.radius <= HALF);
    assert.ok(Math.abs(c.z) + c.radius <= HALF);
  }
  for (const b of boxes) {
    assert.ok(Math.abs(b.x) + b.halfW <= HALF);
    assert.ok(Math.abs(b.z) + b.halfD <= HALF);
  }
});

test('obstáculos não cobrem o ponto de spawn', () => {
  const { circles, boxes } = addObstacles(new THREE.Scene());
  for (const c of circles) assert.ok(Math.hypot(c.x - SPAWN.x, c.z - SPAWN.z) > c.radius + 1);
  for (const b of boxes) {
    assert.ok(Math.hypot(b.x - SPAWN.x, b.z - SPAWN.z) > Math.hypot(b.halfW, b.halfD) + 1);
  }
});

test('caixas e muro sobem acima do alcance do pulo', () => {
  const peak = JUMP.speed ** 2 / (2 * Math.abs(JUMP.gravity));
  const { boxes } = addObstacles(new THREE.Scene());
  for (const b of boxes) assert.ok(b.height > peak);
});
