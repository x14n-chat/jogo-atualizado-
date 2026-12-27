import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import './style.css';

const viewport = document.querySelector('#viewport');
const status = document.querySelector('#status');
const animationButton = document.querySelector('#animate');
const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
viewport.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x171a24);
scene.fog = new THREE.Fog(0x171a24,12,35);
const camera = new THREE.PerspectiveCamera(45,1,.01,100);
const controls = new OrbitControls(camera,renderer.domElement);
controls.enableDamping = true;
scene.add(new THREE.HemisphereLight(0xbcd4ff,0x352822,2));
const key = new THREE.DirectionalLight(0xffe0bb,4);
key.position.set(4,7,5); key.castShadow=true;
key.shadow.mapSize.set(1024,1024); scene.add(key);
const rim = new THREE.DirectionalLight(0x9b9dff,3);
rim.position.set(-4,3,-3);scene.add(rim);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40,40),new THREE.MeshStandardMaterial({color:0x242938,roughness:.85}));
floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
const group=new THREE.Group();scene.add(group);
const demo=new THREE.Mesh(new THREE.IcosahedronGeometry(1,2),new THREE.MeshStandardMaterial({color:0xa5b4fc,metalness:.45,roughness:.25}));
demo.position.y=1;demo.castShadow=true;group.add(demo);
let mixer=null, playing=false, loadId=0;
const clock=new THREE.Clock();
function frame(){
 const box=new THREE.Box3().setFromObject(group), center=box.getCenter(new THREE.Vector3()), size=box.getSize(new THREE.Vector3());
 const d=Math.max(size.x,size.y,size.z,1)*2.2;
 controls.target.copy(center);camera.position.copy(center).add(new THREE.Vector3(d*.8,d*.55,d));controls.update();
}
function dispose(root){root.traverse(o=>{if(o.geometry)o.geometry.dispose();for(const m of [].concat(o.material||[])){for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose();}});}
function resize(){const w=viewport.clientWidth,h=viewport.clientHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();}
new ResizeObserver(resize).observe(viewport);resize();frame();
document.querySelector('#reset').onclick=frame;
animationButton.onclick=()=>{playing=!playing;animationButton.textContent=playing?'Pausar animação':'Reproduzir animação';};
async function loadModel(file){
 if(!file)return false;
 const id=++loadId;status.textContent='Carregando…';
 const url=URL.createObjectURL(file);
 try{
  const gltf=await new GLTFLoader().loadAsync(url);
  if(id!==loadId){dispose(gltf.scene);return;}
  const model=gltf.scene;
  const bounds=new THREE.Box3().setFromObject(model);
  const size=bounds.getSize(new THREE.Vector3());
  const extent=Math.max(size.x,size.y,size.z);
  if(!Number.isFinite(extent)||extent<=0){dispose(model);throw new Error('Modelo vazio');}
  model.scale.multiplyScalar(2/extent);
  const adjusted=new THREE.Box3().setFromObject(model), c=adjusted.getCenter(new THREE.Vector3());
  model.position.sub(new THREE.Vector3(c.x,adjusted.min.y,c.z));
  mixer?.stopAllAction();mixer=null;playing=false;
  for(const item of [...group.children]){group.remove(item);dispose(item);}
  model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  group.add(model);frame();
  animationButton.disabled=!gltf.animations.length;
  animationButton.textContent='Reproduzir animação';
  if(gltf.animations.length){mixer=new THREE.AnimationMixer(model);mixer.clipAction(gltf.animations[0]).play();}
  status.textContent=file.name;return true;
 }catch(err){if(id===loadId)status.textContent='Não foi possível abrir este GLB.';console.error(err);}
 finally{URL.revokeObjectURL(url);}
}
document.querySelector('#file').addEventListener('change',async e=>{await loadModel(e.target.files[0]);e.target.value='';});
renderer.setAnimationLoop(()=>{const dt=Math.min(clock.getDelta(),.1);if(playing)mixer?.update(dt);controls.update();renderer.render(scene,camera);});

