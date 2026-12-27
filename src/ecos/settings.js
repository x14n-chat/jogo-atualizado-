// Preferências do ECOS: só ficam no navegador, nada sai do dispositivo.
export const ECOS_SETTINGS_KEY = 'ecos-lamina.settings.v1';

export const ECOS_CHARACTERS = Object.freeze(['ranger', 'elfo']);

export const SWORD_CARRY_OPTIONS = Object.freeze(['hand', 'hip', 'back', 'hidden']);

export const DIFFICULTY_OPTIONS = Object.freeze(['exploration', 'standard', 'challenge']);

export const TIME_CYCLE_OPTIONS = Object.freeze(['auto', 'dawn', 'day', 'golden', 'night']);

export const ECOS_DEFAULTS = Object.freeze({
  sensitivity: .0024,
  music: .55,
  sfx: .85,
  quality: 'balanced',
  contrast: false,
  reduced: false,
  character: 'ranger',
  swordCarry: 'hand',
  difficulty: 'standard',
  timeCycle: 'auto',
  staminaEnabled: true
});

export function normalizeEcosSettings(value) {
  const input = value && typeof value === 'object' ? value : {};
  const out = { ...ECOS_DEFAULTS };
  if (typeof input.sensitivity === 'number' && Number.isFinite(input.sensitivity)) {
    out.sensitivity = Math.max(.001, Math.min(.006, input.sensitivity));
  }
  for (const key of ['music', 'sfx']) {
    if (typeof input[key] === 'number' && Number.isFinite(input[key])) {
      out[key] = Math.max(0, Math.min(1, input[key]));
    }
  }
  if (['low', 'balanced', 'high'].includes(input.quality)) out.quality = input.quality;
  if (typeof input.contrast === 'boolean') out.contrast = input.contrast;
  if (typeof input.reduced === 'boolean') out.reduced = input.reduced;
  if (ECOS_CHARACTERS.includes(input.character)) out.character = input.character;
  else if (input.character === 'elfa' || input.character === 'orquia' || input.character === 'orco') out.character = 'ranger';
  if (SWORD_CARRY_OPTIONS.includes(input.swordCarry)) out.swordCarry = input.swordCarry;
  if (DIFFICULTY_OPTIONS.includes(input.difficulty)) out.difficulty = input.difficulty;
  if (TIME_CYCLE_OPTIONS.includes(input.timeCycle)) out.timeCycle = input.timeCycle;
  if (typeof input.staminaEnabled === 'boolean') out.staminaEnabled = input.staminaEnabled;
  return out;
}

export function createEcosSettingsStore(storage) {
  let saved = normalizeEcosSettings(null);
  try {
    const raw = storage?.getItem(ECOS_SETTINGS_KEY);
    if (raw) saved = normalizeEcosSettings(JSON.parse(raw));
  } catch {}
  return {
    read: () => ({ ...saved }),
    write(value) {
      saved = normalizeEcosSettings(value);
      try { storage?.setItem(ECOS_SETTINGS_KEY, JSON.stringify(saved)); return true; } catch { return false; }
    },
    reset() {
      saved = normalizeEcosSettings(null);
      try { storage?.removeItem(ECOS_SETTINGS_KEY); } catch {}
      return { ...saved };
    }
  };
}
