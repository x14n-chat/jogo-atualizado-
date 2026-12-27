import * as THREE from 'three';

function makeCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1, srgb = true) {
  if (!canvas) return null;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let cached = null;

export function getHouseTextures() {
  if (cached) return cached;

  // 1. Reboco / Alvenaria desgastada na base
  const plasterC = makeCanvas(256, 256);
  const plasterBumpC = makeCanvas(256, 256);
  if (plasterC && plasterBumpC) {
    const ctx = plasterC.getContext('2d');
    const btx = plasterBumpC.getContext('2d');
    const rnd = seeded(101);
    ctx.fillStyle = '#ece6da';
    ctx.fillRect(0, 0, 256, 256);
    btx.fillStyle = '#808080';
    btx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 650; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 4 + rnd() * 18;
      const v = Math.floor(215 + rnd() * 35);
      ctx.fillStyle = `rgba(${v},${v - 6},${v - 16},0.22)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      const bv = Math.floor(105 + rnd() * 50);
      btx.fillStyle = `rgba(${bv},${bv},${bv},0.28)`;
      btx.beginPath();
      btx.arc(x, y, r * 0.7, 0, Math.PI * 2);
      btx.fill();
    }
    const grime = ctx.createLinearGradient(0, 170, 0, 256);
    grime.addColorStop(0, 'rgba(90,78,60,0)');
    grime.addColorStop(1, 'rgba(80,68,52,0.32)');
    ctx.fillStyle = grime;
    ctx.fillRect(0, 170, 256, 86);
  }

  // 2. Telhas cerâmicas / ardósia sobrepostas
  const roofC = makeCanvas(256, 256);
  const roofBumpC = makeCanvas(256, 256);
  if (roofC && roofBumpC) {
    const ctx = roofC.getContext('2d');
    const btx = roofBumpC.getContext('2d');
    const rnd = seeded(202);
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(0, 0, 256, 256);
    btx.fillStyle = '#404040';
    btx.fillRect(0, 0, 256, 256);
    const rows = 10, cols = 8;
    const rw = 256 / cols, rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (rw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * rw + off, y = r * rh;
        const shade = Math.floor(195 + rnd() * 55);
        ctx.fillStyle = `rgb(${shade},${shade - 6},${shade - 10})`;
        ctx.beginPath();
        ctx.roundRect(x + 1, y + 1, rw - 2, rh + 3, [0, 0, 9, 9]);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20,14,10,0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();

        const bgrad = btx.createLinearGradient(x, y, x, y + rh);
        bgrad.addColorStop(0, '#505050');
        bgrad.addColorStop(0.85, '#efefef');
        bgrad.addColorStop(1, '#202020');
        btx.fillStyle = bgrad;
        btx.fillRect(x + 1, y + 1, rw - 2, rh - 1);
      }
    }
  }

  // 3. Pedra aparelhada (fundações, chaminés, muros)
  const stoneC = makeCanvas(256, 256);
  const stoneBumpC = makeCanvas(256, 256);
  if (stoneC && stoneBumpC) {
    const ctx = stoneC.getContext('2d');
    const btx = stoneBumpC.getContext('2d');
    const rnd = seeded(303);
    ctx.fillStyle = '#5a554c';
    ctx.fillRect(0, 0, 256, 256);
    btx.fillStyle = '#252525';
    btx.fillRect(0, 0, 256, 256);
    const rows = 7;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      let x = -(rnd() * 30);
      while (x < 256) {
        const bw = 34 + rnd() * 42;
        const v = Math.floor(175 + rnd() * 55);
        const warm = Math.floor((rnd() - 0.5) * 18);
        ctx.fillStyle = `rgb(${v + warm},${v},${v - warm})`;
        ctx.beginPath();
        ctx.roundRect(x + 2, r * rh + 2, bw - 4, rh - 4, 4);
        ctx.fill();
        const bv = Math.floor(155 + rnd() * 75);
        btx.fillStyle = `rgb(${bv},${bv},${bv})`;
        btx.beginPath();
        btx.roundRect(x + 3, r * rh + 3, bw - 6, rh - 6, 4);
        btx.fill();
        x += bw;
      }
    }
  }

  // 4. Tábuas de madeira (portas, decks, pisos internos, enxaimel)
  const woodC = makeCanvas(256, 256);
  const woodBumpC = makeCanvas(256, 256);
  if (woodC && woodBumpC) {
    const ctx = woodC.getContext('2d');
    const btx = woodBumpC.getContext('2d');
    const rnd = seeded(404);
    ctx.fillStyle = '#d4c3aa';
    ctx.fillRect(0, 0, 256, 256);
    btx.fillStyle = '#808080';
    btx.fillRect(0, 0, 256, 256);
    const planks = 8;
    const pw = 256 / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * pw;
      const v = Math.floor(185 + rnd() * 52);
      ctx.fillStyle = `rgb(${v},${Math.floor(v * 0.94)},${Math.floor(v * 0.85)})`;
      ctx.fillRect(0, y + 1, 256, pw - 2);
      ctx.fillStyle = 'rgba(40,26,14,0.45)';
      ctx.fillRect(0, y, 256, 2);
      btx.fillStyle = '#202020';
      btx.fillRect(0, y, 256, 2);
      for (let g = 0; g < 16; g++) {
        const gy = y + 3 + rnd() * (pw - 6);
        ctx.strokeStyle = `rgba(60,40,20,${0.08 + rnd() * 0.1})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(85, gy + (rnd() - 0.5) * 3, 170, gy + (rnd() - 0.5) * 3, 256, gy);
        ctx.stroke();
      }
    }
  }

  // 5. Casca de árvore (fissuras verticais + leve musgo na base)
  const barkC = makeCanvas(256, 256);
  const barkBumpC = makeCanvas(256, 256);
  if (barkC && barkBumpC) {
    const ctx = barkC.getContext('2d');
    const btx = barkBumpC.getContext('2d');
    const rnd = seeded(505);
    ctx.fillStyle = '#9e8a76';
    ctx.fillRect(0, 0, 256, 256);
    btx.fillStyle = '#606060';
    btx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 64; i++) {
      const x = rnd() * 256;
      const w = 3 + rnd() * 10;
      const light = Math.floor(145 + rnd() * 70);
      ctx.fillStyle = `rgb(${light},${Math.floor(light * 0.9)},${Math.floor(light * 0.78)})`;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + (rnd() - 0.5) * 14, 85, x + (rnd() - 0.5) * 14, 170, x + (rnd() - 0.5) * 6, 256);
      ctx.lineTo(x + w, 256);
      ctx.lineTo(x + w, 0);
      ctx.closePath();
      ctx.fill();
      const bv = Math.floor(110 + rnd() * 115);
      btx.fillStyle = `rgba(${bv},${bv},${bv},0.55)`;
      btx.fillRect(x, 0, w * 0.75, 256);
    }
    for (let i = 0; i < 42; i++) {
      const x = rnd() * 256;
      const fw = 1.5 + rnd() * 3.5;
      ctx.fillStyle = 'rgba(34,24,16,0.55)';
      ctx.fillRect(x, rnd() * 60, fw, 90 + rnd() * 165);
      btx.fillStyle = 'rgba(18,18,18,0.85)';
      btx.fillRect(x, rnd() * 60, fw, 90 + rnd() * 165);
    }
    const moss = ctx.createLinearGradient(0, 178, 0, 256);
    moss.addColorStop(0, 'rgba(66,92,50,0)');
    moss.addColorStop(1, 'rgba(66,92,50,0.42)');
    ctx.fillStyle = moss;
    ctx.fillRect(0, 178, 256, 78);
  }

  // 6. Textura de folha para partículas caindo das árvores
  const leafC = makeCanvas(32, 32);
  if (leafC) {
    const ctx = leafC.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(16, 2);
    ctx.quadraticCurveTo(28, 12, 16, 30);
    ctx.quadraticCurveTo(4, 12, 16, 2);
    ctx.closePath();
    ctx.fill();
  }

  // 7. Textura de fumaça suave para chaminés
  const smokeC = makeCanvas(64, 64);
  if (smokeC) {
    const ctx = smokeC.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 31);
    g.addColorStop(0, 'rgba(225,222,218,0.65)');
    g.addColorStop(0.55, 'rgba(205,205,208,0.28)');
    g.addColorStop(1, 'rgba(195,198,205,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }

  // 8. Micro-textura de gramado/solo orgânico (bem clara para não escurecer as cores dos biomas)
  const grassC = makeCanvas(256, 256);
  const grassBumpC = makeCanvas(256, 256);
  if (grassC && grassBumpC) {
    const ctx = grassC.getContext('2d');
    const btx = grassBumpC.getContext('2d');
    const rnd = seeded(808);
    ctx.fillStyle = '#f3f6ea';
    ctx.fillRect(0, 0, 256, 256);
    btx.fillStyle = '#808080';
    btx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 160; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 8 + rnd() * 22;
      const v = Math.floor(228 + rnd() * 27);
      const col = `rgba(${v},${Math.min(255, v + 2)},${v - 5},0.22)`;
      const bv = Math.floor(104 + rnd() * 52);
      const bcol = `rgba(${bv},${bv},${bv},0.22)`;
      for (const ox of [-256, 0, 256]) {
        for (const oy of [-256, 0, 256]) {
          if (x + ox + r < 0 || x + ox - r > 256 || y + oy + r < 0 || y + oy - r > 256) continue;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
          ctx.fill();
          btx.fillStyle = bcol;
          btx.beginPath();
          btx.arc(x + ox, y + oy, r * 0.75, 0, Math.PI * 2);
          btx.fill();
        }
      }
    }
    for (let i = 0; i < 1200; i++) {
      const x = rnd() * 256, y = rnd() * 256;
      const len = 3 + rnd() * 6;
      const ang = (rnd() - 0.5) * 1.4 - Math.PI * 0.5;
      const x2 = x + Math.cos(ang) * len;
      const y2 = y + Math.sin(ang) * len;
      const light = rnd() > 0.35;
      const v = light ? Math.floor(242 + rnd() * 13) : Math.floor(212 + rnd() * 20);
      ctx.strokeStyle = `rgba(${v},${Math.min(255, v + 3)},${Math.max(198, v - 6)},${0.28 + rnd() * 0.22})`;
      ctx.lineWidth = 0.9 + rnd() * 1.0;
      btx.strokeStyle = light ? 'rgba(206,206,206,0.34)' : 'rgba(84,84,84,0.34)';
      btx.lineWidth = 1.0 + rnd() * 0.8;
      for (const ox of [-256, 0, 256]) {
        for (const oy of [-256, 0, 256]) {
          if (x + ox < -10 || x + ox > 266 || y + oy < -10 || y + oy > 266) continue;
          ctx.beginPath();
          ctx.moveTo(x + ox, y + oy);
          ctx.lineTo(x2 + ox, y2 + oy);
          ctx.stroke();
          btx.beginPath();
          btx.moveTo(x + ox, y + oy);
          btx.lineTo(x2 + ox, y2 + oy);
          btx.stroke();
        }
      }
    }
  }

  // 9. Textura de estrada de terra batida com cascalho e bordas suaves transparentes
  const roadC = makeCanvas(256, 256);
  const roadBumpC = makeCanvas(256, 256);
  if (roadC && roadBumpC) {
    const ctx = roadC.getContext('2d');
    const btx = roadBumpC.getContext('2d');
    const rnd = seeded(909);
    ctx.clearRect(0, 0, 256, 256);
    btx.fillStyle = '#808080';
    btx.fillRect(0, 0, 256, 256);
    // Faixa central de terra quente com transição lateral suave para o gramado.
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0.0, 'rgba(150,128,88,0)');
    grad.addColorStop(0.14, 'rgba(162,138,94,0.68)');
    grad.addColorStop(0.28, 'rgba(182,154,108,0.96)');
    grad.addColorStop(0.42, 'rgba(168,140,95,0.98)'); // trilho de carroça esquerdo
    grad.addColorStop(0.50, 'rgba(190,164,118,0.96)'); // crista central mais clara
    grad.addColorStop(0.58, 'rgba(168,140,95,0.98)'); // trilho de carroça direito
    grad.addColorStop(0.72, 'rgba(182,154,108,0.96)');
    grad.addColorStop(0.86, 'rgba(162,138,94,0.68)');
    grad.addColorStop(1.0, 'rgba(150,128,88,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Pequenos seixos, areia e manchas orgânicas ao longo da estrada (tiling vertical)
    for (let i = 0; i < 420; i++) {
      const u = 0.14 + rnd() * 0.72;
      const x = u * 256;
      const y = rnd() * 256;
      const r = 1.4 + rnd() * 4.2;
      const edgeFade = Math.min(1, Math.min(u - 0.10, 0.90 - u) / 0.16);
      const bright = rnd() > 0.48;
      const v = bright ? Math.floor(196 + rnd() * 38) : Math.floor(118 + rnd() * 34);
      const col = `rgba(${v},${Math.floor(v * 0.88)},${Math.floor(v * 0.68)},${(0.28 + rnd() * 0.3) * edgeFade})`;
      const bv = bright ? 165 : 92;
      for (const oy of [-256, 0, 256]) {
        if (y + oy + r < 0 || y + oy - r > 256) continue;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(x, y + oy, r * 1.1, r * 0.75, rnd() * 3.14, 0, Math.PI * 2);
        ctx.fill();
        btx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
        btx.beginPath();
        btx.arc(x, y + oy, r * 0.8, 0, Math.PI * 2);
        btx.fill();
      }
    }
    // Borda lateral irregular com pequenas manchas de grama invadindo a estrada.
    for (let i = 0; i < 120; i++) {
      const leftSide = rnd() > 0.5;
      const x = leftSide ? (18 + rnd() * 34) : (204 + rnd() * 34);
      const y = rnd() * 256;
      const r = 5 + rnd() * 11;
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      for (const oy of [-256, 0, 256]) {
        if (y + oy + r < 0 || y + oy - r > 256) continue;
        ctx.beginPath();
        ctx.arc(x, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  const roadMap = finalizeTexture(roadC, 1, 1, true);
  const roadBump = finalizeTexture(roadBumpC, 1, 1, false);
  if (roadMap) { roadMap.wrapS = THREE.ClampToEdgeWrapping; roadMap.wrapT = THREE.RepeatWrapping; }
  if (roadBump) { roadBump.wrapS = THREE.ClampToEdgeWrapping; roadBump.wrapT = THREE.RepeatWrapping; }

  cached = {
    plasterMap: finalizeTexture(plasterC, 2, 1, true),
    plasterBump: finalizeTexture(plasterBumpC, 2, 1, false),
    roofMap: finalizeTexture(roofC, 2.5, 2, true),
    roofBump: finalizeTexture(roofBumpC, 2.5, 2, false),
    stoneMap: finalizeTexture(stoneC, 2, 1, true),
    stoneBump: finalizeTexture(stoneBumpC, 2, 1, false),
    woodMap: finalizeTexture(woodC, 1, 1, true),
    woodBump: finalizeTexture(woodBumpC, 1, 1, false),
    barkMap: finalizeTexture(barkC, 1.5, 2.4, true),
    barkBump: finalizeTexture(barkBumpC, 1.5, 2.4, false),
    grassGroundMap: finalizeTexture(grassC, 1, 1, true),
    grassGroundBump: finalizeTexture(grassBumpC, 1, 1, false),
    roadMap,
    roadBump,
    leafTex: finalizeTexture(leafC, 1, 1, true),
    smokeTex: finalizeTexture(smokeC, 1, 1, true)
  };
  return cached;
}

export function createSmokeSystem(scene, maxPuffs = 48) {
  const { smokeTex } = getHouseTextures();
  const puffs = [];
  const matBase = new THREE.SpriteMaterial({
    map: smokeTex,
    color: 0xd8d8d6,
    transparent: true,
    opacity: 0.35,
    depthWrite: false
  });
  let emitters = [];

  function addEmitter(x, y, z, scale = 1) {
    emitters.push({ x, y, z, scale, cd: Math.random() * 1.1 });
  }
  function clear() {
    emitters = [];
    for (const p of puffs) scene.remove(p.sprite);
    puffs.length = 0;
  }

  function spawn(em) {
    if (puffs.length >= maxPuffs) return;
    const mat = matBase.clone();
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(em.x, em.y + 0.1, em.z);
    const s = 0.55 * em.scale;
    sprite.scale.set(s, s, 1);
    scene.add(sprite);
    puffs.push({
      sprite, mat,
      age: 0,
      life: 3.4 + Math.random() * 1.4,
      vx: 0.35 + (Math.random() - 0.3) * 0.25,
      vy: 1.05 + Math.random() * 0.4,
      vz: 0.12 + (Math.random() - 0.5) * 0.22,
      scale0: s
    });
  }

  function update(dt) {
    if (dt <= 0) return;
    for (const em of emitters) {
      em.cd -= dt;
      if (em.cd <= 0) {
        em.cd = 0.72 + Math.random() * 0.45;
        spawn(em);
      }
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.age += dt;
      if (p.age >= p.life) {
        scene.remove(p.sprite);
        p.mat.dispose();
        puffs.splice(i, 1);
        continue;
      }
      const k = p.age / p.life;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const s = p.scale0 * (1 + k * 2.4);
      p.sprite.scale.set(s, s, 1);
      p.mat.opacity = Math.sin(k * Math.PI) * 0.34;
    }
  }

  return { addEmitter, update, clear };
}

export function createFallingLeaves(scene, maxLeaves = 64) {
  const { leafTex } = getHouseTextures();
  const leaves = [];
  const matBase = new THREE.SpriteMaterial({
    map: leafTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    depthWrite: false
  });
  let emitters = [];

  function addEmitter(x, y, z, radius = 4.2, colorHex = 0x8bb056) {
    emitters.push({ x, y, z, radius, colorHex, cd: Math.random() * 1.4 });
  }
  function clear() {
    emitters = [];
    for (const l of leaves) {
      scene.remove(l.sprite);
      l.mat.dispose();
    }
    leaves.length = 0;
  }

  function spawn(em) {
    if (leaves.length >= maxLeaves) return;
    const mat = matBase.clone();
    mat.color.setHex(em.colorHex);
    const sprite = new THREE.Sprite(mat);
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * em.radius;
    sprite.position.set(
      em.x + Math.cos(a) * r,
      em.y + (Math.random() - 0.3) * 2.4,
      em.z + Math.sin(a) * r
    );
    const s = 0.22 + Math.random() * 0.22;
    sprite.scale.set(s, s, 1);
    scene.add(sprite);
    leaves.push({
      sprite,
      mat,
      age: 0,
      life: 4.2 + Math.random() * 2.4,
      vy: -(0.72 + Math.random() * 0.55),
      driftX: 0.38 + (Math.random() - 0.35) * 0.35,
      driftZ: (Math.random() - 0.5) * 0.35,
      phase: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 3.0,
      sway: 0.45 + Math.random() * 0.55
    });
  }

  function update(dt) {
    if (dt <= 0) return;
    for (const em of emitters) {
      em.cd -= dt;
      if (em.cd <= 0) {
        em.cd = 0.85 + Math.random() * 1.15;
        spawn(em);
      }
    }
    for (let i = leaves.length - 1; i >= 0; i--) {
      const l = leaves[i];
      l.age += dt;
      if (l.age >= l.life) {
        scene.remove(l.sprite);
        l.mat.dispose();
        leaves.splice(i, 1);
        continue;
      }
      const k = l.age / l.life;
      l.sprite.position.x += (l.driftX + Math.sin(l.age * 2.1 + l.phase) * l.sway) * dt;
      l.sprite.position.y += l.vy * dt;
      l.sprite.position.z += (l.driftZ + Math.cos(l.age * 1.7 + l.phase) * l.sway * 0.65) * dt;
      l.mat.rotation += l.spin * dt;
      l.mat.opacity = Math.min(1, k * 6) * (1 - Math.max(0, (k - 0.72) / 0.28)) * 0.92;
    }
  }

  return { addEmitter, update, clear };
}

export function createPollenSystem(scene, maxMotes = 42, centerFn = null) {
  const { smokeTex } = getHouseTextures();
  const motes = [];
  const matBase = new THREE.SpriteMaterial({
    map: smokeTex,
    color: 0xfff3b8,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  let emitters = [];

  function addEmitter(x, y, z, radius = 14) {
    emitters.push({ x, y, z, radius, cd: Math.random() * 0.9 });
  }
  function clear() {
    emitters = [];
    for (const m of motes) {
      scene.remove(m.sprite);
      m.mat.dispose();
    }
    motes.length = 0;
  }

  function spawn(em) {
    if (motes.length >= maxMotes) return;
    const mat = matBase.clone();
    const sprite = new THREE.Sprite(mat);
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * em.radius;
    sprite.position.set(
      em.x + Math.cos(a) * r,
      em.y + 0.5 + Math.random() * 2.4,
      em.z + Math.sin(a) * r
    );
    const s = 0.14 + Math.random() * 0.16;
    sprite.scale.set(s, s, 1);
    scene.add(sprite);
    motes.push({
      sprite,
      mat,
      age: 0,
      life: 5.5 + Math.random() * 3.5,
      vx: 0.25 + (Math.random() - 0.5) * 0.35,
      vy: 0.08 + (Math.random() - 0.35) * 0.16,
      vz: (Math.random() - 0.5) * 0.3,
      phase: Math.random() * Math.PI * 2
    });
  }

  function update(dt) {
    if (dt <= 0) return;
    if (centerFn && emitters.length === 0) {
      const c = centerFn();
      if (c) addEmitter(c.x, c.y, c.z, 22);
    }
    for (const em of emitters) {
      em.cd -= dt;
      if (em.cd <= 0) {
        em.cd = 0.42 + Math.random() * 0.65;
        spawn(em);
      }
    }
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i];
      m.age += dt;
      if (m.age >= m.life) {
        scene.remove(m.sprite);
        m.mat.dispose();
        motes.splice(i, 1);
        continue;
      }
      const k = m.age / m.life;
      m.sprite.position.x += (m.vx + Math.sin(m.age * 1.4 + m.phase) * 0.22) * dt;
      m.sprite.position.y += (m.vy + Math.cos(m.age * 1.1 + m.phase) * 0.12) * dt;
      m.sprite.position.z += m.vz * dt;
      m.mat.opacity = Math.sin(k * Math.PI) * 0.46;
    }
  }

  return { addEmitter, update, clear };
}


