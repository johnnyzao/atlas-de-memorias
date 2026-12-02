import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {exportJWK,generateKeyPair,SignJWT} from 'jose';
import worker from '../worker/index.js';

const migration=await readFile(new URL('../worker/migrations/0001_library.sql',import.meta.url),'utf8');
const jpeg=await readFile(new URL('../dist/assets/portugal-1.jpg',import.meta.url));
const webp=Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQEf0PRET/AwA=','base64');
const editor='first@example.test',viewer='second@example.test';
const origin='http://127.0.0.1:8788';
const makeAlbum=(x={})=>({title:'Dias na areia',location:'Costa',year:2026,color:'#365b48',note:'Linha de água',slot:{section:'europe',row:0,col:0},photos:[],...x});

function fixture(){
  const db=new DatabaseSync(':memory:'),objects=new Map();db.exec(migration);
  const d1={prepare(query){
    function bound(values){return {
      async all(){return {results:db.prepare(query).all(...values)};},
      async first(column){const row=db.prepare(query).get(...values);return column?row?.[column]??null:row??null;},
      async run(){return {meta:{changes:Number(db.prepare(query).run(...values).changes)}};},
      execute(){return query.trim().startsWith('SELECT')?{results:db.prepare(query).all(...values)}:{meta:{changes:Number(db.prepare(query).run(...values).changes)}};},
      bind(...args){return bound(args);}
    };}return bound([]);
  },async batch(statements){
    db.exec('BEGIN');try{const results=statements.map(stmt=>stmt.execute());db.exec('COMMIT');return results;}catch(error){db.exec('ROLLBACK');throw error;}
  }};
  const env={ATLAS_DB:d1,ATLAS_LOCAL_AUTH:'1',ATLAS_EDITOR_EMAIL:editor,ATLAS_PHOTOS:{
    async put(key,value){objects.set(key,new Uint8Array(value));},
    async get(key){const body=objects.get(key);return body&&{size:body.byteLength,body};},
    async head(key){const body=objects.get(key);return body&&{size:body.byteLength};},
    async delete(keys){keys.forEach(k=>objects.delete(k));}
  }};
  function call(method,path,{email=editor,body,revision,originHeader=origin,headers={}}={}){
    const req=new Request(`${origin}${path}`,{method,body:body&&!(body instanceof FormData)?JSON.stringify(body):body,headers:{Origin:originHeader,...body&&!(body instanceof FormData)&&{'Content-Type':'application/json'},...revision!==undefined&&{'If-Match':`"${revision}"`},...headers}});
    const ctx=email?{access:{aud:'atlas-local',getIdentity:async()=>({email})}}:{};
    return worker.fetch(req,env,ctx);
  }
  return {call,db,objects,env};
}
function photoForm(original=jpeg){
  const form=new FormData();
  form.append('original',new File([original],'Pôr do sol.jpg',{type:'image/jpeg'}));
  form.append('preview',new File([webp],'luz.webp',{type:'image/webp'}));
  return form;
}

