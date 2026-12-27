import * as THREE from 'three';
import './arena.css';

import { createEngine } from './engine/scene.js';
import { describeGraphicsProfile } from './engine/graphics-quality.js';
import { createWorld } from './world/city.js';
import { createPlayer } from './player/avatar.js';
import { createTouchControls } from './camera/touch.js';
import { createSettingsStore, getBrowserStorage } from './ui/settings.js';
import { createMinimap } from './ui/minimap.js';
import { createJumpState, requestJump, stepJump, groundContact } from './physics/jump.js';
import { moveAndCollide, cameraClearDistance } from './physics/collide.js';

const host=document.querySelector('#scene');
const {scene,camera,renderer,composer,atmosphere,graphics}=createEngine(host);
const atmosphereSelect=document.querySelector('#atmosphere');
const { world, setRouteLighting } = createWorld(scene);
const sensitivity=document.querySelector('#sensitivity'),quality=document.querySelector('#quality');
const qualityStatus=document.querySelector('#quality-status');
function applyQuality(){const profile=graphics.apply(quality.value);qualityStatus.textContent=describeGraphicsProfile(profile);}
const player=createPlayer(scene),{avatar}=player;
const settingsStore=createSettingsStore(getBrowserStorage(),matchMedia('(prefers-reduced-motion: reduce)').matches);
const fields={sensitivity,quality,atmosphere:atmosphereSelect,skin:document.querySelector('#skin'),reducedMotion:document.querySelector('#reduced-motion')};
const settingsStatus=document.querySelector('#settings-status');
let reducedMotion=false,appliedPreferences=null;
function applyPreferences(value){
 for(const [key,field] of Object.entries(fields)){if(!field)continue;if(field.type==='checkbox')field.checked=value[key];else field.value=String(value[key]);}
 if(!appliedPreferences||appliedPreferences.quality!==value.quality)applyQuality();
 if (!appliedPreferences || appliedPreferences.atmosphere !== value.atmosphere) {
  atmosphere.apply(value.atmosphere);
  setRouteLighting(value.atmosphere);
 }
 if(!appliedPreferences||appliedPreferences.skin!==value.skin)player.setSkin(value.skin);
 reducedMotion=value.reducedMotion;appliedPreferences={...value};
}
applyPreferences(settingsStore.read());
for(const [key,field] of Object.entries(fields)){if(!field)continue;field.addEventListener('change',()=>{const value={...settingsStore.read(),[key]:field.type==='checkbox'?field.checked:key==='sensitivity'?Number(field.value):field.value};const persisted=settingsStore.write(value);applyPreferences(settingsStore.read());settingsStatus.textContent=persisted?'Preferências salvas neste navegador.':'Preferências aplicadas nesta sessão.';});}
document.querySelector('#reset-settings').addEventListener('click',()=>{const persisted=settingsStore.reset();applyPreferences(settingsStore.read());settingsStatus.textContent=persisted?'Preferências restauradas.':'Padrões restaurados nesta sessão.';});

const keys=new Set();let yaw=0,pitch=0,lastX=null,lastY=null,running=false;
let firstPerson=false,bobPhase=0,landPulse=0,camT=1;
const MIN_CAMERA_DISTANCE = 2.8;
const MAX_CAMERA_DISTANCE = 9;
const CAMERA_CLEARANCE = .16;
let cameraDistance = 5.2;
let jump=createJumpState();
const velocity=new THREE.Vector2();
// Padrão dos jogos: mouse para a direita gira para a direita, para cima olha para cima.
const rotate=(dx,dy)=>{yaw+=dx*Number(sensitivity.value);pitch=THREE.MathUtils.clamp(pitch-dy*Number(sensitivity.value),-1.5,1.5);};
function setCameraMode(fp){firstPerson=fp;avatar.visible=!fp;}
setCameraMode(false);
const touch=createTouchControls((dx, dy) => {
  if (running) rotate(dx, dy);
});
const touchActions = document.querySelector('#touch-actions');
const touchCrouchButton = document.querySelector('#touch-crouch');
const touchJumpButton = document.querySelector('#touch-jump');
let touchJumpPointer = null;
let touchCrouched = false;

function setTouchCrouched(value) {
  touchCrouched = value;
  touchCrouchButton.setAttribute('aria-pressed', String(value));
}

touchCrouchButton.addEventListener('click', () => {
  if (running) setTouchCrouched(!touchCrouched);
});

