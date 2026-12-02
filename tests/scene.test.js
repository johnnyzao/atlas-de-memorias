import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {restoreSections,addSection} from '../dist/model.js';
import {positionLabel} from '../dist/scene-details.js';
// Exercise actual Three.js geometry and scene methods without claiming WebGL/visual QA.
registerHooks({resolve(specifier,context,next){return next(specifier==='three'?new URL('../dist/vendor/three.module.js',import.meta.url).href:specifier,context);}});
const THREE=await import('../dist/vendor/three.module.js');
const {LibraryRoom}=await import('../dist/library3d.js');
const gradient={addColorStop(){}};
const context=new Proxy({createRadialGradient:()=>gradient,createLinearGradient:()=>gradient},{get:(obj,key)=>obj[key]||(()=>{})});
function element(){return {style:{},setAttribute(){},addEventListener(){},remove(){},getContext:()=>context,append(){},replaceChildren(){}};}
globalThis.document={createElement:element};globalThis.innerWidth=1440;globalThis.devicePixelRatio=1;
globalThis.requestAnimationFrame=callback=>{callback(0);};
function makeRoom(){
  const room=Object.create(LibraryRoom.prototype);
  Object.assign(room,{sections:restoreSections(),scene:new THREE.Scene(),camera:new THREE.PerspectiveCamera(),lookAt:new THREE.Vector3(),host:{getBoundingClientRect:()=>({width:1440,height:900})},renderer:{capabilities:{getMaxAnisotropy:()=>8,maxTextureSize:8192},shadowMap:{},setPixelRatio(){},setSize(){}},loader:{loadAsync:async()=>new THREE.Texture()},staticBatches:new Map(),occluders:[],dynamic:new THREE.Group(),targets:[],anchorRecords:[],anchorHost:element(),bookObjects:[],albums:[],keys:new Set(),quality:'high',motion:true,animate(){}});
  room.scene.add(room.dynamic);return room;
}
test('a sala monta geometria real e acrescenta as seis estantes sem duplicar as originais',async()=>{
  const room=makeRoom();await room.build();assert.equal(room.targets.length,6);
  let sections=room.sections.map(({sign,...s})=>s);for(let i=0;i<6;i++)sections=addSection(sections,`Galeria ${i}`,`gallery-${i}`);
  room.setSections(sections);assert.equal(room.targets.length,12);assert.equal(room.anchorRecords.length,12);
  assert.equal(room.staticBatches.size,0);assert.ok(room.decorativeMeshes.every(m=>m.count>0));
  const renamed=sections.map(({sign,...s})=>({...s,name:s.id==='gallery-0'?'Verões':s.name}));room.setSections(renamed);assert.equal(room.targets.length,12);assert.equal(room.anchorRecords.length,12);
  for(const section of renamed){const p=room.slotPosition({section:section.id,row:2,col:5});assert.ok(Number.isFinite(p.x+p.y+p.z));assert.ok(Math.abs(p.y-(section.level?10.85:4.44))<.00001);}
});
test('um álbum na galeria tem escala, posição, picking e efeito com recursos reutilizáveis',async()=>{
  const room=makeRoom();await room.build();const sections=addSection(room.sections,'Viagens','travels');room.setSections(sections);
  const album={id:'mine',location:'Portugal',title:'Verão',year:2026,color:'#365b48',slot:{section:'travels',row:1,col:2},photos:[]};await room.setAlbums([album]);
  const group=room.bookObjects[0];assert.equal(group.scale.x,.68);assert.equal(group.children.length,4);assert.equal(room.targets.filter(t=>t.userData.kind==='album').length,1);
  const pose=room.sectionPose(sections[6]);room.camera.position.copy(pose.position);room.camera.lookAt(group.position);room.camera.updateMatrixWorld();room.scene.updateMatrixWorld(true);
  const ray=new THREE.Raycaster(room.camera.position,group.position.clone().sub(room.camera.position).normalize());assert.ok(ray.intersectObjects(room.targets).some(hit=>hit.object.userData.id==='mine'));
  const map=room.sharedPaper.map;let disposed=false;map.addEventListener('dispose',()=>disposed=true);
  room.revealAlbum('mine');const now=room.reveal.start;room.updateBookMotion(now+400,.016);assert.ok(room.revealRing.visible);room.updateBookMotion(now+1100,.016);assert.equal(room.revealRing.visible,false);assert.equal(room.revealMotes.visible,false);assert.ok(group.position.distanceTo(group.userData.base)<.00001);
  await room.setAlbums([album]);assert.equal(disposed,false);assert.equal(room.bookObjects.length,1);room.setMotion(false);assert.equal(room.reveal,null);assert.equal(room.revealRing.visible,false);
});
test('os letreiros afastam-se uns dos outros e não encobrem o título',()=>{
  const bounds={left:8,right:992,top:90,bottom:730};
  const heading={left:30,right:245,top:130,bottom:270};
  assert.equal(positionLabel(140,193,90,35,bounds,[heading]),null);
  const first=positionLabel(440,275,90,35,bounds,[heading]);
  const second=positionLabel(465,281,85,35,bounds,[heading,first.box]);
  assert.equal(first.y,275);
  assert.ok(second.box.top>first.box.bottom||second.box.bottom<first.box.top);
  assert.equal(positionLabel(10,400,85,35,bounds,[]),null);
});
test('a colocação atualiza o estado do botão sem o recriar',async()=>{
  const room=makeRoom();await room.build();
  room.currentSection='europe';room.placement={id:'draft'};room.refreshPlacement();
  const first=room.anchorRecords.find(a=>a.kind==='slot');
  room.selectSlot({section:'europe',row:0,col:0});
  assert.equal(room.anchorRecords.find(a=>a.kind==='slot'),first);
  assert.equal(first.element.className,'slot-anchor selected');
  room.selectSlot(null);
  assert.equal(first.element.className,'slot-anchor');
});
