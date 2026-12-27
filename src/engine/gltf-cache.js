import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Bibliotecas de animação (ex.: UAL) são compartilhadas entre jogador e
// inimigos: o GLB é baixado e analisado uma única vez por página.
const loader = new GLTFLoader();
const libraries = new Map();

export function loadAnimationLibrary(url) {
  let pending = libraries.get(url);
  if (!pending) {
    pending = loader.loadAsync(url).then((gltf) => {
      const clips = gltf.animations;
      // Só os clipes são usados; a cena do GLB (malhas, texturas) é liberada.
      gltf.scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        for (const m of [].concat(o.material || [])) {
          for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
          m.dispose();
        }
      });
      return clips;
    }).catch((err) => { libraries.delete(url); throw err; });
    libraries.set(url, pending);
  }
  return pending;
}
