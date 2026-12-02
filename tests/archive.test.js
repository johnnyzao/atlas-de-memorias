import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeArchive,readArchive} from '../dist/archive.js';

test('a cópia ZIP conserva os bytes originais, as legendas e os dados do álbum',async()=>{
  const bytes=await readFile(new URL('../dist/assets/portugal-1.jpg',import.meta.url));
  const input={id:crypto.randomUUID(),title:'Recordações do verão',location:'Portugal',year:2026,color:'#365b48',note:'Um verão bonito',slot:{section:'europe',row:0,col:1},createdAt:Date.now(),photos:[{caption:'Rumo ao oceano',blob:new File([bytes],'Pôr do sol.jpg',{type:'image/jpeg'})}]};
  const zip=await makeArchive(input,{names:{europe:'Europa'},placements:{}});
  const {album,settings}=await readArchive(zip);
  assert.equal(album.title,input.title);assert.deepEqual(album.slot,input.slot);assert.equal(album.note,input.note);
  assert.equal(album.photos[0].caption,input.photos[0].caption);assert.equal(album.photos[0].blob.name,'Pôr do sol.jpg');
  assert.deepEqual(Buffer.from(await album.photos[0].blob.arrayBuffer()),bytes);
  assert.deepEqual(settings.names,{europe:'Europa'});
});

test('um ficheiro que não é um ZIP do Atlas é rejeitado',async()=>{
  await assert.rejects(readArchive(new Blob(['não é um álbum'])));
});
