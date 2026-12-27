import { restoreProgress, serializeProgress } from './logic/progress.js';
import { restoreTravel, serializeTravel } from './travel.js';

// Save local: progresso, marco (checkpoint), rede de travessia e melhor resultado.
export const ECOS_SAVE_KEY = 'ecos-lamina.save.v1';

function sanitizeCheckpoint(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const x = Number(raw.x), z = Number(raw.z);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  if (Math.max(Math.abs(x), Math.abs(z)) > Number.MAX_SAFE_INTEGER / 1024) return null;
  return { x, z };
}

function sanitizeBest(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const time = Number(raw.time);
  if (!Number.isFinite(time) || time <= 0) return null;
  const clamp = (v, max) => Math.max(0, Math.min(max, Number(v) || 0));
  return {
    time,
    echoes: clamp(raw.echoes, 3),
    optional: clamp(raw.optional, 2),
    discoveries: clamp(raw.discoveries, 4)
  };
}

export function createEcosSave(storage) {
  function read() {
    try {
      const raw = storage?.getItem(ECOS_SAVE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return null;
      return {
        progress: restoreProgress(data.progress),
        checkpoint: sanitizeCheckpoint(data.checkpoint),
        travel: restoreTravel(data.travel),
        best: sanitizeBest(data.best),
        completed: Boolean(data.completed),
        worldLayout: data.worldLayout === 'earth' ? 'earth' : null
      };
    } catch {
      return null;
    }
  }

  function write({ progress, checkpoint = null, travel = null, best = null, completed = false, worldLayout = null }) {
    try {
      storage?.setItem(ECOS_SAVE_KEY, JSON.stringify({
        progress: serializeProgress(progress),
        checkpoint: sanitizeCheckpoint(checkpoint),
        travel: serializeTravel(travel),
        best: sanitizeBest(best),
        completed: Boolean(completed),
        worldLayout
      }));
      return true;
    } catch {
      return false;
    }
  }

  function clear() {
    try { storage?.removeItem(ECOS_SAVE_KEY); } catch {}
  }

  return { read, write, clear };
}
