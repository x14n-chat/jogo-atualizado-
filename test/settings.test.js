import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SETTINGS_KEY,normalizeSettings,createSettingsStore} from '../src/ui/settings.js';

function memoryStorage(){const data=new Map();return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};}
test('defaults respeitam a preferência de movimento reduzido',()=>{
 const x=normalizeSettings(null,true);assert.equal(x.reducedMotion,true);assert.equal(x.quality,'balanced');assert.equal(x.sound,true);
 assert.equal(normalizeSettings({reducedMotion:false},true).reducedMotion,false);
});
test('valores inválidos são descartados e campos numéricos limitados',()=>{
 const x=normalizeSettings({quality:'invalid',sensitivity:99,sound:'false',skin:'bogus',extra:'x'});
 assert.equal(x.quality,'balanced');assert.equal(x.sensitivity,.007);assert.equal(x.sound,true);assert.equal(x.skin,'#293e50');assert.equal('extra' in x,false);
 assert.equal(normalizeSettings({sensitivity:.00326}).sensitivity,.0035);
});
test('preferências persistem e reset remove apenas a chave da arena',()=>{
 const storage=memoryStorage();storage.setItem('other','keep');
 const store=createSettingsStore(storage);assert.equal(store.write({...store.read(),quality:'high',sound:false}),true);
 const reloaded=createSettingsStore(storage);assert.equal(reloaded.read().quality,'high');assert.equal(reloaded.read().sound,false);
 assert.equal(reloaded.reset(),true);assert.equal(storage.getItem(SETTINGS_KEY),undefined);assert.equal(storage.getItem('other'),'keep');assert.equal(reloaded.read().quality,'balanced');
});
test('armazenamento corrompido ou indisponível não impede uso da arena',()=>{
 const broken=memoryStorage();broken.setItem(SETTINGS_KEY,'{bad');assert.equal(createSettingsStore(broken).read().quality,'balanced');
 const blocked={getItem(){throw new Error('blocked')},setItem(){throw new Error('blocked')},removeItem(){throw new Error('blocked')}};
 const store=createSettingsStore(blocked);assert.equal(store.write({...store.read(),mode:'free'}),false);assert.equal(store.read().mode,'free');assert.equal(store.reset(),false);assert.equal(store.read().mode,'timed');
});
