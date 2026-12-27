import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CITIES, createTravelState, isUnlocked, unlockCity, setCurrentCity,
  networkProgress, serializeTravel, restoreTravel, cityById, isKnownCity,
  tramPoint, tramTangent, headingYaw, TRAM_DOCK_VESPERA, TRAM_DOCK_MAREVIA
} from '../src/ecos/travel.js';

test('a rede começa na Planície; as cidades do céu seguem acima', () => {
  const state = createTravelState();
  assert.deepEqual(state.unlocked, ['planicie']);
  assert.equal(state.current, 'planicie');
  assert.equal(CITIES.length, 10);
  assert.equal(isUnlocked(state, 'planicie'), true);
  assert.equal(isUnlocked(state, 'vespera'), false);
  assert.equal(isUnlocked(state, 'marevia'), false);
});

test('desbloqueio de cidade é único e valida o identificador', () => {
  const state = createTravelState();
  assert.equal(unlockCity(state, 'marevia'), true);
  assert.equal(unlockCity(state, 'marevia'), false);
  assert.equal(unlockCity(state, 'inexistente'), false);
  assert.equal(isUnlocked(state, 'marevia'), true);
  // O progresso conta só as dez cidades do céu, não a Planície.
  assert.equal(networkProgress(state).unlocked, 1);
  assert.match(networkProgress(state).label, /1 de 10/);
});

test('cidade atual precisa estar na rede', () => {
  const state = createTravelState();
  assert.equal(setCurrentCity(state, 'marevia'), false);
  assert.equal(state.current, 'planicie');
  unlockCity(state, 'marevia');
  assert.equal(setCurrentCity(state, 'marevia'), true);
  assert.equal(state.current, 'marevia');
});

test('serialização limpa ids desconhecidos e mantém a Planície', () => {
  const state = createTravelState(['marevia', 'marevia', 'xpto'], 'marevia');
  assert.deepEqual(state.unlocked, ['planicie', 'marevia']);
  assert.equal(state.current, 'marevia');
  const raw = serializeTravel(state);
  assert.deepEqual(raw, { unlocked: ['planicie', 'marevia'], current: 'marevia' });
  const back = restoreTravel(raw);
  assert.deepEqual(back.unlocked, ['planicie', 'marevia']);
  assert.equal(back.current, 'marevia');
  assert.equal(restoreTravel(null).current, 'planicie');
  assert.equal(restoreTravel({ unlocked: 42, current: 'nada' }).current, 'planicie');
  // A chegada física antes da ativação do círculo é preservada.
  assert.equal(restoreTravel({ unlocked: [], current: 'marevia' }).current, 'marevia');
  // Save antigo (só Véspera) ganha a Planície como região de retorno.
  assert.deepEqual(restoreTravel({ unlocked: ['vespera'], current: 'vespera' }).unlocked, ['planicie', 'vespera']);
});

test('metadados das cidades do horizonte', () => {
  assert.equal(cityById('marevia').emblem, 'wheel');
  assert.equal(cityById('nivaria').name, 'Nivária');
  assert.equal(cityById('solarion').altitude > cityById('marevia').altitude, true);
  assert.equal(isKnownCity('altaves'), true);
  assert.equal(isKnownCity('atlantida'), false);
  assert.equal(cityById('planicie').kind, 'ground');
  assert.equal(cityById('planicie').emblem, 'valley');
  assert.equal(isKnownCity('planicie'), true);
  for (const city of CITIES) {
    assert.ok(city.arrival.length > 0);
    assert.ok(city.hint.length > 0);
    assert.ok(city.map.x >= 0 && city.map.x <= 100);
    assert.ok(city.map.y >= 0 && city.map.y <= 100);
  }
});

test('curva do bonde liga as duas docas e sobe no meio', () => {
  const start = tramPoint(0);
  const end = tramPoint(1);
  assert.ok(Math.abs(start.x - TRAM_DOCK_VESPERA.x) < 1e-6);
  assert.ok(Math.abs(start.z - TRAM_DOCK_VESPERA.z) < 1e-6);
  assert.ok(Math.abs(end.x - TRAM_DOCK_MAREVIA.x) < 1e-6);
  assert.ok(Math.abs(end.z - TRAM_DOCK_MAREVIA.z) < 1e-6);
  const mid = tramPoint(.5);
  assert.ok(mid.y > start.y + 10);
  const outOfRange = tramPoint(2);
  assert.deepEqual(outOfRange, end);
});

test('tangente do bonde é normalizada e vira para o destino', () => {
  const dir = tramTangent(1);
  const len = Math.hypot(dir.x, dir.y, dir.z);
  assert.ok(Math.abs(len - 1) < 1e-6);
  assert.ok(dir.x < 0);
  const yaw = headingYaw({ x: 0, z: -1 });
  assert.ok(Math.abs(yaw) < 1e-6);
  const west = headingYaw({ x: -1, z: 0 });
  assert.ok(Math.abs(west - Math.PI / 2) < 1e-6);
});
