const RECORD_KEY = 'neon-pulse.timed-record.v1';

function validScore(score) {
  return Number.isSafeInteger(score) && score >= 0;
}

export function createTimedRecord(storage) {
  let best = 0;
  try {
    const saved = storage?.getItem(RECORD_KEY);
    if (saved && /^\d+$/.test(saved) && validScore(Number(saved))) best = Number(saved);
  } catch {
    // Storage can be unavailable in restricted browser contexts.
  }
  return {
    get best() { return best; },
    finish(score) {
      if (!validScore(score) || score <= best) return false;
      best = score;
      try {
        storage?.setItem(RECORD_KEY, String(best));
      } catch {
        // Keep the record for the current session.
      }
      return true;
    }
  };
}
