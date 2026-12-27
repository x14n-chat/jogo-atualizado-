import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function createPlayer(scene) {
  const avatar = new THREE.Group();
  scene.add(avatar);

  // Personagem padrão com traje original de exploração.
  const fallback = new THREE.Group();
  avatar.add(fallback);
  const upper = new THREE.Group();
  fallback.add(upper);

  const skin = new THREE.MeshStandardMaterial({ color: 0xe2a97f, roughness: .64 });
  const skinDark = new THREE.MeshStandardMaterial({ color: 0xc48a63, roughness: .7 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x2a1b14, roughness: .92 });
  const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xf5f2ea, roughness: .35 });
  const eyeDark = new THREE.MeshStandardMaterial({ color: 0x241c18, roughness: .4 });
  const jacket = new THREE.MeshStandardMaterial({ color: 0x293e50, roughness: .82 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x2d3540, roughness: .95 });
  const canvas = new THREE.MeshStandardMaterial({ color: 0x556256, roughness: .96 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x332b26, roughness: .85 });
  const sole = new THREE.MeshStandardMaterial({ color: 0x151b22, roughness: .96 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd3a86b, metalness: .35, roughness: .47 });
  const mouth = new THREE.MeshStandardMaterial({ color: 0x8a5449, roughness: .7 });

  function part(geometry, material, x, y, z, parent = upper) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  const hips = part(new THREE.SphereGeometry(.205, 20, 14), pants, 0, 1.0, 0);
  hips.scale.set(1.25, 1, .92);
  const belt = part(new THREE.TorusGeometry(.185, .022, 8, 24), leather, 0, 1.115, 0);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.18, 1, 1);
  part(new THREE.BoxGeometry(.09, .052, .034), brass, 0, 1.115, -.193);

  const torso = part(new THREE.CylinderGeometry(.255, .181, .52, 18), jacket, 0, 1.36, 0);
  torso.scale.z = .77;
  const shoulders = part(new THREE.SphereGeometry(.23, 18, 12), jacket, 0, 1.58, 0);
  shoulders.scale.set(1.12, .6, .76);
  part(new THREE.CylinderGeometry(.103, .117, .088, 14), leather, 0, 1.66, 0);
  const zipper = part(new THREE.BoxGeometry(.018, .43, .015), brass, 0, 1.37, -.173);
  zipper.rotation.x = -.1;

  // A mochila fica no tronco animado e deixa as mãos livres.
  part(new RoundedBoxGeometry(.38, .44, .19, 2, .045), canvas, 0, 1.39, .243);
  part(new RoundedBoxGeometry(.29, .17, .06, 2, .023), canvas, 0, 1.30, .345);
  part(new RoundedBoxGeometry(.39, .13, .205, 2, .034), leather, 0, 1.56, .251);
  part(new THREE.BoxGeometry(.065, .048, .025), brass, 0, 1.49, .353);
  for (const side of [-1, 1]) {
    const strap = part(new THREE.BoxGeometry(.042, .36, .028), leather, side * .133, 1.42, -.136);
    strap.rotation.set(-.21, 0, -side * .21);
    part(new THREE.BoxGeometry(.051, .04, .023), brass, side * .133, 1.42, -.16);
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
    part(new THREE.SphereGeometry(.088, 12, 10), jacket, 0, 0, 0, arm);
    part(new THREE.CapsuleGeometry(.072, .2, 6, 10), jacket, 0, -.16, 0, arm);
    part(new THREE.SphereGeometry(.062, 10, 8), jacket, 0, -.34, 0, arm);
    part(new THREE.CapsuleGeometry(.06, .2, 6, 10), skin, 0, -.50, 0, arm);
    part(new THREE.CylinderGeometry(.067, .065, .065, 12), leather, 0, -.595, 0, arm);
    const hand = part(new THREE.SphereGeometry(.07, 12, 10), leather, 0, -.685, 0, arm);
    hand.scale.set(.85, 1.1, .7);

    const leg = new THREE.Group();
    leg.position.set(side * .115, .96, 0);
    fallback.add(leg);
    part(new THREE.CapsuleGeometry(.102, .26, 6, 12), pants, 0, -.15, 0, leg);
    part(new THREE.SphereGeometry(.088, 10, 8), pants, 0, -.39, 0, leg);
    part(new THREE.CapsuleGeometry(.079, .27, 6, 12), pants, 0, -.585, 0, leg);
    part(new THREE.CylinderGeometry(.083, .076, .22, 12), leather, 0, -.765, 0, leg);
    part(new RoundedBoxGeometry(.164, .13, .277, 2, .033), leather, 0, -.872, -.058, leg);
    part(new RoundedBoxGeometry(.171, .047, .286, 2, .018), sole, 0, -.932, -.06, leg);

    limbs.push({ arm, leg, side });
  }

  let custom = null, mixer = null, action = null, idle = null, walk = null, run = null, requestId = 0;
  let customBaseY = 0, rig = null;
  let clock = 0, blend = 0, cycle = 0;

  function dispose(model) {
    model.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      for (const m of [].concat(o.material || [])) {
        for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
        m.dispose();
      }
    });
  }

  async function load(file) {
    const id = ++requestId, remote = typeof file === 'string';
    const src = remote ? file : (file.name || '');
    const isFbx = /\.fbx$/i.test(src);
    const url = remote ? file : URL.createObjectURL(file);
    try {
      let root, animations;
      if (isFbx) {
        root = await new FBXLoader().loadAsync(url);
        animations = root.animations || [];
      } else {
        const result = await new GLTFLoader().loadAsync(url);
        root = result.scene;
        animations = result.animations;
      }
      if (id !== requestId) { dispose(root); return null; }
      const box = new THREE.Box3().setFromObject(root), height = box.getSize(new THREE.Vector3()).y;
      if (!Number.isFinite(height) || height < .0001) { dispose(root); throw new Error('Modelo sem altura válida.'); }
      root.scale.multiplyScalar(2 / height);
      root.updateMatrixWorld(true);
      const adjusted = new THREE.Box3().setFromObject(root), center = adjusted.getCenter(new THREE.Vector3());
      root.position.sub(new THREE.Vector3(center.x, adjusted.min.y, center.z));
      root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      if (custom) { mixer?.stopAllAction(); mixer?.uncacheRoot(custom); avatar.remove(custom); dispose(custom); }
      custom = root;
      fallback.visible = false;
      avatar.add(custom);
      mixer = null; action = null; idle = null; walk = null; run = null;
      if (animations.length) {
        mixer = new THREE.AnimationMixer(root);
        idle = animations.find(c => /idle|stand|rest/i.test(c.name));
        walk = animations.find(c => /walk/i.test(c.name))
          || animations.find(c => /run|jog|locomotion/i.test(c.name))
          || (animations.length === 1 ? animations[0] : null);
        run = animations.find(c => /run|jog|sprint/i.test(c.name)) || walk;
      }
      // Localiza os ossos do esqueleto para posar o agachamento de verdade.
      // Cobre tanto o rig mixamo (Soldado) quanto o rig ARP (Cyborg).
      const find = re => { let r = null; root.traverse(o => { if (!r && o.isBone && re.test(o.name)) r = o; }); return r; };
      const legBones = {
        spine: find(/Spine$/i) || find(/SPINE/i),
        spine1: find(/Spine1$/i) || find(/CHEST/i),
        upLegL: find(/LeftUpLeg$/i) || find(/THIGH[^A-Za-z]*L/i) || find(/UpperLeg[^A-Za-z]*L/i),
        upLegR: find(/RightUpLeg$/i) || find(/THIGH[^A-Za-z]*R/i) || find(/UpperLeg[^A-Za-z]*R/i),
        legL: find(/LeftLeg$/i) || find(/LeftShin$/i) || find(/SHIN[^A-Za-z]*L/i),
        legR: find(/RightLeg$/i) || find(/RightShin$/i) || find(/SHIN[^A-Za-z]*R/i),
        footL: find(/LeftFoot$/i) || find(/foot[._ ]?l$/i) || find(/FOOT[^A-Za-z]*L/i),
        footR: find(/RightFoot$/i) || find(/foot[._ ]?r$/i) || find(/FOOT[^A-Za-z]*R/i),
        toeL: find(/LeftToe(_End|Base)?$/i) || find(/Toe[^A-Za-z]*L/i),
        toeR: find(/RightToe(_End|Base)?$/i) || find(/Toe[^A-Za-z]*R/i)
      };
      const rest = [];
      for (const b of Object.values(legBones)) if (b) rest.push([b, b.quaternion.clone()]);
      rig = rest.length ? { ...legBones, rest } : null;
      customBaseY = custom.position.y;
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
    if (!action) for (const [bone, q] of rig.rest) bone.quaternion.copy(q);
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

  function animate(dt, moving, intensity = 1, crouch = 0) {
    clock += dt;
    if (custom) {
      const clip = moving ? (intensity > .75 && run ? run : walk) : idle;
      if (clip) {
        const next = mixer.clipAction(clip);
        if (next !== action) { action?.fadeOut(.18); next.reset().fadeIn(.18).play(); action = next; }
      } else if (action) { action.fadeOut(.18); action = null; }
      mixer?.update(dt);
      poseCrouch(crouch);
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
  }

  function flip() { if (custom) custom.rotation.y += Math.PI; }
  function setSkin(color) { jacket.color.set(color); }
  function setFirstPerson(enabled) { avatar.visible = !enabled; }

  return { avatar, load, animate, flip, setSkin, setFirstPerson };
}
