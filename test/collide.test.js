import test from 'node:test';
import assert from 'node:assert/strict';
import { isBlocked, moveAndCollide, cameraClearDistance } from '../src/physics/collide.js';

const world = {
  half: 39,
  circles: [{ x: 5, z: 5, radius: .5 }],
  boxes: [{ x: 10, z: 0, halfW: 1, halfD: 1, height: 2 }]
};

test('limite da arena usa o raio do jogador', () => {
  assert.equal(isBlocked(38.6, 0, world), true);
  assert.equal(isBlocked(38.5, 0, world), false);
  const result = moveAndCollide(38.5, 0, 1, 0, world);
  assert.equal(result.x, 38.5);
  assert.equal(result.hitX, true);
  assert.equal(result.hitZ, false);
});

test('desliza ao longo do obstáculo circular em diagonal', () => {
  const result = moveAndCollide(4.8, 4, .5, 1, world);
  assert.equal(result.hitX, false);
  assert.equal(result.hitZ, true);
  assert.ok(Math.abs(result.x - 5.3) < 1e-9);
  assert.equal(result.z, 4);
});

test('canto bloqueia os dois eixos', () => {
  const result = moveAndCollide(38.5, 38.5, 1, 1, world);
  assert.equal(result.hitX, true);
  assert.equal(result.hitZ, true);
  assert.equal(result.x, 38.5);
  assert.equal(result.z, 38.5);
});

test('caixa é inflada pelo raio do jogador', () => {
  assert.equal(isBlocked(10, 0, world), true);
  assert.equal(isBlocked(10, 1.4, world), true);
  assert.equal(isBlocked(10, 1.5, world), false);
});

test('delta zero mantém a posição', () => {
  const result = moveAndCollide(3, 3, 0, 0, world);
  assert.deepEqual(result, { x: 3, z: 3, hitX: false, hitZ: false });
});

test('câmera encurta ao cruzar um pilar alto', () => {
  const camWorld = { half: 39, circles: [{ x: 0, z: -5, radius: .5 }], boxes: [] };
  const t = cameraClearDistance({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 2.5, z: -10 }, camWorld, { eyeY: 2.5 });
  assert.ok(t > 0.1 && t < 1);
});

test('câmera ignora caixa abaixo da altura do olho', () => {
  const camWorld = { half: 39, circles: [], boxes: [{ x: 5, z: 0, halfW: 1, halfD: 1, height: 1.2 }] };
  const from = { x: 0, y: 1.5, z: 0 }, to = { x: 10, y: 2.5, z: 0 };
  assert.equal(cameraClearDistance(from, to, camWorld, { eyeY: 2.5 }), 1);
  assert.ok(cameraClearDistance(from, to, camWorld, { eyeY: 1.0 }) < 1);
});

test('câmera respeita a folga ao passar junto à borda de uma caixa', () => {
  const camWorld = { boxes: [{ x: 1.5, z: 0, halfW: .49, halfD: .49, height: 4 }] };
  const from = { x: 0, y: 1.8, z: .55 }, to = { x: 6, y: 1.8, z: .55 };
  assert.equal(cameraClearDistance(from, to, camWorld, { eyeY: 1.8 }), 1);
  const t = cameraClearDistance(from, to, camWorld, { eyeY: 1.8, minDist: 0, radius: .16 });
  assert.ok(Math.abs(t * 6 - .85) < 1e-9);
});

test('distância mínima zero permite encurtar antes de um pilar muito próximo', () => {
  const camWorld = { circles: [{ x: 1, z: 0, radius: .5 }] };
  const from = { x: 0, y: 1.8, z: 0 }, to = { x: 6, y: 1.8, z: 0 };
  const t = cameraClearDistance(from, to, camWorld, { minDist: 0, radius: .16 });
  assert.ok(Math.abs(t * 6 - .34) < 1e-9);
});
