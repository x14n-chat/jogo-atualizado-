import { createEngine } from '../engine/scene.js';
import { createPlayer } from './avatar.js';
import { getBrowserStorage } from '../ui/settings.js';
import { createTerrestrialWorld, CHECKPOINT, ENEMY_SPAWNS, facingTowardVillage } from './terrestrial.js';
import { VESPERA } from './earth-layout.js';
import { createEarthMaps } from './earth-map.js';
import { VILLAGE, groundHeightAt } from './terrain.js';
import { createEcosCamera } from './camera.js';
import { createEcosInput } from './input.js';
import { createEffects } from './effects.js';
import { createWeather } from './weather.js';
import { createQuestsAndPickups } from './quests.js';
import { createEnemyManager } from './enemies.js';
import { createBossEncounter } from './boss.js';
import { createPlayerController } from './player-controller.js';
import { createEcosAudio } from './audio.js';
import { createEcosUI } from './ui.js';
import { createEcosSettingsStore, normalizeEcosSettings } from './settings.js';
import { createEcosSave } from './save.js';
import { VITALS } from './logic/player.js';
import { Vector3 } from 'three';
import {
  createProgress, collectEcho, activateSymbol, addDiscovery, hasEcho,
  optionalEchoCount, ECHO_DEFS, DISCOVERY_DEFS
} from './logic/progress.js';

const TIME_PRESETS = { dawn: 6.2, day: 12, golden: 17.8, night: 0.5 };
// Ciclo completo de 24 horas em ~24 minutos reais (antes: ~2,8 min).
const DAY_HOURS_PER_SECOND = 24 / 1440;
const DISCOVERY_MAP_NAMES = {
  vale: 'Vila do Vale',
  campos: 'Moinho',
  bosque: 'Bosque dos Sinos',
  colina: 'Colina da Travessia',
  lago: 'Lago dos Juncos',
  povoado: 'Povoado do Sul',
  vespera: 'Véspera',
  sanctuary: 'Santuário',
  desert: 'Sol de Âmbar',
  coast: 'Costa de Baía Clara',
  forest: 'Copa Verde',
  volcanic: 'Cratera'
};

const DISTRICT_NAMES = {
  vale: 'VILA DO VALE', campos: 'CAMPOS DO MOINHO', bosque: 'BOSQUE DOS SINOS',
  rio: 'RIO DE VIDRO', colina: 'COLINA DA TRAVESSIA', lago: 'BEIRA DO LAGO',
  campo: 'PLANÍCIE DE AURORA', povoado: 'POVOADO DA ESTRADA',
  vespera: 'VÉSPERA', sanctuary: 'SANTUÁRIO DA AURORA',
  desert: 'SOL DE ÂMBAR · DESERTO', coast: 'BAÍA CLARA · PRAIA',
  forest: 'COPA VERDE · FLORESTA', volcanic: 'BRASA NEGRA · VULCÃO'
};

const host = document.querySelector('#scene');
const { scene, camera, renderer, composer, atmosphere, graphics, sun } = createEngine(host);
// Ecos atualiza as sombras da luz direcional no próprio laço de renderização.
sun.shadow.autoUpdate = false;
atmosphere.apply('day');
const sunOffset = sun.position.clone();
scene.add(sun.target);

camera.near = 0.35;
camera.far = 560;
camera.updateProjectionMatrix();
scene.fog.near = 58;
scene.fog.far = 144;

const storage = getBrowserStorage();
const settingsStore = createEcosSettingsStore(storage);
const saveStore = createEcosSave(storage);
const isTouch = matchMedia('(pointer: coarse)').matches;
const maps = createEarthMaps(document.querySelector('#minimap'), document.querySelector('#area-map-canvas'));
let mapView = 'region';
let mapFromGame = false;
let mapShowFog = true;
const mapTooltipEl = document.querySelector('#area-map-tooltip');
const mapClearPinBtn = document.querySelector('#btn-map-clear-pin');
const mapFogBtn = document.querySelector('#btn-map-fog');
const hudWaypointEl = document.querySelector('#hud-waypoint');

const worldApi = createTerrestrialWorld(scene);
const world = worldApi.world;
const effects = createEffects(scene, {
  heightAt: (x, z) => world.ground.waterAt(x, z) ?? world.ground.heightAt(x, z)
});
const weather = createWeather(scene);
const audio = createEcosAudio();
const cam = createEcosCamera(camera, world);
const player = createPlayer(scene, { fantasy: true });
const enemies = createEnemyManager(scene, world, effects, audio);
const input = createEcosInput(renderer.domElement, cam);
const projVec = new Vector3();

const quests = createQuestsAndPickups(scene, (x, z) => world.ground.heightAt(x, z), {
  onToast: (msg, dur) => ui.toast(msg, dur),
  onPotion: (n) => pc.addPotions(n),
  onBonus: (b) => {
    pc.applyBonuses({ hpBonus: b.maxHpBonus, energyBonus: b.maxEnergyBonus, regenBonus: b.energyRegenMult });
    updateHud(0);
  },
  effects,
  audio
});

function projectToScreen(wx, wy, wz) {
  projVec.set(wx, wy, wz).project(camera);
  if (projVec.z < -1 || projVec.z > 1) return null;
  const w = host.clientWidth || window.innerWidth;
  const h = host.clientHeight || window.innerHeight;
  const sx = (projVec.x * 0.5 + 0.5) * w;
  const sy = (-projVec.y * 0.5 + 0.5) * h;
  if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) return null;
  return { sx, sy };
}

enemies.setCallbacks({
  onHit({ dmg, crit, label, x, y, z }) {
    const p = projectToScreen(x, y, z);
    if (p) ui.spawnDamageNumber(p.sx, p.sy, label || String(dmg), crit ? 'crit' : '');
  },
  onKill({ x, z }) {
    quests.onKill();
    if (Math.random() < 0.45) quests.spawnDrop(x, z);
  }
});

// --- Estado do jogo --------------------------------------------------------
let mode = 'menu';
function setMode(next) {
  mode = next;
  if (document.body) document.body.dataset.mode = next;
}
setMode('menu');
let progress = createProgress();
let settings = normalizeEcosSettings(settingsStore.read());
let best = saveStore.read()?.best || null;
let runTime = 0;
let runCheckpoint = null;
let checkpointReached = false;
let runCompleted = false;
let bossStarted = false;
let bossBarShown = false;
let victoryPending = false;
let victoryStats = null;
let cinematic = null;
let dialogOpen = false;
let deathT = 0;
let hudT = 0;
let menuT = 0;
let currentDistrict = '';
let objectiveText = '';
let promptText = null;
let magicHintShown = false;
let lastFrame = 0;
let dayHour = 11.5;
let photoActive = false;
let photoPrevMode = 'playing';
let photoPrevFov = camera.fov;
let photoState = { yaw: 0, pitch: 0.25, dist: 11, target: new Vector3(), dragging: false, lastX: 0, lastY: 0, keys: new Set() };
const visitedDistricts = new Set(['vale']);
const npcLineIdx = new Map();

