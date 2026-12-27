import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { addCrystalSquare } from '../src/world/crystal-square.js';

test('praça tem um marco visível e mantém entradas abertas', () => {
  const scene = new THREE.Scene();
  const { area, blocked } = addCrystalSquare(scene);
  const plaza = scene.getObjectByName('Praça dos Cristais');
  assert.ok(plaza.children.some(item => item.geometry.type === 'OctahedronGeometry'));
  assert.ok(blocked(area.x, area.z));
  assert.ok(blocked(area.x - 3.25, area.z + 1.3));
  assert.equal(blocked(area.x, area.z + area.d / 2), false);
  assert.equal(blocked(area.x, area.z - area.d / 2), false);
  const bounds = new THREE.Box3().setFromObject(plaza);
  assert.ok(Math.abs(bounds.max.x - bounds.min.x - area.w) < 0.001);
  assert.ok(Math.abs(bounds.max.z - bounds.min.z - area.d) < 0.001);
});
