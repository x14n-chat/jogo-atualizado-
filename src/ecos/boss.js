import * as THREE from 'three';
import {
  BOSS, createBossState, damageBoss, activateBossPedestal, bossActiveCount, bossBarValue
} from './logic/boss.js';

// Guardião da Bússola: ondas de luz no chão, golpes marcados e escudo com
// três pedestais na fase 2. Devolve eventos de dano para o jogador aplicar.
export function createBossEncounter(scene, worldApi, effects, audio, callbacks = {}) {
  const core = worldApi.bossCore;
  const root = new THREE.Group();
  scene.add(root);

  const state = createBossState();
  let active = false;
  let dead = false;
  let staggered = 0;
  let waveTimer = 1.7;
  let slamTimer = 4.4;
  const hazards = [];

  const shieldMat = new THREE.MeshBasicMaterial({
    color: 0x7ef3ff, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide
  });
  const shield = new THREE.Mesh(new THREE.SphereGeometry(2.7, 24, 18), shieldMat);
  shield.position.set(core.x, 3.6, core.z);
  shield.visible = false;
  root.add(shield);

  const ringGeo = new THREE.TorusGeometry(1, .055, 6, 72);
  const slamRingGeo = new THREE.RingGeometry(.9, 1, 48);

  function spawnWave() {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffc36b, transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(core.x, .09, core.z);
    mesh.scale.setScalar(2.2);
    root.add(mesh);
    hazards.push({ kind: 'wave', t: 0, r: 2.2, hit: false, mesh, mat });
    audio.play('bossWave');
  }

  function spawnSlam(player) {
    const x = player.x, z = player.z, r = 2.6;
    const zone = effects.zone({ x, z, r, dur: .95, color: 0xffa95c });
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffc36b, transparent: true, opacity: .35, depthWrite: false, side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(slamRingGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, .07, z);
    mesh.scale.setScalar(r);
    root.add(mesh);
    hazards.push({ kind: 'slam', t: 0, x, z, r, mesh, mat, zone });
  }

  function clearHazards() {
    for (const h of hazards) {
      root.remove(h.mesh);
      h.mat.dispose();
      h.zone?.cancel();
    }
    hazards.length = 0;
  }

  function die() {
    dead = true;
    active = false;
    clearHazards();
    shield.visible = false;
    worldApi.defeatBoss();
    audio.play('victory');
    callbacks.onVictory?.();
  }

  function hit(dmg, fromX, fromZ) {
    if (!active || !state.alive) return { applied: false, blocked: false, died: false };
    const result = damageBoss(state, dmg);
    if (result.blocked) {
      effects.spark(core.x, 4.3, core.z, 0x7ef3ff, 6, 4);
      audio.play('interact');
      callbacks.onBlocked?.();
      return result;
    }
    effects.spark(core.x, 4.3, core.z, 0xffd79a, 10, 5.4);
    effects.pulse({ x: core.x, z: core.z, y: .1, r0: 2, r1: 6, dur: .4, color: 0xffd79a, opacity: .55 });
    audio.play('hit');
    if (result.phaseChanged) {
      worldApi.setBossPhase(2);
      shield.visible = true;
      audio.play('bossWave');
      staggered = .9;
      callbacks.onPhase?.(2);
    }
    if (result.died) die();
    return result;
  }

  function pedestalNear(x, z) {
    if (!active || !state.alive || state.phase !== 2 || !state.shield) return -1;
    const points = worldApi.bossPedestalsPos;
    for (let i = 0; i < points.length; i++) {
      if (state.pedestals[i]) continue;
      if (Math.hypot(points[i].x - x, points[i].z - z) <= 2.3) return i;
    }
    return -1;
  }

  function activatePedestal(index) {
    const result = activateBossPedestal(state, index);
    if (!result.activated) return result;
    worldApi.setBossPedestal(index, true);
    effects.pulse({ x: worldApi.bossPedestalsPos[index].x, z: worldApi.bossPedestalsPos[index].z, y: .1, r0: .4, r1: 3, dur: .6, color: 0xffd79a });
    audio.play('puzzleOk');
    callbacks.onPedestal?.(index, bossActiveCount(state));
    if (result.opened) {
      shield.visible = false;
      staggered = 1.1;
      audio.play('gate');
      effects.burst(core.x, 3.6, core.z, 0xffe2b0, 22);
      callbacks.onShieldDown?.();
    }
    return result;
  }

  function resetEncounter() {
    clearHazards();
    shield.visible = false;
    shieldMat.opacity = .16;
    active = false;
    dead = false;
    staggered = 0;
    waveTimer = 1.7;
    slamTimer = 4.4;
    Object.assign(state, createBossState());
  }

  function start() {
    if (active || dead || !state.alive) return false;
    active = true;
    waveTimer = 2.2;
    slamTimer = 4.6;
    callbacks.onStart?.();
    return true;
  }

  function update(dt, player) {
    const events = [];
    if (!active || dead || !state.alive) return events;
    if (!player.alive) return events;
    staggered = Math.max(0, staggered - dt);
    shieldMat.opacity = .12 + Math.sin(performance.now() * .004) * .06;

    if (staggered <= 0) {
      waveTimer -= dt;
      slamTimer -= dt;
      if (waveTimer <= 0) {
        spawnWave();
        waveTimer = state.phase === 2 ? 2.6 : 3.6;
      }
      if (slamTimer <= 0) {
        spawnSlam(player);
        if (state.phase === 2) spawnSlam({ x: player.x + (Math.random() - .5) * 3, z: player.z + (Math.random() - .5) * 3 });
        slamTimer = state.phase === 2 ? 3.4 : 5.4;
      }
    }

    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      h.t += dt;
      if (h.kind === 'wave') {
        if (h.t < .85) {
          h.mat.opacity = .25 + Math.sin(h.t * 22) * .18;
          h.mesh.scale.setScalar(2.2 + h.t * .8);
        } else {
          const speed = state.phase === 2 ? 13.5 : 11;
          h.r += speed * dt;
          h.mesh.scale.setScalar(h.r);
          h.mat.opacity = .6 * Math.max(0, 1 - (h.r - 2.2) / 13);
          const dist = Math.hypot(player.x - core.x, player.z - core.z);
          if (!h.hit && Math.abs(dist - h.r) < .85) {
            h.hit = true;
            events.push({ type: 'hitPlayer', dmg: BOSS.dmgWave, source: 'wave' });
            effects.spark(player.x, 1.0, player.z, 0xffc36b, 6, 4);
          }
          if (h.r > 15.5) {
            root.remove(h.mesh);
            h.mat.dispose();
            hazards.splice(i, 1);
          }
        }
      } else {
        h.mat.opacity = h.t < .8 ? .3 + Math.sin(h.t * 18) * .18 : .75;
        if (h.t >= .95) {
          effects.burst(h.x, .4, h.z, 0xffc36b, 16);
          audio.play('bossSlam');
          if (Math.hypot(player.x - h.x, player.z - h.z) <= h.r + .35) {
            events.push({ type: 'hitPlayer', dmg: BOSS.dmgSlam, source: 'slam' });
          }
          root.remove(h.mesh);
          h.mat.dispose();
          h.zone?.cancel();
          hazards.splice(i, 1);
        }
      }
    }
    return events;
  }

  return {
    root,
    state,
    start,
    resetEncounter,
    update,
    hit,
    pedestalNear,
    activatePedestal,
    get active() { return active; },
    get dead() { return dead; },
    get fraction() { return bossBarValue(state); },
    get phase() { return state.phase; },
    get shieldActive() { return state.shield; },
    get pedestalCount() { return bossActiveCount(state); }
  };
}
