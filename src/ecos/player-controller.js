import { moveAndCollide } from '../physics/collide.js';
import {
  createVitals, stepVitals, canDodge, startDodge, damagePlayer, healPlayer,
  addCharge, releaseMagic, canCastMagic
} from './logic/player.js';
import {
  createWeaponState, requestAttack, stepWeapon, swingPose, isSwingActive, canHit, markHit,
  currentSwing, moveScale, inArc
} from './logic/weapon.js';

const WALK_SPEED = 4.6;
const RUN_SPEED = 8.4;
const DODGE_SPEED = 11.2;
const JUMP_SPEED = 7;
const GRAVITY = 22;
const FALL_GRAVITY = 1.35;
const LAND_STICK = .16;
const MAGIC_RADIUS = 4.4;
const MAGIC_DAMAGE = 42;
const FLOAT_DEPTH = 1.17;
const WADE_SPEED = 3.2;
const SWIM_SPEED = 3.9;
const SWIM_COLLISION = { swim: true };

// Jogadora: movimento com câmera, esquiva perfeita, aparar, troca de lâmina,
// estamina, poções, magia em dois níveis e rastro luminoso da espada.
export function createPlayerController({ world, camera, player, effects, audio }) {
  const avatar = player.avatar;
  const animate = player.animate;
  let x = 0, z = 9, facing = 0;
  let y = 0, vy = 0, grounded = true;
  let groundY = 0, landT = 0;
  let waterY = null, swimming = false, rippleTime = 0, dustTime = 0;
  function waterAt(px, pz) {
    return world.area === 'ground' ? world.ground?.waterAt?.(px, pz) ?? null : null;
  }

  function groundAt(px, pz) {
    if (world.area === 'ground' && world.ground && typeof world.ground.heightAt === 'function') {
      return world.ground.heightAt(px, pz);
    }
    return 0;
  }
  let vx = 0, vz = 0;
  let vitals = createVitals();
  let weapon = createWeaponState();
  let dodgeX = 0, dodgeZ = 0;
  let chargeFx = 0;
  let stance = 'aurora'; // 'aurora' | 'ambar'
  let stamina = 100;
  let maxStamina = 100;
  let staminaEnabled = true;
  let potions = 2;
  let blockT = 0;
  let parryWindow = 0;
  let counterT = 0;
  let slowMoT = 0;
  let energyRegenBonus = 1;
  let maxHpBonus = 0;
  let maxEnergyBonus = 0;
  let difficulty = 'standard';
  const proxy = { x, z, alive: true };

  function forward() { return { x: -Math.sin(facing), z: -Math.cos(facing) }; }
  function stanceColor() { return stance === 'ambar' ? 0xffc36b : 0x8ff6ff; }

  function takeDamage(amount, sx = x, sz = z, enemyId = null) {
    // Esquiva perfeita durante os i-frames da esquiva!
    if (vitals.dodgeI > 0 && !vitals.dead) {
      vitals.dodgeI = 0.05;
      vitals.energy = Math.min(vitals.maxEnergy, vitals.energy + 15);
      counterT = 3.2;
      slowMoT = 0.36;
      audio.play?.('perfectDodge');
      effects.burst?.(x, 1.15, z, 0x7ef3ff, 14);
      camera.pulseZoom?.(0.65);
      return { applied: false, died: false, perfectDodge: true };
    }
    // Bloqueio / Aparar (Parry)!
    if (parryWindow > 0 && !vitals.dead) {
      parryWindow = 0;
      vitals.invuln = 0.4;
      vitals.energy = Math.min(vitals.maxEnergy, vitals.energy + 22);
      counterT = 3.2;
      slowMoT = 0.22;
      audio.play?.('parry');
      effects.burst?.(x, 1.25, z, 0xffd778, 18);
      camera.addShake?.(0.28);
      return { applied: false, died: false, parried: true, enemyId };
    }
    if (blockT > 0 && !vitals.dead) {
      const reduced = Math.max(1, Math.round(amount * 0.35));
      audio.play?.('block');
      effects.spark?.(x, 1.2, z, 0xffd79a, 6, 3.8);
      return damagePlayer(vitals, reduced);
    }

    const result = damagePlayer(vitals, amount);
    if (!result.applied) return result;
    if (result.died) player.oneShot?.('death');
    else player.oneShot?.('hurt', 1.3);
    audio.play?.('hurt');
    camera.addShake?.(.5);
    effects.spark?.(x, 1.2, z, 0xff8a66, 8, 4);
    const push = Math.hypot(x - sx, z - sz);
    if (push > 1e-4) {
      vx += (x - sx) / push * 2.2;
      vz += (z - sz) / push * 2.2;
    }
    return result;
  }

  function magicBlast(targets, chargeRatio = 1) {
    const full = chargeRatio >= 0.94;
    const radius = full ? MAGIC_RADIUS * 1.32 : MAGIC_RADIUS * 0.92;
    const dmg = Math.round((full ? 64 : 34) * (stance === 'ambar' ? 1.2 : 1));
    const color = stance === 'ambar' ? 0xffc36b : 0x9ff6ff;
    effects.pulse?.({ x, z, y: .1, r0: .6, r1: radius * 1.15, dur: full ? .62 : .42, color, opacity: .88 });
    if (full) {
      effects.pulse?.({ x, z, y: .22, r0: .3, r1: radius, dur: .48, color: 0xffe2b0, opacity: .62 });
      if (stance === 'ambar') healPlayer(vitals, 12);
    }
    effects.spark?.(x, 1.3, z, color, full ? 24 : 14, full ? 8.5 : 6.2);
    audio.play?.('magic');
    camera.addShake?.(full ? .46 : .26);
    if (targets.enemies) {
      const list = full
        ? targets.enemies.queryRadius(x, z, radius)
        : targets.enemies.queryArc({ x, z }, facing, radius, 1.15);
      for (const enemy of list) {
        targets.enemies.hit(enemy, dmg, x, z, full ? 9 : 6, { crit: full, color, label: full ? 'SOLAR' : 'ONDA' });
      }
    }
    if (targets.boss && targets.boss.active) {
      const core = world.bossCore;
      if (Math.hypot(core.x - x, core.z - z) <= radius + 1.4) targets.boss.hit(dmg, x, z);
    }
    return { type: 'magicBurst', x, z, radius, tier: full ? 2 : 1 };
  }

  function update(dt, controls, targets = {}) {
    const events = [];
    const prevSlow = slowMoT;
    if (slowMoT > 0) slowMoT = Math.max(0, slowMoT - dt);
    const stepDt = prevSlow > 0 ? dt * 0.3 : dt;
    const regenBoost = difficulty === 'exploration' ? 1.6 : 1;
    stepVitals(vitals, stepDt);
    if (regenBoost * energyRegenBonus > 1 && !vitals.dead) {
      vitals.energy = Math.min(vitals.maxEnergy, vitals.energy + VITALS_EXTRA_REGEN * (regenBoost * energyRegenBonus - 1) * stepDt);
    }
    if (parryWindow > 0) parryWindow = Math.max(0, parryWindow - dt);
    if (counterT > 0) counterT = Math.max(0, counterT - dt);
    if (landT > 0) landT = Math.max(0, landT - dt);

    const prevPhase = weapon.phase;
    const onWater = waterY !== null && y <= waterY + .08;
    const landAction = !swimming;

    // Troca manual da forma da lâmina (Q).
    if (controls.stance && !vitals.dead) {
      stance = stance === 'aurora' ? 'ambar' : 'aurora';
      player.setBladeForm?.(stance);
      audio.play?.('stance');
      effects.spark?.(x, 1.35, z, stanceColor(), 8, 3.6);
      events.push({ type: 'stance', stance });
    }

    // Poção de cura / Luz (R ou 1).
    if (controls.potion && !vitals.dead) {
      if (potions <= 0) events.push({ type: 'noPotion' });
      else if (vitals.hp >= vitals.maxHp && vitals.energy >= vitals.maxEnergy) events.push({ type: 'fullVitals' });
      else {
        potions -= 1;
        healPlayer(vitals, 42);
        vitals.energy = Math.min(vitals.maxEnergy, vitals.energy + 28);
        audio.play?.('potion');
        effects.burst?.(x, 1.25, z, 0x9fe08a, 14);
        events.push({ type: 'potionUsed', remaining: potions });
      }
    }

    // Bloqueio / Aparar (X ou B).
    if (landAction && controls.blockPressed && !vitals.dead && vitals.dodgeT <= 0) {
      parryWindow = 0.28;
    }
    blockT = landAction && controls.blockHeld && !vitals.dead && vitals.dodgeT <= 0 ? 1 : 0;

    // Cadência da arma varia conforme a forma ativa.
    stepWeapon(weapon, stepDt * (stance === 'aurora' ? 1.15 : 0.92));

    const mag = Math.hypot(controls.moveX, controls.moveZ);
    const ax = mag > 1 ? controls.moveX / mag : controls.moveX;
    const az = mag > 1 ? controls.moveZ / mag : controls.moveZ;
    const fwd = camera.forward();
    const right = camera.right();
    let dirX = fwd.x * az + right.x * ax;
    let dirZ = fwd.z * az + right.z * ax;
    const dirLen = Math.hypot(dirX, dirZ);
    if (dirLen > 1) { dirX /= dirLen; dirZ /= dirLen; }

    // Esquiva.
    if (landAction && controls.dodge && canDodge(vitals) && !vitals.dead) {
      startDodge(vitals);
      if (dirLen > .12) { dodgeX = dirX / Math.max(1, dirLen); dodgeZ = dirZ / Math.max(1, dirLen); }
      else { const f = forward(); dodgeX = f.x; dodgeZ = f.z; }
      audio.play?.('dodge');
      player.oneShot?.('dodge', 1.5);
      effects.pulse?.({ x, z, y: .06, r0: .3, r1: 1.6, dur: .3, color: stanceColor(), opacity: .6 });
      effects.dust?.(x, z, onWater ? 'water' : 'dirt', 4);
    }

    // Pulo.
    if (landAction && controls.jump && grounded && !vitals.dead) {
      vy = JUMP_SPEED;
      grounded = false;
      audio.play?.('jump');
      player.oneShot?.('jump', 2.1);
      effects.dust?.(x, z, onWater ? 'water' : 'dirt', 3);
    }
    if (!grounded && !swimming) {
      vy -= GRAVITY * (vy < 0 ? FALL_GRAVITY : 1) * stepDt;
      y += vy * stepDt;
    }

    // Ataque.
    if (landAction && controls.attack && vitals.dodgeT <= 0 && !vitals.dead && !blockT) {
      const res = requestAttack(weapon);
      if (res.started) audio.play?.('swing');
    }

    // Magia carregada em níveis (50% Onda / 100% Explosão Solar).
    const charging = landAction && controls.magicHeld && canCastMagic(vitals) && !vitals.dead && vitals.dodgeT <= 0 && !blockT;
    if (charging) {
      addCharge(vitals, stepDt);
      chargeFx -= stepDt;
      if (chargeFx <= 0 && vitals.charge > .2) {
        chargeFx = .085;
        const f = forward();
        const readyFull = vitals.charge >= 1.05;
        effects.spark?.(x + f.x * .8, 1.35, z + f.z * .8, readyFull ? 0xffd778 : stanceColor(), readyFull ? 2 : 1, readyFull ? 2.1 : 1.4);
      }
    }
    if (landAction && controls.magicReleased && !vitals.dead) {
      const ratio = Math.min(1, vitals.charge / 1.15);
      if (releaseMagic(vitals)) {
        player.oneShot?.('cast', 1.2);
        events.push(magicBlast(targets, ratio));
      } else if (canCastMagic(vitals)) events.push({ type: 'magicWeak' });
    }
    if (!controls.magicHeld && !controls.magicReleased && vitals.charge > 0 && !canCastMagic(vitals)) {
      vitals.charge = 0;
    }

    // Estamina para corrida (opcional nas Configurações).
    const wantsRun = controls.run && dirLen > 0.12 && !swimming && !onWater && !charging && !blockT;
    const canRun = !staminaEnabled || stamina > 6;
    const sprinting = wantsRun && canRun;
    if (staminaEnabled) {
      if (sprinting && !vitals.dead) stamina = Math.max(0, stamina - 18 * stepDt);
      else stamina = Math.min(maxStamina, stamina + 28 * stepDt);
    } else {
      stamina = maxStamina;
    }

    // Deslocamento.
    const dodging = vitals.dodgeT > 0;
    if (dodging) {
      const step = DODGE_SPEED * stepDt;
      const res = moveAndCollide(x, z, dodgeX * step, dodgeZ * step, world, undefined, SWIM_COLLISION);
      x = res.x; z = res.z;
      vx = dodgeX * DODGE_SPEED;
      vz = dodgeZ * DODGE_SPEED;
      facing = Math.atan2(-dodgeX, -dodgeZ);
    } else if (!vitals.dead) {
      const speed = (swimming ? SWIM_SPEED : onWater ? WADE_SPEED : sprinting ? RUN_SPEED : WALK_SPEED)
        * moveScale(weapon)
        * (charging ? .45 : 1)
        * (blockT ? .38 : 1)
        * (landT > 0 ? .3 : 1);
      const targetVx = dirX * speed;
      const targetVz = dirZ * speed;
      const rate = dirLen > .12 ? 14 : 22;
      const k = 1 - Math.exp(-stepDt * rate);
      vx += (targetVx - vx) * k;
      vz += (targetVz - vz) * k;
      const res = moveAndCollide(x, z, vx * stepDt, vz * stepDt, world, undefined, SWIM_COLLISION);
      x = res.x; z = res.z;
      if (res.hitX) vx = 0;
      if (res.hitZ) vz = 0;
    } else {
      vx = vz = 0;
    }

    groundY = groundAt(x, z);
    waterY = waterAt(x, z);
    const wasSwimming = swimming;
    const floatY = waterY === null ? groundY : waterY - FLOAT_DEPTH;
    swimming = floatY > groundY && (grounded || wasSwimming || y <= floatY);
    if (swimming) {
      y = floatY;
      vy = 0;
      grounded = false;
      if (!wasSwimming) {
        const speed = Math.hypot(vx, vz);
        const limit = Math.min(1, SWIM_SPEED / Math.max(.001, speed));
        vx *= limit;
        vz *= limit;
        vitals.dodgeT = 0;
        vitals.charge = 0;
        weapon = createWeaponState();
        rippleTime = 0;
        effects.dust?.(x, z, 'water', 6);
        effects.pulse?.({ x, z, y: .06, r0: .3, r1: 2.1, dur: .55, color: 0xe6fbff, opacity: .68 });
        events.push({ type: 'swimStart' });
      }
    } else if (grounded || wasSwimming || y <= groundY) {
      if (!grounded && !wasSwimming && waterY === null) {
        landT = LAND_STICK;
        vx *= .35; vz *= .35;
        player.oneShot?.('land', 2.4);
        effects.dust?.(x, z, 'dirt', 4);
      }
      y = groundY;
      vy = 0;
      grounded = true;
    }

    if (waterY !== null && y <= waterY + .08 && Math.hypot(vx, vz) > .35 && !vitals.dead) {
      rippleTime -= stepDt;
      if (rippleTime <= 0) {
        effects.pulse?.({ x, z, y: .055, r0: .35, r1: swimming ? 1.65 : .95,
          dur: .58, color: 0xdff9ff, opacity: .52 });
        if (!swimming) effects.dust?.(x, z, 'water', 2);
        rippleTime = .30;
      }
    } else if (grounded && Math.hypot(vx, vz) > WALK_SPEED * 1.05 && !vitals.dead) {
      dustTime -= stepDt;
      if (dustTime <= 0) {
        effects.dust?.(x, z, 'dirt', 2);
        dustTime = .17;
      }
    }

    const speedNow = Math.hypot(vx, vz);
    const moving = speedNow > .2 && !vitals.dead;
    const locked = camera.lockTarget;
    if (weapon.phase === 'idle' && moving && !dodging) {
      const heading = locked ? Math.atan2(x - locked.x, z - locked.z) : Math.atan2(-vx, -vz);
      facing = turnToward(facing, heading, stepDt * 16);
    } else if (weapon.phase !== 'idle' || blockT) {
      const targetYaw = locked ? Math.atan2(x - locked.x, z - locked.z) : Math.atan2(-fwd.x, -fwd.z);
      facing = turnToward(facing, targetYaw, stepDt * 22);
    }

    // Rastro contínuo da lâmina + arco de golpe.
    if (weapon.phase === 'active' || weapon.phase === 'windup') {
      const seg = player.getBladeSegment?.();
      if (seg) effects.addTrailSegment?.(seg.base, seg.tip, stanceColor());
    }
    if (weapon.phase === 'active' && prevPhase !== 'active') {
      effects.slash?.(x, z, facing, weapon.combo, stanceColor());
    }
    if (isSwingActive(weapon) && canHit(weapon)) {
      const move = currentSwing(weapon);
      const isCounter = counterT > 0;
      const dmgMult = (stance === 'ambar' ? 1.35 : 1) * (isCounter ? 1.6 : 1);
      const range = move.range + (stance === 'aurora' ? 0.3 : 0);
      const dmg = Math.round(move.dmg * dmgMult);
      const knock = move.knock * (stance === 'ambar' ? 1.35 : 1);
      const crit = isCounter || weapon.combo === 2;
      let landed = false;
      if (targets.enemies) {
        const hits = targets.enemies.queryArc({ x, z }, facing, range, move.halfAngle);
        for (const enemy of hits) {
          const res = targets.enemies.hit(enemy, dmg, x, z, knock, {
            crit, color: crit ? 0xffd778 : stanceColor(),
            label: isCounter ? 'CONTRA' : weapon.combo === 2 ? 'CRÍTICO' : undefined
          });
          if (res.hit) {
            landed = true;
            camera.addShake?.(crit ? .28 : .18);
          }
        }
      }
      if (targets.boss && targets.boss.active) {
        const core = world.bossCore;
        if (inArc(core, { x, z }, facing, range + 1.7, move.halfAngle)) {
          const res = targets.boss.hit(dmg, x, z);
          if (res.applied) {
            landed = true;
            camera.addShake?.(crit ? .3 : .22);
            events.push({ type: 'bossHit', dmg, crit });
          }
        }
      }
      if (landed) {
        markHit(weapon);
        if (isCounter) counterT = 0;
      }
    }

    // Inimigos e chefe.
    proxy.x = x; proxy.z = z;
    proxy.alive = !vitals.dead;
    if (targets.enemies) {
      const enemyEvents = targets.enemies.update(stepDt, proxy);
      for (const ev of enemyEvents) {
        if (ev.type === 'hitPlayer') {
          const res = takeDamage(ev.dmg, ev.x, ev.z, ev.id);
          if (res?.perfectDodge) events.push({ type: 'perfectDodge' });
          if (res?.parried) {
            targets.enemies.stunById?.(ev.id, 1.35);
            events.push({ type: 'parry' });
          }
        }
      }
    }
    if (targets.boss) {
      const bossEvents = targets.boss.update(stepDt, proxy);
      for (const ev of bossEvents) {
        if (ev.type === 'hitPlayer') {
          const res = takeDamage(ev.dmg, world.bossCore.x, world.bossCore.z);
          if (res?.perfectDodge) events.push({ type: 'perfectDodge' });
          if (res?.parried) events.push({ type: 'parry' });
        }
      }
    }

    avatar.position.set(x, y, z);
    avatar.rotation.y = facing;
    const swing = currentSwing(weapon);
    animate(stepDt, moving, Math.min(speedNow / RUN_SPEED, 1), blockT ? 0.25 : 0, swingPose(weapon), {
      airborne: !grounded && !swimming,
      swimming,
      swimSurfaceY: waterY,
      dodging: vitals.dodgeT > 0,
      swingDur: swing ? swing.windup + swing.active + swing.recovery : 0
    });

    return events;
  }

  function turnToward(current, target, speed) {
    let delta = target - current;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    return current + delta * Math.min(1, speed);
  }

  return {
    update,
    takeDamage,
    heal(amount) { const ok = healPlayer(vitals, amount); if (ok) audio.play?.('heal'); return ok; },
    addPotions(n = 1) { potions = Math.min(9, potions + n); },
    applyBonuses({ hpBonus = 0, energyBonus = 0, regenBonus = 1 } = {}) {
      maxHpBonus = hpBonus;
      maxEnergyBonus = energyBonus;
      energyRegenBonus = regenBonus;
      vitals.maxHp = 100 + maxHpBonus;
      vitals.maxEnergy = 100 + maxEnergyBonus;
    },
    setDifficulty(level) { difficulty = level; },
    setStaminaEnabled(v) { staminaEnabled = v !== false; },
    reset(nx = 0, nz = 9, nfacing = 0) {
      x = nx; z = nz; facing = nfacing;
      groundY = groundAt(nx, nz);
      waterY = waterAt(nx, nz);
      swimming = waterY !== null && waterY - FLOAT_DEPTH > groundY;
      y = swimming ? waterY - FLOAT_DEPTH : groundY;
      vy = 0;
      grounded = !swimming;
      rippleTime = 0; dustTime = 0;
      vx = vz = 0; landT = 0;
      slowMoT = 0; counterT = 0; parryWindow = 0; blockT = 0;
      stamina = maxStamina;
      vitals = createVitals();
      vitals.maxHp = 100 + maxHpBonus;
      vitals.hp = vitals.maxHp;
      vitals.maxEnergy = 100 + maxEnergyBonus;
      vitals.energy = vitals.maxEnergy;
      weapon = createWeaponState();
      effects.clearTrail?.();
      player.resetPose?.();
      avatar.position.set(x, y, z);
      avatar.rotation.y = facing;
      proxy.x = x; proxy.z = z; proxy.alive = true;
    },
    teleport(nx, nz) {
      x = nx; z = nz;
      groundY = groundAt(nx, nz);
      waterY = waterAt(nx, nz);
      swimming = waterY !== null && waterY - FLOAT_DEPTH > groundY;
      y = swimming ? waterY - FLOAT_DEPTH : groundY;
      vy = 0; vx = vz = 0;
      grounded = !swimming;
      avatar.position.set(x, y, z);
      proxy.x = x; proxy.z = z;
    },
    get x() { return x; },
    get z() { return z; },
    get groundY() { return groundY; },
    get pos() { return { x, z, gy: swimming ? waterY - .36 : groundY }; },
    get swimming() { return swimming; },
    get facing() { return facing; },
    get vitals() { return vitals; },
    get stamina() { return stamina; },
    get maxStamina() { return maxStamina; },
    get potions() { return potions; },
    get stance() { return stance; },
    get blocking() { return blockT > 0; },
    get counterReady() { return counterT > 0; },
    get weapon() { return weapon; },
    get dead() { return vitals.dead; },
    get running() { return !swimming && Math.hypot(vx, vz) > WALK_SPEED * 1.05; }
  };
}

const VITALS_EXTRA_REGEN = 9;
