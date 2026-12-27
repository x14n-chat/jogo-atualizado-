// Preferências locais da arena; não armazena modelos, credenciais nem dados de partida.
export const SETTINGS_KEY = 'neon-pulse.settings.v1';
const defaults = Object.freeze({mode:'timed',sensitivity:.003,quality:'balanced',atmosphere:'day',skin:'#293e50',sound:true,reducedMotion:false});
const choices = {
 mode:['timed','free'],quality:['low','balanced','high'],atmosphere:['day','golden','night'],
 skin:['#293e50','#6a3b63','#507550']
};
export function normalizeSettings(value, preferReducedMotion = false) {
 const input = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
 const result = {...defaults,reducedMotion:preferReducedMotion === true};
 for(const [key,allowed] of Object.entries(choices)) if(allowed.includes(input[key])) result[key]=input[key];
 if(typeof input.sensitivity==='number' && Number.isFinite(input.sensitivity))
   result.sensitivity=Math.round(Math.max(.001,Math.min(.007,input.sensitivity))*2000)/2000;
 for(const key of ['sound','reducedMotion']) if(typeof input[key]==='boolean')result[key]=input[key];
 return result;
}
export function createSettingsStore(storage, preferReducedMotion = false) {
 let saved=normalizeSettings(null,preferReducedMotion);
 try {const raw=storage?.getItem(SETTINGS_KEY);if(raw)saved=normalizeSettings(JSON.parse(raw),preferReducedMotion);}catch{}
 return {
  read:()=>({...saved}),
  write(value) {
   saved=normalizeSettings(value,preferReducedMotion);
   try{storage?.setItem(SETTINGS_KEY,JSON.stringify(saved));return Boolean(storage);}catch{return false;}
  },
  reset() {
   saved=normalizeSettings(null,preferReducedMotion);
   try{storage?.removeItem(SETTINGS_KEY);return Boolean(storage);}catch{return false;}
  }
 };
}
export function getBrowserStorage() {
 try{return globalThis.localStorage;}catch{return null;}
}