const ui = createEcosUI({
  onNew: startNewGame,
  onContinue: continueGame,
  onPauseRequest: pauseGame,
  onMapOpen: openAreaMap,
  onMapClose: closeAreaMap,
  onMapView: drawAreaMap,
  onPhotoToggle: togglePhotoMode,
  onPhotoHour: (h) => {
    dayHour = h;
    atmosphere.setTimeOfDay(h);
    sunOffset.copy(sun.position);
    worldApi.setNight?.(atmosphere.nightFactor);
    sunShadowDirty = true;
    forceRender = true;
  },
  onPhotoFov: (fov) => {
    camera.fov = fov;
    camera.updateProjectionMatrix();
    forceRender = true;
  },
  onPhotoCapture: capturePhoto,
  onResume: resumeGame,
  onQuit: quitToMenu,
  onRetry: retryFromCheckpoint,
  onReplay: startNewGame,
  onDialogClose: () => {
    dialogOpen = false;
    document.activeElement?.blur?.();
    if (mode === 'playing') {
      input.setEnabled(true);
      if (!isTouch) input.requestLock();
    }
  },
  onSettingsChange: (values) => {
    const changingCharacter = values.character && values.character !== loadedCharacter;
    applySettings(values);
    ui.setSettingsStatus(changingCharacter
      ? 'Carregando personagem…'
      : 'Preferências salvas neste navegador.');
  },
  onSettingsOpen: () => ui.setSettingsValues(settings),
  onSettingsClosed: () => {}
});

const boss = createBossEncounter(worldApi.bossRoot, worldApi, effects, audio, {
  onBlocked() { ui.toast('O escudo reflete os golpes. Ative os três pedestais.', 2000); },
  onPhase() {
    ui.toast('Fase II — os anéis se abrem e um escudo protege o núcleo.', 3000);
    ui.subtitle('Os pedestais da arena brilham em âmbar. Ative os três — a Luz carregada também os acorda.', 5200);
    effects.pulse({ x: worldApi.bossCore.x, z: worldApi.bossCore.z, y: .1, r0: 2, r1: 14, dur: .8, color: 0xffc36b, opacity: .6 });
  },
  onPedestal(index, count) { ui.toast(`Pedestal ativado · ${count}/3`, 1700); },
  onShieldDown() {
    ui.toast('Escudo rompido! Acerte o núcleo.', 2600);
    ui.subtitle('A Bússola abre o coração. Golpeie o núcleo!', 3400);
  },
  onVictory() { victoryPending = true; }
});

const pc = createPlayerController({ world, camera: cam, player, effects, audio });

// Personagens jogáveis: os povos do Fantasy Races Kit usam o mesmo esqueleto
// universal da UAL, então os clipes (caminhada, corrida, pulo e os três golpes
// da Lâmina) tocam direto. Se o GLB falhar, o corpo procedural continua valendo.
const CHARACTER_MODELS = {
  ranger: '/models/hero/Female_Ranger.gltf',
  elfo: '/models/races/Elf_Male.glb'
};
const ANIM_LIBRARIES = ['/models/hero/ual1.glb', '/models/hero/ual2.glb'];
let loadedCharacter = null;
let characterLoadPromise = Promise.resolve();
let loadingRunToken = 0;

function loadCharacter(id = settings.character) {
  const targetId = CHARACTER_MODELS[id] ? id : 'ranger';
  loadedCharacter = targetId;
  characterLoadPromise = player.load(CHARACTER_MODELS[targetId], ANIM_LIBRARIES)
    .then((result) => {
      ui.setSettingsStatus(result ? 'Personagem pronto.' : '');
      return result;
    })
    .catch((err) => {
      console.warn(`Personagem ${targetId} falhou; tentando modelo alternativo.`, err);
      const fallbackId = targetId === 'ranger' ? 'elfo' : 'ranger';
      loadedCharacter = fallbackId;
      return player.load(CHARACTER_MODELS[fallbackId], ANIM_LIBRARIES)
        .then((res) => {
          ui.setSettingsStatus(res ? 'Personagem pronto.' : '');
          return res;
        })
        .catch(() => {
          ui.setSettingsStatus('Não foi possível carregar este personagem — usando o corpo padrão.');
        });
    });
  return characterLoadPromise;
}
loadCharacter();

// --- Ajustes ---------------------------------------------------------------
function applySettings(value) {
  settings = normalizeEcosSettings(value);
  settingsStore.write(settings);
  cam.setSensitivity(settings.sensitivity);
  cam.setReduced(settings.reduced);
  effects.setReduced(settings.reduced);
  weather.setReduced(settings.reduced);
  enemies.setDifficulty(settings.difficulty);
  pc.setDifficulty(settings.difficulty);
  pc.setStaminaEnabled(settings.staminaEnabled);
  if (settings.timeCycle && settings.timeCycle !== 'auto') {
    dayHour = TIME_PRESETS[settings.timeCycle] ?? 12;
  }
  atmosphere.setTimeOfDay(dayHour);
  sunOffset.copy(sun.position);
  worldApi.setNight?.(atmosphere.nightFactor);
  audio.setMusic(settings.music);
  audio.setSfx(settings.sfx);
  player.setSwordCarry(settings.swordCarry);
  audio.setMaster(1);
  graphics.apply(settings.quality);
  sunShadowDirty = true;
  forceRender = true;
  ui.applySettings(settings);
  if (settings.character !== loadedCharacter) loadCharacter(settings.character);
}

// --- Persistência ----------------------------------------------------------
function menuInfo() {
  const save = saveStore.read();
  return {
    hasSave: Boolean(save),
    best: save?.best || null,
    echoes: save?.progress.echoes.length || 0
  };
}

function persist() {
  saveStore.write({
    progress,
    checkpoint: runCheckpoint,
    worldLayout: 'earth',
    best: best || saveStore.read()?.best || null,
    completed: runCompleted
  });
}

function startNewGame() {
  best = saveStore.read()?.best || null;
  progress = createProgress();
  runCompleted = false;
  beginRun(worldApi.spawnGround, null);
}

function continueGame() {
  const saved = saveStore.read();
  if (!saved) { startNewGame(); return; }
  progress = saved.progress;
  best = saved.best || null;
  runCompleted = saved.completed;
  const checkpoint = saved.worldLayout === 'earth' ? saved.checkpoint : null;
  beginRun(checkpoint || worldApi.spawnGround, checkpoint);
}

function nextPaint() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

function waitWithTimeout(promise, ms) {
  return Promise.race([
    promise.catch(() => null),
    new Promise((resolve) => setTimeout(resolve, ms))
  ]);
}

