import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRoundClock} from '../src/ui/round-clock.js';

test('a pausa preserva o tempo e a retomada continua de onde parou',()=>{
 let ms=0;const clock=createRoundClock(()=>ms);clock.start();
 ms=10000;assert.equal(clock.remaining(),35);clock.pause();
 ms=80000;assert.equal(clock.remaining(),35);clock.pause();
 clock.resume();ms=85000;assert.equal(clock.remaining(),30);
 ms=200000;assert.equal(clock.remaining(),0);
});
test('exploração livre não termina e reiniciar restaura o cronômetro',()=>{
 let ms=0;const clock=createRoundClock(()=>ms);clock.start('free');
 ms=500000;assert.equal(clock.remaining(),Infinity);clock.pause();
 clock.resume();assert.equal(clock.remaining(),Infinity);
 clock.start('timed');assert.equal(clock.remaining(),45);
});
