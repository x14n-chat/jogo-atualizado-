import * as THREE from 'three';
import { cameraClearDistance } from '../physics/collide.js';

// Câmera em terceira pessoa: mouse/arraste gira, paredes encurtam a distância.
export function createEcosCamera(camera, world) {
  let yaw = 0;
  let pitch = -.22;
  let sensitivity = .0024;
  let reduced = false;
  let shake = 0;
  let shakeSeed = Math.random() * 10;
  let camT = 1;
  let lockTarget = null;
  let zoomBoost = 0;

  const lookDir = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const anchor = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const target = new THREE.Vector3();
  const shoulder = .55;
  const dist = 5.4;

  function update(dt, pos) {
    if (lockTarget) {
      const dx = lockTarget.x - pos.x;
      const dz = lockTarget.z - pos.z;
      const wantYaw = Math.atan2(dx, -dz);
      const diff = Math.atan2(Math.sin(wantYaw - yaw), Math.cos(wantYaw - yaw));
      yaw += diff * (1 - Math.exp(-dt * 9));
      pitch += (-.18 - pitch) * (1 - Math.exp(-dt * 6));
    }
    const curDist = Math.max(3.6, dist - zoomBoost * 1.45);
    zoomBoost = Math.max(0, zoomBoost - dt * 0.48);

    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    lookDir.set(Math.sin(yaw) * cosP, sinP, -Math.cos(yaw) * cosP);
    const baseY = pos.gy ?? 0;
    const pivotY = 1.5;
    anchor.set(pos.x, baseY + pivotY + .3, pos.z);
    const rightX = Math.cos(yaw), rightZ = Math.sin(yaw);
    desired.set(
      pos.x - lookDir.x * curDist + rightX * shoulder,
      baseY + Math.max(.6, pivotY - lookDir.y * curDist + .45),
      pos.z - lookDir.z * curDist + rightZ * shoulder
    );
    const t = cameraClearDistance(anchor, desired, world, { eyeY: desired.y });
    camT = t < camT ? t : camT + (t - camT) * (1 - Math.exp(-dt * 10));
    eye.lerpVectors(anchor, desired, camT);
    camera.position.lerp(eye, 1 - Math.exp(-dt * 15));
    if (lockTarget) {
      target.set(
        (pos.x + lockTarget.x * 1.35) / 2.35,
        baseY + pivotY + .25,
        (pos.z + lockTarget.z * 1.35) / 2.35
      );
    } else {
      target.set(
        pos.x + lookDir.x * 2.6 + rightX * shoulder,
        baseY + pivotY + lookDir.y * 2.6 + .3,
        pos.z + lookDir.z * 2.6 + rightZ * shoulder
      );
    }
    camera.lookAt(target);
    if (shake > .002 && !reduced) {
      shakeSeed += dt * 60;
      camera.position.x += (Math.sin(shakeSeed * 1.7) + Math.sin(shakeSeed * .73)) * shake * .055;
      camera.position.y += Math.cos(shakeSeed * 1.3) * shake * .05;
    }
    shake *= Math.exp(-dt * 7);
  }

  function look(dx, dy) {
    if (lockTarget) return;
    yaw += dx * sensitivity;
    pitch = Math.max(-.95, Math.min(.55, pitch - dy * sensitivity));
  }

  function snap(pos) {
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    lookDir.set(Math.sin(yaw) * cosP, sinP, -Math.cos(yaw) * cosP);
    const baseY = pos.gy ?? 0;
    camera.position.set(
      pos.x - lookDir.x * dist,
      baseY + Math.max(.6, 1.5 - lookDir.y * dist + .45),
      pos.z - lookDir.z * dist
    );
    camera.lookAt(pos.x + lookDir.x * 2.6, baseY + 1.8, pos.z + lookDir.z * 2.6);
    camT = 1;
  }

  return {
    update,
    look,
    snap,
    setLockTarget(t) { lockTarget = t; },
    get lockTarget() { return lockTarget; },
    pulseZoom(v = 1) { if (!reduced) zoomBoost = Math.min(1.2, Math.max(zoomBoost, v)); },
    addShake(v) { shake = Math.min(1.2, shake + v); },
    setSensitivity(v) { sensitivity = Math.max(.0008, Math.min(.006, v)); },
    setReduced(v) { reduced = v === true; },
    get yaw() { return yaw; },
    setYaw(v) { yaw = v; },
    get pitch() { return pitch; },
    setPitch(v) { pitch = Math.max(-.95, Math.min(.55, v)); },
    forward() { return { x: Math.sin(yaw), z: -Math.cos(yaw) }; },
    right() { return { x: Math.cos(yaw), z: Math.sin(yaw) }; }
  };
}
