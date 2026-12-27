import test from 'node:test';
import assert from 'node:assert/strict';
import { createEarthMaps, mapProjection, regionMapView } from '../src/ecos/earth-map.js';
import { landTile, settlementLots, VESPERA } from '../src/ecos/earth-layout.js';
import { meadowColor, meadowTonalMix, grassClump, pineCanopy, broadCanopy } from '../src/ecos/earth-vegetation.js';
import { Color } from 'three';

test('o mapa mantém o norte no topo e enquadra toda a cidade ao selecionar região', () => {
  const view = regionMapView(VESPERA.x + 15, VESPERA.z - 18);
  const { toX, toY } = mapProjection(view, 340, 265);
  assert.equal(toX(VESPERA.x), 170);
  assert.equal(toY(VESPERA.z), 132.5);
  assert.ok(toY(VESPERA.z - 30) < toY(VESPERA.z));
  const city = landTile(1, -1);
  assert.ok(settlementLots(city).every(({ x, z }) => toX(x) > 0 && toX(x) < 340 && toY(z) > 0 && toY(z) < 265));
});

test('o minimapa reutiliza o cenário dentro de um setor e atualiza ao mudar de setor', () => {
  const calls = { backgrounds: 0, copies: 0 };
  const context = new Proxy({}, { get: (_, name) => (...args) => {
    if (name === 'fillRect' && args[0] === 0 && args[1] === 0) calls.backgrounds++;
    if (name === 'drawImage') calls.copies++;
  } });
  const buffer = { getContext: () => context };
  const mini = { width: 160, height: 160, getContext: () => context, ownerDocument: { createElement: () => buffer } };
  const maps = createEarthMaps(mini, { getContext: () => context });
  maps.drawMini({x: 8, z: 100}, 0);
  maps.drawMini({x: 9, z: 99}, .15);
  maps.drawMini({x: 9, z: 99}, .15);
  assert.deepEqual(calls, { backgrounds: 1, copies: 2 });
  maps.drawMini({x: 9, z: 130}, .15);
  assert.deepEqual(calls, { backgrounds: 2, copies: 3 });
});

test('gramado varia no terreno e os formatos das copas e folhas têm geometria válida', () => {
  const color = new Color();
  const tones = new Set();
  for (let x = -20; x < 180; x += 12) {
    assert.ok(meadowTonalMix(x, 10) >= 0 && meadowTonalMix(x, 10) <= 1);
    tones.add(meadowColor(color, x, 10).getHex());
  }
  assert.ok(tones.size > 12);
  for (const geometry of [grassClump, pineCanopy, broadCanopy]) {
    assert.ok(geometry.attributes.position.count > 24);
    assert.ok(geometry.attributes.position.array.every(Number.isFinite));
  }
});
