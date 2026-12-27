import * as THREE from 'three';
import { VILLAGE, PORTAL, groundHeightAt } from './terrain.js';

// Clima vivo por bioma (chuva, névoa, cinzas, areia dourada, pólen) e vaga-lumes
// próximos à fonte da Vila do Vale, Bosque dos Sinos e Colina da Travessia.
const BIOME_WEATHER = {
  forest: { color: 0xaadfff, count: 220, vx: -1.4, vy: -14.5, vz: 0.8, size: 0.16, opacity: 0.45, mist: 0.9, streak: true },
  bosque: { color: 0x9ce8d6, count: 160, vx: -0.9, vy: -10.5, vz: 0.5, size: 0.14, opacity: 0.36, mist: 0.8, streak: true },
  lago: { color: 0xcff0f5, count: 110, vx: 0.45, vy: 0.18, vz: 0.35, size: 0.32, opacity: 0.25, mist: 1.15, streak: false },
  rio: { color: 0xd9f5fa, count: 95, vx: 0.6, vy: 0.25, vz: 0.2, size: 0.28, opacity: 0.24, mist: 1.0, streak: false },
  volcanic: { color: 0xff8a3c, count: 170, vx: 0.75, vy: 2.8, vz: 0.3, size: 0.22, opacity: 0.78, mist: 1.1, streak: false },
  desert: { color: 0xffdca0, count: 180, vx: 5.5, vy: -0.35, vz: 1.6, size: 0.2, opacity: 0.38, mist: 0.95, streak: false },
  coast: { color: 0xd9f7ff, count: 90, vx: 1.5, vy: 0.2, vz: 0.8, size: 0.16, opacity: 0.26, mist: 0.9, streak: false },
  default: { color: 0xfff0c2, count: 80, vx: 0.45, vy: 0.12, vz: -0.25, size: 0.16, opacity: 0.28, mist: 1.0, streak: false }
};

function makeSoftDot() {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWeather(scene) {
  const dotTex = makeSoftDot();
  const MAX = 220;
  const positions = new Float32Array(MAX * 3);
  const speeds = new Float32Array(MAX);
  for (let i = 0; i < MAX; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 44;
    positions[i * 3 + 1] = Math.random() * 18;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 44;
    speeds[i] = 0.72 + Math.random() * 0.56;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xfff0c2, map: dotTex, size: 0.18,
    transparent: true, opacity: 0.28, depthWrite: false,
    blending: THREE.AdditiveBlending, sizeAttenuation: true
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  // Vaga-lumes suaves em torno dos marcos principais.
  const anchors = [
    { x: VILLAGE.x, z: VILLAGE.z, r: 10.5, count: 16, color: 0xffd778 },
    { x: -70, z: 10, r: 12, count: 20, color: 0x8ef5c8 },
    { x: PORTAL.x, z: PORTAL.z, r: 9.5, count: 16, color: 0x9cf2ff }
  ];
  const ffCount = anchors.reduce((s, a) => s + a.count, 0);
  const ffPos = new Float32Array(ffCount * 3);
  const ffMeta = [];
  let fi = 0;
  for (const a of anchors) {
    const gy = groundHeightAt(a.x, a.z);
    for (let i = 0; i < a.count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 1.5 + Math.random() * a.r;
      ffMeta.push({
        cx: a.x, cz: a.z, gy, ang, dist,
        h: 0.8 + Math.random() * 3.4,
        phase: Math.random() * Math.PI * 2,
        speed: 0.25 + Math.random() * 0.35
      });
      ffPos[fi * 3] = a.x + Math.cos(ang) * dist;
      ffPos[fi * 3 + 1] = gy + 1.5;
      ffPos[fi * 3 + 2] = a.z + Math.sin(ang) * dist;
      fi++;
    }
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  const ffMat = new THREE.PointsMaterial({
    color: 0xffe599, map: dotTex, size: 0.34,
    transparent: true, opacity: 0.4, depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const fireflies = new THREE.Points(ffGeo, ffMat);
  fireflies.frustumCulled = false;
  scene.add(fireflies);

  let currentBiome = 'default';
  let active = BIOME_WEATHER.default;
  let elapsed = 0;
  let reduced = false;

  function setBiome(biome) {
    const key = BIOME_WEATHER[biome] ? biome : 'default';
    if (key === currentBiome) return;
    currentBiome = key;
    active = BIOME_WEATHER[key];
    mat.color.setHex(active.color);
    mat.size = active.size;
    mat.blending = active.streak ? THREE.NormalBlending : THREE.AdditiveBlending;
  }

  function update(dt, playerPos, nightFactor = 0) {
    elapsed += dt;
    const count = reduced ? Math.min(45, active.count >> 2) : active.count;
    geo.setDrawRange(0, count);
    mat.opacity = active.opacity * (currentBiome === 'volcanic' ? 1 : (0.7 + nightFactor * 0.35));

    const px = playerPos?.x || 0;
    const py = playerPos?.gy || 0;
    const pz = playerPos?.z || 0;

    for (let i = 0; i < count; i++) {
      const s = speeds[i];
      let x = positions[i * 3] + active.vx * s * dt;
      let y = positions[i * 3 + 1] + active.vy * s * dt;
      let z = positions[i * 3 + 2] + active.vz * s * dt;
      if (x - px > 22) x -= 44; else if (x - px < -22) x += 44;
      if (z - pz > 22) z -= 44; else if (z - pz < -22) z += 44;
      if (y - py > 18) y -= 18; else if (y - py < -1) y += 18;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
    }
    geo.attributes.position.needsUpdate = true;

    // Vaga-lumes ganham destaque ao anoitecer.
    ffMat.opacity = (0.28 + nightFactor * 0.68) * (0.85 + Math.sin(elapsed * 2.1) * 0.15);
    for (let i = 0; i < ffMeta.length; i++) {
      const m = ffMeta[i];
      const a = m.ang + elapsed * m.speed * 0.45;
      ffPos[i * 3] = m.cx + Math.cos(a) * (m.dist + Math.sin(elapsed * 0.9 + m.phase) * 1.1);
      ffPos[i * 3 + 1] = m.gy + m.h + Math.sin(elapsed * 1.8 + m.phase) * 0.55;
      ffPos[i * 3 + 2] = m.cz + Math.sin(a) * (m.dist + Math.cos(elapsed * 0.7 + m.phase) * 1.1);
    }
    ffGeo.attributes.position.needsUpdate = true;
  }

  return {
    setBiome,
    update,
    setReduced(v) { reduced = v === true; }
  };
}
