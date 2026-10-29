import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_SECTIONS,MAX_SECTIONS,restoreSections,addSection,validSlot,freeSlot,firstFreeSlot,resolvePlacements,slotKey,validateFiles} from '../dist/model.js';
test('rejeita secções inexistentes e coordenadas fora da prateleira',()=>{for(const s of [{section:'unknown',row:0,col:0},{section:'europe',row:-1,col:0},{section:'europe',row:3,col:0},{section:'europe',row:0,col:6},{section:'europe',row:.5,col:0},null])assert.equal(validSlot(s),false);assert.equal(validSlot({section:'europe',row:2,col:5}),true);});
test('um livro não pode ocupar o lugar de outro; pode conservar o seu lugar',()=>{const slot={section:'europe',row:1,col:2};const albums=[{id:'a',slot}];assert.equal(freeSlot(slot,albums),false);assert.equal(freeSlot(slot,albums,'a'),true);});
test('reconcilia posições antigas e duplicadas sem perder álbuns ou fotografias',()=>{const photos=[{caption:'Uma memória'}];const s={section:'asia',row:1,col:1};const original=[{id:'a',slot:s,photos},{id:'b',slot:s,photos},{id:'legacy',photos}];const resolved=resolvePlacements(original);assert.equal(resolved.length,3);assert.equal(new Set(resolved.map(a=>slotKey(a.slot))).size,3);assert.ok(resolved.every(a=>validSlot(a.slot)));assert.strictEqual(resolved[2].photos,photos);assert.deepEqual(original[1].slot,s);});
test('respeita a nova posição guardada para um álbum de exemplo',()=>{const slot={section:'family',row:2,col:4};const a=resolvePlacements([{id:'demo',slot:{section:'asia',row:0,col:0}}],{demo:slot});assert.deepEqual(a[0].slot,slot);});
test('deteta uma secção cheia em vez de substituir um livro',()=>{const albums=Array.from({length:18},(_,i)=>({id:String(i),slot:{section:'africa',row:Math.floor(i/6),col:i%6}}));assert.equal(firstFreeSlot('africa',albums),null);assert.deepEqual(firstFreeSlot('africa',albums,'7'),{section:'africa',row:1,col:1});});
test('valida importações e o limite total ao juntar fotografias',()=>{const image={type:'image/jpeg',size:1000};assert.doesNotThrow(()=>validateFiles([],0));assert.doesNotThrow(()=>validateFiles([image],39));assert.throws(()=>validateFiles([image],40),/40/);assert.throws(()=>validateFiles([{type:'text/plain',size:100}]),/JPG/);assert.throws(()=>validateFiles([{type:'image/png',size:11*1024*1024}]),/10 MB/);});
test('adicionar uma secção conserva os lugares originais e usa uma baía da galeria',()=>{
  const original=restoreSections();const next=addSection(original,'Verões','summers');
  assert.equal(original.length,6);assert.equal(next.length,7);assert.deepEqual(next.slice(0,6),original);
  assert.deepEqual(next[6],{id:'summers',name:'Verões',side:-1,z:9,level:1});
  const slot={section:'summers',row:2,col:5};assert.equal(validSlot(slot,next),true);assert.equal(freeSlot(slot,[],null,next),true);
  assert.deepEqual(resolvePlacements([{id:'mine',slot,photos:[]}],{},next)[0].slot,slot);
});
test('recarregar conserva nomes, identificadores e livros nas secções adicionadas',()=>{
  let sections=restoreSections({names:{europe:'Portugal'}});sections=addSection(sections,'Aniversários','birthdays');sections=addSection(sections,'Férias','holidays');
  const stored=JSON.parse(JSON.stringify({names:Object.fromEntries(sections.map(s=>[s.id,s.name])),sections:sections.filter(s=>s.level)}));
  const restored=restoreSections(stored);assert.deepEqual(restored,sections);
  const slot={section:'holidays',row:1,col:3};assert.deepEqual(resolvePlacements([{id:'demo'}],{demo:slot},restored)[0].slot,slot);
  const full=Array.from({length:18},(_,i)=>({id:String(i),slot:{section:'holidays',row:Math.floor(i/6),col:i%6}}));assert.equal(firstFreeSlot('holidays',full,null,restored),null);assert.equal(freeSlot(slot,full,null,restored),false);
});
test('rejeita nomes repetidos, vazios e a criação além da capacidade física',()=>{
  let sections=restoreSections();for(const name of ['','  ','Europa','EUROPA','x'.repeat(33)])assert.throws(()=>addSection(sections,name,'new'));
  for(let i=6;i<MAX_SECTIONS;i++)sections=addSection(sections,`Secção ${i}`,`s${i}`);
  assert.throws(()=>addSection(sections,'Outra','another'),/12/);assert.equal(new Set(sections.map(s=>`${s.level}:${s.side}:${s.z}`)).size,12);
});
test('dados antigos e descritores inválidos não deslocam as alas originais',()=>{
  const sections=restoreSections({sections:[null,{id:'europe',name:'Duplicada'},{id:'bad'},{id:'custom',name:'Minha ala',side:50,z:NaN,level:50}]});
  assert.equal(sections.length,7);assert.deepEqual(sections.slice(0,6).map(({level,...s})=>s),DEFAULT_SECTIONS);assert.equal(sections[6].side,-1);assert.equal(sections[6].level,1);
});
