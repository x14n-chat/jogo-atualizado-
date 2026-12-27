import * as THREE from 'three';

function makeHaloTexture(innerColor = 'rgba(255,214,132,0.9)', midColor = 'rgba(255,175,80,0.3)') {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(48, 48, 2, 48, 48, 48);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.4, midColor);
  g.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 96, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const LANTERN_SPOTS = [
  { id: 'lantern-1', x: 4, z: 42 },
  { id: 'lantern-2', x: 18, z: 36 },
  { id: 'lantern-3', x: 12, z: 54 }
];

const BELL_SPOTS = [
  { id: 'bell-1', x: -64, z: 14 },
  { id: 'bell-2', x: -75, z: 4 }
];

const INITIAL_POTION_SPOTS = [
  { x: 15, z: 48 },
  { x: 56, z: 12 },
  { x: -58, z: 16 },
  { x: -24, z: 43 },
  { x: 64, z: -102 },
  { x: 76, z: -144 }
];

export function createQuestsAndPickups(scene, heightAt, { onToast, onPotion, onBonus, effects, audio } = {}) {
  const root = new THREE.Group();
  root.name = 'quests-and-pickups';
  scene.add(root);

  const amberHaloTex = makeHaloTexture('rgba(255,222,148,0.95)', 'rgba(255,168,68,0.34)');
  const bellHaloTex = makeHaloTexture('rgba(165,248,255,0.95)', 'rgba(102,224,255,0.3)');
  const potionHaloTex = makeHaloTexture('rgba(154,255,204,0.95)', 'rgba(84,230,152,0.32)');

  const lanternPostMat = new THREE.MeshStandardMaterial({ color: 0x3b332d, roughness: 0.85, metalness: 0.35 });
  const unlitMat = new THREE.MeshStandardMaterial({ color: 0x455358, roughness: 0.5, metalness: 0.2 });
  const litMat = new THREE.MeshStandardMaterial({
    color: 0xffefc2, emissive: 0xffaa44, emissiveIntensity: 2.1, roughness: 0.25
  });
  const chimeUnlitMat = new THREE.MeshStandardMaterial({
    color: 0x5c7c88, emissive: 0x204d5c, emissiveIntensity: 0.4, roughness: 0.3, metalness: 0.5
  });
  const chimeLitMat = new THREE.MeshStandardMaterial({
    color: 0xcffbff, emissive: 0x62f0ff, emissiveIntensity: 2.0, roughness: 0.2, metalness: 0.3
  });
  const potionMat = new THREE.MeshStandardMaterial({
    color: 0xc6ffde, emissive: 0x42e092, emissiveIntensity: 1.5, roughness: 0.15, metalness: 0.1
  });

  const lanterns = LANTERN_SPOTS.map((spot) => {
    const y = heightAt(spot.x, spot.z);
    const group = new THREE.Group();
    group.position.set(spot.x, y, spot.z);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 2.35, 8), lanternPostMat);
    post.position.y = 1.18;
    group.add(post);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.28, 6), lanternPostMat);
    cap.position.y = 2.66;
    group.add(cap);

    const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), unlitMat.clone());
    bulb.position.y = 2.32;
    group.add(bulb);

    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: amberHaloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0
    }));
    halo.position.y = 2.32;
    halo.scale.set(2.4, 2.4, 1);
    group.add(halo);

    root.add(group);
    return { ...spot, y, lit: false, group, bulb, halo };
  });

  const bells = BELL_SPOTS.map((spot) => {
    const y = heightAt(spot.x, spot.z);
    const group = new THREE.Group();
    group.position.set(spot.x, y, spot.z);

    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.9, 6), lanternPostMat);
    stand.position.y = 0.45;
    group.add(stand);

    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), chimeUnlitMat.clone());
    crystal.position.y = 1.55;
    group.add(crystal);

    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: bellHaloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0
    }));
    halo.position.y = 1.55;
    halo.scale.set(2.5, 2.5, 1);
    group.add(halo);

    root.add(group);
    return { ...spot, y, lit: false, group, crystal, halo };
  });

  const potionGroup = new THREE.Group();
  root.add(potionGroup);
  let potions = [];

  function createPotionOrb(x, z) {
    const y = heightAt(x, z);
    const group = new THREE.Group();
    group.position.set(x, y + 0.95, z);

    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 1), potionMat);
    group.add(orb);

    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: potionHaloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.72
    }));
    halo.scale.set(1.5, 1.5, 1);
    group.add(halo);

    potionGroup.add(group);
    return { x, z, baseY: y + 0.95, group, orb, halo, taken: false, phase: Math.random() * Math.PI * 2 };
  }

  let state = {
    lanternsLit: 0,
    lanternsDone: false,
    kills: 0,
    millDone: false,
    bellsLit: 0,
    bellsDone: false
  };

  function getBonuses() {
    return {
      maxHpBonus: state.millDone ? 20 : 0,
      maxEnergyBonus: state.lanternsDone ? 20 : 0,
      energyRegenMult: state.bellsDone ? 1.4 : 1.0
    };
  }

  const interactables = [];
  function rebuildInteractables() {
    interactables.length = 0;
    for (const l of lanterns) {
      if (!l.lit) {
        interactables.push({
          kind: 'questLantern',
          id: l.id,
          x: l.x,
          z: l.z,
          radius: 2.8,
          label: 'Acender lâmpada do vale'
        });
      }
    }
    for (const b of bells) {
      if (!b.lit) {
        interactables.push({
          kind: 'questBell',
          id: b.id,
          x: b.x,
          z: b.z,
          radius: 2.8,
          label: 'Despertar sino de cristal'
        });
      }
    }
  }

  function igniteLantern(id) {
    const l = lanterns.find(item => item.id === id);
    if (!l || l.lit) return false;
    l.lit = true;
    l.bulb.material = litMat;
    l.halo.material.opacity = 0.85;
    state.lanternsLit++;
    rebuildInteractables();
    audio?.play?.('interact');
    effects?.burst?.(l.x, l.y + 2.3, l.z, 0xffc36b, 14);
    if (state.lanternsLit >= lanterns.length && !state.lanternsDone) {
      state.lanternsDone = true;
      onPotion?.(2);
      onBonus?.(getBonuses());
      audio?.play?.('puzzleOk');
      onToast?.('Missão concluída: Lâmpadas do Vale! (+2 poções, +20 Luz máx.)', 3200);
    } else {
      onToast?.(`Lâmpada acesa · ${state.lanternsLit}/${lanterns.length}`, 2000);
    }
    return true;
  }

  function awakenBell(id) {
    const b = bells.find(item => item.id === id);
    if (!b || b.lit) return false;
    b.lit = true;
    b.crystal.material = chimeLitMat;
    b.halo.material.opacity = 0.88;
    state.bellsLit++;
    rebuildInteractables();
    audio?.play?.('echo');
    effects?.burst?.(b.x, b.y + 1.55, b.z, 0x86f5ff, 18);
    if (state.bellsLit >= bells.length && !state.bellsDone) {
      state.bellsDone = true;
      onPotion?.(3);
      onBonus?.(getBonuses());
      audio?.play?.('puzzleOk');
      onToast?.('Missão concluída: Sinos Calmos! (+3 poções, regeneração de Luz +40%)', 3400);
    } else {
      onToast?.(`Sino despertado · ${state.bellsLit}/${bells.length}`, 2000);
    }
    return true;
  }

  function onInteract(it) {
    if (it.kind === 'questLantern') return igniteLantern(it.id);
    if (it.kind === 'questBell') return awakenBell(it.id);
    return false;
  }

  function onMagic(x, z, radius) {
    for (const b of bells) {
      if (!b.lit && Math.hypot(b.x - x, b.z - z) <= radius + 0.6) {
        awakenBell(b.id);
      }
    }
    for (const l of lanterns) {
      if (!l.lit && Math.hypot(l.x - x, l.z - z) <= radius * 0.85) {
        igniteLantern(l.id);
      }
    }
  }

  function onKill() {
    if (state.millDone) return;
    state.kills++;
    if (state.kills >= 2) {
      state.millDone = true;
      onPotion?.(2);
      onBonus?.(getBonuses());
      audio?.play?.('puzzleOk');
      onToast?.('Missão concluída: Ameaça nos Campos! (+2 poções, +20 Vida máx.)', 3400);
    } else {
      onToast?.(`Ameaça nos Campos · ${state.kills}/2 derrotados`, 2200);
    }
  }

  function spawnDrop(x, z) {
    if (potions.length > 24) return;
    potions.push(createPotionOrb(x, z));
  }

  function reset() {
    state = {
      lanternsLit: 0,
      lanternsDone: false,
      kills: 0,
      millDone: false,
      bellsLit: 0,
      bellsDone: false
    };
    for (const l of lanterns) {
      l.lit = false;
      l.bulb.material = unlitMat.clone();
      l.halo.material.opacity = 0;
    }
    for (const b of bells) {
      b.lit = false;
      b.crystal.material = chimeUnlitMat.clone();
      b.halo.material.opacity = 0;
    }
    potionGroup.clear();
    potions = INITIAL_POTION_SPOTS.map(s => createPotionOrb(s.x, s.z));
    rebuildInteractables();
  }

  let time = 0;
  function update(dt, px, pz) {
    time += dt;
    for (let i = 0; i < lanterns.length; i++) {
      const l = lanterns[i];
      if (!l.lit) continue;
      const flicker = 0.8 + Math.sin(time * 5.2 + i * 1.9) * 0.08 + Math.sin(time * 11.4 + i) * 0.04;
      l.halo.material.opacity = flicker;
      const s = 2.25 + flicker * 0.35;
      l.halo.scale.set(s, s, 1);
    }
    for (let i = 0; i < bells.length; i++) {
      const b = bells[i];
      b.crystal.rotation.y += dt * (b.lit ? 1.8 : 0.45);
      b.crystal.position.y = 1.55 + Math.sin(time * 2.1 + i * 1.3) * 0.1;
      if (b.lit) {
        const pulse = 0.78 + Math.sin(time * 3.8 + i) * 0.14;
        b.halo.material.opacity = pulse;
      }
    }
    for (let i = potions.length - 1; i >= 0; i--) {
      const p = potions[i];
      if (p.taken) continue;
      p.orb.rotation.y += dt * 1.9;
      p.group.position.y = p.baseY + Math.sin(time * 2.8 + p.phase) * 0.14;
      if (px !== undefined && pz !== undefined && Math.hypot(px - p.x, pz - p.z) <= 1.65) {
        p.taken = true;
        potionGroup.remove(p.group);
        potions.splice(i, 1);
        onPotion?.(1);
        audio?.play?.('potion');
        effects?.burst?.(p.x, p.baseY, p.z, 0x62f5a8, 12);
        onToast?.('Frasco de Luz recolhido (+1 poção).', 1800);
      }
    }
  }

  function getSummary() {
    return [
      {
        id: 'lanterns',
        title: 'Lâmpadas do Vale',
        place: 'Vila do Vale',
        progress: `${Math.min(state.lanternsLit, lanterns.length)}/${lanterns.length}`,
        done: state.lanternsDone,
        reward: '+2 poções · +20 Luz máx.'
      },
      {
        id: 'mill_threat',
        title: 'Ameaça nos Campos',
        place: 'Campos do Moinho',
        progress: `${Math.min(state.kills, 2)}/2`,
        done: state.millDone,
        reward: '+2 poções · +20 Vida máx.'
      },
      {
        id: 'bells',
        title: 'Sinos Calmos',
        place: 'Bosque dos Sinos',
        progress: `${Math.min(state.bellsLit, bells.length)}/${bells.length}`,
        done: state.bellsDone,
        reward: '+3 poções · regen. de Luz +40%'
      }
    ];
  }

  reset();

  return {
    interactables,
    update,
    onInteract,
    onMagic,
    onKill,
    spawnDrop,
    getSummary,
    getBonuses,
    reset
  };
}
