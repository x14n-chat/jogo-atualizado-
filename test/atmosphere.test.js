import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAtmosphere } from '../src/engine/atmosphere.js';
import { normalizeSettings } from '../src/ui/settings.js';

test('noite estrelada pode ser salva e voltar ao dia restaura a iluminação', () => {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 1, 100);
  const camera = new THREE.PerspectiveCamera();
  const sun = new THREE.DirectionalLight();
  const hemisphere = new THREE.HemisphereLight();
  const renderer = { toneMappingExposure: 1 };
  const atmosphere = createAtmosphere(scene, camera, renderer, hemisphere, sun);
  const { night } = scene.children[0].material.uniforms;
  const dayIntensity = sun.intensity;
  const dayFog = scene.fog.color.getHex();

  const settings = normalizeSettings({ atmosphere: 'night' });
  assert.equal(settings.atmosphere, 'night');
  atmosphere.apply(settings.atmosphere);
  assert.equal(night.value, 1);
  assert.ok(sun.intensity < dayIntensity);
  assert.notEqual(scene.fog.color.getHex(), dayFog);

  atmosphere.apply('day');
  assert.equal(night.value, 0);
  assert.equal(sun.intensity, dayIntensity);
  assert.equal(scene.fog.color.getHex(), dayFog);
});
