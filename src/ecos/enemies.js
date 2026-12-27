import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { loadAnimationLibrary } from '../engine/gltf-cache.js';
import { isBlocked } from '../physics/collide.js';
import {
  ENEMY_TYPES, createEnemy, stepEnemy, hurtEnemy, separateEnemies
} from './logic/enemies.js';
import { inArc } from './logic/weapon.js';

// Bestiário (Imp e Puglin) no mesmo esqueleto universal da UAL: as animações
// da biblioteca tocam direto nos inimigos. O visual procedural fica de reserva.
export function createEnemyManager(scene, world, effects, audio) {
  const root = new THREE.Group();
  scene.add(root);
  const entries = [];

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x5a616b, roughness: .85, emissive: 0x14606e, emissiveIntensity: .08 });
  const stoneDarkMat = new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: .95, emissive: 0x0d3a44, emissiveIntensity: .06 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xcdfbff, emissive: 0x54e7ff, emissiveIntensity: 1.8, roughness: .3 });
  const ringGeo = new THREE.RingGeometry(.92, 1.02, 32);

  const bestiary = { sentinel: null, crystal: null, walk: null, attack: null, death: null };
  let bestiaryLoad = null;
  const gltfLoader = new GLTFLoader();

  // Y dos pés: 0 nas ilhas do céu, altura real do terreno na Planície.
  function groundYAt(x, z) {
    if (world.area === 'ground' && world.ground && typeof world.ground.heightAt === 'function') {
      return world.ground.heightAt(x, z);
    }
    return 0;
  }

  function findBoneOf(model, re) {
    let found = null;
    model.traverse(o => { if (!found && o.isBone && re.test(o.name)) found = o; });
    return found;
  }

  function prepModel(gltf, targetHeight) {
    const model = gltf.scene;
    const box = new THREE.Box3().setFromObject(model);
    const height = box.getSize(new THREE.Vector3()).y || 1;
    model.scale.multiplyScalar(targetHeight / height);
    model.updateMatrixWorld(true);
    // Exportações Unreal olham para +Z; os inimigos andam para -Z.
    const foot = findBoneOf(model, /foot_l$/i);
    const ball = findBoneOf(model, /ball_l$/i);
    if (foot && ball) {
      const fp = foot.getWorldPosition(new THREE.Vector3());
      const bp = ball.getWorldPosition(new THREE.Vector3());
      if (bp.z - fp.z > .02) { model.rotation.y += Math.PI; model.updateMatrixWorld(true); }
    }
    const grounded = new THREE.Box3().setFromObject(model);
    model.position.y -= grounded.min.y;
    return model;
  }

  function loadBestiary() {
    if (bestiaryLoad) return bestiaryLoad;
    bestiaryLoad = Promise.all([
      gltfLoader.loadAsync('/models/monsters/imp.glb'),
      gltfLoader.loadAsync('/models/monsters/puglin.glb'),
      loadAnimationLibrary('/models/hero/ual1.glb'),
      loadAnimationLibrary('/models/hero/ual2.glb')
    ]).then(([imp, puglin, ual1Clips, ual2Clips]) => {
      bestiary.sentinel = prepModel(imp, 1.8);
      bestiary.crystal = prepModel(puglin, 1.15);
      const clips = [...ual1Clips, ...ual2Clips];
      bestiary.walk = clips.find(c => /Zombie_Walk_Fwd_Loop/i.test(c.name)) || null;
      bestiary.attack = clips.find(c => /Zombie_Scratch/i.test(c.name)) || null;
      bestiary.death = clips.find(c => /^Death01$/i.test(c.name)) || null;
      for (const entry of entries) if (entry.logic.alive) replaceView(entry);
      return true;
    }).catch(() => false);
    return bestiaryLoad;
  }
  loadBestiary();

  function buildRigged(type) {
    const proto = type === 'crystal' ? bestiary.crystal : bestiary.sentinel;
    if (!proto) return null;
    const group = new THREE.Group();
    const model = cloneSkeleton(proto);
    const mats = [];
    const flashColor = type === 'crystal' ? 0xd6b6ff : 0xbfe9ff;
    model.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      const cloned = list.map((m) => {
        const c = m.clone();
        c.emissive = c.emissive || new THREE.Color(0x000000);
        c.emissive.setHex(flashColor);
        c.emissiveIntensity = 0;
        mats.push(c);
        return c;
      });
      o.material = Array.isArray(o.material) ? cloned : cloned[0];
    });
    group.add(model);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffc36b, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = .04;
    group.add(ring);
    const mixer = new THREE.AnimationMixer(model);
    const actions = {};
    if (bestiary.walk) { actions.walk = mixer.clipAction(bestiary.walk); actions.walk.play(); }
    if (bestiary.attack) {
      actions.attack = mixer.clipAction(bestiary.attack);
      actions.attack.setLoop(THREE.LoopOnce, 1);
      actions.attack.clampWhenFinished = true;
    }
    if (bestiary.death) {
      actions.death = mixer.clipAction(bestiary.death);
      actions.death.setLoop(THREE.LoopOnce, 1);
      actions.death.clampWhenFinished = true;
    }
    return { group, mats, ring, ringMat, type, rigged: true, mixer, actions, current: 'walk', deadAnim: false };
  }

  function updateRigged(entry, dt) {
    const e = entry.logic, v = entry.view;
    if (!e.alive) {
      if (!v.deadAnim) {
        v.deadAnim = true;
        v.actions.walk?.stop();
        v.actions.attack?.stop();
        if (v.actions.death) v.actions.death.reset().fadeIn(.1).play();
      }
      v.mixer.update(dt);
      return;
    }
    const attacking = e.state === 'windup' || e.state === 'recover';
    if (attacking && v.actions.attack) {
      if (v.current !== 'attack') {
        // O clipe inteiro cabe na janela do golpe: o bote fica legível e ágil.
        const def = ENEMY_TYPES[e.type];
        v.actions.attack.timeScale = Math.min(2.1, bestiary.attack.duration / Math.max(.7, def.windup + .4));
        v.actions.walk?.fadeOut(.08);
        v.actions.attack.reset().fadeIn(.08).play();
        v.current = 'attack';
      }
    } else if (v.actions.walk) {
      if (v.current !== 'walk') {
        v.actions.attack?.fadeOut(.1);
        v.actions.walk.reset().fadeIn(.12).play();
        v.current = 'walk';
      }
      v.actions.walk.timeScale = e.state === 'stunned' ? .3 : (e.state === 'seek' ? 1.15 : .7);
    }
    v.mixer.update(dt);
  }

  function replaceView(entry) {
    const view = buildRigged(entry.logic.type);
    if (!view) return;
    view.group.position.copy(entry.view.group.position);
    view.group.rotation.y = entry.view.group.rotation.y;
    root.remove(entry.view.group);
    root.add(view.group);
    entry.view = view;
  }

  function buildSentinel() {
    const group = new THREE.Group();
    const bodyMat = stoneMat.clone();
    const eyesMat = eyeMat.clone();
    const legGeo = new THREE.BoxGeometry(.34, .86, .4);
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, stoneDarkMat);
      leg.position.set(s * .28, .45, 0);
      leg.castShadow = true;
      group.add(leg);
    }
    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(.62, 0), bodyMat);
    torso.scale.set(1, 1.12, .78);
    torso.position.y = 1.34;
    torso.castShadow = true;
    group.add(torso);
    for (const s of [-1, 1]) {
      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(.42, .3, .46), stoneDarkMat);
      shoulder.position.set(s * .62, 1.72, 0);
      group.add(shoulder);
      const armPivot = new THREE.Group();
      armPivot.position.set(s * .66, 1.66, 0);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(.26, .75, .28), bodyMat);
      arm.position.y = -.36;
      arm.castShadow = true;
      armPivot.add(arm);
      group.add(armPivot);
      armPivot.userData.side = s;
      group.userData.arms = group.userData.arms || [];
      group.userData.arms.push(armPivot);
    }
    const head = new THREE.Mesh(new THREE.BoxGeometry(.44, .34, .42), bodyMat);
    head.position.y = 1.98;
    head.castShadow = true;
    group.add(head);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.075, 8, 8), eyesMat);
    eye.position.set(0, 2.0, .23);
    group.add(eye);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(.5, .08, .48), stoneDarkMat);
    cap.position.y = 2.2;
    group.add(cap);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffc36b, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = .04;
    group.add(ring);
    return { group, mats: [bodyMat, eyesMat], ring, ringMat, arms: group.userData.arms, type: 'sentinel' };
  }

  function buildCrystal() {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xd6b6ff, emissive: 0x9a60ff, emissiveIntensity: 1.1, roughness: .2, metalness: .1
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(.48, 0), bodyMat);
    core.position.y = 1.1;
    core.castShadow = true;
    group.add(core);
    const shards = [];
    for (let i = 0; i < 3; i++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(.16, 0), bodyMat);
      const a = i * Math.PI * 2 / 3;
      shard.position.set(Math.cos(a) * .62, 1.1 + Math.sin(a) * .18, Math.sin(a) * .62);
      shard.userData.angle = a;
      group.add(shard);
      shards.push(shard);
    }
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3 + .3;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(.1, .7, 5), stoneDarkMat);
      spike.position.set(Math.cos(a) * .3, .34, Math.sin(a) * .3);
      spike.rotation.z = Math.cos(a) * .4;
      spike.rotation.x = -Math.sin(a) * .4;
      group.add(spike);
    }
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffa95c, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = .04;
    group.add(ring);
    return { group, mats: [bodyMat], core, shards, ring, ringMat, type: 'crystal' };
  }

  let diffHp = 1;
  let diffDmg = 1;
  let onHitCb = null;
  let onKillCb = null;

  function setDifficulty(level) {
    if (level === 'exploration') { diffHp = 0.7; diffDmg = 0.5; }
    else if (level === 'challenge') { diffHp = 1.35; diffDmg = 1.6; }
    else { diffHp = 1; diffDmg = 1; }
  }

  function spawn(def) {
    if (entries.some((e) => e.logic.id === def.id)) return null;
    const logic = createEnemy({ id: def.id, type: def.type, x: def.x, z: def.z });
    logic.maxHp = Math.round(logic.maxHp * diffHp);
    logic.hp = logic.maxHp;
    const view = buildRigged(def.type) || (def.type === 'crystal' ? buildCrystal() : buildSentinel());
    view.group.position.set(def.x, groundYAt(def.x, def.z), def.z);
    view.group.rotation.y = Math.random() * Math.PI * 2;
    root.add(view.group);
    const entry = { logic, view, deadT: 0 };
    entries.push(entry);
    return entry;
  }

  function spawnAll(defs) {
    for (const def of defs) spawn(def);
  }

  function reset() {
    for (const e of entries) root.remove(e.view.group);
    entries.length = 0;
  }

  function update(dt, player) {
    const events = [];
    for (const entry of entries) {
      const e = entry.logic;
      if (!e.alive) {
        entry.deadT += dt;
        if (entry.view.rigged) {
          updateRigged(entry, dt);
          if (entry.deadT > 1.6) {
            const sink = Math.min(.8, (entry.deadT - 1.6) * .5);
            entry.view.group.position.y = groundYAt(e.x, e.z) - sink;
            entry.view.ringMat.opacity = 0;
          }
          if (entry.deadT > 3) entry.view.group.visible = false;
          continue;
        }
        const k = Math.min(1, entry.deadT / .7);
        entry.view.group.scale.setScalar(1 - k * .92);
        entry.view.group.position.y = groundYAt(e.x, e.z) - k * .7;
        entry.view.group.rotation.z += dt * 4 * (1 - k);
        if (k >= 1) entry.view.group.visible = false;
        continue;
      }
      const evts = stepEnemy(e, dt, {
        player,
        isBlocked: (x, z, r) => isBlocked(x, z, world, r)
      });
      for (const ev of evts) {
        events.push({ ...ev, dmg: Math.max(1, Math.round(ev.dmg * diffDmg)), id: e.id, x: e.x, z: e.z });
      }
      syncView(entry, dt, player);
    }
    separateEnemies(entries.map((e) => e.logic));
    return events;
  }

  function syncView(entry, dt, player) {
    const e = entry.logic;
    const v = entry.view;
    const def = ENEMY_TYPES[e.type];
    const gy = groundYAt(e.x, e.z);
    v.group.position.x = e.x;
    v.group.position.y = gy;
    v.group.position.z = e.z;
    const dx = player.x - e.x, dz = player.z - e.z;
    if (e.aggro) {
      // Modelos rigados já olham para -Z (como o jogador); os procedurais, para +Z.
      const want = v.rigged ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz);
      let delta = want - v.group.rotation.y;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      v.group.rotation.y += delta * (1 - Math.exp(-dt * 8));
    }

    const flash = e.flash > 0 ? e.flash / .14 : 0;
    if (v.rigged) {
      for (const m of v.mats) m.emissiveIntensity = flash * 1.7;
    } else {
      for (const m of v.mats) {
        if (m.emissiveIntensity !== undefined) {
          m.emissiveIntensity = (v.type === 'crystal' ? 1.1 : .08) + flash * 1.8;
        }
      }
    }

    let wind = 0;
    if (e.state === 'windup') wind = Math.min(1, e.t / def.windup);
    v.ringMat.opacity = e.state === 'windup'
      ? .35 + Math.sin(performance.now() * .02) * .15 + wind * .3
      : e.state === 'recover' ? Math.max(0, .3 * (1 - e.t / .5)) : 0;
    v.ring.scale.setScalar(1 + wind * .5);

    if (v.rigged) {
      updateRigged(entry, dt);
    } else if (v.type === 'sentinel') {
      for (const arm of v.arms) {
        const side = arm.userData.side;
        if (e.state === 'windup') arm.rotation.x = -1.25 * wind;
        else if (e.state === 'recover') arm.rotation.x = .85 * Math.max(0, 1 - e.t / .3);
        else arm.rotation.x = Math.sin(performance.now() * .0015 + side) * .05;
      }
      v.group.position.y = gy + (e.state === 'stunned'
        ? Math.sin(performance.now() * .05) * .015
        : 0);
      v.group.rotation.z = e.state === 'stunned' ? Math.sin(performance.now() * .03) * .06 : 0;
    } else {
      const t = performance.now() * .001;
      v.core.position.y = 1.1 + Math.sin(t * 2.2) * .12 + wind * .4;
      v.core.rotation.y += dt * (1.2 + wind * 8);
      for (const shard of v.shards) {
        const a = shard.userData.angle + t * (1.4 + wind * 9);
        shard.position.set(Math.cos(a) * (.62 + wind * .25), 1.1 + Math.sin(a * 2) * .2 + wind * .35, Math.sin(a) * (.62 + wind * .25));
        shard.rotation.y += dt * 3;
      }
      if (e.state === 'stunned') v.group.rotation.z = Math.sin(performance.now() * .04) * .12;
      else v.group.rotation.z = 0;
    }
  }

  function queryArc(origin, yaw, range, halfAngle) {
    return entries
      .filter((en) => en.logic.alive && inArc(en.logic, origin, yaw, range + en.logic.radius, halfAngle))
      .map((en) => en.logic);
  }

  function queryRadius(x, z, radius) {
    return entries
      .filter((en) => en.logic.alive && Math.hypot(en.logic.x - x, en.logic.z - z) <= radius + en.logic.radius)
      .map((en) => en.logic);
  }

  function stunById(id, duration = 0.8) {
    const entry = entries.find((en) => en.logic.id === id);
    if (!entry || !entry.logic.alive) return;
    entry.logic.state = 'stunned';
    entry.logic.t = -duration + 0.32;
    entry.logic.cooldown = Math.max(entry.logic.cooldown, 1.1);
    entry.logic.flash = 0.14;
  }

  function nearestAlive(x, z, maxRange = 20) {
    let best = null, bestD = maxRange;
    for (const en of entries) {
      if (!en.logic.alive) continue;
      const d = Math.hypot(en.logic.x - x, en.logic.z - z);
      if (d < bestD) { bestD = d; best = en.logic; }
    }
    return best;
  }

  function hit(enemy, dmg, fromX, fromZ, impulse = 4, meta = {}) {
    const before = enemy.alive;
    const result = hurtEnemy(enemy, dmg, fromX, fromZ, impulse);
    if (!result.hit) return result;
    const entry = entries.find((en) => en.logic === enemy);
    const gy = groundYAt(enemy.x, enemy.z);
    if (entry) {
      effects.spark(enemy.x, 1.2, enemy.z, meta.color ?? (entry.view.type === 'crystal' ? 0xd6b6ff : 0xbfe9ff), meta.crit ? 12 : 7, meta.crit ? 6 : 4.6);
    }
    audio.play('hit');
    onHitCb?.({ enemy, dmg, crit: Boolean(meta.crit), label: meta.label, x: enemy.x, y: gy + 2.0, z: enemy.z });
    if (before && !enemy.alive) {
      effects.burst(enemy.x, 1.1, enemy.z, 0x9ff6ff, 18);
      onKillCb?.({ enemy, x: enemy.x, y: gy, z: enemy.z });
    }
    return result;
  }

  function aliveCount() {
    return entries.filter((e) => e.logic.alive).length;
  }

  return {
    root, entries, spawnAll, reset, update, queryArc, queryRadius, hit, aliveCount,
    setDifficulty, stunById, nearestAlive,
    setCallbacks({ onHit, onKill } = {}) { onHitCb = onHit; onKillCb = onKill; },
    groundYAt
  };
}