const imageInput=document.querySelector('#image');
const imagePreview=document.querySelector('#image-preview');
const placeholder=document.querySelector('#image-placeholder');
const generate=document.querySelector('#generate');
const download=document.querySelector('#download');
const genStatus=document.querySelector('#generation-status');
const progress=document.querySelector('#progress');
let sourceImage=null, previewUrl=null, generated=null, running=false;
function sync(){generate.disabled=running||!sourceImage;imageInput.disabled=running;download.disabled=!generated||running;}
const debugOutput=document.querySelector('#debug-output');
function debug(event,details={}){const row={time:new Date().toLocaleTimeString(),event,...details};console.info('[CLAY DEBUG]',row);debugOutput.textContent=(debugOutput.textContent+'\n'+JSON.stringify(row)).trim().split('\n').slice(-30).join('\n');}
async function checkClay(){
 debug('health-check',{origin:location.origin,protocol:location.protocol,localHost:['localhost','127.0.0.1','[::1]'].includes(location.hostname)});
 try{const r=await fetch('/api/clay/status');const data=await r.json();debug('health-response',{status:r.status,code:data.code,backendStatus:data.backendStatus,...data.debug});genStatus.textContent=r.ok?'Clay conectado · '+data.provider:(data.error||'Clay indisponível.');}
 catch(error){debug('health-error',{type:error.name});genStatus.textContent='Servidor Clay não conectado.';}
}
checkClay();
document.querySelector('#check-clay').onclick=checkClay;
imageInput.addEventListener('change',()=>{
 const chosen=imageInput.files[0];
 if(!chosen)return;
 if(!['image/png','image/jpeg'].includes(chosen.type)||chosen.size>10*1024*1024){
  genStatus.textContent='Selecione PNG ou JPG com até 10 MB.';imageInput.value='';return;
 }
 sourceImage=chosen;
 if(previewUrl)URL.revokeObjectURL(previewUrl);
 previewUrl=URL.createObjectURL(chosen);imagePreview.src=previewUrl;imagePreview.hidden=false;placeholder.hidden=true;
 genStatus.textContent='Imagem pronta. Ao gerar, ela será enviada ao servidor Clay configurado.';sync();
});
generate.onclick=async()=>{
 if(!sourceImage||running)return;
 debug('generation-start',{bytes:sourceImage.size,type:sourceImage.type});
 running=true;generated=null;sync();progress.hidden=false;progress.removeAttribute('value');
 genStatus.textContent='Enviando imagem e aguardando geração na GPU…';
 try{
  const r=await fetch('/api/clay/generate',{method:'POST',headers:{'Content-Type':sourceImage.type},body:sourceImage});
  debug('generation-response',{status:r.status,id:r.headers.get('X-Clay-Request-Id')});
  if(!r.ok){const data=await r.json();debug('backend-error',{code:data.code,backendStatus:data.backendStatus,...data.debug});throw new Error(data.error||'Falha na geração.');}
  const blob=await r.blob();const file=new File([blob],sourceImage.name.replace(/\.[^.]+$/,'')+'.glb',{type:'model/gltf-binary'});
  genStatus.textContent='Modelo recebido. Carregando visualização…';
  if(!await loadModel(file))throw new Error('Não foi possível visualizar o modelo recebido.');
  debug('glb-loaded',{bytes:file.size});generated=file;genStatus.textContent='Modelo 3D gerado! Você pode visualizar e baixar em GLB.';
 }catch(error){debug('generation-error',{type:error.name});genStatus.textContent=error.message;}
 finally{running=false;progress.hidden=true;sync();}
};
download.onclick=()=>{if(!generated)return;const url=URL.createObjectURL(generated);const a=document.createElement('a');a.href=url;a.download=generated.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
