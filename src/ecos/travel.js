// Rede de travessia: dados das Dez Cidades do Céu, estado local e curva do bonde.
// Módulo puro (sem THREE/DOM) para poder ser testado com node:test.

export const CITIES = Object.freeze([
  {
    id: 'vespera', name: 'Véspera', emblem: 'compass', altitude: 1240,
    arrival: 'Praça das Lanternas', color: '#ffd79a', map: { x: 17, y: 58 },
    hint: 'Lanternas, a Bússola e o primeiro eco.'
  },
  {
    id: 'marevia', name: 'Marévia', emblem: 'wheel', altitude: 1180,
    arrival: 'Doca dos Canais', color: '#7fe6df', map: { x: 31, y: 38 },
    hint: 'Só o bonde cruza os canais por enquanto.'
  },
  {
    id: 'verdelume', name: 'Verdelume', emblem: 'leaf', altitude: 1310,
    arrival: 'Terraço das Fontes', color: '#9fe08a', map: { x: 47, y: 64 },
    hint: 'Fontes verdes sobem além das copas.'
  },
  {
    id: 'brumaforte', name: 'Brumaforte', emblem: 'fort', altitude: 1420,
    arrival: 'Portão de Névoa', color: '#b9c6cf', map: { x: 60, y: 30 },
    hint: 'Uma fortaleza invisível dentro da neblina.'
  },
  {
    id: 'aurifenda', name: 'Aurifenda', emblem: 'gold', altitude: 1270,
    arrival: 'Mercado do Ouro', color: '#ffc36b', map: { x: 72, y: 57 },
    hint: 'Onde a luz do entardecer nunca termina.'
  },
  {
    id: 'cristalvia', name: 'Cristálvia', emblem: 'crystal', altitude: 1500,
    arrival: 'Ponte de Vidro', color: '#b7e9ff', map: { x: 83, y: 40 },
    hint: 'Cristais cantam quando o vento aperta.'
  },
  {
    id: 'umbrafio', name: 'Umbrafio', emblem: 'inverted', altitude: 1080,
    arrival: 'Raiz do Abismo', color: '#9c8fd8', map: { x: 40, y: 81 },
    hint: 'Uma cidade de cabeça para baixo.'
  },
  {
    id: 'solarion', name: 'Solárion', emblem: 'orbit', altitude: 1560,
    arrival: 'Anel do Meio-Dia', color: '#ffe2a1', map: { x: 68, y: 73 },
    hint: 'Três anéis orbitam a torre central.'
  },
  {
    id: 'nivaria', name: 'Nivária', emblem: 'aurora', altitude: 1650,
    arrival: 'Mirante da Aurora', color: '#a6f0d8', map: { x: 87, y: 66 },
    hint: 'A aurora atravessa a neve todo entardecer.'
  },
  {
    id: 'altaves', name: 'Altavés', emblem: 'beacon', altitude: 1720,
    arrival: 'Farol Dourado', color: '#ffd27a', map: { x: 55, y: 15 },
    hint: 'Um farol de pedra partida no ponto mais alto.'
  }
]);

// Região terrestre: o chão sempre sob as Dez Cidades do Céu. É o ponto de
// partida e de retorno; não conta nas dez cidades flutuantes.
export const PLANICIE = Object.freeze({
  id: 'planicie', name: 'Planície de Aurora', emblem: 'valley', kind: 'ground',
  altitude: 0, arrival: 'Portal da Colina', color: '#a8d47f', map: { x: 12, y: 92 },
  hint: 'A terra sob as cidades. A estrada começa e volta aqui.'
});

export const ALL_CITIES = Object.freeze([...CITIES, PLANICIE]);
export const STARTER_CITY = PLANICIE.id;

const known = new Set(ALL_CITIES.map((c) => c.id));

export function cityById(id) {
  return ALL_CITIES.find((c) => c.id === id) || null;
}

