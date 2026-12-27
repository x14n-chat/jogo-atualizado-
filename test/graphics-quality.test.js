import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveGraphicsProfile,createGraphicsController,describeGraphicsProfile} from '../src/engine/graphics-quality.js';

test('perfis respeitam limites do dispositivo e não aceitam nomes inválidos',()=>{
 assert.equal(resolveGraphicsProfile('high',3,1024).pixelRatio,1.5);
 assert.equal(resolveGraphicsProfile('high',3,1024).shadowSize,1024);
 assert.equal(resolveGraphicsProfile('low',.75,4096).pixelRatio,.75);
 assert.equal(resolveGraphicsProfile('unknown',NaN).key,'balanced');
 assert.equal(resolveGraphicsProfile('constructor',2).key,'balanced');
});
test('alternar qualidade atualiza resolução, sombras e bloom sem perder estado',()=>{
 let renderRatio,composeRatio,disposed=0;
 const renderer={capabilities:{maxTextureSize:4096},shadowMap:{},setPixelRatio:v=>renderRatio=v};
 const composer={setPixelRatio:v=>composeRatio=v};
 const sun={castShadow:true,shadow:{mapSize:{x:1024,y:1024,set(x,y){this.x=x;this.y=y;}},map:{dispose(){disposed++;}},mapPass:null}};
 const bloom={enabled:true,strength:1};
 const g=createGraphicsController(renderer,composer,sun,bloom,()=>2);
 const low=g.apply('low');assert.equal(renderRatio,.85);assert.equal(composeRatio,.85);
 assert.equal(sun.castShadow,false);assert.equal(renderer.shadowMap.enabled,false);assert.equal(bloom.enabled,false);
 assert.equal(disposed,1);assert.equal(sun.shadow.map,null);
 assert.match(describeGraphicsProfile(low),/desligados/);
 const high=g.apply('high');assert.equal(sun.shadow.mapSize.x,2048);assert.equal(renderRatio,1.5);
 assert.equal(bloom.enabled,true);assert.equal(sun.castShadow,true);assert.equal(g.current,high);
 assert.equal(high.shadowSize,2048);
});
