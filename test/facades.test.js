import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {facadeWindows,createFacadeBuilder} from '../src/world/facades.js';

test('janelas permanecem dentro da fachada e deixam a porta desobstruída',()=>{
 for(const w of [7,8])for(const h of [4,5,6,7]){
  const windows=facadeWindows(w,h,true);
  assert.ok(windows.length>0);
  for(const {u,y} of windows){
   assert.ok(Math.abs(u)+.52<w/2);
   assert.ok(y+.525<h);
   assert.ok(y>=2.25||Math.abs(u)>=1.1);
  }
 }
});
test('fachadas usam lotes instanciados e suportam telhados variados',()=>{
 const scene=new THREE.Scene(),builder=createFacadeBuilder(scene);
 builder.add(0,0,8,7,5,0);builder.add(15,0,7,8,6,1);builder.finish();
 const batches=scene.children.filter(o=>o.isInstancedMesh);
 assert.ok(batches.length>0&&batches.length<20);
 assert.ok(batches.reduce((total,o)=>total+o.count,0)>100);
 assert.ok(scene.children.some(o=>o.geometry?.type==='ExtrudeGeometry'));
 for(const o of batches)assert.ok(o.boundingSphere.radius>0);
});
