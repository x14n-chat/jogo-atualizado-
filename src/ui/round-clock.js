// Relógio da exploração, independente da renderização.
export function createRoundClock(now = () => performance.now()) {
  let elapsed = 0;
  let startedAt = null;
  let duration = 45000;
  return {
    start(mode = 'timed') {
      duration = mode === 'free' ? Infinity : 45000;
      elapsed = 0;
      startedAt = now();
    },
    pause() {
      if (startedAt !== null) {
        elapsed += Math.max(0, now() - startedAt);
        startedAt = null;
      }
    },
    resume() {
      if (startedAt === null) startedAt = now();
    },
    remaining() {
      const total = elapsed + (startedAt === null ? 0 : Math.max(0, now() - startedAt));
      return duration === Infinity ? Infinity : Math.max(0, Math.ceil((duration - total) / 1000));
    }
  };
}