export function isKnownCity(id) {
  return known.has(id);
}

function uniqueKnown(ids) {
  const out = [];
  for (const raw of Array.isArray(ids) ? ids : []) {
    const id = String(raw || '');
    if (!known.has(id) || out.includes(id)) continue;
    out.push(id);
  }
  if (!out.includes(STARTER_CITY)) out.unshift(STARTER_CITY);
  return out;
}

export function createTravelState(unlocked = [STARTER_CITY], current = STARTER_CITY) {
  const list = uniqueKnown(unlocked);
  // A cidade atual pode estar fora da rede: é o caso da primeira chegada
  // física a Marévia pelo bonde, antes de o círculo ser ativado.
  return {
    unlocked: list,
    current: known.has(current) ? current : STARTER_CITY
  };
}

export function isUnlocked(state, id) {
  return Boolean(state) && Array.isArray(state.unlocked) && state.unlocked.includes(id);
}

// Retorna true apenas na primeira vez que a cidade entra na rede.
export function unlockCity(state, id) {
  if (!state || !known.has(id) || isUnlocked(state, id)) return false;
  state.unlocked.push(id);
  return true;
}

export function setCurrentCity(state, id) {
  if (!state || !isUnlocked(state, id)) return false;
  state.current = id;
  return true;
}

export function networkProgress(state) {
  const list = Array.isArray(state?.unlocked) ? state.unlocked : [];
  const sky = list.filter((id) => id !== PLANICIE.id && known.has(id)).length;
  return { unlocked: sky, total: CITIES.length, label: `${sky} de ${CITIES.length} cidades do céu na rede` };
}

export function serializeTravel(state) {
  const safe = createTravelState(state?.unlocked, state?.current);
  return { unlocked: [...safe.unlocked], current: safe.current };
}

export function restoreTravel(raw) {
  if (!raw || typeof raw !== 'object') return createTravelState();
  return createTravelState(raw.unlocked, raw.current);
}

// --- Rotas ---------------------------------------------------------------
// O bonde segue uma curva quadrática suspensa entre as duas docas.
export const TRAM_DOCK_VESPERA = Object.freeze({ x: 35.5, y: 1.6, z: 10 });
export const TRAM_DOCK_MAREVIA = Object.freeze({ x: -36, y: 1.6, z: -148 });
export const TRAM_CONTROL = Object.freeze({ x: -20, y: 34, z: -65 });
export const TRAM_DURATION = 8;

export function tramPoint(t, from = TRAM_DOCK_VESPERA, to = TRAM_DOCK_MAREVIA, control = TRAM_CONTROL) {
  const k = Math.max(0, Math.min(1, Number(t) || 0));
  const inv = 1 - k;
  return {
    x: inv * inv * from.x + 2 * inv * k * control.x + k * k * to.x,
    y: inv * inv * from.y + 2 * inv * k * control.y + k * k * to.y,
    z: inv * inv * from.z + 2 * inv * k * control.z + k * k * to.z
  };
}

// Derivada da curva: direção normalizada de viagem.
export function tramTangent(t, from = TRAM_DOCK_VESPERA, to = TRAM_DOCK_MAREVIA, control = TRAM_CONTROL) {
  const k = Math.max(0, Math.min(1, Number(t) || 0));
  const dx = 2 * (1 - k) * (control.x - from.x) + 2 * k * (to.x - control.x);
  const dy = 2 * (1 - k) * (control.y - from.y) + 2 * k * (to.y - control.y);
  const dz = 2 * (1 - k) * (control.z - from.z) + 2 * k * (to.z - control.z);
  const len = Math.hypot(dx, dy, dz) || 1;
  return { x: dx / len, y: dy / len, z: dz / len };
}

// Ângulo Y para um objeto cujo "frente" local é -Z acompanhar a tangente.
export function headingYaw(dir) {
  return Math.atan2(-dir.x, -dir.z);
}
