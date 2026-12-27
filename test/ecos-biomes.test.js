import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { createPlayer } from '../src/ecos/avatar.js';
import { normalizeEcosSettings } from '../src/ecos/settings.js';
import { BAY, BIOME_CITIES, VOLCANO, earthHeight, earthLavaAt, earthWaterAt, landTile, landTileAt, settlementLots } from '../src/ecos/earth-layout.js';
import { DESERT_ROAD, FOREST_ROAD, roadDistance } from '../src/ecos/terrain.js';
import { mapProjection, regionMapView } from '../src/ecos/earth-map.js';
import { addTownHouse } from '../src/ecos/earth-houses.js';

test('quatro cidades distintas existem no mundo aberto e cabem na visão geral', () => {
  const view = mapProjection(regionMapView(0, 0, 'overview'), 330, 360);
  const footprints = new Set();
  for (const city of BIOME_CITIES) {
    const { ix, iz } = landTileAt(city.x, city.z);
    const tile = landTile(ix, iz);
    assert.equal(tile.destination, city);
    assert.equal(tile.biome, city.biome);
    assert.ok(view.toX(city.x) > 0 && view.toX(city.x) < 330);
    assert.ok(view.toY(city.z) > 0 && view.toY(city.z) < 360);
    const lots = settlementLots(tile);
    assert.ok(lots.length >= 10);
    const geometryTypes = new Set();
    for (const [i, lot] of lots.entries()) {
      const y = earthHeight(lot.x, lot.z);
      let pieces = 0;
      const collision = addTownHouse(geometry => { geometryTypes.add(geometry); pieces++; }, tile, lot, y, i);
      assert.ok(pieces > 20);
      assert.ok(collision.height > 3);
      assert.equal(earthWaterAt(lot.x, lot.z), null);
      assert.equal(earthLavaAt(lot.x, lot.z), false);
    }
    footprints.add(geometryTypes.size);
  }
  assert.ok(footprints.size > 1);
});

test('as novas rotas encontram a malha terrestre e a baía e o vulcão têm superfícies distintas', () => {
  for (const route of [DESERT_ROAD, FOREST_ROAD]) {
    for (const [x, z] of route) {
      assert.equal(roadDistance(x, z), 0);
      assert.ok(Number.isFinite(earthHeight(x, z)));
    }
  }
  assert.equal(earthWaterAt(BAY.x, BAY.z), BAY.y);
  assert.equal(earthLavaAt(VOLCANO.x, VOLCANO.z), true);
  assert.equal(earthWaterAt(VOLCANO.x, VOLCANO.z), null);
});

test('a espada fica guardada, aparece ao atacar e respeita a opção oculta', () => {
  const player = createPlayer(new Scene(), { fantasy: true });
  const { avatar } = player;
  const hand = avatar.getObjectByName('Espada na mão');
  const hip = avatar.getObjectByName('Bainha na cintura');
  const back = avatar.getObjectByName('Bainha nas costas');
  assert.equal(normalizeEcosSettings({}).swordCarry, 'hand');
  assert.equal(normalizeEcosSettings({ swordCarry: 'invalid' }).swordCarry, 'hand');
  player.setSwordCarry('hip');
  assert.equal(hip.visible, true);
  assert.equal(hand.visible, false);
  player.animate(.03, false, 0, 0, { phase: 'windup', t: .25, combo: 0 });
  assert.equal(hand.visible, true);
  assert.equal(hip.visible, false);
  player.setSwordCarry('back');
  player.animate(.03, true, .7);
  assert.equal(back.visible, true);
  assert.equal(hand.visible, false);
  player.setSwordCarry('hidden');
  assert.ok([hand, hip, back].every(part => !part.visible));
});
