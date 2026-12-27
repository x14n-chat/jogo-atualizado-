import * as THREE from 'three';
import { COMBO } from './logic/weapon.js';

// Efeitos curtos: faíscas, arcos de golpe, pulsos e avisos no chão.
// Tudo reaproveita materiais e geometrias para não pesar no celular.
export function createEffects(scene, { reduced = false, heightAt = () => 0 } = {}) {
  let reducedFx = reduced === true;
  const root = new THREE.Group();
  scene.add(root);
  const items = [];

  const sparkGeo = new THREE.OctahedronGeometry(.055, 0);
  const sparkMats = new Map();
  function sparkMat(color) {
    if (!sparkMats.has(color)) {
      sparkMats.set(color, new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false
      }));
    }
    return sparkMats.get(color);
  }
  const sparks = [];
  for (let i = 0; i < 64; i++) {
    const m = new THREE.Mesh(sparkGeo, sparkMat(0x9ff6ff));
    m.visible = false;
    root.add(m);
    sparks.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, max: .4, scale: 1 });
  }

  function spark(x, y, z, color = 0x9ff6ff, count = 6, speed = 4.4) {
    if (reducedFx) count = Math.max(2, count >> 1);
    let spawns = 0;
    for (const s of sparks) {
      if (spawns >= count) break;
      if (s.life > 0) continue;
      spawns++;
      s.mesh.material = sparkMat(color);
      s.mesh.position.set(x, y + heightAt(x, z), z);
      s.mesh.visible = true;
      const a = Math.random() * Math.PI * 2;
      const up = .3 + Math.random() * 1.1;
      const sp = speed * (.5 + Math.random() * .7);
      s.vx = Math.cos(a) * sp;
      s.vz = Math.sin(a) * sp;
      s.vy = up * sp * .7;
      s.max = .28 + Math.random() * .26;
      s.life = s.max;
      s.scale = .7 + Math.random() * .9;
      s.mesh.scale.setScalar(s.scale);
    }
  }

  function transient(obj, dur, tick, extras = {}) {
    root.add(obj);
    items.push({ obj, dur, t: 0, tick, ...extras });
  }

  function slash(x, z, yaw, combo, color = 0x8ff6ff) {
    const move = COMBO[combo] || COMBO[0];
    const geo = new THREE.RingGeometry(.42, 1, 26, 1, Math.PI / 2 - move.halfAngle, move.halfAngle * 2);
    const material = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: .8, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const holder = new THREE.Group();
    holder.position.set(x, .95 + heightAt(x, z), z);
    holder.rotation.y = yaw;
    const arc = new THREE.Mesh(geo, material);
    arc.rotation.x = -Math.PI / 2;
    holder.add(arc);
    holder.scale.setScalar(move.range * .92);
    const dir = combo === 1 ? -1 : 1;
    transient(holder, .22, (k) => {
      material.opacity = .8 * (1 - k);
      holder.rotation.y = yaw + dir * .35 * k;
      holder.scale.setScalar(move.range * (.92 + .1 * k));
    }, { geo, mat: material });
  }

  function pulse({ x, z, y = .06, r0 = .5, r1 = 3, dur = .5, color = 0x7ef3ff, opacity = .8 }) {
    const geo = new THREE.RingGeometry(.86, 1, 40);
    const material = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false
    });
    const ring = new THREE.Mesh(geo, material);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + heightAt(x, z), z);
    transient(ring, dur, (k) => {
      ring.scale.setScalar(r0 + (r1 - r0) * k);
      material.opacity = opacity * (1 - k);
    }, { geo, mat: material });
  }

  // Círculo de aviso no chão; some ao final da duração.
  function zone({ x, z, r = 2.4, dur = .9, color = 0xffa95c }) {
    const geo = new THREE.CircleGeometry(1, 36);
    const material = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide
    });
    const disc = new THREE.Mesh(geo, material);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(x, .04 + heightAt(x, z), z);
    disc.scale.setScalar(r);
    transient(disc, dur, (k) => {
      material.opacity = .22 + Math.sin(k * Math.PI * 6) * .12 + k * .15;
      disc.scale.setScalar(r * (1 - .24 * k));
    }, { geo, mat: material });
    return {
      cancel() {
        const i = items.findIndex((it) => it.obj === disc);
        if (i >= 0) { root.remove(disc); geo.dispose(); material.dispose(); items.splice(i, 1); }
      }
    };
  }

  function burst(x, y, z, color = 0xffd79a, count = 14) {
    spark(x, y, z, color, count, 5.5);
    pulse({ x, z, y, r0: .3, r1: 2.2, dur: .42, color, opacity: .7 });
  }

  // Poeira nos passos e respingos na água rasa.
  const dustGeo = new THREE.DodecahedronGeometry(.09, 0);
  const dustMat = new THREE.MeshBasicMaterial({ color: 0xd9c9a8, transparent: true, opacity: .45, depthWrite: false });
  const splashMat = new THREE.MeshBasicMaterial({ color: 0xdbf8ff, transparent: true, opacity: .72, depthWrite: false });
  const dustPool = [];
  for (let i = 0; i < 36; i++) {
    const m = new THREE.Mesh(dustGeo, dustMat);
    m.visible = false;
    root.add(m);
    dustPool.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, max: .45, scale: 1 });
  }
  function dust(x, z, color = 'dirt', count = 3) {
    if (reducedFx) count = 1;
    const mat = color === 'water' ? splashMat : dustMat;
    let spawned = 0;
    for (const d of dustPool) {
      if (spawned >= count) break;
      if (d.life > 0) continue;
      spawned++;
      d.mesh.material = mat;
      d.mesh.position.set(x + (Math.random() - .5) * .35, heightAt(x, z) + .1, z + (Math.random() - .5) * .35);
      d.mesh.visible = true;
      const a = Math.random() * Math.PI * 2;
      const sp = color === 'water' ? 1.8 + Math.random() * 1.4 : .7 + Math.random() * .9;
      d.vx = Math.cos(a) * sp;
      d.vz = Math.sin(a) * sp;
      d.vy = color === 'water' ? 2.4 + Math.random() * 1.6 : .7 + Math.random() * .6;
      d.max = color === 'water' ? .38 : .48;
      d.life = d.max;
      d.scale = color === 'water' ? .55 + Math.random() * .4 : .8 + Math.random() * .7;
      d.mesh.scale.setScalar(d.scale);
    }
  }

  // Rastro luminoso contínuo acompanhando a lâmina (Aurora ou Âmbar).
  const TRAIL_SEGMENTS = 14;
  const trailPts = [];
  const trailPositions = new Float32Array(TRAIL_SEGMENTS * 2 * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  const trailIdx = [];
  for (let i = 0; i < TRAIL_SEGMENTS - 1; i++) {
    const a = i * 2;
    trailIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  trailGeo.setIndex(trailIdx);
  const trailMat = new THREE.MeshBasicMaterial({
    color: 0x8ff6ff, transparent: true, opacity: .52, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  const trailMesh = new THREE.Mesh(trailGeo, trailMat);
  trailMesh.frustumCulled = false;
  trailMesh.visible = false;
  root.add(trailMesh);
  let trailFade = 0;

  function addTrailSegment(baseVec, tipVec, colorHex = 0x8ff6ff) {
    trailMat.color.setHex(colorHex);
    trailPts.unshift({
      bx: baseVec.x, by: baseVec.y, bz: baseVec.z,
      tx: tipVec.x, ty: tipVec.y, tz: tipVec.z
    });
    if (trailPts.length > TRAIL_SEGMENTS) trailPts.length = TRAIL_SEGMENTS;
    trailFade = 0.24;
    trailMesh.visible = trailPts.length >= 2;
    syncTrailGeometry();
  }

  function clearTrail() {
    trailPts.length = 0;
    trailFade = 0;
    trailMesh.visible = false;
  }

  function syncTrailGeometry() {
    if (trailPts.length < 2) { trailMesh.visible = false; return; }
    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      const p = trailPts[Math.min(i, trailPts.length - 1)];
      const k = i * 6;
      trailPositions[k] = p.bx;
      trailPositions[k + 1] = p.by;
      trailPositions[k + 2] = p.bz;
      trailPositions[k + 3] = p.tx;
      trailPositions[k + 4] = p.ty;
      trailPositions[k + 5] = p.tz;
    }
    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.setDrawRange(0, (Math.min(trailPts.length, TRAIL_SEGMENTS) - 1) * 6);
  }

  function update(dt) {
    for (const s of sparks) {
      if (s.life <= 0) continue;
      s.life -= dt;
      s.vy -= 14 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.scale.setScalar(s.scale * Math.max(.05, s.life / s.max));
      s.mesh.rotation.x += dt * 8;
      s.mesh.rotation.y += dt * 6;
      if (s.life <= 0) s.mesh.visible = false;
    }
    for (const d of dustPool) {
      if (d.life <= 0) continue;
      d.life -= dt;
      d.vy -= (d.mesh.material === splashMat ? 12 : 1.2) * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      const ratio = Math.max(.05, d.life / d.max);
      d.mesh.scale.setScalar(d.scale * (d.mesh.material === splashMat ? ratio : (1.5 - ratio * .6)));
      if (d.life <= 0) d.mesh.visible = false;
    }
    if (trailFade > 0) {
      trailFade -= dt;
      trailMat.opacity = Math.max(0, (trailFade / 0.24) * 0.52);
      if (trailFade <= 0) { trailPts.length = 0; trailMesh.visible = false; }
    }
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.t += dt;
      const k = Math.min(1, it.t / it.dur);
      it.tick(k, dt);
      if (it.t >= it.dur) {
        root.remove(it.obj);
        if (it.geo) it.geo.dispose();
        if (it.mat) it.mat.dispose();
        items.splice(i, 1);
      }
    }
  }

  return {
    slash, pulse, zone, spark, burst, dust, addTrailSegment, clearTrail, update,
    setReduced(v) { reducedFx = v === true; }
  };
}
