import { DISCOVERY_DEFS, ECHO_DEFS, FORMS, optionalEchoCount, totalOptionalEchoes } from './logic/progress.js';
import { ECOS_DEFAULTS } from './settings.js';
import titleArtUrl from '../assets/images/ecos_title_keyart_1798408710844.jpg';
import loadingArtUrl from '../assets/images/ecos_loading_vista_1798408710824.jpg';

const LOADING_TIPS = [
  'Atravesse a ponte de pedra para encontrar o primeiro Eco perto da fonte da Vila do Vale.',
  'Segure F (ou Luz) para carregar ondas mágicas capazes de acordar selos e pedestais antigos.',
  'Alterne entre as formas Aurora e Âmbar com Q para adaptar velocidade e impacto em combate.',
  'Abra o mapa com M para consultar estradas, rios e usar viagem rápida em locais descobertos.',
  'Descanse junto às fogueiras ou use poções com R para recuperar Vida e Luz durante a jornada.'
];

export function formatTime(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

const QUALITY_DESCRIPTION = {
  low: 'Resolução reduzida e menos efeitos, para rodar com mais fluidez.',
  balanced: 'Equilíbrio entre nitidez, efeitos e desempenho.',
  high: 'Maior nitidez e qualidade de sombras em dispositivos compatíveis.'
};

const DIRECTIONS = [
  ['N', 'norte'], ['NE', 'nordeste'], ['L', 'leste'], ['SE', 'sudeste'],
  ['S', 'sul'], ['SO', 'sudoeste'], ['O', 'oeste'], ['NO', 'noroeste']
];

// Toda a interface do ECOS: HUD, menus, pausa, diário, ajustes e encerramento.
export function createEcosUI(handlers = {}) {
  const $ = (id) => document.getElementById(id);
  const el = {
    areaMap: $('area-map'), mapTitle: $('area-map-title'), mapClose: $('btn-close-map'),
    mapRegion: $('btn-map-region'), mapOverview: $('btn-map-overview'), mapPosition: $('area-map-position'),
    hud: $('hud'), menu: $('menu'), pause: $('pause'), settings: $('settings'),
    credits: $('credits'), death: $('death'), victory: $('victory'), dialog: $('dialog'),
    loadingScreen: $('loading-screen'), loadingStage: $('loading-stage'),
    loadingPercent: $('loading-percent'), loadingFill: $('loading-fill'),
    loadingProgressbar: $('loading-progressbar'), loadingTip: $('loading-tip'),
    menuArtImg: $('menu-art-img'), loadingArtImg: $('loading-art-img'),
    menuRecord: $('menu-record'), continueBtn: $('btn-continue'),
    districtLabel: $('district-label'), objective: $('objective'),
    compass: $('compass'), compassNeedle: $('compass-needle'), compassHeading: $('compass-heading'),
    vitals: $('vitals'), hp: $('hp-fill'), hpValue: $('hp-value'),
    energy: $('energy-fill'), energyValue: $('energy-value'),
    staminaRow: $('stamina-row'), stamina: $('stamina-fill'), staminaValue: $('stamina-value'),
    charge: $('charge'), chargeFill: $('charge-fill'), chargeTier: $('charge-tier'),
    stanceBadge: $('stance-badge'), stanceName: $('stance-name'),
    potionCount: $('potion-count'), counterBadge: $('counter-badge'),
    worldFxLayer: $('world-fx-layer'), screenFlash: $('screen-flash'),
    discoveryBanner: $('discovery-banner'), discoveryTitle: $('discovery-title'), discoverySubtitle: $('discovery-subtitle'),
    photoBtn: $('photo-btn'), photoMode: $('photo-mode'), photoHour: $('photo-hour'), photoHourVal: $('photo-hour-val'),
    photoFov: $('photo-fov'), photoFovVal: $('photo-fov-val'), photoCapture: $('photo-capture'), photoExit: $('photo-exit'),
    boss: $('boss-bar'), bossFill: $('boss-fill'), bossPhase: $('boss-phase'), bossHint: $('boss-hint'),
    prompt: $('interact-prompt'), promptLabel: $('interact-label'),
    toast: $('toast'), subtitle: $('subtitle'),
    journalList: $('journal-list'), journalFound: $('journal-found'),
    journalEchoes: $('journal-echoes'), journalEchoCount: $('journal-echo-count'),
    journalOptional: $('journal-optional'), journalOptionalCount: $('journal-optional-count'),
    journalForm: $('journal-form'), questList: $('quest-list'),
    deathText: $('death-text'),
    victoryTime: $('victory-time'), victoryEchoes: $('victory-echoes'),
    victoryOptional: $('victory-optional'), victoryDiscovery: $('victory-discovery'),
    victoryBest: $('victory-best'),
    dialogName: $('dialog-name'), dialogText: $('dialog-text'),
    sensitivity: $('sensitivity'), music: $('volume-music'), sfx: $('volume-sfx'),
    quality: $('quality'), contrast: $('contrast'), reduced: $('reduced-fx'),
    difficulty: $('difficulty'), timeCycle: $('time-cycle'), staminaEnabled: $('stamina-enabled'),
    character: $('character'), swordCarry: $('sword-carry'), settingsStatus: $('settings-status')
  };

  let previousBearing = 0;
  let settingsReturn = 'menu';
  let toastTimer = 0;
  let subtitleTimer = 0;
  let flashTimer = 0;
  let bannerTimer = 0;
  const barPool = [];
  let lockNode = null;

  function bindArt(imgEl, url) {
    if (!imgEl) return;
    imgEl.addEventListener('error', () => { imgEl.hidden = true; }, { once: true });
    imgEl.src = url;
  }
  bindArt(el.menuArtImg, titleArtUrl);
  bindArt(el.loadingArtImg, loadingArtUrl);

  let loadingHideTimer = 0;

  function show(overlay) {
    overlay.hidden = false;
    overlay.querySelector('button:not([disabled]), select')?.focus({ preventScroll: true });
  }
  function hide(overlay) { overlay.hidden = true; }
  function hideAllPanels() {
    for (const o of [el.menu, el.pause, el.settings, el.credits, el.death, el.victory, el.areaMap]) hide(o);
  }

  $('btn-new').onclick = () => handlers.onNew?.();
  $('btn-continue').onclick = () => { if (!el.continueBtn.disabled) handlers.onContinue?.(); };
  $('btn-menu-settings').onclick = () => api.openSettings('menu');
  $('btn-menu-credits').onclick = () => { hide(el.menu); show(el.credits); };
  $('btn-credits-close').onclick = () => { hide(el.credits); show(el.menu); };
  $('pause-btn').onclick = () => handlers.onPauseRequest?.();
  el.photoBtn?.addEventListener('click', () => handlers.onPhotoToggle?.());
  el.photoExit?.addEventListener('click', () => handlers.onPhotoToggle?.());
  el.photoCapture?.addEventListener('click', () => handlers.onPhotoCapture?.());
  el.photoHour?.addEventListener('input', () => {
    const h = Number(el.photoHour.value);
    api.setPhotoHourDisplay(h);
    handlers.onPhotoHour?.(h);
  });
  el.photoFov?.addEventListener('input', () => {
    const fov = Number(el.photoFov.value);
    if (el.photoFovVal) el.photoFovVal.textContent = `${Math.round(fov)}°`;
    handlers.onPhotoFov?.(fov);
  });
  el.photoMode?.querySelectorAll('[data-photo-hour]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const h = Number(btn.dataset.photoHour);
      if (el.photoHour) el.photoHour.value = String(h);
      api.setPhotoHourDisplay(h);
      handlers.onPhotoHour?.(h);
    });
  });
  $('btn-pause-map').onclick = () => handlers.onMapOpen?.();
  $('btn-minimap').onclick = () => handlers.onMapOpen?.();
  el.mapClose.onclick = () => handlers.onMapClose?.();
  el.mapRegion.onclick = () => handlers.onMapView?.('region');
  el.mapOverview.onclick = () => handlers.onMapView?.('overview');
  $('btn-resume').onclick = () => handlers.onResume?.();
  $('btn-pause-settings').onclick = () => api.openSettings('pause');
  $('btn-quit').onclick = () => handlers.onQuit?.();
  $('btn-retry').onclick = () => handlers.onRetry?.();
  $('btn-death-menu').onclick = () => handlers.onQuit?.();
  $('btn-replay').onclick = () => handlers.onReplay?.();
  $('btn-victory-menu').onclick = () => handlers.onQuit?.();
  $('btn-dialog').onclick = () => { api.closeDialog(); handlers.onDialogClose?.(); };
  $('btn-settings-close').onclick = () => closeSettings();
  $('btn-settings-reset').onclick = () => {
    api.setSettingsValues(ECOS_DEFAULTS);
    handlers.onSettingsChange?.(api.readSettings());
    el.settingsStatus.textContent = 'Padrões restaurados.';
  };

  for (const input of [
    el.sensitivity, el.music, el.sfx, el.quality, el.contrast, el.reduced,
    el.character, el.swordCarry, el.difficulty, el.timeCycle, el.staminaEnabled
  ]) {
    input?.addEventListener('input', () => {
      renderSettingsDetails();
      handlers.onSettingsChange?.(api.readSettings());
    });
  }

  function renderSettingsDetails() {
    for (const [name, input, reference] of [
      ['sensitivity', el.sensitivity, ECOS_DEFAULTS.sensitivity],
      ['music', el.music, 1],
      ['sfx', el.sfx, 1]
    ]) {
      const value = `${Math.round(Number(input.value) / reference * 100)}%`;
      $(`${name}-value`).textContent = value;
      input.setAttribute('aria-valuetext', value);
    }
    $('quality-description').textContent = QUALITY_DESCRIPTION[el.quality.value];
  }

  function closeSettings() {
    hide(el.settings);
    if (settingsReturn === 'pause') show(el.pause);
    else show(el.menu);
    handlers.onSettingsClosed?.(settingsReturn);
  }

  const api = {
    hideAllPanels,
    showHud(v) { el.hud.hidden = v !== true; },
    setHeading(yaw) {
      const bearing = Math.round(yaw * 180 / Math.PI);
      if (bearing === previousBearing) return;
      previousBearing = bearing;
      // A agulha aponta para o norte em relação à direção atual da câmera.
      el.compassNeedle.style.transform = `rotate(${-bearing}deg)`;
      const sector = ((Math.round(bearing / 45) % 8) + 8) % 8;
      const [initials, name] = DIRECTIONS[sector];
      if (el.compassHeading.textContent !== initials) {
        el.compassHeading.textContent = initials;
        el.compass.setAttribute('aria-label', `Câmera para ${name}`);
      }
    },
    showMenu({ hasSave = false, best = null, echoes = 0 } = {}) {
      hideAllPanels();
      api.hideLoading(true);
      el.continueBtn.disabled = !hasSave;
      el.menuRecord.textContent = best
        ? `Melhor tempo: ${formatTime(best.time)} · Ecos opcionais: ${best.optional}/2${hasSave ? ' · progresso salvo' : ''}`
        : hasSave ? `Progresso salvo · ${echoes}/3 ecos` : 'Uma primeira jornada por Véspera.';
      show(el.menu);
    },
    hideMenu() { hide(el.menu); },
    showLoading(stageText = 'Preparando o mapa…', pct = 0) {
      if (!el.loadingScreen) return;
      clearTimeout(loadingHideTimer);
      hideAllPanels();
      el.hud.hidden = true;
      el.loadingScreen.classList.remove('leaving');
      el.loadingScreen.hidden = false;
      if (el.loadingTip) {
        el.loadingTip.textContent = LOADING_TIPS[Math.floor(Math.random() * LOADING_TIPS.length)];
      }
      api.updateLoading(pct, stageText);
    },
    updateLoading(pct, stageText) {
      if (!el.loadingScreen) return;
      const clamped = Math.max(0, Math.min(100, Math.round(pct)));
      if (stageText && el.loadingStage) el.loadingStage.textContent = stageText;
      if (el.loadingPercent) el.loadingPercent.textContent = `${clamped}%`;
      if (el.loadingFill) el.loadingFill.style.transform = `scaleX(${clamped / 100})`;
      if (el.loadingProgressbar) el.loadingProgressbar.setAttribute('aria-valuenow', String(clamped));
    },
    hideLoading(instant = false) {
      if (!el.loadingScreen) return;
      clearTimeout(loadingHideTimer);
      if (instant) {
        el.loadingScreen.classList.remove('leaving');
        el.loadingScreen.hidden = true;
        return;
      }
      el.loadingScreen.classList.add('leaving');
      loadingHideTimer = setTimeout(() => {
        el.loadingScreen.hidden = true;
        el.loadingScreen.classList.remove('leaving');
      }, 420);
    },
    showPause(progress, focusMap = false) {
      api.renderJournal(progress);
      show(el.pause);
      if (focusMap) $('btn-pause-map').focus({ preventScroll: true });
    },
    showMap(district, fromGame) {
      hide(el.pause);
      el.mapTitle.textContent = district;
      el.mapClose.textContent = fromGame ? 'Voltar ao jogo' : 'Voltar à pausa';
      show(el.areaMap);
    },
    setMapView(view, district, inside) {
      el.mapRegion.setAttribute('aria-pressed', String(view === 'region'));
      el.mapOverview.setAttribute('aria-pressed', String(view === 'overview'));
      el.mapPosition.textContent = inside ? `Você está em ${district}.`
        : `Você está em ${district}, fora da visão geral. Abra Região atual para ver sua posição.`;
    },
    get pauseVisible() { return !el.pause.hidden; },
    hidePause() { hide(el.pause); },
    showDeath(text) {
      el.deathText.textContent = text || 'Volte ao último marco. Seus ecos e descobertas permanecem.';
      show(el.death);
    },
    hideDeath() { hide(el.death); },
    showVictory(stats) {
      el.victoryTime.textContent = formatTime(stats.time);
      el.victoryEchoes.textContent = `${stats.echoes}/3`;
      el.victoryOptional.textContent = `${stats.optional}/2`;
      el.victoryDiscovery.textContent = `${stats.discoveries}/4`;
      el.victoryBest.textContent = stats.newBest
        ? 'Novo melhor tempo registrado.'
        : stats.best ? `Melhor tempo: ${formatTime(stats.best.time)}` : '';
      show(el.victory);
    },
    hideVictory() { hide(el.victory); },
    setDistrict(name) { el.districtLabel.textContent = name; },
    setObjective(text) { el.objective.textContent = text; },
    setVitals({ hp, maxHp, energy, maxEnergy, charge, maxCharge }) {
      const percent = (value, max) => Math.max(0, Math.min(100, (value / max) * 100));
      const hpPercent = percent(hp, maxHp);
      const energyPercent = percent(energy, maxEnergy);
      const chargePercent = percent(charge, maxCharge);
      el.hp.style.width = `${hpPercent}%`;
      el.energy.style.width = `${energyPercent}%`;
      el.chargeFill.style.width = `${chargePercent}%`;
      el.vitals.classList.toggle('low-hp', hpPercent <= 25);

      const hpLabel = `${Math.ceil(hpPercent)}%`;
      const energyLabel = `${Math.round(energyPercent)}%`;
      const chargeValue = String(Math.round(chargePercent));
      if (el.hpValue.textContent !== hpLabel) el.hpValue.textContent = hpLabel;
      if (el.energyValue.textContent !== energyLabel) el.energyValue.textContent = energyLabel;
      if (el.charge.getAttribute('aria-valuenow') !== chargeValue) {
        el.charge.setAttribute('aria-valuenow', chargeValue);
      }
      if (el.chargeTier) {
        const tierLabel = chargePercent >= 98 ? 'SOLAR' : chargePercent >= 50 ? 'ONDA' : '';
        if (el.chargeTier.textContent !== tierLabel) el.chargeTier.textContent = tierLabel;
      }
    },
    setCombatHud({ stamina, maxStamina, staminaEnabled, potions, stance, counterReady }) {
      if (el.staminaRow) el.staminaRow.hidden = staminaEnabled === false;
      if (el.stamina && maxStamina > 0) {
        const sp = Math.max(0, Math.min(100, (stamina / maxStamina) * 100));
        el.stamina.style.width = `${sp}%`;
        if (el.staminaValue) el.staminaValue.textContent = `${Math.round(sp)}%`;
      }
      if (el.potionCount && potions !== undefined) {
        const pStr = String(potions);
        if (el.potionCount.textContent !== pStr) el.potionCount.textContent = pStr;
      }
      if (el.stanceBadge && stance) {
        if (el.stanceBadge.dataset.stance !== stance) el.stanceBadge.dataset.stance = stance;
        if (el.stanceName) el.stanceName.textContent = stance === 'ambar' ? 'Âmbar' : 'Aurora';
      }
      if (el.counterBadge) el.counterBadge.hidden = !counterReady;
    },
    showDiscoveryBanner(title, subtitle = 'NOVA DESCOBERTA') {
      if (!el.discoveryBanner) return;
      clearTimeout(bannerTimer);
      el.discoverySubtitle.textContent = subtitle;
      el.discoveryTitle.textContent = title;
      el.discoveryBanner.hidden = true;
      void el.discoveryBanner.offsetWidth;
      el.discoveryBanner.hidden = false;
      bannerTimer = setTimeout(() => { el.discoveryBanner.hidden = true; }, 3200);
    },
    flashScreen(color = 'cyan') {
      if (!el.screenFlash) return;
      clearTimeout(flashTimer);
      el.screenFlash.className = `screen-flash ${color} active`;
      flashTimer = setTimeout(() => { el.screenFlash.classList.remove('active'); }, 180);
    },
    updateWorldOverlay(bars, lockPos) {
      if (!el.worldFxLayer) return;
      for (let i = 0; i < bars.length; i++) {
        let node = barPool[i];
        if (!node) {
          node = document.createElement('div');
          node.className = 'enemy-hp';
          node.innerHTML = '<i></i>';
          el.worldFxLayer.appendChild(node);
          barPool.push(node);
        }
        const b = bars[i];
        node.style.display = 'block';
        node.style.transform = `translate(${b.sx.toFixed(1)}px, ${b.sy.toFixed(1)}px) translate(-50%, -50%)`;
        node.classList.toggle('stunned', Boolean(b.stunned));
        node.firstChild.style.width = `${Math.max(0, Math.min(100, b.frac * 100)).toFixed(1)}%`;
      }
      for (let i = bars.length; i < barPool.length; i++) {
        barPool[i].style.display = 'none';
      }
      if (lockPos) {
        if (!lockNode) {
          lockNode = document.createElement('div');
          lockNode.className = 'lock-reticle';
          el.worldFxLayer.appendChild(lockNode);
        }
        lockNode.style.display = 'block';
        lockNode.style.transform = `translate(${lockPos.sx.toFixed(1)}px, ${lockPos.sy.toFixed(1)}px) translate(-50%, -50%) rotate(45deg)`;
      } else if (lockNode) {
        lockNode.style.display = 'none';
      }
    },
    clearWorldOverlay() {
      for (const node of barPool) node.style.display = 'none';
      if (lockNode) lockNode.style.display = 'none';
    },
    spawnDamageNumber(sx, sy, text, style = '') {
      if (!el.worldFxLayer) return;
      const node = document.createElement('div');
      node.className = `dmg-num ${style}`.trim();
      node.textContent = text;
      node.style.left = `${sx}px`;
      node.style.top = `${sy}px`;
      el.worldFxLayer.appendChild(node);
      const start = performance.now();
      const driftX = (Math.random() - 0.5) * 28;
      function anim(now) {
        const k = Math.min(1, (now - start) / 760);
        const y = sy - k * 46;
        const x = sx + driftX * k;
        node.style.transform = `translate(${(x - sx).toFixed(1)}px, ${(y - sy).toFixed(1)}px) translate(-50%, -50%) scale(${(1 + (1 - k) * 0.22).toFixed(2)})`;
        node.style.opacity = String(1 - k * k);
        if (k < 1) requestAnimationFrame(anim);
        else node.remove();
      }
      requestAnimationFrame(anim);
    },
    setPhotoHourDisplay(hour) {
      if (!el.photoHourVal) return;
      const hh = Math.floor(hour) % 24;
      const mm = Math.round((hour - Math.floor(hour)) * 60) % 60;
      el.photoHourVal.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    },
    showPhotoMode(hour, fov) {
      if (!el.photoMode) return;
      if (el.photoHour) el.photoHour.value = String(hour);
      api.setPhotoHourDisplay(hour);
      if (el.photoFov) el.photoFov.value = String(Math.round(fov));
      if (el.photoFovVal) el.photoFovVal.textContent = `${Math.round(fov)}°`;
      el.photoMode.hidden = false;
    },
    hidePhotoMode() {
      if (el.photoMode) el.photoMode.hidden = true;
    },
    renderQuests(list) {
      if (!el.questList || !Array.isArray(list)) return;
      const nodes = list.map((q) => {
        const li = document.createElement('li');
        li.className = `quest-item${q.done ? ' done' : ''}`;
        const title = document.createElement('strong');
        title.textContent = `${q.done ? '✓ ' : ''}${q.title}`;
        const prog = document.createElement('span');
        prog.className = 'q-prog';
        prog.textContent = q.done ? 'Concluída' : q.progress;
        const meta = document.createElement('small');
        meta.textContent = `${q.place} · ${q.reward}`;
        li.append(title, prog, meta);
        return li;
      });
      el.questList.replaceChildren(...nodes);
    },
    setBoss({ fraction, phase, shield, pedestals, visible = true }) {
      el.boss.hidden = !visible;
      if (!visible) return;
      el.bossFill.style.width = `${Math.round(fraction * 100)}%`;
      el.bossPhase.textContent = phase === 2 ? 'FASE II' : 'FASE I';
      el.bossHint.textContent = phase === 2 && shield
        ? `Escudo ativo — ative os três pedestais (${pedestals}/3).`
        : phase === 2
          ? 'O escudo caiu. Acerte o núcleo!'
          : 'Esquive das ondas de luz e acerte o núcleo.';
    },
    hideBoss() { el.boss.hidden = true; },
    showPrompt(text) {
      if (!text) { el.prompt.hidden = true; return; }
      el.prompt.hidden = false;
      el.promptLabel.textContent = text;
    },
    toast(text, duration = 2200) {
      clearTimeout(toastTimer);
      el.toast.textContent = text;
      el.toast.classList.add('show');
      toastTimer = setTimeout(() => el.toast.classList.remove('show'), duration);
    },
    subtitle(text, duration = 3600) {
      clearTimeout(subtitleTimer);
      el.subtitle.textContent = text;
      el.subtitle.classList.add('show');
      if (text) subtitleTimer = setTimeout(() => el.subtitle.classList.remove('show'), duration);
    },
    clearSubtitle() { clearTimeout(subtitleTimer); el.subtitle.classList.remove('show'); },
    showDialog(name, text) {
      el.dialogName.textContent = name;
      el.dialogText.textContent = text;
      show(el.dialog);
    },
    closeDialog() { hide(el.dialog); },
    setCinematic(v) { document.body.classList.toggle('cinematic', v === true); },
    applySettings(settings) {
      api.setSettingsValues(settings);
      document.body.classList.toggle('contrast', settings.contrast === true);
      document.body.classList.toggle('reduced-motion', settings.reduced === true);
    },
    setSettingsValues(settings) {
      el.sensitivity.value = settings.sensitivity;
      el.music.value = settings.music;
      el.sfx.value = settings.sfx;
      el.quality.value = settings.quality;
      el.contrast.checked = settings.contrast === true;
      el.reduced.checked = settings.reduced === true;
      if (el.character) el.character.value = settings.character;
      el.swordCarry.value = settings.swordCarry;
      if (el.difficulty && settings.difficulty) el.difficulty.value = settings.difficulty;
      if (el.timeCycle && settings.timeCycle) el.timeCycle.value = settings.timeCycle;
      if (el.staminaEnabled) el.staminaEnabled.checked = settings.staminaEnabled !== false;
      renderSettingsDetails();
    },
    readSettings() {
      return {
        sensitivity: Number(el.sensitivity.value),
        music: Number(el.music.value),
        sfx: Number(el.sfx.value),
        quality: el.quality.value,
        contrast: el.contrast.checked,
        reduced: el.reduced.checked,
        character: el.character?.value || 'ranger',
        swordCarry: el.swordCarry.value,
        difficulty: el.difficulty?.value || 'standard',
        timeCycle: el.timeCycle?.value || 'auto',
        staminaEnabled: el.staminaEnabled ? el.staminaEnabled.checked : true
      };
    },
    openSettings(from = 'menu') {
      settingsReturn = from;
      hide(el.menu); hide(el.pause);
      show(el.settings);
      el.settingsStatus.textContent = '';
      handlers.onSettingsOpen?.();
    },
    setSettingsStatus(text) { el.settingsStatus.textContent = text; },
    renderJournal(progress) {
      const entries = DISCOVERY_DEFS.map((discovery, index) => {
        const li = document.createElement('li');
        const found = progress.discoveries.includes(discovery.id);
        li.classList.toggle('undiscovered', !found);
        li.textContent = found ? discovery.name : `Descoberta ${index + 1} · a encontrar`;
        return li;
      });
      el.journalList.replaceChildren(...entries);
      const found = DISCOVERY_DEFS.filter(d => progress.discoveries.includes(d.id)).length;
      el.journalFound.textContent = `${found}/${DISCOVERY_DEFS.length} descobertas`;

      const optional = optionalEchoCount(progress);
      el.journalEchoes.max = ECHO_DEFS.length;
      el.journalEchoes.value = progress.echoes.length;
      el.journalEchoCount.value = `${progress.echoes.length}/${ECHO_DEFS.length}`;
      el.journalOptional.max = totalOptionalEchoes();
      el.journalOptional.value = optional;
      el.journalOptionalCount.value = `${optional}/${totalOptionalEchoes()}`;
      const form = FORMS[progress.form] ?? FORMS.aurora;
      el.journalForm.textContent = form.name;
      el.journalForm.style.setProperty('--form-color', form.color);
    }
  };

  return api;
}
