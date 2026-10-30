import test from 'node:test';
import assert from 'node:assert/strict';
import {beginLayerTiming,advanceLayerTiming,finishLayerTiming} from '../../src/host/services/layered-run-timing.js';
test('elapsed stages partition wall time and resume starts a new measurement without old image charges',()=>{
 const t={stage:'extract',generationAttempts:12};beginLayerTiming(t,100);
 t.stage='verification';advanceLayerTiming(t,500);t.generationAttempts=13;
 finishLayerTiming(t,700);advanceLayerTiming(t,9000);
 assert.deepEqual(t.performance.stageMs,{extract:400,verification:200});
 assert.equal(t.performance.totalMs,600);assert.equal(t.performance.imageRequests,1);
 beginLayerTiming(t,10000);finishLayerTiming(t,10010);
 assert.equal(t.performance.totalMs,10);assert.equal(t.performance.imageRequests,0);
});
