// Progresso da fase: ecos, formas da lâmina, enigma dos medalhões e diário.
// Puro: nada de THREE, DOM ou localStorage.
export const ECHO_DEFS = Object.freeze([
  Object.freeze({ id: 'patio', name: 'Eco da Vila', optional: false, place: 'Vila do Vale' }),
  Object.freeze({ id: 'mirante', name: 'Eco do Bosque', optional: true, place: 'Bosque dos Sinos' }),
  Object.freeze({ id: 'ambar', name: 'Eco da Margem', optional: true, place: 'Lago dos Juncos' })
]);

export const DISCOVERY_DEFS = Object.freeze([
  Object.freeze({ id: 'bussola', name: 'Bússola de Véspera', icon: 'compass' }),
  Object.freeze({ id: 'arvore', name: 'Árvore do Bosque', icon: 'tree' }),
  Object.freeze({ id: 'mirante', name: 'Margem do Lago', icon: 'bench' }),
  Object.freeze({ id: 'sino', name: 'O Sino do Santuário', icon: 'bell' })
]);

export const SYMBOL_ORDER = Object.freeze(['crescente', 'espiral', 'triangulo']);
export const FORMS = Object.freeze({
  aurora: { id: 'aurora', name: 'Aurora', color: '#7af3ff' },
  ambar: { id: 'ambar', name: 'Âmbar', color: '#ffc36b' }
});

export function createProgress() {
  return {
    echoes: [],
    symbols: [],
    solved: false,
    form: 'aurora',
    amber: false,
    discoveries: [],
    bossDown: false
  };
}

export function collectEcho(progress, id) {
  const def = ECHO_DEFS.find(e => e.id === id);
  if (!def || progress.echoes.includes(id)) {
    return { added: false, total: progress.echoes.length, unlocked: null };
  }
  progress.echoes.push(id);
  // O Eco do Mirante ensina a forma Âmbar.
  if (id === 'mirante' && !progress.amber) {
    progress.amber = true;
    progress.form = 'ambar';
    return { added: true, total: progress.echoes.length, unlocked: 'ambar' };
  }
  return { added: true, total: progress.echoes.length, unlocked: null };
}

export function optionalEchoCount(progress) {
  return progress.echoes.filter(id => ECHO_DEFS.find(e => e.id === id)?.optional).length;
}

export function totalOptionalEchoes() {
  return ECHO_DEFS.filter(e => e.optional).length;
}

export function hasEcho(progress, id) {
  return progress.echoes.includes(id);
}

export function setForm(progress, form) {
  if (form === 'aurora') { progress.form = 'aurora'; return true; }
  if (form === 'ambar' && progress.amber) { progress.form = 'ambar'; return true; }
  return false;
}

// Ativa um medalhão. Fora de ordem, a sequência se apaga.
export function activateSymbol(progress, id) {
  if (progress.solved) return { ok: false, reset: false, solved: true };
  if (!SYMBOL_ORDER.includes(id)) return { ok: false, reset: false, solved: false };
  const expected = SYMBOL_ORDER[progress.symbols.length];
  if (id !== expected) {
    progress.symbols = [];
    return { ok: false, reset: true, solved: false };
  }
  progress.symbols.push(id);
  const solved = progress.symbols.length === SYMBOL_ORDER.length;
  if (solved) progress.solved = true;
  return { ok: true, reset: false, solved };
}

export function addDiscovery(progress, id) {
  if (!DISCOVERY_DEFS.some(d => d.id === id) || progress.discoveries.includes(id)) {
    return { added: false };
  }
  progress.discoveries.push(id);
  return { added: true };
}

export function serializeProgress(progress) {
  return {
    echoes: [...progress.echoes],
    symbols: [...progress.symbols],
    solved: Boolean(progress.solved),
    form: progress.form === 'ambar' ? 'ambar' : 'aurora',
    amber: Boolean(progress.amber),
    discoveries: [...progress.discoveries],
    bossDown: Boolean(progress.bossDown)
  };
}

export function restoreProgress(raw) {
  const p = createProgress();
  if (!raw || typeof raw !== 'object') return p;
  const echoIds = new Set(ECHO_DEFS.map(e => e.id));
  const discoveryIds = new Set(DISCOVERY_DEFS.map(d => d.id));
  if (Array.isArray(raw.echoes)) p.echoes = raw.echoes.filter(id => echoIds.has(id));
  if (Array.isArray(raw.discoveries)) p.discoveries = raw.discoveries.filter(id => discoveryIds.has(id));
  p.amber = Boolean(raw.amber) || p.echoes.includes('mirante');
  p.form = raw.form === 'ambar' && p.amber ? 'ambar' : 'aurora';
  p.solved = Boolean(raw.solved);
  if (p.solved) p.symbols = [...SYMBOL_ORDER];
  else if (Array.isArray(raw.symbols)) {
    // Só restaura prefixos válidos da ordem.
    const prefix = [];
    for (const id of raw.symbols) {
      if (SYMBOL_ORDER[prefix.length] === id) prefix.push(id); else break;
    }
    p.symbols = prefix;
  }
  p.bossDown = Boolean(raw.bossDown);
  return p;
}