async function beginRun(spawn, checkpoint) {
  const token = ++loadingRunToken;
  setMode('loading');
  input.setEnabled(false);
  ui.setCinematic(false);
  ui.clearSubtitle();
  ui.hideBoss();
  setPrompt(null);
  ui.showLoading('Preparando o terreno da Planície…', 8);
  await nextPaint();
  if (token !== loadingRunToken) return;

  worldApi.loadAround(spawn.x, spawn.z);
  worldApi.restore(progress);
  ui.updateLoading(26, 'Erguendo vilas, estradas e pontes…');
  await nextPaint();
  if (token !== loadingRunToken) return;

  enemies.reset();
  enemies.setDifficulty(settings.difficulty);
  enemies.spawnAll(ENEMY_SPAWNS);
  quests.reset();
  ui.updateLoading(48, 'Reunindo moradores e guardiões…');
  await nextPaint();
  if (token !== loadingRunToken) return;

  pc.applyBonuses({ hpBonus: 0, energyBonus: 0, regenBonus: 1 });
  pc.setDifficulty(settings.difficulty);
  pc.setStaminaEnabled(settings.staminaEnabled);
  cam.setLockTarget(null);
  boss.resetEncounter();
  const yaw = checkpoint ? 0 : facingTowardVillage(spawn);
  pc.reset(spawn.x, spawn.z, -yaw);
  cam.setYaw(yaw);
  cam.snap(pc.pos);
  player.setBladeForm(progress.form);
  player.avatar.visible = true;
  visitedDistricts.clear();
  visitedDistricts.add('vale');
  if (checkpoint) maps.markDiscovered('Véspera');

  runCheckpoint = checkpoint;
  checkpointReached = Boolean(checkpoint);
  bossStarted = false;
  bossBarShown = false;
  victoryPending = false;
  victoryStats = null;
  cinematic = null;
  dialogOpen = false;
  deathT = 0;
  hudT = 0;
  runTime = 0;
  objectiveText = '';
  currentDistrict = '';
  magicHintShown = false;
  ui.updateLoading(68, 'Despertando a personagem…');
  await nextPaint();
  if (token !== loadingRunToken) return;

  let charDone = false;
  const charWait = characterLoadPromise.finally(() => { charDone = true; });
  let waitPct = 68;
  const waitTick = setInterval(() => {
    if (charDone || token !== loadingRunToken) return;
    waitPct = Math.min(84, waitPct + 3);
    ui.updateLoading(waitPct, 'Despertando a personagem…');
  }, 180);
  await waitWithTimeout(charWait, 2400);
  clearInterval(waitTick);
  if (token !== loadingRunToken) return;

  ui.updateLoading(88, 'Ajustando luzes, atmosfera e sombras…');
  await nextPaint();
  if (token !== loadingRunToken) return;

  atmosphere.setTimeOfDay(dayHour);
  sunOffset.copy(sun.position);
  worldApi.setNight?.(atmosphere.nightFactor);
  atmosphere.update();
  worldApi.updateVisibility(camera, graphics.current?.shadows === true);
  syncSun(true);
  composer.render();

  ui.updateLoading(100, 'Entrando na Planície…');
  await new Promise((resolve) => setTimeout(resolve, 260));
  if (token !== loadingRunToken) return;

  ui.hideAllPanels();
  ui.closeDialog();
  document.activeElement?.blur?.();
  ui.showHud(true);
  ui.hideBoss();
  ui.setCinematic(false);
  ui.clearSubtitle();
  setPrompt(null);
  ui.hideLoading();

  setMode('playing');
  forceRender = true;
  input.setEnabled(true);
  if (!isTouch) input.requestLock();
  audio.start();
  audio.setPaused(false);
  audio.setMaster(1);
  audio.setMusic(settings.music);
  audio.setSfx(settings.sfx);
  updateDistrict(true);
  updateObjective();
  updateHud(.2);
  persist();

  ui.toast(isTouch
    ? 'Direcional para andar · Arraste à direita para olhar'
    : 'WASD mover · Shift correr · Espaço pular · C esquivar', 2800);
  ui.subtitle(checkpoint
    ? 'As ruas de Véspera levam ao Santuário pelo norte.'
    : 'Atravesse a ponte até a Vila do Vale. O Lago dos Juncos fica a sudoeste da praça.', 5200);
}

function pauseGame() {
  if (mode !== 'playing' || dialogOpen) return;
  setMode('paused');
  input.setEnabled(false);
  setPrompt(null);
  ui.showPause(progress);
  ui.renderQuests(quests.getSummary());
  ui.clearWorldOverlay();
  audio.setPaused(true);
}

function resumeGame() {
  if (mode !== 'paused') return;
  setMode('playing');
  ui.hideAllPanels();
  document.activeElement?.blur?.();
  ui.showHud(true);
  input.setEnabled(true);
  if (!isTouch) input.requestLock();
  audio.setPaused(false);
}

function areaTitle() {
  const key = worldApi.groundZoneAt(pc.x, pc.z);
  return DISTRICT_NAMES[key] || 'PLANÍCIE DE AURORA';
}

function mapEchoMarkers() {
  return worldApi.interactables
    .filter(it => it.kind === 'echo' && !hasEcho(progress, it.echoId))
    .map(it => ({ x: it.x, z: it.z, label: it.label }));
}

