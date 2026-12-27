import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GROUND_Y, PLANICIE_BOUNDS, GROUND_START, HILL, PORTAL, BRIDGE, WATER_Y,
  localHeight, groundHeightAt, groundBlocked, groundPortalY, inBounds,
  surfaceAt, zoneAt, riverDistance
} from '../src/ecos/terrain.js';

test('terreno é contínuo e finito na área jogável', () => {
  assert.equal(GROUND_Y, -60);
  for (let x = PLANICIE_BOUNDS.minX; x <= PLANICIE_BOUNDS.maxX; x += 24) {
    for (let z = PLANICIE_BOUNDS.minZ; z <= PLANICIE_BOUNDS.maxZ; z += 24) {
      const h = localHeight(x, z);
      assert.ok(Number.isFinite(h), `altura inválida em ${x},${z}`);
      assert.ok(h > -8 && h < 20, `altura fora do relevo esperado em ${x},${z}`);
    }
  }
});

test('praça da vila é genuinamente plana', () => {
  const a = localHeight(6, 26);
  const b = localHeight(14, 34);
  assert.ok(Math.abs(a - b) < 1e-6);
});

test('campos do moinho são planos e amplos', () => {
  const a = localHeight(58, 12);
  const b = localHeight(78, 20);
  assert.ok(Math.abs(a - b) < 1e-6);
  // A área plana é grande o bastante para correr e testar a câmera.
  for (const [x, z] of [[40, -8], [60, 30], [90, 0]]) {
    assert.ok(Math.abs(localHeight(x, z) - localHeight(68, 12)) < .6, `campo irregular em ${x},${z}`);
  }
});

test('colina da travessia sobe e tem topo plano para o portal', () => {
  const base = localHeight(0, -40);
  assert.ok(localHeight(HILL.x, HILL.z) > base + 8);
  assert.ok(Math.abs(localHeight(5, -108) - HILL.height) < 1e-6);
  assert.ok(Math.abs(groundPortalY() - (GROUND_Y + HILL.height)) < 1e-6);
  // A subida pela estrada é gradual.
  let prev = localHeight(70, 10);
  for (let z = 8; z >= -104; z -= 8) {
    const x = Math.max(0, 70 + (z - 10) * .75);
    const h = localHeight(x, z);
    assert.ok(Math.abs(h - prev) < 3.2, `degrau brusco em z=${z}`);
    prev = h;
  }
  assert.ok(prev > base + 6);
});

test('leito do rio fica abaixo da água e as margens acima', () => {
  assert.ok(localHeight(8, 74) + GROUND_Y < WATER_Y);
  assert.ok(localHeight(8, 58) + GROUND_Y > WATER_Y);
  assert.ok(localHeight(30, 84) + GROUND_Y > WATER_Y);
  assert.ok(riverDistance(8, 74) < 1);
});

test('a ponte cruza o rio e é a única passagem', () => {
  assert.equal(groundBlocked(8, 74), false);
  assert.equal(groundBlocked(2, 71), true);
  assert.equal(groundBlocked(14, 77), true);
  assert.equal(groundHeightAt(8, 74), GROUND_Y + BRIDGE.deck);
  assert.ok(groundHeightAt(8, 74) > groundHeightAt(8, 62));
});

test('terra fora do rio é sempre caminhável', () => {
  assert.equal(groundBlocked(10, 30), false);
  assert.equal(groundBlocked(68, 12), false);
  assert.equal(groundBlocked(-60, 20), false);
  assert.equal(groundBlocked(0, -108), false);
  assert.ok(groundHeightAt(GROUND_START.x, GROUND_START.z) > WATER_Y);
});

test('limites da planície', () => {
  assert.equal(inBounds(0, 0), true);
  assert.equal(inBounds(PORTAL.x, PORTAL.z), true);
  assert.equal(inBounds(200, 0), false);
  assert.equal(inBounds(0, -200), false);
  assert.ok(PLANICIE_BOUNDS.minZ < PORTAL.z && PLANICIE_BOUNDS.maxZ > GROUND_START.z);
});

test('superfícies mudam entre estrada, pedra, grama e cascalho', () => {
  assert.equal(surfaceAt(10, 30), 'stone');
  assert.equal(surfaceAt(88, 26), 'grassDry');
  assert.equal(surfaceAt(9, 50), 'dirt');
  assert.equal(surfaceAt(30, 71), 'gravel');
  assert.equal(surfaceAt(-100, -20), 'grass');
});

test('distritos cobrem os cinco setores do terreno', () => {
  assert.equal(zoneAt(10, 30), 'vale');
  assert.equal(zoneAt(68, 10), 'campos');
  assert.equal(zoneAt(-60, 20), 'bosque');
  assert.equal(zoneAt(30, 80), 'rio');
  assert.equal(zoneAt(0, -108), 'colina');
});
