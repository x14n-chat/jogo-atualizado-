import * as THREE from 'three';

const presets = {
  day: {
    zenith: 0x377cbe, horizon: 0xb8d9ec, cloud: 0xfff6e4, sun: 0xffe9ba,
    direction: [0.45, 0.78, 0.43], fog: 0xb8d9ec, ambient: 0xe4f2ff,
    ground: 0x697c62, ambientIntensity: 1.6, sunIntensity: 3.0, exposure: 1.05
  },
  golden: {
    zenith: 0x5e729c, horizon: 0xffb477, cloud: 0xffdbc5, sun: 0xffd181,
    direction: [0.72, 0.27, -0.64], fog: 0xd7a08a, ambient: 0xabc5f1,
    ground: 0x8b625a, ambientIntensity: 1.25, sunIntensity: 3.4, exposure: 1.03
  },
  night: {
    zenith: 0x0a1433, horizon: 0x293c63, cloud: 0x263858, sun: 0xc6d9ff,
    direction: [-0.42, 0.49, -0.76], fog: 0x263a58, ambient: 0xa3bcf5,
    ground: 0x5a6380, ambientIntensity: 0.95, sunIntensity: 0.58, exposure: 1.13
  }
};

const vertexShader = `
varying vec3 vDirection;
void main() {
  vDirection = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const fragmentShader = `
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 cloudColor;
uniform vec3 sunColor;
uniform vec3 sunDirection;
uniform float night;
varying vec3 vDirection;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x),
             mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
}
void main() {
  vec3 d = normalize(vDirection);
  float h = clamp(d.y, 0.0, 1.0);
  vec3 color = mix(horizon, zenith, pow(max(h, 0.0001), 0.52));
  float facing = max(dot(d, sunDirection), 0.0);
  color += sunColor * pow(max(facing, 0.0001), 18.0) * mix(0.14, 0.035, night);
  color = mix(color, sunColor * mix(2.0, 0.9, night), smoothstep(0.9992, 0.99965, facing));

  if (night > 0.5 && d.y > 0.05) {
    vec2 starGrid = vec2(atan(d.z, d.x), asin(clamp(d.y, -1.0, 1.0))) * 27.0;
    vec2 cell = floor(starGrid);
    float density = hash(cell);
    vec2 center = vec2(hash(cell + 19.0), hash(cell - 7.0)) * 0.56 + 0.22;
    float point = 1.0 - smoothstep(0.035, 0.105, length(fract(starGrid) - center));
    float stars = point * step(0.91, density) * smoothstep(0.05, 0.24, d.y);
    color += vec3(0.49, 0.65, 0.90) * stars * density;
  }

  if(d.y > 0.025) {
    // Duas oitavas em vez de três: o céu cobre a tela toda e cada noise()
    // roda para cada pixel; a diferença visual é mínima.
    vec2 p = d.xz / max(d.y + 0.28, 0.3) * 3.8;
    float n = noise(p) * 0.66 + noise(p*2.1+12.0) * 0.34;
    float clouds = smoothstep(0.58, 0.76, n) * smoothstep(0.025, 0.19, d.y);
    color = mix(color, cloudColor, clouds * 0.75);
  }
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const TIME_KEYS = [
  { h: 0, zenith: 0x0a1433, horizon: 0x223354, cloud: 0x243452, sun: 0xbdd4ff, fog: 0x1e2e4d, ambient: 0x8ea9e0, ground: 0x454e66, ambientI: 0.9, sunI: 0.52, exp: 1.12, night: 1 },
  { h: 5.5, zenith: 0x283e73, horizon: 0xffa67e, cloud: 0xffccb8, sun: 0xffbe88, fog: 0xc28f82, ambient: 0xc2b8df, ground: 0x6b5a55, ambientI: 1.15, sunI: 1.8, exp: 1.06, night: 0.45 },
  { h: 8, zenith: 0x3b7ec2, horizon: 0xc4e0f0, cloud: 0xfff8eb, sun: 0xffecc2, fog: 0xc4e0f0, ambient: 0xe6f3ff, ground: 0x697c62, ambientI: 1.55, sunI: 2.85, exp: 1.05, night: 0 },
  { h: 12.5, zenith: 0x2f74ba, horizon: 0xb8d9ec, cloud: 0xfffaf0, sun: 0xfff1cc, fog: 0xb8d9ec, ambient: 0xe8f4ff, ground: 0x6b7f62, ambientI: 1.65, sunI: 3.15, exp: 1.04, night: 0 },
  { h: 17.8, zenith: 0x566996, horizon: 0xffad6b, cloud: 0xffd7bf, sun: 0xffcb78, fog: 0xd99b80, ambient: 0xb2c3eb, ground: 0x865d52, ambientI: 1.28, sunI: 3.25, exp: 1.03, night: 0.12 },
  { h: 20, zenith: 0x1a264d, horizon: 0x574c6e, cloud: 0x45435e, sun: 0xcfd7ff, fog: 0x383e5c, ambient: 0x91a7dc, ground: 0x50536a, ambientI: 1.0, sunI: 0.85, exp: 1.09, night: 0.85 },
  { h: 24, zenith: 0x0a1433, horizon: 0x223354, cloud: 0x243452, sun: 0xbdd4ff, fog: 0x1e2e4d, ambient: 0x8ea9e0, ground: 0x454e66, ambientI: 0.9, sunI: 0.52, exp: 1.12, night: 1 }
];

const _cA = new THREE.Color();
const _cB = new THREE.Color();
function lerpHex(out, a, b, t) {
  _cA.setHex(a);
  _cB.setHex(b);
  out.copy(_cA).lerp(_cB, t);
}

// The sky is an original procedural shader. No textures, models or external assets.
export function createAtmosphere(scene, camera, renderer, hemisphere, sun) {
  const uniforms = {
    zenith: {value: new THREE.Color()}, horizon: {value: new THREE.Color()},
    cloudColor: {value: new THREE.Color()}, sunColor: {value: new THREE.Color()},
    sunDirection: {value: new THREE.Vector3()}, night: {value: 0}
  };
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms, side: THREE.BackSide,
    depthWrite: false, fog: false
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(125, 32, 20), material);
  sky.renderOrder = -1000;
  sky.frustumCulled = false;
  scene.add(sky);

  let currentHour = 11.5;
  let nightFactor = 0;

  function apply(name) {
    const p = Object.hasOwn(presets, name) ? presets[name] : presets.day;
    currentHour = name === 'night' ? 0.5 : name === 'golden' ? 17.8 : 11.5;
    nightFactor = name === 'night' ? 1 : 0;
    uniforms.night.value = nightFactor;
    uniforms.zenith.value.setHex(p.zenith);
    uniforms.horizon.value.setHex(p.horizon);
    uniforms.cloudColor.value.setHex(p.cloud);
    uniforms.sunColor.value.setHex(p.sun);
    uniforms.sunDirection.value.set(...p.direction).normalize();
    scene.fog.color.setHex(p.fog);
    hemisphere.color.setHex(p.ambient);
    hemisphere.groundColor.setHex(p.ground);
    hemisphere.intensity = p.ambientIntensity;
    sun.color.setHex(p.sun);
    sun.intensity = p.sunIntensity;
    sun.position.copy(uniforms.sunDirection.value).multiplyScalar(42);
    renderer.toneMappingExposure = p.exposure;
  }

  function setTimeOfDay(hour) {
    currentHour = ((Number(hour) % 24) + 24) % 24;
    let a = TIME_KEYS[0], b = TIME_KEYS[TIME_KEYS.length - 1];
    for (let i = 0; i < TIME_KEYS.length - 1; i++) {
      if (currentHour >= TIME_KEYS[i].h && currentHour <= TIME_KEYS[i + 1].h) {
        a = TIME_KEYS[i];
        b = TIME_KEYS[i + 1];
        break;
      }
    }
    const span = Math.max(0.001, b.h - a.h);
    const t = Math.max(0, Math.min(1, (currentHour - a.h) / span));
    const smooth = t * t * (3 - 2 * t);
    lerpHex(uniforms.zenith.value, a.zenith, b.zenith, smooth);
    lerpHex(uniforms.horizon.value, a.horizon, b.horizon, smooth);
    lerpHex(uniforms.cloudColor.value, a.cloud, b.cloud, smooth);
    lerpHex(uniforms.sunColor.value, a.sun, b.sun, smooth);
    lerpHex(scene.fog.color, a.fog, b.fog, smooth);
    lerpHex(hemisphere.color, a.ambient, b.ambient, smooth);
    lerpHex(hemisphere.groundColor, a.ground, b.ground, smooth);
    sun.color.copy(uniforms.sunColor.value);
    hemisphere.intensity = a.ambientI + (b.ambientI - a.ambientI) * smooth;
    sun.intensity = a.sunI + (b.sunI - a.sunI) * smooth;
    renderer.toneMappingExposure = a.exp + (b.exp - a.exp) * smooth;
    nightFactor = a.night + (b.night - a.night) * smooth;
    uniforms.night.value = nightFactor;

    // Sol/lua descrevem arco suave pelo céu; durante a noite a lua ilumina do alto.
    const dayAngle = ((currentHour - 6) / 12) * Math.PI;
    const isNightArc = currentHour < 6 || currentHour > 18;
    const sx = isNightArc ? -Math.cos((currentHour / 24) * Math.PI * 2) * 0.55 : Math.cos(dayAngle) * 0.78;
    const sy = isNightArc ? 0.52 : Math.max(0.18, Math.sin(dayAngle) * 0.85);
    const sz = isNightArc ? -0.68 : 0.42;
    uniforms.sunDirection.value.set(sx, sy, sz).normalize();
    sun.position.copy(uniforms.sunDirection.value).multiplyScalar(42);
  }

  apply('day');
  return {
    apply,
    setTimeOfDay,
    get hour() { return currentHour; },
    get nightFactor() { return nightFactor; },
    update: () => sky.position.copy(camera.position)
  };
}
