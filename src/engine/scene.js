import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createAtmosphere } from './atmosphere.js';
import { createGraphicsController } from './graphics-quality.js';



export function createEngine(host){
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x8db9d5);scene.fog=new THREE.Fog(0x8db9d5,35,110);
const camera=new THREE.PerspectiveCamera(60,1,.1,180);camera.position.set(0,4,8);camera.lookAt(0,1.5,0);
// O EffectComposer já renderiza num render target próprio: o antialias do
// contexto padrão não teria efeito e só custaria GPU.
const renderer=new THREE.WebGLRenderer({antialias:false});renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;host.append(renderer.domElement);
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));const bloom=new UnrealBloomPass(new THREE.Vector2(1,1),.32,.4,.95);composer.addPass(bloom);composer.addPass(new OutputPass());
const hemisphere=new THREE.HemisphereLight(0xd5e9ff,0x576246,2.4);scene.add(hemisphere);
const light=new THREE.DirectionalLight(0xffedd4,2.7);light.position.set(15,25,12);light.castShadow=true;light.shadow.mapSize.set(1024,1024);Object.assign(light.shadow.camera,{left:-30,right:30,top:30,bottom:-30,near:1,far:115});scene.add(light);

light.shadow.bias = -0.0008;
light.shadow.normalBias = .08;
const atmosphere=createAtmosphere(scene,camera,renderer,hemisphere,light);
const graphics=createGraphicsController(renderer,composer,light,bloom);
graphics.apply('balanced');
return {scene,camera,renderer,composer,atmosphere,graphics,sun:light};
}
