import {test} from 'node:test';
import assert from 'node:assert/strict';
import {placementFrame,PLACEMENT_DURATION,renderPixelRatio,QUALITY} from '../dist/motion.js';
test('a chegada assenta no livro real e as camadas desaparecem no final',()=>{
  const start=placementFrame(0),arrival=placementFrame(400),end=placementFrame(PLACEMENT_DURATION);
  assert.equal(start.glow,0);assert.equal(start.particles,0);assert.equal(start.depth,.7);
  assert.ok(arrival.depth<start.depth);assert.ok(arrival.glow>0);assert.ok(arrival.particles>0);
  assert.deepEqual([end.depth,end.scale,end.tilt,end.glow,end.particles,end.done],[0,1,-0,0,0,true]);
});
test('seek para trás e replay são determinísticos e os valores permanecem finitos',()=>{
  const preparation=placementFrame(120);placementFrame(1100);assert.deepEqual(placementFrame(120),preparation);
  for(let t=0;t<=1400;t+=10){const f=placementFrame(t);for(const value of Object.values(f))assert.ok(typeof value==='boolean'||Number.isFinite(value));assert.ok(f.glow>=0&&f.glow<=1);assert.ok(f.particles>=0&&f.particles<=1);}
});
test('Ultra permite superamostragem sem ultrapassar o orçamento de píxeis',()=>{
  assert.equal(renderPixelRatio('ultra',1,1920,1080),1.5);assert.equal(renderPixelRatio('light',3,1920,1080),1);
  for(const quality of Object.keys(QUALITY)){const ratio=renderPixelRatio(quality,3,3840,2160);assert.ok(3840*2160*ratio*ratio<=QUALITY[quality].pixels+1);}
});