test('originais privados, confirmação atómica, leitura da família e proteção das alterações',async()=>{
  const {call,db,objects}=fixture(),id=crypto.randomUUID(),other=crypto.randomUUID();
  const put=`/api/albums/${id}`,upload=`${put}/photos`;
  assert.equal((await call('GET','/',{email:null})).status,401);
  assert.equal((await call('GET','/api/library',{email:null,headers:{'Cf-Access-Authenticated-User-Email':editor}})).status,401);
  assert.equal((await call('POST',upload,{email:viewer,body:photoForm()})).status,403);
  assert.equal((await call('POST',upload,{body:photoForm(),originHeader:'https://other.invalid'})).status,403);
  assert.equal((await call('POST',upload,{body:photoForm(Buffer.from('<html>'))})).status,415);
  assert.equal(objects.size,0);
  const response=await call('POST',upload,{body:photoForm()});assert.equal(response.status,201);
  const {id:photo}=await response.json(),path=`/api/photos/${photo}`;
  assert.equal(objects.size,2);
  assert.equal((await call('GET',`${path}/original`,{email:viewer})).status,404);
  const album=makeAlbum({photos:[{id:photo,caption:'Luz ao anoitecer'}]});
  assert.equal((await call('PUT',`/api/albums/${other}`,{body:album,revision:0})).status,422);
  assert.equal((await call('PUT',put,{body:album,revision:0,email:viewer})).status,403);
  assert.equal((await call('PUT',put,{body:album,revision:0})).status,200);
  assert.equal((await call('PUT',put,{body:album,revision:0})).status,409);
  assert.equal((await call('PUT',`/api/albums/${other}`,{body:makeAlbum(),revision:1})).status,409);
  const library=await (await call('GET','/api/library',{email:viewer})).json();
  assert.deepEqual(library.albums.map(a=>a.id),[id]);assert.equal(library.canEdit,false);assert.equal(library.storage,undefined);
  assert.equal((await call('GET',`${path}/preview`,{email:null})).status,401);
  const original=await call('GET',`${path}/original?download=1`,{email:viewer});
  assert.equal(original.headers.get('Content-Type'),'image/jpeg');assert.match(original.headers.get('Content-Disposition'),/P%C3%B4r%20do%20sol/);
  assert.equal(original.headers.get('Cache-Control'),'private, no-store');
  assert.deepEqual(Buffer.from(await original.arrayBuffer()),jpeg);
  assert.deepEqual(Buffer.from(await (await call('GET',`${path}/preview`,{email:viewer})).arrayBuffer()),webp);
  assert.equal((await call('DELETE',`/api/uploads/${photo}`)).status,204);
  assert.equal(objects.size,2);assert.equal(db.prepare('SELECT revision,bytes FROM library').get().bytes,jpeg.length+webp.length);
});

test('a reserva de espaço é atómica e o cron limpa uploads abandonados',async()=>{
  const {call,env,db,objects}=fixture(),limit=jpeg.length+webp.length, album=crypto.randomUUID();
  env.ATLAS_STORAGE_LIMIT_BYTES=String(limit);
  const path=`/api/albums/${album}/photos`;
  const responses=await Promise.all([call('POST',path,{body:photoForm()}),call('POST',path,{body:photoForm()})]);
  assert.deepEqual(responses.map(r=>r.status).sort(),[201,413]);assert.equal(objects.size,2);
  db.exec('UPDATE photos SET created_at=0');
  await worker.scheduled({},env);
  assert.equal(objects.size,0);assert.equal(db.prepare('SELECT bytes FROM library').get().bytes,0);
  assert.equal((await call('POST',path,{body:photoForm()})).status,201);
});

test('a autenticação de produção aceita apenas JWT assinado para a audiência do Atlas',async t=>{
  const {env}=fixture();delete env.ATLAS_LOCAL_AUTH;
  const issuer='https://atlas-test.cloudflareaccess.com',audience='library-audience';
  Object.assign(env,{ATLAS_ACCESS_ISSUER:issuer,ATLAS_ACCESS_AUDIENCE:audience});
  const {privateKey,publicKey}=await generateKeyPair('RS256',{extractable:true});
  const jwk={...await exportJWK(publicKey),kid:'k1',alg:'RS256'};
  t.mock.method(globalThis,'fetch',async target=>{
    assert.equal(String(target),`${issuer}/cdn-cgi/access/certs`);
    return Response.json({keys:[jwk]});
  });
  const token=(aud,exp,type='app')=>new SignJWT({email:editor,type}).setProtectedHeader({alg:'RS256',kid:'k1'}).setIssuer(issuer).setAudience(aud).setSubject('subject').setIssuedAt().setExpirationTime(exp).sign(privateKey);
  const call=(value)=>worker.fetch(new Request('https://atlas.example.test/api/library',{headers:{'Cf-Access-Jwt-Assertion':value}}),env,{});
  const valid=await token(audience,'5m');
  assert.equal((await call(valid)).status,200);
  const [head,payload,sig]=valid.split('.');
  assert.equal((await call(`${head}.${payload}.${sig[0]==='a'?'b':'a'}${sig.slice(1)}`)).status,401);
  assert.equal((await call(await token('other-audience','5m'))).status,401);
  assert.equal((await call(await token(audience,1))).status,401);
  assert.equal((await call(await token(audience,'5m','service'))).status,401);
});
