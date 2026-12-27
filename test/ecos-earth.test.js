import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createEarthChunks } from '../src/ecos/earth-chunks.js';
import { LAND_TILE, earthHeight, earthWaterAt, landTile, landTileAt } from '../src/ecos/earth-layout.js';
import { CITY_ROAD, GROUND_START, VALLEY_LAKE, VALLEY_ROAD, roadDistance } from '../src/ecos/terrain.js';
import { createEcosSave } from '../src/ecos/save.js';
import { createProgress } from '../src/ecos/logic/progress.js';

test('terreno terrestre continua além do mapa inicial e nos limites dos setores', () => {
  for (const [ix, iz] of [[0, 0], [1, -1], [1, 2], [-8, 7], [83, -121]]) {
    const tile = landTile(ix, iz);
    assert.deepEqual(landTileAt(tile.cx, tile.cz), { ix, iz });
    for (const [x, z] of [[tile.left, tile.cz], [tile.cx, tile.top], [tile.left + LAND_TILE, tile.cz]]) {
      assert.ok(Number.isFinite(earthHeight(x, z)));
      assert.ok(Math.abs(earthHeight(x - .01, z) - earthHeight(x + .01, z)) < .04);
      assert.ok(Math.abs(earthHeight(x, z - .01) - earthHeight(x, z + .01)) < .04);
    }
  }
  for (const route of [CITY_ROAD, VALLEY_ROAD]) {
    const [x, z] = route.at(-1);
    assert.equal(roadDistance(x, z), 0);
    const outside = landTileAt(x, z + (z < 0 ? -.01 : .01));
    const tile = landTile(outside.ix, outside.iz);
    assert.equal(x, tile.cx);
  }
});

test('setores antigos são descartados e os lagos têm leito e superfície', () => {
  const scene = new THREE.Scene();
  const world = {};
  const chunks = createEarthChunks(scene, world, { circles: [], boxes: [] });
  chunks.relocate(GROUND_START.x, GROUND_START.z);
  assert.ok(chunks.sectorCount > 0 && chunks.sectorCount <= 9);
  assert.equal(earthWaterAt(VALLEY_LAKE.x, VALLEY_LAKE.z), VALLEY_LAKE.y);
  assert.ok(earthHeight(VALLEY_LAKE.x, VALLEY_LAKE.z) < VALLEY_LAKE.y);
  const original = new Set(scene.children.filter(child => child.name !== 'Lago dos Juncos'));
  const tile = landTile(0, 2);
  assert.ok(tile.lake);
  assert.equal(earthWaterAt(tile.lake.x, tile.lake.z), tile.lake.y);
  assert.ok(earthHeight(tile.lake.x, tile.lake.z) < tile.lake.y);
  chunks.relocate(3300, -4300);
  assert.equal(chunks.sectorCount, 9);
  assert.ok(scene.children.every(child => !original.has(child)));
  assert.ok(world.groundCircles.length > 0);
});

test('checkpoints terrestres podem ficar fora dos limites do mapa antigo', () => {
  let data;
  const save = createEcosSave({ setItem(_key, value) { data = value; }, getItem() { return data; } });
  assert.equal(save.write({ progress: createProgress(), checkpoint: { x: 3300, z: -4300 }, worldLayout: 'earth' }), true);
  assert.deepEqual(save.read().checkpoint, { x: 3300, z: -4300 });
  assert.equal(save.read().worldLayout, 'earth');
});

test('girar a câmera alterna o desenho dos setores sem mudar as colisões', () => {
  const scene = new THREE.Scene();
  const world = {};
  const chunks = createEarthChunks(scene, world, { circles: [], boxes: [] });
  const x = 3300, z = -4300;
  chunks.relocate(x, z);
  const camera = new THREE.PerspectiveCamera(60, 1.6, .1, 360);
  camera.position.set(x, earthHeight(x, z) + 8, z);

  const sectors = scene.children.filter(node => node.name !== 'Lago dos Juncos');
  const circles = world.groundCircles;
  const boxes = world.groundBoxes;
  camera.lookAt(x, camera.position.y, z - 30);
  chunks.updateVisibility(camera, false);
  const north = sectors.filter(node => node.visible);
  assert.ok(north.length > 0 && north.length < sectors.length);

  camera.lookAt(x, camera.position.y, z + 30);
  chunks.updateVisibility(camera, false);
  const south = sectors.filter(node => node.visible);
  assert.ok(south.some(node => !north.includes(node)));
  assert.ok(north.some(node => !south.includes(node)));
  assert.equal(chunks.sectorCount, 9);
  assert.equal(world.groundCircles, circles);
  assert.equal(world.groundBoxes, boxes);

  chunks.updateVisibility(camera, true);
  assert.ok(south.every(node => node.visible));
  assert.ok(sectors.some(node => !south.includes(node) && node.visible));
});
