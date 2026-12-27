// Perfis de qualidade gráficos: apenas apresentação e custo de renderização.
const PROFILES = Object.freeze({
  low: Object.freeze({label:'Leve',pixelRatio:.85,shadows:false,shadowSize:512,bloom:false,bloomStrength:0}),
  balanced: Object.freeze({label:'Equilibrado',pixelRatio:1,shadows:true,shadowSize:1024,bloom:true,bloomStrength:.32}),
  high: Object.freeze({label:'Alto',pixelRatio:1.5,shadows:true,shadowSize:2048,bloom:true,bloomStrength:.48})
});

export function resolveGraphicsProfile(name, deviceRatio = 1, maxTextureSize = 2048) {
  const key = Object.hasOwn(PROFILES,name) ? name : 'balanced';
  const p = PROFILES[key];
  const safeRatio = Number.isFinite(deviceRatio) && deviceRatio > 0 ? deviceRatio : 1;
  const safeTextureSize = Number.isFinite(maxTextureSize) && maxTextureSize > 0 ? maxTextureSize : 2048;
  return {...p,key,pixelRatio:Math.min(safeRatio,p.pixelRatio),shadowSize:Math.min(safeTextureSize,p.shadowSize)};
}

export function createGraphicsController(renderer, composer, sun, bloom, getDeviceRatio = () => globalThis.devicePixelRatio || 1) {
  let current = null;
  return {
    apply(name) {
      const p = resolveGraphicsProfile(name,getDeviceRatio(),renderer.capabilities.maxTextureSize);
      renderer.setPixelRatio(p.pixelRatio);
      composer.setPixelRatio(p.pixelRatio);
      renderer.shadowMap.enabled=p.shadows;
      sun.castShadow=p.shadows;
      if(sun.shadow.mapSize.x!==p.shadowSize || sun.shadow.mapSize.y!==p.shadowSize) {
        sun.shadow.mapSize.set(p.shadowSize,p.shadowSize);
        // O Three.js recria o render target no próximo frame.
        if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}
        if(sun.shadow.mapPass){sun.shadow.mapPass.dispose();sun.shadow.mapPass=null;}
      }
      sun.shadow.needsUpdate=p.shadows;
      bloom.enabled=p.bloom;
      bloom.strength=p.bloomStrength;
      current=p;
      return p;
    },
    get current(){return current;}
  };
}

export function describeGraphicsProfile(profile) {
  return profile.shadows
    ? `Resolução ×${profile.pixelRatio.toFixed(2)} · sombras ${profile.shadowSize}px · brilho ${profile.bloom?'ativo':'desligado'}`
    : `Resolução ×${profile.pixelRatio.toFixed(2)} · sombras e brilho desligados`;
}