function mapQuestMarkers() {
  const seen = new Set();
  const out = [];
  for (const it of quests.interactables) {
    if (!it || typeof it.x !== 'number') continue;
    const key = `${Math.round(it.x / 10)},${Math.round(it.z / 10)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ x: it.x, z: it.z, title: it.label || 'Missão' });
  }
  return out;
}

function updateWaypointHud() {
  const wp = maps.getWaypoint();
  if (!wp) {
    if (hudWaypointEl) hudWaypointEl.hidden = true;
    if (mapClearPinBtn) mapClearPinBtn.hidden = true;
    return;
  }
  const dist = Math.hypot(wp.x - pc.x, wp.z - pc.z);
  if (dist < 10 && mode === 'playing') {
    maps.clearWaypoint();
    ui.toast('Você chegou ao pino marcado!', 1800);
    if (hudWaypointEl) hudWaypointEl.hidden = true;
    if (mapClearPinBtn) mapClearPinBtn.hidden = true;
    return;
  }
  const angle = Math.atan2(wp.x - pc.x, -(wp.z - pc.z));
  const dirs = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
  const dir = dirs[((Math.round((angle * 180 / Math.PI) / 45) % 8) + 8) % 8];
  if (hudWaypointEl) {
    hudWaypointEl.textContent = `⌖ ${Math.round(dist)}m ${dir}`;
    hudWaypointEl.hidden = false;
  }
  if (mapClearPinBtn) mapClearPinBtn.hidden = false;
}

function drawAreaMap(view = mapView) {
  if (mode !== 'map') return;
  mapView = view;
  if (mapFogBtn) mapFogBtn.setAttribute('aria-pressed', String(mapShowFog));
  if (mapClearPinBtn) mapClearPinBtn.hidden = !maps.getWaypoint();
  const inside = maps.drawFull(pc.pos, cam.yaw, view, {
    showFog: mapShowFog,
    echoes: mapEchoMarkers(),
    quests: mapQuestMarkers()
  });
  ui.setMapView(view, areaTitle(), inside);
}

const mapCanvasEl = document.querySelector('#area-map-canvas');
let mapDrag = null;

mapCanvasEl?.addEventListener('pointerdown', (e) => {
  if (mode !== 'map' || e.button !== 0) return;
  mapDrag = { x: e.clientX, y: e.clientY, moved: 0 };
  mapCanvasEl.classList.add('dragging');
  mapCanvasEl.setPointerCapture?.(e.pointerId);
});

mapCanvasEl?.addEventListener('pointermove', (e) => {
  if (mode !== 'map') return;
  const rect = mapCanvasEl.getBoundingClientRect();
  const lx = e.clientX - rect.left;
  const ly = e.clientY - rect.top;
  if (mapDrag) {
    const dx = e.clientX - mapDrag.x;
    const dy = e.clientY - mapDrag.y;
    mapDrag.moved += Math.hypot(dx, dy);
    mapDrag.x = e.clientX;
    mapDrag.y = e.clientY;
    maps.panBy(dx, dy);
    drawAreaMap(mapView);
    if (mapTooltipEl) mapTooltipEl.hidden = true;
    return;
  }
  const pin = maps.pickPlace(lx, ly);
  if (pin && mapTooltipEl) {
    const dist = Math.round(Math.hypot(pin.x - pc.x, pin.z - pc.z));
    const kindLabel = pin.type === 'town' ? 'Cidade'
      : pin.type === 'echo' ? 'Eco da Lâmina'
      : pin.type === 'quest' ? 'Objetivo de missão'
      : pin.type === 'interior' ? 'Interior visitável'
      : pin.type === 'landmark' ? 'Marco do horizonte'
      : pin.type === 'water' ? 'Água'
      : pin.type === 'lava' ? 'Vulcão' : 'Local';
    const sub = `${kindLabel} · ${dist}m${pin.fastTravel ? ' · clique para viajar' : ''}`;
    mapTooltipEl.textContent = pin.name;
    const small = document.createElement('small');
    small.textContent = sub;
    mapTooltipEl.appendChild(small);
    mapTooltipEl.style.left = `${Math.min(rect.width - 150, Math.max(8, lx))}px`;
    mapTooltipEl.style.top = `${Math.max(46, ly)}px`;
    mapTooltipEl.hidden = false;
  } else if (mapTooltipEl) {
    mapTooltipEl.hidden = true;
  }
});

mapCanvasEl?.addEventListener('pointerup', (e) => {
  if (!mapDrag) return;
  const wasClick = mapDrag.moved < 6;
  mapDrag = null;
  mapCanvasEl.classList.remove('dragging');
  if (!wasClick || mode !== 'map' || e.button !== 0) return;
  const rect = mapCanvasEl.getBoundingClientRect();
  const pin = maps.pickPlace(e.clientX - rect.left, e.clientY - rect.top);
  if (!pin || !pin.fastTravel) return;
  pc.teleport(pin.x, pin.z);
  worldApi.loadAround(pin.x, pin.z);
  cam.snap(pc.pos);
  cam.setLockTarget(null);
  audio.play('teleport');
  effects.burst(pin.x, pc.groundY + 1.1, pin.z, 0x86f5ff, 22);
  mapFromGame = true;
  closeAreaMap();
  updateDistrict(true);
  ui.toast(`Viagem rápida: ${pin.name}`, 2400);
  ui.flashScreen('cyan');
});

mapCanvasEl?.addEventListener('pointerleave', () => {
  mapDrag = null;
  mapCanvasEl.classList.remove('dragging');
  if (mapTooltipEl) mapTooltipEl.hidden = true;
});

mapCanvasEl?.addEventListener('wheel', (e) => {
  if (mode !== 'map') return;
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
  maps.setZoom(maps.zoom * factor);
  drawAreaMap(mapView);
}, { passive: false });

mapCanvasEl?.addEventListener('contextmenu', (e) => {
  if (mode !== 'map') return;
  e.preventDefault();
  const rect = mapCanvasEl.getBoundingClientRect();
  const worldPt = maps.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
  if (!worldPt) return;
  maps.setWaypoint(worldPt.x, worldPt.z);
  audio.play('interact');
  updateWaypointHud();
  drawAreaMap(mapView);
  ui.toast('Pino de destino marcado no mapa.', 1700);
});

mapCanvasEl?.addEventListener('dblclick', () => {
  if (mode !== 'map') return;
  maps.resetView();
  drawAreaMap(mapView);
});

document.querySelector('#btn-map-zoom-in')?.addEventListener('click', () => {
  maps.setZoom(maps.zoom * 1.28);
  drawAreaMap(mapView);
});
document.querySelector('#btn-map-zoom-out')?.addEventListener('click', () => {
  maps.setZoom(maps.zoom / 1.28);
  drawAreaMap(mapView);
});
document.querySelector('#btn-map-center')?.addEventListener('click', () => {
  maps.resetView();
  drawAreaMap(mapView);
});
mapFogBtn?.addEventListener('click', () => {
  mapShowFog = !mapShowFog;
  drawAreaMap(mapView);
});
mapClearPinBtn?.addEventListener('click', () => {
  maps.clearWaypoint();
  updateWaypointHud();
  drawAreaMap(mapView);
});

function togglePhotoMode() {
  if (photoActive) {
    photoActive = false;
    setMode(photoPrevMode);
    camera.fov = photoPrevFov;
    camera.updateProjectionMatrix();
    ui.hidePhotoMode();
    if (mode === 'playing') {
      ui.showHud(true);
      input.setEnabled(true);
    }
    photoState.keys.clear();
    photoState.dragging = false;
    forceRender = true;
    return;
  }
  if (mode !== 'playing' || dialogOpen) return;
  photoActive = true;
  photoPrevMode = mode;
  photoPrevFov = camera.fov;
  setMode('photo');
  input.setEnabled(false);
  if (document.pointerLockElement) document.exitPointerLock?.();
  ui.showHud(false);
  ui.clearWorldOverlay();
  setPrompt(null);
  photoState.target.set(pc.x, pc.groundY + 1.6, pc.z);
  photoState.yaw = cam.yaw;
  photoState.pitch = 0.24;
  photoState.dist = 9.5;
  photoState.keys.clear();
  ui.showPhotoMode(dayHour, camera.fov);
  forceRender = true;
}

function capturePhoto() {
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  const link = document.createElement('a');
  link.download = `ecos-da-lamina-${Date.now()}.png`;
  link.href = url;
  link.click();
  audio.play('interact');
  ui.toast('Foto salva em PNG!', 2000);
}

function updatePhotoCamera(dt) {
  const moveSpeed = 12 * dt;
  const fwdX = -Math.sin(photoState.yaw);
  const fwdZ = -Math.cos(photoState.yaw);
  const rightX = Math.cos(photoState.yaw);
  const rightZ = -Math.sin(photoState.yaw);
  if (photoState.keys.has('KeyW')) { photoState.target.x += fwdX * moveSpeed; photoState.target.z += fwdZ * moveSpeed; }
  if (photoState.keys.has('KeyS')) { photoState.target.x -= fwdX * moveSpeed; photoState.target.z -= fwdZ * moveSpeed; }
  if (photoState.keys.has('KeyA')) { photoState.target.x -= rightX * moveSpeed; photoState.target.z -= rightZ * moveSpeed; }
  if (photoState.keys.has('KeyD')) { photoState.target.x += rightX * moveSpeed; photoState.target.z += rightZ * moveSpeed; }
  if (photoState.keys.has('KeyE')) photoState.target.y += moveSpeed * 0.7;
  if (photoState.keys.has('KeyQ')) photoState.target.y -= moveSpeed * 0.7;
  const cp = Math.cos(photoState.pitch);
  camera.position.set(
    photoState.target.x + Math.sin(photoState.yaw) * cp * photoState.dist,
    photoState.target.y + Math.sin(photoState.pitch) * photoState.dist,
    photoState.target.z + Math.cos(photoState.yaw) * cp * photoState.dist
  );
  camera.lookAt(photoState.target);
}

function openAreaMap() {
  if (dialogOpen || pc.dead || (mode !== 'playing' && (mode !== 'paused' || !ui.pauseVisible))) return;
  mapFromGame = mode === 'playing';
  if (mapFromGame) pauseGame();
  setMode('map');
  ui.showHud(false);
  ui.showMap(areaTitle(), mapFromGame);
  drawAreaMap('region');
}

function closeAreaMap() {
  if (mode !== 'map') return;
  setMode('paused');
  ui.hideAllPanels();
  if (mapFromGame) resumeGame();
  else {
    ui.showHud(true);
    ui.showPause(progress, true);
  }
}

function enterDeath() {
  setMode('dead');
  input.setEnabled(false);
  setPrompt(null);
  ui.hideBoss();
  ui.clearSubtitle();
  audio.setPaused(true);
  ui.showDeath(runCheckpoint
    ? 'Volte ao marco de Véspera. Seus ecos e descobertas permanecem.'
    : 'Volte à estrada da Planície. Seus ecos e descobertas permanecem.');
}

function retryFromCheckpoint() {
  runCompleted = false;
  beginRun(runCheckpoint || worldApi.spawnGround, runCheckpoint);
}

function quitToMenu() {
  loadingRunToken++;
  if (mode !== 'menu' && mode !== 'loading') persist();
  enemies.reset();
  boss.resetEncounter();
  player.avatar.visible = false;
  setMode('menu');
  input.setEnabled(false);
  ui.hideAllPanels();
  ui.hideLoading(true);
  ui.showHud(false);
  ui.hideBoss();
  ui.clearSubtitle();
  setPrompt(null);
  ui.setCinematic(false);
  ui.showMenu(menuInfo());
  audio.setPaused(false);
  audio.setLayer('ambient');
  menuT = 0;
}

// --- Fim da fase -----------------------------------------------------------
function beginEnding() {
  victoryPending = false;
  cinematic = null;
  setMode('ending');
  input.setEnabled(false);
  setPrompt(null);
  ui.hideBoss();
  ui.clearSubtitle();
  progress.bossDown = true;
  runCompleted = true;

  const optional = optionalEchoCount(progress);
  const prevBest = saveStore.read()?.best || best || null;
  const newBest = !prevBest || runTime < prevBest.time;
  best = newBest
    ? { time: runTime, echoes: progress.echoes.length, optional, discoveries: progress.discoveries.length }
    : prevBest;
  victoryStats = {
    time: runTime,
    echoes: progress.echoes.length,
    optional,
    discoveries: progress.discoveries.length,
    newBest,
    best
  };
  saveStore.write({ progress, checkpoint: runCheckpoint, worldLayout: 'earth', best, completed: true });

  cinematic = { t: 0, dur: 6.4 };
  ui.setCinematic(true);
  ui.subtitle('A Bússola reencontra o norte. Véspera respira.', 4200);
}

function finishEnding() {
  if (!cinematic) return;
  cinematic = null;
  ui.setCinematic(false);
  setMode('victory');
  ui.showVictory(victoryStats);
}

// --- Câmera do menu --------------------------------------------------------
function updateMenuCamera(t) {
  const a = .55 + Math.sin(t * .05) * .4;
  const r = 29;
  worldApi.loadAround(VILLAGE.x, VILLAGE.z);
  const y = groundHeightAt(VILLAGE.x, VILLAGE.z);
  camera.position.set(VILLAGE.x + Math.sin(a) * r, y + 9.5, VILLAGE.z + Math.cos(a) * r);
  camera.lookAt(VILLAGE.x, y + 1.9, VILLAGE.z);
}

function updateEnding(dt) {
  if (!cinematic) return;
  cinematic.t += dt;
  const k = Math.min(1, cinematic.t / cinematic.dur);
  const ease = 1 - Math.pow(1 - k, 3);
  const a = .9 - ease * 1.6;
  const r = 15 - ease * 6.5;
  const h = 8.2 - ease * 4.4;
  const core = worldApi.bossCore;
  const y = world.ground.heightAt(core.x, core.z);
  camera.position.set(core.x + Math.sin(a) * r, y + h, core.z + Math.cos(a) * r);
  camera.lookAt(core.x, y + 2.4 - ease * .4, core.z);
  if (cinematic.t >= cinematic.dur) finishEnding();
}

// --- HUD e orientação ------------------------------------------------------
function updateDistrict(force = false) {
  const key = worldApi.groundZoneAt(pc.x, pc.z);
  if (!force && key === currentDistrict) return;
  currentDistrict = key;
  const label = DISTRICT_NAMES[key] || 'PLANÍCIE DE AURORA';
  ui.setDistrict(label);
  weather.setBiome(key);
  const mapName = DISCOVERY_MAP_NAMES[key];
  if (mapName) maps.markDiscovered(mapName);
  if (mode === 'playing') {
    audio.setLayer(boss.active ? 'guardian' : key === 'vale' ? 'ambient' : 'discovery');
    if (!visitedDistricts.has(key) && DISTRICT_NAMES[key]) {
      visitedDistricts.add(key);
      ui.showDiscoveryBanner(DISTRICT_NAMES[key], 'ÁREA DESCOBERTA');
      cam.pulseZoom(0.9);
      ui.setCinematic(true);
      setTimeout(() => { if (mode === 'playing') ui.setCinematic(false); }, 2100);
    }
  }
}

function updateObjective() {
  const text = progress.bossDown ? 'Explore a Planície e siga as estradas além de Véspera.'
    : !hasEcho(progress, 'patio') ? 'Atravesse a ponte e encontre o Eco da Vila, perto da fonte.'
    : !progress.solved && currentDistrict !== 'vespera' ? 'Siga pelos Campos do Moinho e tome a estrada ao norte rumo a Véspera.'
    : !progress.solved ? 'Leia a placa e acenda os três medalhões ao norte de Véspera.'
    : boss.active ? 'Enfrente o Guardião e acenda os pedestais quando o escudo aparecer.'
    : 'Siga pela rua principal até o Santuário, ao norte de Véspera.';
  if (text === objectiveText) return;
  objectiveText = text;
  ui.setObjective(text);
}

function setPrompt(text) {
  if (text === promptText) return;
  promptText = text;
  ui.showPrompt(text);
}

function updateHud(dt) {
  hudT -= dt;
  if (hudT > 0) return;
  hudT = .08;
  ui.setHeading(cam.yaw);
  maps.drawMini(pc.pos, cam.yaw);
  updateWaypointHud();
  const v = pc.vitals;
  ui.setVitals({
    hp: v.hp, maxHp: v.maxHp,
    energy: v.energy, maxEnergy: v.maxEnergy,
    charge: v.charge, maxCharge: VITALS.magicChargeMax
  });
  ui.setCombatHud({
    stamina: pc.stamina,
    maxStamina: pc.maxStamina,
    staminaEnabled: settings.staminaEnabled,
    potions: pc.potions,
    stance: pc.stance,
    counterReady: pc.counterReady
  });
  if (boss.active) {
    bossBarShown = true;
    ui.setBoss({
      fraction: boss.fraction,
      phase: boss.phase,
      shield: boss.shieldActive,
      pedestals: boss.pedestalCount,
      visible: true
    });
  } else if (bossBarShown) {
    bossBarShown = false;
    ui.hideBoss();
  }
}

function updateWorldOverlay() {
  if (mode !== 'playing') {
    ui.clearWorldOverlay();
    return;
  }
  const bars = [];
  for (const en of enemies.entries) {
    const l = en.logic;
    if (!l.alive) continue;
    const dist = Math.hypot(l.x - pc.x, l.z - pc.z);
    if (dist > 28) continue;
    if (l.hp >= l.maxHp && cam.lockTarget !== l) continue;
    const gy = enemies.groundYAt(l.x, l.z);
    const p = projectToScreen(l.x, gy + 2.45, l.z);
    if (p) bars.push({ sx: p.sx, sy: p.sy, frac: l.hp / l.maxHp, stunned: l.t < -0.2 });
  }
  let lockPos = null;
  if (cam.lockTarget) {
    const lt = cam.lockTarget;
    const lx = lt.x, lz = lt.z;
    const ly = (lt === worldApi.bossCore ? world.ground.heightAt(lx, lz) + 2.5 : enemies.groundYAt(lx, lz) + 1.35);
    lockPos = projectToScreen(lx, ly, lz);
  }
  ui.updateWorldOverlay(bars, lockPos);
}

// --- Interação -------------------------------------------------------------
function nearestInteractable() {
  const pIdx = boss.pedestalNear(pc.x, pc.z);
  if (pIdx >= 0) return { kind: 'bossPedestal', index: pIdx, label: 'Ativar pedestal do escudo' };
  let bestIt = null;
  let bestD = Infinity;
  for (const it of [...worldApi.interactables, ...quests.interactables]) {
    if (it.kind === 'echo' && (hasEcho(progress, it.echoId) || (it.echoId === 'ambar' && !worldApi.isAmberStabilized()))) continue;
    if (it.kind === 'seal' && worldApi.isAmberStabilized()) continue;
    if (it.kind === 'symbol' && (progress.solved || !hasEcho(progress, 'patio'))) continue;
    const d = Math.hypot(pc.x - it.x, pc.z - it.z);
    if (d <= it.radius && d < bestD) { bestD = d; bestIt = it; }
  }
  return bestIt;
}

function openDialog(name, text) {
  dialogOpen = true;
  input.setEnabled(false);
  setPrompt(null);
  ui.showDialog(name, text);
  audio.play('interact');
}

function actOn(it) {
  switch (it.kind) {
    case 'npc': {
      if (Array.isArray(it.lines) && it.lines.length) {
        const next = ((npcLineIdx.get(it.id) ?? -1) + 1) % it.lines.length;
        npcLineIdx.set(it.id, next);
        openDialog(String(it.label || 'Morador').split(',')[0].trim(), it.lines[next]);
      }
      break;
    }
    case 'lore': {
      if (it.discoveryKey) {
        const res = addDiscovery(progress, it.discoveryKey);
        if (res.added) {
          const def = DISCOVERY_DEFS.find(d => d.id === it.discoveryKey);
          ui.toast(`Descoberta no diário: ${def?.name || 'Véspera'}`, 2400);
          persist();
        }
      }
      openDialog(it.label, it.text);
      break;
    }
    case 'hint':
      openDialog('Placa antiga', 'Três medalhões guardam a passagem. A gravura manda: crescente, depois espiral, por fim o triângulo.');
      break;
    case 'echo':
      collectEchoAt(it);
      break;
    case 'seal':
      stabilizeSeal();
      break;
    case 'symbol':
      trySymbol(it);
      break;
    case 'questLantern':
    case 'questBell':
      quests.onInteract(it);
      break;
    case 'door': {
      const isOpen = it.toggle?.();
      audio.play('interact');
      setPrompt(it.label);
      ui.toast(isOpen ? 'Porta aberta. Entre!' : 'Porta fechada.', 1500);
      break;
    }
    case 'rest':
      if (pc.vitals.hp >= pc.vitals.maxHp) {
        ui.toast('Você já está inteira.');
      } else {
        pc.heal(50);
        effects.burst(pc.x, 1.2, pc.z, 0xffc36b, 12);
        ui.toast('A luz morna devolve fôlego.');
      }
      break;
  }
}

function collectEchoAt(it) {
  const res = collectEcho(progress, it.echoId);
  if (!res.added) return;
  worldApi.setEcho(it.echoId);
  audio.play('echo');
  effects.burst(it.x, 1.3, it.z, 0x9ff6ff, 24);
  effects.pulse({ x: it.x, z: it.z, y: .1, r0: .5, r1: 5, dur: .8, color: 0x9ff6ff });
  const def = ECHO_DEFS.find(e => e.id === it.echoId);
  ui.showDiscoveryBanner(def?.name || 'Eco', `ECO DEVOLVIDO · ${res.total}/3`);
  cam.pulseZoom(0.92);
  ui.flashScreen('cyan');
  ui.toast(`${def?.name || 'Eco'} devolvido · ${res.total}/3`, 2600);

  if (res.unlocked === 'ambar') {
    player.setBladeForm('ambar');
    ui.subtitle('A Lâmina aprendeu a forma Âmbar. Encontre o selo na margem leste do Lago dos Juncos.', 5600);
  } else if (it.echoId === 'patio') {
    ui.subtitle('O Eco da Vila voltou à Lâmina. A estrada do moinho leva a Véspera.', 5400);
  } else {
    ui.subtitle('Mais um eco retorna à cidade. Véspera se lembra.', 3600);
  }
  persist();
}

function trySymbol(it) {
  const res = activateSymbol(progress, it.symbol);
  if (res.solved) {
    if (res.ok) worldApi.setSymbolActive(it.symbol, true);
    worldApi.solvePuzzle();
    audio.play('puzzleOk');
    effects.pulse({ x: VESPERA.x, z: VESPERA.z - 13, y: .1, r0: .6, r1: 8, dur: .9, color: 0x9ff6ff, opacity: .7 });
    ui.toast('Caminho do Santuário liberado.', 2800);
    ui.subtitle('Os três medalhões cantam juntos. Continue pela rua principal, para o norte.', 5000);
    persist();
  } else if (res.ok) {
    worldApi.setSymbolActive(it.symbol, true);
    audio.play('interact');
    ui.toast(`${progress.symbols.length}/3 medalhões acesos.`);
  } else if (res.reset) {
    worldApi.resetSymbols();
    audio.play('puzzleFail');
    ui.toast('Fora de ordem. Os medalhões se apagam.');
  }
}

function stabilizeSeal() {
  if (worldApi.isAmberStabilized()) return;
  if (!progress.amber) {
    ui.toast('O selo não responde. Falta à Lâmina a forma Âmbar.', 2800);
    return;
  }
  worldApi.stabilizeAmber();
  audio.play('gate');
  const seal = worldApi.interactables.find(it => it.kind === 'seal');
  effects.burst(seal.x, 1.2, seal.z, 0xffc36b, 20);
  ui.subtitle('O selo se abriu. Procure o Eco da Margem perto daqui.', 4000);
}

function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === 'magicBurst') {
      quests.onMagic(ev.x, ev.z, ev.radius);
      if (ev.tier === 'solar') {
        ui.toast('Explosão Solar!', 1800);
        ui.flashScreen('gold');
      } else if (ev.tier === 'wave') {
        ui.toast('Onda de Luz!', 1400);
      }
      if (boss.active && boss.phase === 2 && boss.shieldActive) {
        worldApi.bossPedestalsPos.forEach((p, i) => {
          if (!boss.state.pedestals[i] && Math.hypot(p.x - ev.x, p.z - ev.z) <= ev.radius) {
            boss.activatePedestal(i);
          }
        });
      }
      if (!progress.solved && hasEcho(progress, 'patio')) {
        for (const it of worldApi.interactables) {
          if (it.kind !== 'symbol' || progress.symbols.includes(it.symbol)) continue;
          if (Math.hypot(it.x - ev.x, it.z - ev.z) <= ev.radius * .9) {
            trySymbol(it);
            break;
          }
        }
      }
      if (progress.amber && !worldApi.isAmberStabilized()) {
        const seal = worldApi.interactables.find(i => i.kind === 'seal');
        if (seal && Math.hypot(seal.x - ev.x, seal.z - ev.z) <= ev.radius * .9) stabilizeSeal();
      }
    } else if (ev.type === 'stance') {
      ui.toast(ev.stance === 'ambar' ? 'Forma Âmbar · mais dano e impacto' : 'Forma Aurora · mais velocidade e alcance', 1800);
    } else if (ev.type === 'potionUsed') {
      ui.toast('Poção de Luz usada (+45 Vida, +40 Luz)', 1900);
      ui.flashScreen('cyan');
    } else if (ev.type === 'noPotion') {
      ui.toast('Sem poções de Luz.', 1400);
    } else if (ev.type === 'fullVitals') {
      ui.toast('Vida e Luz já estão cheias.', 1400);
    } else if (ev.type === 'perfectDodge') {
      ui.toast('ESQUIVA PERFEITA · +15 Luz & Contra-golpe!', 2100);
      ui.flashScreen('cyan');
    } else if (ev.type === 'parry') {
      ui.toast('APARO PERFEITO · Inimigo atordoado!', 2000);
      ui.flashScreen('gold');
      const p = projectToScreen(pc.x, pc.groundY + 2.2, pc.z);
      if (p) ui.spawnDamageNumber(p.sx, p.sy, 'APARADO!', 'parry');
    } else if (ev.type === 'bossHit') {
      const core = worldApi.bossCore;
      const p = projectToScreen(core.x, world.ground.heightAt(core.x, core.z) + 3.1, core.z);
      if (p) ui.spawnDamageNumber(p.sx, p.sy, String(ev.dmg), ev.crit ? 'crit' : 'magic');
    } else if (ev.type === 'swimStart') {
      ui.toast('Nadando · mova-se até a margem para sair da água.', 2300);
    } else if (ev.type === 'magicWeak' && !magicHintShown) {
      magicHintShown = true;
      ui.toast(isTouch ? 'Segure Luz e solte perto do mecanismo.'
        : 'Segure F até a Luz encher e solte perto de um mecanismo.', 2800);
    }
  }
}

function updateBossTrigger() {
  if (bossStarted || boss.dead || progress.bossDown || !progress.solved) return;
  const core = worldApi.bossCore;
  if (Math.hypot(pc.x - core.x, pc.z - core.z) > 13) return;
  if (!boss.start()) return;
  bossStarted = true;
  audio.setLayer('guardian');
  ui.toast('Guardião da Bússola desperta.', 2600);
  ui.subtitle('Esquive das ondas de luz e acerte o núcleo. A Luz carregada também acorda os pedestais.', 5200);
}

function updateCheckpointZone() {
  if (checkpointReached || !progress.solved) return;
  if (Math.hypot(pc.x - CHECKPOINT.x, pc.z - CHECKPOINT.z) > 5) return;
  checkpointReached = true;
  runCheckpoint = { ...CHECKPOINT };
  persist();
  audio.play('gate');
  ui.toast('Marco registrado antes do Santuário.', 2600);
}

function updateLockOn() {
  if (cam.lockTarget) {
    const t = cam.lockTarget;
    const dead = t === worldApi.bossCore ? (!boss.active || boss.dead) : !t.alive;
    const far = Math.hypot(t.x - pc.x, t.z - pc.z) > 26;
    if (dead || far) cam.setLockTarget(null);
  }
}

function toggleLockOn() {
  if (cam.lockTarget) {
    cam.setLockTarget(null);
    ui.toast('Alvo destravado.', 1200);
    return;
  }
  const near = enemies.nearestAlive(pc.x, pc.z, 22);
  if (near) {
    cam.setLockTarget(near);
    audio.play('lockOn');
    ui.toast('Alvo travado.', 1200);
  } else if (boss.active && !boss.dead) {
    const core = worldApi.bossCore;
    if (Math.hypot(core.x - pc.x, core.z - pc.z) <= 28) {
      cam.setLockTarget(core);
      audio.play('lockOn');
      ui.toast('Guardião travado.', 1400);
    }
  }
}

// --- Laço principal --------------------------------------------------------
function updatePlaying(dt) {
  const controls = input.poll();
  if (controls.pause) { pauseGame(); return; }
  if (controls.lockOn) toggleLockOn();

  const events = pc.update(dt, controls, { enemies, boss });
  quests.update(dt, pc.x, pc.z);
  worldApi.loadAround(pc.x, pc.z);
  handleEvents(events);
  updateBossTrigger();
  updateLockOn();

  updateInteractions(controls);
  updateDistrict();
  updateObjective();
  updateHud(dt);
  updateCheckpointZone();

  if (pc.dead) {
    deathT += dt;
    if (deathT > 1.1) { enterDeath(); return; }
  } else {
    runTime += dt;
  }

  if (victoryPending) { beginEnding(); return; }
  if (mode === 'playing') cam.update(dt, pc.pos);
}

function updateInteractions(controls) {
  const target = pc.dead ? null : nearestInteractable();
  setPrompt(target?.label || null);
  if (!target || !controls.interact) return;
  if (target.kind === 'bossPedestal') boss.activatePedestal(target.index);
  else actOn(target);
}

function step(dt) {
  if (mode === 'loading' || mode === 'menu') {
    return;
  }
  if (mode === 'photo') {
    updatePhotoCamera(dt);
    worldApi.update(dt * 0.2);
    weather.update(dt, camera.position, atmosphere.nightFactor);
    return;
  }
  if (settings.timeCycle === 'auto' && mode === 'playing') {
    dayHour = (dayHour + dt * DAY_HOURS_PER_SECOND) % 24;
  }
  atmosphere.setTimeOfDay(dayHour);
  sunOffset.copy(sun.position);
  worldApi.setNight?.(atmosphere.nightFactor);
  if (mode === 'playing') {
    if (dialogOpen) {
      worldApi.update(0);
      effects.update(0);
      return;
    }
    updatePlaying(dt);
    if (mode === 'playing') {
      worldApi.update(dt);
      effects.update(dt);
      weather.update(dt, pc.pos, atmosphere.nightFactor);
      updateHud(0);
      updateWorldOverlay();
    } else {
      worldApi.update(0);
      effects.update(0);
      ui.clearWorldOverlay();
    }
    return;
  }
  if (mode === 'ending') {
    updateEnding(dt);
    worldApi.update(dt);
    effects.update(dt);
    weather.update(dt, camera.position, atmosphere.nightFactor);
    return;
  }
  if (mode === 'victory') {
    worldApi.update(dt * .35);
    effects.update(dt);
    weather.update(dt, camera.position, atmosphere.nightFactor);
  }
}

let forceRender = true;
let sunShadowDirty = true;
const _sunTargetNext = new Vector3();
const _sunRight = new Vector3();
const _sunUp = new Vector3();
const _sunDir = new Vector3();
const _worldUp = new Vector3(0, 1, 0);
const _lastSunOffset = new Vector3();

function syncSun(forceShadow = false) {
  const shadowsOn = graphics.current?.shadows === true;
  const tx = camera.position.x;
  const tz = camera.position.z;
  const ty = world.ground.heightAt(tx, tz);
  if (shadowsOn) {
    const shadowSize = Math.max(256, sun.shadow.mapSize.x || 1024);
    const frustumW = sun.shadow.camera.right - sun.shadow.camera.left;
    const texel = frustumW / shadowSize;
    _sunDir.copy(sunOffset).normalize();
    _sunRight.crossVectors(_worldUp, _sunDir);
    if (_sunRight.lengthSq() < 1e-6) _sunRight.set(1, 0, 0);
    else _sunRight.normalize();
    _sunUp.crossVectors(_sunDir, _sunRight).normalize();

    _sunTargetNext.set(tx, ty, tz);
    const u = Math.round(_sunTargetNext.dot(_sunRight) / texel) * texel;
    const v = Math.round(_sunTargetNext.dot(_sunUp) / texel) * texel;
    const d = _sunTargetNext.dot(_sunDir);
    _sunTargetNext.set(0, 0, 0)
      .addScaledVector(_sunRight, u)
      .addScaledVector(_sunUp, v)
      .addScaledVector(_sunDir, d);

    const targetMoved = _sunTargetNext.distanceToSquared(sun.target.position) > (texel * 0.5) ** 2;
    const offsetMoved = _lastSunOffset.distanceToSquared(sunOffset) > 0.08;
    if (forceShadow || sunShadowDirty || targetMoved || offsetMoved) {
      sun.target.position.copy(_sunTargetNext);
      _lastSunOffset.copy(sunOffset);
      sun.shadow.needsUpdate = true;
      sunShadowDirty = false;
    }
  } else {
    sun.target.position.set(tx, ty, tz);
  }
  // Sempre mantém o sol relativo ao alvo em TODOS os quadros (evita salto de iluminação).
  sun.position.copy(sun.target.position).add(sunOffset);
  sun.target.updateMatrixWorld();
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!lastFrame) lastFrame = now;
  const dt = Math.min(.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  step(dt);
  if (mode === 'menu' || mode === 'loading') {
    return;
  }
  atmosphere.update();
  // Pausa, mapa e diálogo não mudam a cena: mantém o último quadro no canvas
  // sem gastar GPU. Um resize ou troca de qualidade força um novo desenho.
  const frozen = mode === 'paused' || mode === 'map' || (mode === 'playing' && dialogOpen);
  if (frozen && !forceRender) {
    sun.position.copy(sun.target.position).add(sunOffset);
    sun.target.updateMatrixWorld();
    return;
  }
  forceRender = false;
  worldApi.updateVisibility(camera, graphics.current?.shadows === true);
  syncSun();
  composer.render();
}

// --- Eventos globais -------------------------------------------------------
window.addEventListener('keydown', (e) => {
  if (mode === 'photo') {
    photoState.keys.add(e.code);
    if (e.code === 'Escape' || e.code === 'KeyO') {
      e.preventDefault();
      togglePhotoMode();
    }
    return;
  }
  if (mode === 'ending' && cinematic && cinematic.t > .6) { finishEnding(); return; }
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (mode === 'map' && (e.code === 'Escape' || e.code === 'KeyM')) {
    e.preventDefault();
    closeAreaMap();
  } else if (e.code === 'KeyM') {
    openAreaMap();
  } else if (e.code === 'KeyO' && mode === 'playing') {
    togglePhotoMode();
  }
});
window.addEventListener('keyup', (e) => {
  if (mode === 'photo') photoState.keys.delete(e.code);
});
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (mode !== 'photo') return;
  photoState.dragging = true;
  photoState.lastX = e.clientX;
  photoState.lastY = e.clientY;
});
window.addEventListener('pointermove', (e) => {
  if (mode !== 'photo' || !photoState.dragging) return;
  const dx = e.clientX - photoState.lastX;
  const dy = e.clientY - photoState.lastY;
  photoState.lastX = e.clientX;
  photoState.lastY = e.clientY;
  photoState.yaw -= dx * 0.0055;
  photoState.pitch = Math.max(-0.45, Math.min(1.25, photoState.pitch + dy * 0.0045));
});
window.addEventListener('pointerup', () => { photoState.dragging = false; });
renderer.domElement.addEventListener('wheel', (e) => {
  if (mode !== 'photo') return;
  e.preventDefault();
  photoState.dist = Math.max(3.5, Math.min(34, photoState.dist + e.deltaY * 0.015));
}, { passive: false });
window.addEventListener('pointerdown', () => {
  if (mode === 'ending' && cinematic && cinematic.t > .6) finishEnding();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'playing') pauseGame();
});

// Diagnóstico de animação (F3): mostra qual clipe está ativo e com que peso.
// Ajuda a ver no navegador se o idle volta depois de um golpe.
const animDebug = document.createElement('div');
Object.assign(animDebug.style, {
  position: 'fixed', left: '8px', bottom: '8px', zIndex: 9999,
  background: 'rgba(0,0,0,.72)', color: '#9ff6ff',
  font: '11px/1.5 monospace', padding: '6px 8px', borderRadius: '6px',
  whiteSpace: 'pre', display: 'none', pointerEvents: 'none'
});
document.body.appendChild(animDebug);
window.addEventListener('keydown', (e) => {
  if (e.code !== 'F3') return;
  animDebug.style.display = animDebug.style.display === 'none' ? 'block' : 'none';
});
setInterval(() => {
  if (animDebug.style.display === 'none') return;
  const d = player.debug?.();
  if (!d) { animDebug.textContent = 'sem modelo animado'; return; }
  animDebug.textContent = [
    `idle=${d.idle || '-'} walk=${d.walk || '-'} run=${d.run || '-'}`,
    `ação=${d.action || '-'} peso=${d.actionWeight.toFixed(2)}`,
    `one-shot=${d.os || '-'} t=${d.osT.toFixed(2)}s`
  ].join('\n');
}, 120);

function resize() {
  const w = host.clientWidth || window.innerWidth;
  const h = host.clientHeight || window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  forceRender = true;
  sunShadowDirty = true;
  sun.shadow.needsUpdate = true;
  drawAreaMap();
}
new ResizeObserver(resize).observe(host);
resize();

// --- Partida inicial -------------------------------------------------------
applySettings(settings);
setMode('menu');
ui.showHud(false);
ui.showMenu(menuInfo());
ui.setDistrict(DISTRICT_NAMES.vale);
ui.setObjective('Atravesse a ponte até a Vila do Vale.');
player.avatar.visible = false;
input.setEnabled(false);
requestAnimationFrame(frame);
