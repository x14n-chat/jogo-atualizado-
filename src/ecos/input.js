import { createTouchControls } from '../camera/touch.js';

// Entrada de ECOS: teclado + mouse com pointer lock + controles táteis.
// Latches de ação são consumidos a cada poll(), evitando repetição involuntária.
export function createEcosInput(canvas, camera) {
  const keys = new Set();
  const latched = {
    attack: false, dodge: false, interact: false, jump: false, magicReleased: false,
    pause: false, stance: false, potion: false, lockOn: false, blockPressed: false
  };
  let magicHeld = false;
  let blockHeld = false;
  let enabled = true;
  let pointerLocked = false;
  let lockUnavailable = false;
  let dragging = false;

  const touch = createTouchControls((dx, dy) => camera.look(dx, dy));

  function isTyping(e) {
    const tag = e.target?.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  window.addEventListener('keydown', (e) => {
    if (isTyping(e)) return;
    if (!enabled) return;
    if (e.target?.tagName === 'BUTTON' || e.target?.tagName === 'A') return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space') latched.jump = true;
    if (e.code === 'KeyC') latched.dodge = true;
    if (e.code === 'KeyE') latched.interact = true;
    if (e.code === 'KeyJ') latched.attack = true;
    if (e.code === 'KeyQ') latched.stance = true;
    if (e.code === 'KeyR' || e.code === 'Digit1') latched.potion = true;
    if (e.code === 'Tab') latched.lockOn = true;
    if (e.code === 'KeyX' || e.code === 'KeyB') { latched.blockPressed = true; blockHeld = true; }
    if (e.code === 'Escape' || e.code === 'KeyP') latched.pause = true;
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'KeyF') { if (magicHeld) latched.magicReleased = true; magicHeld = false; }
    if (e.code === 'KeyX' || e.code === 'KeyB') blockHeld = false;
  });
  window.addEventListener('blur', () => { keys.clear(); magicHeld = false; blockHeld = false; });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  function tryLock() {
    if (document.pointerLockElement === canvas) return;
    try {
      const result = canvas.requestPointerLock?.();
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch { lockUnavailable = true; }
  }
  canvas.addEventListener('mousedown', (e) => {
    if (!enabled) return;
    if (!lockUnavailable && document.pointerLockElement !== canvas) {
      tryLock();
      return;
    }
    dragging = true;
    if (e.button === 0) latched.attack = true;
    if (e.button === 1) { e.preventDefault(); latched.lockOn = true; }
    if (e.button === 2) latched.dodge = true;
  });
  window.addEventListener('mouseup', () => { dragging = false; });
  window.addEventListener('mousemove', (e) => {
    if (!enabled) return;
    if (document.pointerLockElement === canvas) camera.look(e.movementX, e.movementY);
    else if (lockUnavailable && dragging && e.target === canvas) camera.look(e.movementX, e.movementY);
  });
  document.addEventListener('pointerlockerror', () => { lockUnavailable = true; });
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    if (pointerLocked && !locked && enabled) {
      latched.pause = true;
    }
    pointerLocked = locked;
  });

  const touchButtons = {
    attack: document.querySelector('#ecos-btn-attack'),
    dodge: document.querySelector('#ecos-btn-dodge'),
    jump: document.querySelector('#ecos-btn-jump'),
    magic: document.querySelector('#ecos-btn-magic'),
    use: document.querySelector('#ecos-btn-use'),
    block: document.querySelector('#ecos-btn-block'),
    stance: document.querySelector('#ecos-btn-stance'),
    potion: document.querySelector('#ecos-btn-potion')
  };
  const press = (el, down) => {
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!enabled) return;
      down();
    });
  };
  press(touchButtons.attack, () => { latched.attack = true; });
  press(touchButtons.dodge, () => { latched.dodge = true; });
  press(touchButtons.jump, () => { latched.jump = true; });
  press(touchButtons.stance, () => { latched.stance = true; });
  press(touchButtons.potion, () => { latched.potion = true; });
  press(touchButtons.block, () => { latched.blockPressed = true; blockHeld = true; });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    touchButtons.block?.addEventListener(ev, () => { blockHeld = false; });
  }
  touchButtons.use?.addEventListener('click', () => {
    if (enabled) latched.interact = true;
  });
  press(touchButtons.magic, () => { magicHeld = true; });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    touchButtons.magic?.addEventListener(ev, () => {
      if (magicHeld) {
        magicHeld = false;
        if (enabled) latched.magicReleased = true;
      }
    });
  }

  const MAGIC_KEYS = () => keys.has('KeyF');

  return {
    poll() {
      const ax = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const az = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const touchMag = Math.hypot(touch.x, touch.y);
      const useTouch = touchMag > .12;
      const result = {
        moveX: useTouch ? touch.x : ax,
        moveZ: useTouch ? touch.y : az,
        run: keys.has('ShiftLeft') || keys.has('ShiftRight') || touchMag > .82,
        attack: latched.attack,
        dodge: latched.dodge,
        interact: latched.interact,
        jump: latched.jump,
        magicHeld: magicHeld || MAGIC_KEYS(),
        magicReleased: latched.magicReleased,
        blockHeld: blockHeld || keys.has('KeyX') || keys.has('KeyB'),
        blockPressed: latched.blockPressed,
        stance: latched.stance,
        potion: latched.potion,
        lockOn: latched.lockOn,
        pause: latched.pause,
        pointerLocked
      };
      latched.attack = latched.dodge = latched.interact = latched.jump = latched.magicReleased = latched.pause = false;
      latched.stance = latched.potion = latched.lockOn = latched.blockPressed = false;
      return result;
    },
    setEnabled(value) {
      enabled = value === true;
      if (!enabled) {
        keys.clear();
        magicHeld = false;
        blockHeld = false;
        latched.attack = latched.dodge = latched.interact = latched.jump = latched.magicReleased = latched.pause = false;
        latched.stance = latched.potion = latched.lockOn = latched.blockPressed = false;
        if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      }
    },
    requestLock() {
      if (!lockUnavailable) tryLock();
    },
    get enabled() { return enabled; },
    get pointerLocked() { return pointerLocked; },
    setSensitivity(v) { camera.setSensitivity(v); }
  };
}
