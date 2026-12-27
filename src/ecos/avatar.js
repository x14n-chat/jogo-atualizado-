import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { loadAnimationLibrary } from '../engine/gltf-cache.js';

export function createPlayer(scene, options = {}) {
  const fantasy = options.fantasy === true;
  const avatar = new THREE.Group();
  scene.add(avatar);

  // Corpo padrão: humanoide estilizado usando apenas cueca.
  const fallback = new THREE.Group();
  avatar.add(fallback);
  const upper = new THREE.Group();
  fallback.add(upper);

  const skin = new THREE.MeshStandardMaterial({ color: 0xe2a97f, roughness: .64 });
  const skinDark = new THREE.MeshStandardMaterial({ color: 0xc48a63, roughness: .7 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x2a1b14, roughness: .92 });
  const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xf5f2ea, roughness: .35 });
  const eyeDark = new THREE.MeshStandardMaterial({ color: 0x241c18, roughness: .4 });
  const briefs = new THREE.MeshStandardMaterial({ color: 0x293e50, roughness: .72 });
  const briefsBand = new THREE.MeshStandardMaterial({ color: 0xe8ecf2, roughness: .6 });
  const mouth = new THREE.MeshStandardMaterial({ color: 0x8a5449, roughness: .7 });

  function part(geometry, material, x, y, z, parent = upper) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // Quadril / cueca
  const hips = part(new THREE.SphereGeometry(.205, 20, 14), briefs, 0, 1.0, 0);
  hips.scale.set(1.25, 1, .92);
  const band = part(new THREE.TorusGeometry(.185, .022, 8, 24), briefsBand, 0, 1.115, 0);
  band.rotation.x = Math.PI / 2;
  band.scale.set(1.18, 1, 1);

  // Tronco
  const torso = part(new THREE.CylinderGeometry(.255, .175, .52, 18), skin, 0, 1.36, 0);
  torso.scale.z = .74;
  const chestCap = part(new THREE.SphereGeometry(.23, 18, 12), skin, 0, 1.58, 0);
  chestCap.scale.set(1.12, .6, .72);
  for (const side of [-1, 1]) {
    const pec = part(new THREE.SphereGeometry(.105, 12, 10), skin, side * .11, 1.47, -.1);
    pec.scale.set(1, .85, .55);
  }

  // Pescoço e cabeça
  part(new THREE.CylinderGeometry(.075, .085, .14, 12), skin, 0, 1.68, 0);
  const head = part(new THREE.SphereGeometry(.17, 24, 18), skin, 0, 1.85, 0);
  head.scale.set(.94, 1.08, .96);
  for (const side of [-1, 1]) {
    const ear = part(new THREE.SphereGeometry(.035, 8, 8), skin, side * .16, 1.85, .01);
    ear.scale.set(.6, 1, .8);
  }
  for (const side of [-1, 1]) {
    const white = part(new THREE.SphereGeometry(.033, 10, 10), eyeWhite, side * .062, 1.87, -.145);
    white.scale.set(1, 1, .55);
    part(new THREE.SphereGeometry(.016, 8, 8), eyeDark, side * .062, 1.87, -.168);
    const brow = part(new THREE.BoxGeometry(.07, .014, .02), hair, side * .062, 1.915, -.155);
    brow.rotation.z = -side * .12;
  }
  const nose = part(new THREE.SphereGeometry(.026, 10, 8), skinDark, 0, 1.83, -.175);
  nose.scale.set(.8, 1.1, 1);
  part(new THREE.BoxGeometry(.055, .012, .015), mouth, 0, 1.785, -.155);

  // Cabelo curto
  const hairCap = part(new THREE.SphereGeometry(.178, 20, 16), hair, 0, 1.925, .012);
  hairCap.scale.set(1.02, .82, 1.02);
  const hairBack = part(new THREE.SphereGeometry(.16, 16, 12), hair, 0, 1.84, .05);
  hairBack.scale.set(1, .95, .8);
  const fringe = part(new THREE.BoxGeometry(.26, .05, .06), hair, 0, 1.972, -.13);
  fringe.rotation.x = .12;

  // Braços e pernas com articulações animáveis
  const limbs = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * .315, 1.55, 0);
    upper.add(arm);
    part(new THREE.SphereGeometry(.088, 12, 10), skin, 0, 0, 0, arm);
    part(new THREE.CapsuleGeometry(.072, .2, 6, 10), skin, 0, -.16, 0, arm);
    part(new THREE.SphereGeometry(.062, 10, 8), skin, 0, -.34, 0, arm);
    part(new THREE.CapsuleGeometry(.06, .2, 6, 10), skin, 0, -.50, 0, arm);
    const hand = part(new THREE.SphereGeometry(.07, 12, 10), skin, 0, -.685, 0, arm);
    hand.scale.set(.85, 1.1, .7);

    const leg = new THREE.Group();
    leg.position.set(side * .115, .96, 0);
    fallback.add(leg);
    part(new THREE.CapsuleGeometry(.102, .26, 6, 12), skin, 0, -.15, 0, leg);
    part(new THREE.SphereGeometry(.088, 10, 8), skin, 0, -.39, 0, leg);
    part(new THREE.CapsuleGeometry(.076, .27, 6, 12), skin, 0, -.585, 0, leg);
    part(new THREE.BoxGeometry(.115, .085, .27), skin, 0, -.918, -.075, leg);

    limbs.push({ arm, leg, side });
  }

  // Traje opcional de guardiã de Véspera: tecido escuro, cobre e manto.
  // A opção mantém a arena padrão exatamente como estava.
  let cape = null;
  if (fantasy) {
    const cloth = new THREE.MeshStandardMaterial({ color: 0x24565c, roughness: .88 });
    const clothDark = new THREE.MeshStandardMaterial({ color: 0x173b42, roughness: .92 });
    const leather = new THREE.MeshStandardMaterial({ color: 0x4a3226, roughness: .82 });
    const copper = new THREE.MeshStandardMaterial({ color: 0xa97445, metalness: .6, roughness: .42 });
    const tunic = part(new THREE.CylinderGeometry(.285, .355, .6, 18), cloth, 0, 1.27, 0);
    tunic.scale.z = .78;
    const belt = part(new THREE.TorusGeometry(.252, .028, 8, 28), leather, 0, 1.045, 0);
    belt.rotation.x = Math.PI / 2;
    belt.scale.z = .8;
    for (const z of [-.15, .15]) {
      const tabard = part(new THREE.BoxGeometry(.28, .46, .03), clothDark, 0, .84, z);
      tabard.rotation.x = z > 0 ? -.06 : .06;
    }
    for (const side of [-1, 1]) {
      const pauldron = part(new THREE.SphereGeometry(.135, 14, 10), copper, side * .335, 1.585, 0);
      pauldron.scale.set(1, .72, 1.05);
      const bracer = part(new THREE.CylinderGeometry(.082, .07, .17, 10), leather, 0, -.44, 0, limbs.find(v => v.side === side).arm);
      bracer.rotation.x = .05;
      part(new THREE.BoxGeometry(.13, .1, .31), leather, 0, -.925, -.07, limbs.find(v => v.side === side).leg);
    }
    cape = part(new THREE.BoxGeometry(.5, .9, .028), clothDark, 0, 1.17, .205);
    cape.rotation.x = .1;
    cape.castShadow = false;
  }

  // Lâmina de Aurora: geometria e materiais compartilhados pelos dois suportes.
  const bladeGeometry = new THREE.BoxGeometry(.075, 1.05, .026);
  const tipGeometry = new THREE.ConeGeometry(.056, .17, 4);
  const guardGeometry = new THREE.BoxGeometry(.33, .05, .06);
  const gripGeometry = new THREE.CylinderGeometry(.032, .037, .22, 8);
  const pommelGeometry = new THREE.SphereGeometry(.045, 10, 8);
  const bladeMaterial = new THREE.MeshStandardMaterial({ color: 0xdff6ff, metalness: .72, roughness: .26, emissive: 0x3fc4e8, emissiveIntensity: .85 });
  const goldMaterial = new THREE.MeshStandardMaterial({ color: 0xb4814f, metalness: .65, roughness: .4 });
  const gripMaterial = new THREE.MeshStandardMaterial({ color: 0x2d221b, roughness: .92 });
  function buildSword() {
    const sword = new THREE.Group();
    const blade = new THREE.Mesh(bladeGeometry, bladeMaterial);
    blade.position.y = .64;
    blade.castShadow = true;
    const tip = new THREE.Mesh(tipGeometry, bladeMaterial);
    tip.position.y = 1.205;
    tip.rotation.y = Math.PI / 4;
    const guard = new THREE.Mesh(guardGeometry, goldMaterial);
    guard.position.y = .085;
    const grip = new THREE.Mesh(gripGeometry, gripMaterial);
    grip.position.y = -.045;
    const pommel = new THREE.Mesh(pommelGeometry, goldMaterial);
    pommel.position.y = -.17;
    sword.add(blade, tip, guard, grip, pommel);
    return sword;
  }
  const rightArm = limbs.find(v => v.side === 1).arm;
  const fallbackMount = new THREE.Group();
  fallbackMount.name = "Espada na mão";
  fallbackMount.position.set(0, -.69, -.02);
  fallbackMount.rotation.x = -Math.PI / 2;
  rightArm.add(fallbackMount);
  if (fantasy) fallbackMount.add(buildSword());
  else fallbackMount.visible = false;
  const customMount = new THREE.Group();
  customMount.name = "Espada na mão (modelo)";
  customMount.position.set(.34, 1.02, -.04);
  customMount.rotation.x = -Math.PI / 2;
  customMount.visible = false;
  avatar.add(customMount);
  if (fantasy) customMount.add(buildSword());

  const carryMounts = {};
  let carryMode = 'hand';
  function placeCarryMount(mount, mode) {
    upper.add(mount);
    const atHip = mode === 'hip';
    mount.position.set(atHip ? .37 : .15, atHip ? .98 : 1.52, atHip ? .065 : .235);
    mount.rotation.set(atHip ? -.55 : 0, 0, atHip ? Math.PI + .16 : 2.72);
    mount.scale.setScalar(atHip ? .75 : .86);
  }
  if (fantasy) {
    for (const mode of ['hip', 'back']) {
      const scabbard = new THREE.Group();
      scabbard.name = mode === 'hip' ? 'Bainha na cintura' : 'Bainha nas costas';
      const sheath = new THREE.Mesh(new THREE.BoxGeometry(.103, 1.13, .07), gripMaterial);
      const collar = new THREE.Mesh(new THREE.BoxGeometry(.141, .11, .085), goldMaterial);
      const end = new THREE.Mesh(new THREE.BoxGeometry(.099, .104, .081), goldMaterial);
      const handle = new THREE.Mesh(gripGeometry, gripMaterial);
      const guard = new THREE.Mesh(guardGeometry, goldMaterial);
      const pommel = new THREE.Mesh(pommelGeometry, goldMaterial);
      sheath.position.y = .63;
      collar.position.y = .145;
      end.position.y = 1.165;
      handle.position.y = -.045;
      guard.position.y = .085;
      pommel.position.y = -.17;
      scabbard.add(sheath, collar, end, handle, guard, pommel);
      scabbard.visible = false;
      carryMounts[mode] = scabbard;
      placeCarryMount(scabbard, mode);
    }
  }
  function updateCarry(swimming = false, attacking = false) {
    const drawn = fantasy && !swimming && (attacking || carryMode === 'hand');
    fallbackMount.visible = drawn && !custom;
    customMount.visible = drawn && Boolean(custom);
    for (const [mode, mount] of Object.entries(carryMounts)) {
      mount.visible = !swimming && !drawn && carryMode === mode;
    }
  }

  let custom = null, mixer = null, action = null, idle = null, walk = null, run = null, requestId = 0;
  let customBaseY = 0, swimLift = 0, rig = null;
  let clock = 0, blend = 0, cycle = 0;
  // Papéis dos clipes de uma biblioteca externa (UAL): um-shots e locomoção.
  let lib = null, os = null, prevAttack = null, handMounted = false;

  function dispose(model) {
    model.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      for (const m of [].concat(o.material || [])) {
        for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
        m.dispose();
      }
    });
  }

  function findBone(root, re) {
    let found = null;
    root.traverse(o => { if (!found && o.isBone && re.test(o.name)) found = o; });
    return found;
  }

  // Reposiciona a translação horizontal do quadril do clipe em torno da base
  // do idle; `factor` 0 zera o deslocamento (pouso/pulo), > 0 guarda uma
  // fração do passo. A altura (y) fica intacta — é parte da pose.
  function pinPelvis(clip, factor, base) {
    if (!clip || !base) return;
    for (const track of clip.tracks) {
      if (track.name !== 'pelvis.position') continue;
      const v = track.values;
      for (let i = 0; i < v.length; i += 3) {
        v[i] = base.x + (v[i] - base.x) * factor;
        v[i + 2] = base.z + (v[i + 2] - base.z) * factor;
      }
    }
  }

  function setupAnimations(root, animations) {
    if (!animations.length || custom !== root) return;
    if (mixer) {
      mixer.stopAllAction();
      mixer.removeEventListener('finished', onOneShotFinished);
    }
    mixer = new THREE.AnimationMixer(root);
    mixer.addEventListener('finished', onOneShotFinished);
    const pick = (...res) => {
      for (const re of res) {
        const clip = animations.find(c => re.test(c.name));
        if (clip) return clip;
      }
      return null;
    };
    idle = pick(/^Idle_Loop$/i, /^Idle/i, /idle|stand|rest/i);
    walk = pick(/^Walk_Loop$/i, /^Walk(?!_)/i, /walk/i)
      || (animations.length === 1 ? animations[0] : null);
    run = pick(/^Sprint_Loop$/i, /^Jog_Fwd_Loop$/i, /sprint|jog|run/i) || walk;
    lib = {
      swimForward: pick(/^Swim_Fwd_Loop$/i),
      swimIdle: pick(/^Swim_Idle_Loop$/i),
      jumpStart: pick(/^Jump_Start$/i),
      jumpLoop: pick(/^Jump_Loop$/i),
      jumpLand: pick(/^Jump_Land$/i),
      roll: pick(/^Roll$/i),
      hurt: pick(/^Hit_Chest$/i) || pick(/^Hit_Head$/i),
      cast: pick(/^Spell_Simple_Shoot$/i),
      death: pick(/^Death01$/i),
      attack: [
        pick(/^Sword_Regular_A$/i),
        pick(/^Sword_Regular_B$/i),
        pick(/^Sword_Regular_C$/i)
      ]
    };
    const pelvisTrack = idle?.tracks.find(t => t.name === 'pelvis.position');
    const base = pelvisTrack ? { x: pelvisTrack.values[0], z: pelvisTrack.values[2] } : null;
    pinPelvis(lib.jumpStart, 0, base);
    pinPelvis(lib.jumpLand, 0, base);
    for (const c of lib.attack) pinPelvis(c, .1, base);
    pinPelvis(lib.roll, .1, base);
    pinPelvis(lib.hurt, .15, base);
    pinPelvis(lib.cast, .15, base);
  }

  // `animUrls` aceita bibliotecas GLB de animação (shared skeleton).
  // O modelo 3D aparece assim que baixa, sem esperar pelos pacotes de animação.
  async function load(file, animUrls = []) {
    const id = ++requestId, remote = typeof file === 'string';
    const src = remote ? file : (file.name || '');
    const isFbx = /\.fbx$/i.test(src);
    const url = remote ? file : URL.createObjectURL(file);
    try {
      const animList = isFbx ? [] : [].concat(animUrls).filter(Boolean);
      const animPromise = animList.length
        ? Promise.allSettled(animList.map(libUrl => loadAnimationLibrary(libUrl)))
        : null;

      let root, animations;
      if (isFbx) {
        root = await new FBXLoader().loadAsync(url);
        animations = root.animations || [];
      } else {
        const result = await new GLTFLoader().loadAsync(url);
        root = result.scene;
        animations = result.animations.slice();
      }
      if (id !== requestId) { dispose(root); return null; }
      const box = new THREE.Box3().setFromObject(root), height = box.getSize(new THREE.Vector3()).y;
      if (!Number.isFinite(height) || height < .0001) { dispose(root); throw new Error('Modelo sem altura válida.'); }
      root.scale.multiplyScalar(2 / height);
      root.updateMatrixWorld(true);
      const footL = findBone(root, /leftfoot|foot[._ ]?l$|foot_l$/i);
      const toeL = findBone(root, /lefttoe|toe[._ ]?l$|ball_l$/i);
      if (footL && toeL) {
        const fp = footL.getWorldPosition(new THREE.Vector3());
        const tp = toeL.getWorldPosition(new THREE.Vector3());
        if (tp.z - fp.z > .02) {
          root.rotation.y += Math.PI;
          root.updateMatrixWorld(true);
        }
      }
      const adjusted = new THREE.Box3().setFromObject(root), center = adjusted.getCenter(new THREE.Vector3());
      root.position.sub(new THREE.Vector3(center.x, adjusted.min.y, center.z));
      root.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = false;
        // Malhas com esqueleto podem ser descartadas erroneamente se o frustum testar só a pose T.
        if (o.isSkinnedMesh) o.frustumCulled = false;
      });
      if (custom) {
        mixer?.stopAllAction(); mixer?.uncacheRoot(custom);
        if (customMount.parent !== avatar) {
          avatar.add(customMount);
          customMount.position.set(.34, 1.02, -.04);
          customMount.rotation.set(-Math.PI / 2, 0, 0);
          customMount.scale.setScalar(1);
          handMounted = false;
        }
        for (const [mode, mount] of Object.entries(carryMounts)) placeCarryMount(mount, mode);
        avatar.remove(custom);
        dispose(custom);
      }
      custom = root;
      fallback.visible = false;
      if (fantasy) customMount.visible = true;
      avatar.add(custom);
      mixer = null; action = null; idle = null; walk = null; run = null;
      lib = null; os = null; prevAttack = null;

      if (animations.length) setupAnimations(root, animations);
      if (fantasy) {
        handMounted = false;
        mountHand(root);
      }
      const find = re => { let r = null; root.traverse(o => { if (!r && o.isBone && re.test(o.name)) r = o; }); return r; };
      const legBones = {
        spine: find(/Spine$/i) || find(/SPINE/i),
        spine1: find(/Spine1$/i) || find(/Spine_0?[23]$/i) || find(/CHEST/i),
        upLegL: find(/LeftUpLeg$/i) || find(/THIGH[^A-Za-z]*L/i) || find(/UpperLeg[^A-Za-z]*L/i),
        upLegR: find(/RightUpLeg$/i) || find(/THIGH[^A-Za-z]*R/i) || find(/UpperLeg[^A-Za-z]*R/i),
        legL: find(/LeftLeg$/i) || find(/LeftShin$/i) || find(/SHIN[^A-Za-z]*L/i) || find(/calf[^A-Za-z]*l$/i),
        legR: find(/RightLeg$/i) || find(/RightShin$/i) || find(/SHIN[^A-Za-z]*R/i) || find(/calf[^A-Za-z]*r$/i),
        footL: find(/LeftFoot$/i) || find(/foot[._ ]?l$/i) || find(/FOOT[^A-Za-z]*L/i),
        footR: find(/RightFoot$/i) || find(/foot[._ ]?r$/i) || find(/FOOT[^A-Za-z]*R/i),
        toeL: find(/LeftToe(_End|Base)?$/i) || find(/Toe[^A-Za-z]*L/i),
        toeR: find(/RightToe(_End|Base)?$/i) || find(/Toe[^A-Za-z]*R/i)
      };
      const rest = [];
      for (const b of Object.values(legBones)) if (b) rest.push([b, b.quaternion.clone()]);
      rig = rest.length ? { ...legBones, rest } : null;
      customBaseY = custom.position.y;
      if (fantasy) {
        avatar.updateMatrixWorld(true);
        for (const [mode, mount] of Object.entries(carryMounts)) {
          const anchor = mode === 'hip'
            ? findBone(root, /^(pelvis|hips)$/i)
            : findBone(root, /^(spine_03|spine2|chest)$/i);
          avatar.attach(mount);
          anchor?.attach(mount);
        }
      }
      updateCarry();

      if (animPromise) {
        const results = await animPromise;
        if (id !== requestId || custom !== root) return null;
        for (const r of results) {
          if (r.status === 'fulfilled' && Array.isArray(r.value)) animations.push(...r.value);
        }
        if (animations.length) {
          setupAnimations(root, animations);
          if (fantasy) {
            handMounted = false;
            mountHand(root);
          }
          updateCarry();
        }
      }

      return { clips: animations.map(c => c.name), idle: idle?.name, walk: walk?.name, run: run?.name };
    } finally { if (!remote) URL.revokeObjectURL(url); }
  }

  const _qModel = new THREE.Quaternion(), _qParent = new THREE.Quaternion(), _qAxis = new THREE.Quaternion(), _qOff = new THREE.Quaternion();
  const _axis = new THREE.Vector3(), _worldX = new THREE.Vector3(1, 0, 0), _bp = new THREE.Vector3();
  // Gira o osso em torno do eixo X do próprio modelo (esquerda-direita),
  // independente da orientação que a animação deixou no osso.
  function bendBone(bone, angle) {
    if (!bone) return;
    avatar.updateMatrixWorld(true);
    custom.getWorldQuaternion(_qModel);
    _axis.copy(_worldX).applyQuaternion(_qModel).normalize();
    _qAxis.setFromAxisAngle(_axis, angle);
    if (bone.parent) bone.parent.getWorldQuaternion(_qParent); else _qParent.identity();
    _qOff.copy(_qParent).invert().multiply(_qAxis).multiply(_qParent);
    bone.quaternion.premultiply(_qOff);
  }
  // Agachamento: dobra quadris/joelhos, inclina a coluna e desce o corpo
  // até os pés tocarem o chão — sem achatar o modelo.
  function poseCrouch(amount) {
    if (!custom || !rig) return;
    custom.position.y = customBaseY;
    // Só o corpo procedural escreve a pose de descanso: com mixer, o clipe
    // é dono do esqueleto e reescrever aqui travaria o modelo em T-pose.
    if (!mixer && !os) for (const [bone, q] of rig.rest) bone.quaternion.copy(q);
    const c = Math.max(0, Math.min(1, amount));
    if (c < .001) return;
    bendBone(rig.spine, -.18 * c); bendBone(rig.spine1, -.12 * c);
    bendBone(rig.upLegL, 1.0 * c); bendBone(rig.upLegR, 1.0 * c);
    bendBone(rig.legL, -1.25 * c); bendBone(rig.legR, -1.25 * c);
    bendBone(rig.footL, .25 * c); bendBone(rig.footR, .25 * c);
    avatar.updateMatrixWorld(true);
    let minY = Infinity;
    for (const f of [rig.toeL, rig.toeR, rig.footL, rig.footR]) {
      if (!f) continue;
      f.getWorldPosition(_bp);
      if (_bp.y < minY) minY = _bp.y;
    }
    if (minY < Infinity) custom.position.y += avatar.position.y - minY;
  }

  // Espada presa ao osso da mão direita do esqueleto universal. A posição sai
  // da anatomia do próprio esqueleto: os dedos apontam para +Y local da mão
  // (osso da falange média), então a palma fica a meio caminho entre punho e
  // nós dos dedos. A orientação é calibrada na pose do idle — lâmina para
  // baixo e à frente, ao lado do corpo — porque é a pose mais vista; daí em
  // diante o suporte é rígido e segue a mão em qualquer animação.
  function mountHand(root) {
    let hand = null, knuckle = null, thumb = null;
    root.traverse(o => {
      if (!o.isBone) return;
      if (!hand && /^hand_r$/i.test(o.name)) hand = o;
      else if (!knuckle && /^middle_01_r$/i.test(o.name)) knuckle = o;
      else if (!thumb && /^thumb_01_r$/i.test(o.name)) thumb = o;
    });
    if (!hand) return;
    const handScale = hand.getWorldScale(new THREE.Vector3()).x || 1;
    const fingers = knuckle ? knuckle.position.clone().normalize() : new THREE.Vector3(0, 1, 0);
    const palm = fingers.clone().multiplyScalar((knuckle ? knuckle.position.length() : .12) * .45);
    customMount.position.copy(palm);

    let idleWorldQ = null;
    if (mixer && idle) {
      const probe = mixer.clipAction(idle);
      probe.reset().play();
      mixer.update(0);
      avatar.updateMatrixWorld(true);
      idleWorldQ = hand.getWorldQuaternion(new THREE.Quaternion());
      probe.stop();
    }
    const avatarQ = avatar.getWorldQuaternion(new THREE.Quaternion());
    if (idleWorldQ) {
      const down = new THREE.Vector3(.25, -.72, -.65).normalize();
      customMount.quaternion.copy(idleWorldQ).invert().multiply(avatarQ)
        .multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), down));
    } else if (thumb) {
      // Sem idle para calibrar: usa o eixo do polegar (lado radial) como punho.
      const gripAxis = thumb.position.clone().addScaledVector(fingers, -thumb.position.dot(fingers));
      if (gripAxis.lengthSq() < 1e-8) gripAxis.set(0, 0, 1);
      else gripAxis.normalize();
      customMount.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), gripAxis);
    }
    customMount.scale.setScalar(.8 / handScale);
    hand.add(customMount);
    customMount.visible = true;
    handMounted = true;
  }

  function endOneShot() {
    if (!os) return;
    const act = os.action;
    act.fadeOut(.12);
    os = null;
    // Clipe LoopOnce fica clampado no último quadro; some depois do fade
    // para nenhuma pose presa sobrar no mixer.
    setTimeout(() => { if (!act.isRunning()) act.stop(); }, 200);
  }

  function onOneShotFinished(ev) {
    if (os && ev.action === os.action) endOneShot();
  }

  // Um tiro de clipe da biblioteca: pulo, pouso, rolê, dano, magia ou espada.
  function playOneShot(kind, timeScale = 1) {
    if (!custom || !mixer || !lib) return false;
    let clip = null;
    if (kind === 'jump') clip = lib.jumpStart || lib.jumpLoop;
    else if (kind === 'land') clip = lib.jumpLand;
    else if (kind === 'dodge') clip = lib.roll;
    else if (kind === 'hurt') clip = lib.hurt;
    else if (kind === 'cast') clip = lib.cast;
    else if (kind === 'death') clip = lib.death;
    else {
      const hit = /^attack(\d)$/.exec(kind);
      if (hit) clip = lib.attack[Number(hit[1]) % lib.attack.length] || lib.attack.find(Boolean);
    }
    if (!clip) return false;
    if (os) os.action.fadeOut(.08);
    if (action) { action.fadeOut(.08); action = null; }
    const act = mixer.clipAction(clip);
    act.reset();
    act.setLoop(THREE.LoopOnce, 1);
    act.clampWhenFinished = true;
    act.timeScale = Math.max(.2, timeScale);
    act.fadeIn(.06).play();
    os = { kind, action: act, t: 0, dur: clip.duration / Math.max(.2, timeScale) };
    return true;
  }

  // Golpes da Lâmina: subida, arco e recuperação. Combos alternam a direção.
  function swingAngle(pose) {
    const raise = 1.5 + pose.combo * .35;
    const end = -(1.1 + pose.combo * .25);
    if (pose.phase === 'windup') return raise * pose.t;
    if (pose.phase === 'active') return raise + (end - raise) * pose.t;
    return end * (1 - pose.t);
  }
  function swingTwist(pose) {
    const dir = pose.combo === 1 ? -1 : 1;
    if (pose.phase === 'windup') return -dir * .3 * pose.t;
    if (pose.phase === 'active') return -dir * .3 + dir * .85 * pose.t;
    return dir * .55 * (1 - pose.t);
  }

  function animate(dt, moving, intensity = 1, crouch = 0, attackPose = null, state = null) {
    clock += dt;
    const swimming = state?.swimming === true;
    updateCarry(swimming, Boolean(attackPose));
    if (custom) {
      const swimClip = swimming && (moving ? lib?.swimForward || lib?.swimIdle : lib?.swimIdle || lib?.swimForward);
      if (swimClip && os && os.kind !== 'death') endOneShot();
      if (os) os.t += dt;
      // Rede de segurança: se o evento `finished` não chegar, o clipe não trava.
      if (os && os.dur && os.t > os.dur + .15) endOneShot();
      // Golpe novo do jogador: dispara o clipe de espada no tempo do combo.
      // Só (re)inicia quando não havia golpe ou o combo mudou — reiniciar a
      // cada frame da recuperação congelava o clipe no primeiro quadro.
      if (attackPose && lib) {
        const start = !prevAttack || prevAttack.combo !== attackPose.combo;
        if (start) {
          const clip = lib.attack[attackPose.combo % lib.attack.length] || lib.attack.find(Boolean);
          const swing = state?.swingDur || 0;
          // O clipe inteiro cabe na janela do combo, sem perder o tempo do acerto.
          const ts = clip && swing > 0 ? Math.min(2.5, Math.max(.7, clip.duration / swing)) : 1;
          playOneShot(`attack${attackPose.combo}`, ts);
        }
      }
      if (!attackPose && os && os.kind.startsWith('attack')) endOneShot();
      if (os && os.kind === 'dodge' && !(state?.dodging) && os.t > .34) endOneShot();
      prevAttack = attackPose ? { phase: attackPose.phase, combo: attackPose.combo } : null;

      if (!os) {
        const clip = swimming ? (swimClip || idle)
          : state?.airborne && lib?.jumpLoop
          ? lib.jumpLoop
          : moving ? (intensity > .75 && run ? run : walk) : idle;
        if (clip) {
          const next = mixer.clipAction(clip);
          if (next !== action) { action?.fadeOut(.18); next.reset().fadeIn(.18).play(); action = next; }
          // Cadência acompanha o passo: caminhada perceptível, corrida contida.
          next.timeScale = clip === run ? 1.1 : clip === walk ? 1.25 : 1;
        } else if (action) { action.fadeOut(.18); action = null; }
      }
      mixer?.update(dt);
      poseCrouch(crouch);
      if (swimClip && !os) {
        const strokeHeight = moving ? .21 : .12;
        const lift = state.swimSurfaceY - avatar.position.y + strokeHeight;
        swimLift += (lift - swimLift) * Math.min(1, dt * 15);
      } else {
        swimLift = 0;
      }
      custom.position.y = (rig ? custom.position.y : customBaseY) + swimLift;
      // Sem biblioteca (modelos antigos), a lâmina gira pela pose procedural.
      if (fantasy && !handMounted) {
        customMount.rotation.x = -Math.PI / 2 + (attackPose ? swingAngle(attackPose) : 0);
        customMount.rotation.y = attackPose ? swingTwist(attackPose) : 0;
      }
      return;
    }
    blend += ((moving ? 1 : 0) - blend) * Math.min(1, dt * 10);
    if (moving) cycle += dt * Math.PI * 2 * (1.15 + intensity * .5);
    const swing = Math.sin(cycle);
    for (const v of limbs) {
      v.leg.rotation.x = swing * .55 * blend * v.side;
      v.arm.rotation.x = -swing * .42 * blend * v.side + Math.sin(clock * 1.7 + v.side) * .045 * (1 - blend);
      v.arm.rotation.z = v.side * (.09 + Math.sin(clock * 1.9 + v.side) * .02 * (1 - blend));
    }
    upper.position.y = Math.abs(Math.sin(cycle)) * .028 * blend + Math.sin(clock * 1.8) * .01 * (1 - blend);
    upper.rotation.z = swing * .02 * blend;
    upper.rotation.y = swing * .04 * blend;
    // Crouch do boneco padrão: inclina o tronco e abaixa a parte de cima.
    upper.position.y += -.30 * crouch;
    upper.rotation.x = .30 * crouch;
    if (swimming) {
      upper.rotation.x = moving ? -.22 : -.05;
      for (const limb of limbs) {
        limb.arm.rotation.x = -.68 + Math.sin(clock * 6.6 + limb.side * 1.58) * (moving ? .48 : .22);
        limb.arm.rotation.z = limb.side * .48;
        limb.leg.rotation.x = Math.sin(clock * 7.8 + limb.side * 1.58) * .28;
      }
    }
    if (fantasy) {
      if (cape) cape.rotation.x = .1 + (moving ? intensity * .16 : 0) + Math.sin(clock * 1.7) * .02;
      if (attackPose && !swimming) {
        rightArm.rotation.x = swingAngle(attackPose);
        rightArm.rotation.z = .09 + (attackPose.phase === 'active' ? .3 * Math.sin(attackPose.t * Math.PI) : 0);
        rightArm.rotation.y = (attackPose.combo === 1 ? -1 : 1) * (attackPose.phase === 'active' ? .55 * Math.sin(attackPose.t * Math.PI) : 0);
        upper.rotation.y = swingTwist(attackPose);
      } else {
        rightArm.rotation.y = 0;
      }
    }
  }

  const bladeForms = {
    aurora: { color: 0xdff6ff, emissive: 0x3fc4e8, intensity: .85 },
    ambar: { color: 0xffe3b6, emissive: 0xff9c3a, intensity: 1.05 }
  };
  function setBladeForm(form) {
    const c = bladeForms[form] || bladeForms.aurora;
    bladeMaterial.color.setHex(c.color);
    bladeMaterial.emissive.setHex(c.emissive);
    bladeMaterial.emissiveIntensity = c.intensity;
  }

  function flip() { if (custom) custom.rotation.y += Math.PI; }
  function setSkin(color) { briefs.color.set(color); }
  function setFirstPerson(enabled) { avatar.visible = !enabled; }

  const _bladeBase = new THREE.Vector3();
  const _bladeTip = new THREE.Vector3();
  function getBladeSegment() {
    const mount = custom && customMount.visible ? customMount : fallbackMount.visible ? fallbackMount : null;
    if (!mount) return null;
    mount.updateWorldMatrix(true, false);
    _bladeBase.set(0, 0.25, 0).applyMatrix4(mount.matrixWorld);
    _bladeTip.set(0, 1.28, 0).applyMatrix4(mount.matrixWorld);
    return { base: _bladeBase, tip: _bladeTip };
  }

  return {
    avatar, load, animate, flip, setSkin, setFirstPerson, setBladeForm, getBladeSegment,
    setSwordCarry(value) { carryMode = value; updateCarry(); },
    oneShot(kind, timeScale) { return playOneShot(kind, timeScale); },
    debug() {
      return {
        idle: idle?.name || null, walk: walk?.name || null, run: run?.name || null,
        action: action?.getClip?.().name || null,
        actionWeight: action ? action.getEffectiveWeight() : 0,
        os: os?.kind || null, osT: os?.t || 0
      };
    },
    resetPose() {
      if (os) { os.action.stop(); os = null; }
      if (action) { action.stop(); action = null; }
      prevAttack = null;
      swimLift = 0;
    }
  };
}