touchJumpButton.addEventListener('pointerdown', event => {
  if (!running || event.button !== 0 || touchJumpPointer !== null) return;
  touchJumpPointer = event.pointerId;
  touchJumpButton.setPointerCapture(event.pointerId);
  requestJump(jump);
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  touchJumpButton.addEventListener(name, event => {
    if (event.pointerId === touchJumpPointer) touchJumpPointer = null;
  });
}
touchJumpButton.addEventListener('click', event => {
  // Ativação por teclado ou tecnologia assistiva equivale a um toque curto.
  if (running && event.detail === 0) requestJump(jump);
});

const cameraNotice=document.querySelector('#camera-notice');
document.querySelector('.tip').append(' · Roda ou +/−: distância em 3ª pessoa · P: pausar');

function adjustCameraDistance(delta) {
  cameraDistance = THREE.MathUtils.clamp(cameraDistance + delta, MIN_CAMERA_DISTANCE, MAX_CAMERA_DISTANCE);
}

document.addEventListener('wheel', event => {
  if (!running || firstPerson || event.ctrlKey || event.metaKey || !event.deltaY) return;
  const canvas = renderer.domElement;
  if (event.target !== canvas && document.pointerLockElement !== canvas) return;
  event.preventDefault();
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? host.clientHeight : 1;
  const delta = THREE.MathUtils.clamp(event.deltaY * unit * .008, -.8, .8);
  adjustCameraDistance(delta);
}, { passive: false });
const modelInput=document.querySelector('#avatar-file'),modelStatus=document.querySelector('#avatar-status');
modelInput.addEventListener('change',async()=>{const file=modelInput.files[0];if(!file)return;modelStatus.textContent='Carregando personagem…';try{const result=await player.load(file);if(result){modelStatus.textContent='Personagem carregado · '+(result.walk?'caminhada: '+result.walk:'sem animação de caminhada reconhecida');document.querySelector('#flip-avatar').disabled=false;}}catch(err){modelStatus.textContent='Não foi possível carregar: '+err.message;}finally{modelInput.value='';}});
document.querySelector('#flip-avatar').onclick=()=>player.flip();
document.querySelector('#sample-avatar').onclick=async()=>{modelStatus.textContent='Carregando modelo de demonstração…';try{const result=await player.load('https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CesiumMan/glTF-Binary/CesiumMan.glb');if(result){modelStatus.textContent='Cesium Man · CC BY 4.0 · '+(result.walk?'animação: '+result.walk:'modelo importado');document.querySelector('#flip-avatar').disabled=false;}}catch{modelStatus.textContent='Modelo remoto indisponível. Importe o GLB localmente.';}};
function requestCamera(){if(document.pointerLockElement===renderer.domElement)return;try{const result=renderer.domElement.requestPointerLock?.();result?.catch?.(()=>{cameraNotice.textContent='Controle alternativo: mova o mouse sobre a cena';});}catch{cameraNotice.textContent='Controle alternativo: mova o mouse sobre a cena';}}
let cameraCaptured = false;
document.addEventListener('pointerlockchange', () => {
  const wasCaptured = cameraCaptured;
  cameraCaptured = document.pointerLockElement === renderer.domElement;
  cameraNotice.textContent = cameraCaptured ? 'Esc abre a pausa' : 'Clique para capturar o mouse';
  lastX = lastY = null;
  if (cameraCaptured && !running) document.exitPointerLock();
  if (wasCaptured && !cameraCaptured && running) pauseGame();
});
document.addEventListener('pointerlockerror',()=>{cameraNotice.textContent='Controle alternativo: mova o mouse sobre a cena';});
document.addEventListener('mousemove',e=>{if(!running)return;let dx=0,dy=0;if(document.pointerLockElement===renderer.domElement){dx=e.movementX;dy=e.movementY;}else if(e.target===renderer.domElement){if(lastX!==null){dx=e.clientX-lastX;dy=e.clientY-lastY;}lastX=e.clientX;lastY=e.clientY;}else{lastX=null;lastY=null;return;}rotate(dx,dy);});
window.addEventListener('keydown',e=>{
 const tag=e.target?.tagName;
 if(['INPUT','SELECT','BUTTON','TEXTAREA'].includes(tag))return;
 if (running && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey
     && (e.code === 'KeyP' || (e.code === 'Escape' && !cameraCaptured))) {
  e.preventDefault();
  pauseGame();
  return;
 }
 if(e.code==='KeyV'&&!e.repeat&&running){setCameraMode(!firstPerson);return;}
 if (running && !firstPerson && !e.ctrlKey && !e.metaKey && !e.altKey) {
  if (e.key === '+' || e.key === '=' || e.key === '-') {
   e.preventDefault();
   adjustCameraDistance(e.key === '-' ? .55 : -.55);
   return;
  }
 }
 if(running&&e.code==='Space'){e.preventDefault();if(!e.repeat)requestJump(jump);keys.add(e.code);return;}
 if(running&&['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','ControlLeft','KeyC'].includes(e.code)){e.preventDefault();keys.add(e.code);}
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur', () => {
  keys.clear();
  touchJumpPointer = null;
});
renderer.domElement.addEventListener('click',()=>{if(running)requestCamera();});

const move=new THREE.Vector3(),eye=new THREE.Vector3(),lookDir=new THREE.Vector3(),camTarget=new THREE.Vector3(),camAnchor=new THREE.Vector3(),camDesired=new THREE.Vector3();
const WALK_SPEED=5.8,RUN_SPEED=10.5,CROUCH_SPEED=3,ACCEL=26,DECEL=20,AIR_ACCEL=7,AIR_DECEL=2;
let crouchBlend=0;

function updatePlayer(dt){
 const forward=touch.y+(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0);
 const right=touch.x+(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0);
 move.set(Math.sin(yaw)*forward+Math.cos(yaw)*right,0,-Math.cos(yaw)*forward+Math.sin(yaw)*right);
 const crouching=running && (touchCrouched || keys.has('ControlLeft') || keys.has('KeyC'));
 crouchBlend+=((crouching?1:0)-crouchBlend)*Math.min(1,dt*12);
 const active=running&&move.lengthSq()>0;
 const target=crouching?CROUCH_SPEED:(keys.has('ShiftLeft')?RUN_SPEED:WALK_SPEED);
 if(active)move.normalize();else move.set(0,0,0);
 // Aceleração e inércia suavizam partida, parada e mudança de direção.
 // No ar o controle é mais fraco; sem input o momentum se mantém.
 const rate=jump.grounded?(active?ACCEL:DECEL):(active?AIR_ACCEL:AIR_DECEL);
 const k=1-Math.exp(-dt*rate);
 velocity.x+=(move.x*(active?target:0)-velocity.x)*k;
 velocity.y+=(move.z*(active?target:0)-velocity.y)*k;
 if(Math.abs(velocity.x)<.02)velocity.x=0;if(Math.abs(velocity.y)<.02)velocity.y=0;
 // Pulo com coyote time, buffer e altura variável (physics/jump.js).
 stepJump(jump, dt, touchJumpPointer !== null || keys.has('Space'));
 avatar.position.y+=jump.v*dt;
 if(avatar.position.y<=0){avatar.position.y=0;if(groundContact(jump))landPulse=1;}
 landPulse*=Math.exp(-dt*10);
 const res=moveAndCollide(avatar.position.x,avatar.position.z,velocity.x*dt,velocity.y*dt,world);
 avatar.position.x=res.x;avatar.position.z=res.z;
 if(res.hitX)velocity.x=0;if(res.hitZ)velocity.y=0;
 const speedNow=Math.hypot(velocity.x,velocity.y),moving=speedNow>.15;
 if(moving){
  const heading=Math.atan2(-velocity.x,-velocity.y);
  let delta=heading-avatar.rotation.y;
  delta=Math.atan2(Math.sin(delta),Math.cos(delta));
  avatar.rotation.y+=delta*(1-Math.exp(-dt*18));
  bobPhase+=dt*speedNow*.9;
 }
 player.animate(dt,moving,Math.min(speedNow/RUN_SPEED,1),crouchBlend);
 updateCamera(dt,moving,speedNow);
}

function clearCameraFraction(position) {
  return cameraClearDistance(camAnchor, position, world, {
    eyeY: Math.min(camAnchor.y, position.y) - CAMERA_CLEARANCE,
    minDist: 0,
    radius: CAMERA_CLEARANCE
  });
}

function updateCamera(dt,moving,speedNow){
 const p=avatar.position;
 const cosP=Math.cos(pitch),sinP=Math.sin(pitch);
 lookDir.set(Math.sin(yaw)*cosP,sinP,-Math.cos(yaw)*cosP);
 if(firstPerson){
  const bob=(moving&&!reducedMotion)?Math.sin(bobPhase*2)*.03*Math.min(speedNow/RUN_SPEED,1):0;
  const land=reducedMotion?0:.06*landPulse;
  camera.position.set(p.x,p.y+1.72-.62*crouchBlend+bob-land,p.z);
  camTarget.copy(camera.position).add(lookDir);
  camera.lookAt(camTarget);
 }else{
  // Câmera sobre o ombro: o personagem fica deslocado para o lado,
  // fora da mira central. Mouse p/ cima olha p/ cima (padrão dos jogos).
  const rightX=Math.cos(yaw),rightZ=Math.sin(yaw);
  const shoulder=.75,dist=cameraDistance,pivotY=p.y+1.45-.5*crouchBlend;
  camDesired.set(
   p.x-lookDir.x*dist+rightX*shoulder,
   Math.max(p.y+.5,pivotY-lookDir.y*dist+.35),
   p.z-lookDir.z*dist+rightZ*shoulder
  );
  // Encurta a câmera antes de um obstáculo (entra rápido, sai suave).
  camAnchor.set(p.x,pivotY+.35,p.z);
  const t=clearCameraFraction(camDesired);
  camT=t<camT?t:camT+(t-camT)*(1-Math.exp(-dt*12));
  eye.lerpVectors(camAnchor,camDesired,camT);
  eye.y-=reducedMotion?0:.06*landPulse;
  camera.position.lerp(eye,1-Math.exp(-dt*15));
  // A posição suavizada também precisa ficar no lado livre do obstáculo.
  camera.position.lerp(camAnchor, 1 - clearCameraFraction(camera.position));
  camTarget.set(
   p.x+lookDir.x*3+rightX*shoulder,
   pivotY+lookDir.y*3+.35,
   p.z+lookDir.z*3+rightZ*shoulder
  );
  camera.lookAt(camTarget);
 }
}

const startButton = document.querySelector('#start');
const overlay = document.querySelector('#overlay');
const menuTitle = document.querySelector('#title');
const menuMessage = document.querySelector('#message');
const pauseButton = document.createElement('button');
pauseButton.type = 'button';
pauseButton.className = 'pause-button';
pauseButton.textContent = '⏸';
pauseButton.setAttribute('aria-label', 'Pausar exploração');
pauseButton.setAttribute('aria-controls', 'overlay');
pauseButton.hidden = true;
document.querySelector('.hud').append(pauseButton);

const resumeButton = document.createElement('button');
resumeButton.type = 'button';
resumeButton.id = 'resume';
resumeButton.textContent = 'Continuar exploração';
resumeButton.hidden = true;
startButton.before(resumeButton);

const mapPanel = document.createElement('div');
mapPanel.className = 'map-panel';
mapPanel.hidden = true;
const mapLabel = document.createElement('small');
mapLabel.textContent = 'Mapa da arena';
mapLabel.setAttribute('aria-hidden', 'true');
const mapCanvas = document.createElement('canvas');
mapCanvas.width = mapCanvas.height = 240;
mapCanvas.setAttribute('role', 'img');
mapCanvas.setAttribute('aria-label', 'Mapa da arena com norte fixo. A seta indica sua posição e a direção da câmera.');
mapPanel.append(mapLabel, mapCanvas);
document.querySelector('#arena').append(mapPanel);

const mapSize = world.half * 2;
const drawMap = createMinimap(mapCanvas, {
  size: mapSize,
  roads: [
    { x: 0, z: 0, w: mapSize, d: 4.8 },
    { x: 0, z: 0, w: 4.8, d: mapSize }
  ],
  landmarks: [{ x: 0, z: 0, w: 10.9, d: 10.9 }],
  buildings: [
    ...world.boxes.map(({ x, z, halfW, halfD }) => ({ x, z, w: halfW * 2, d: halfD * 2 })),
    ...world.circles.map(({ x, z, radius }) => ({ x, z, w: radius * 2, d: radius * 2 }))
  ]
});
const mapTargets = [];

let hasStarted = false;
function resumeGame() {
  hasStarted = running = true;
  overlay.hidden = true;
  pauseButton.hidden = false;
  mapPanel.hidden = false;
  touchActions.hidden = false;
  touch.x = touch.y = 0;
  renderer.domElement.tabIndex = 0;
  renderer.domElement.focus({ preventScroll: true });
  if (!matchMedia('(pointer: coarse)').matches) requestCamera();
}

function pauseGame() {
  if (!running) return;
  running = false;
  keys.clear();
  velocity.set(0, 0);
  touch.x = touch.y = 0;
  document.querySelector('#touch-knob').style.removeProperty('transform');
  if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
  pauseButton.hidden = true;
  mapPanel.hidden = true;
  touchActions.hidden = true;
  touchJumpPointer = null;
  overlay.hidden = false;
  menuTitle.textContent = 'Exploração pausada';
  menuMessage.textContent = 'Ajuste suas preferências e continue de onde parou.';
  startButton.textContent = 'Reiniciar testes';
  resumeButton.hidden = false;
  resumeButton.focus();
}

pauseButton.addEventListener('click', pauseGame);
resumeButton.addEventListener('click', resumeGame);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseGame();
});
startButton.onclick = () => {
  avatar.position.set(0, 0, 6);
  avatar.rotation.y = Math.PI;
  yaw = pitch = 0;
  velocity.set(0, 0);
  jump = createJumpState();
  crouchBlend = bobPhase = landPulse = 0;
  camT = 1;
  setTouchCrouched(false);
  keys.clear();
  resumeGame();
};
function resize(){const w=host.clientWidth,h=host.clientHeight;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);composer.setSize(w,h);}
new ResizeObserver(resize).observe(host);resize();
const clock=new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .05);
  if (running || !hasStarted) updatePlayer(dt);
  if (running) drawMap(avatar.position, yaw, mapTargets);
  atmosphere.update();
  composer.render();
});
