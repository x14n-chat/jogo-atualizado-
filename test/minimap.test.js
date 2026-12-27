import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMinimap } from '../src/ui/minimap.js';

function context(log) {
  return new Proxy({}, { get: (_, key) => (...args) => log.push([key, ...args]) });
}

test('o minimapa desenha o cenário uma vez e limita as atualizações', () => {
  const backdropCalls = [];
  const calls = [];
  const base = { getContext: () => context(backdropCalls) };
  const canvas = { width: 240, height: 240, ownerDocument: { createElement: () => base }, getContext: () => context(calls) };
  const draw = createMinimap(canvas, {
    size: 84, buildings: [{ x: 3, z: 2, w: 4, d: 5 }],
    roads: [{ x: 0, z: 0, w: 8, d: 80 }]
  });
  const count = backdropCalls.length;
  assert.ok(count > 0);
  draw({ x: 0, z: 0 }, Math.PI / 2, [], 0);
  draw({ x: 1, z: 0 }, 0, [], 16);
  draw({ x: 2, z: 0 }, 0, [], 50);
  assert.equal(backdropCalls.length, count);
  assert.equal(calls.filter(([name]) => name === 'drawImage').length, 2);
  assert.deepEqual(calls.find(([name]) => name === 'translate'), ['translate', 120, 120]);
  assert.deepEqual(calls.find(([name]) => name === 'rotate'), ['rotate', Math.PI / 2]);
});

test('o jogo pode continuar caso o canvas não ofereça contexto 2D', () => {
  const draw = createMinimap({ getContext: () => null }, {});
  assert.doesNotThrow(() => draw());
});
