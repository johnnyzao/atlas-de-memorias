import {DEFAULT_SECTIONS,MAX_SECTIONS,restoreSections,validSlot,slotKey} from '../dist/model.js';
import {demoAlbums} from '../dist/demo-albums.js';
import {identityFor} from './auth.js';

const MAX_FILE=10*1024*1024, MAX_PREVIEW=512*1024, DEFAULT_QUOTA=9_000_000_000;
const TYPES={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
const own=(o,k)=>Object.hasOwn(o,k);
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const int=Number.isSafeInteger;
const demos=new Map(demoAlbums.map(a=>[a.id,a]));
const privateHeaders={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer'};

class AtlasError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new AtlasError(status,message);};
const json=(value,status=200)=>Response.json(value,{status,headers:privateHeaders});
const conflict=()=>fail(409,'A biblioteca mudou noutro separador ou dispositivo. Atualize a página antes de voltar a guardar.');

function field(value,max,required=false){
  if(typeof value!=='string'||value.length>max||(required&&!value.trim()))fail(400,'Há campos inválidos no álbum ou na organização.');
  return value.trim();
}
function slotFor(value,sections){
  if(!validSlot(value,sections))fail(400,'Escolha um lugar válido na estante.');
  const {section,row,col}=value;return {section,row,col};
}
function cleanSettings(input,previous){
  if(!record(input)||!record(input.names)||!record(input.placements)||!Array.isArray(input.sections)||input.sections.length>MAX_SECTIONS-DEFAULT_SECTIONS.length)fail(400,'Organização inválida.');
  const ids=new Set(DEFAULT_SECTIONS.map(s=>s.id));
  const sections=input.sections.map(s=>{
    if(!record(s)||!uuid(s.id)||ids.has(s.id))fail(400,'Secção inválida.');
    ids.add(s.id);return {id:s.id,name:field(s.name,32,true)};
  });
  if((previous.sections||[]).some((s,i)=>sections[i]?.id!==s.id))fail(400,'A ordem das secções existentes não pode ser alterada.');
  const names=Object.fromEntries(DEFAULT_SECTIONS.map(s=>[s.id,field(input.names[s.id]??s.name,32,true)]));
  const seen=new Set([...Object.values(names),...sections.map(s=>s.name)].map(s=>s.normalize('NFC').toLocaleLowerCase('pt')));
  if(seen.size!==ids.size)fail(400,'Escolha um nome diferente para cada secção.');
  const physical=restoreSections({names,sections});
  const placements=Object.fromEntries(Object.entries(input.placements).map(([id,slot])=>{
    if(!demos.has(id))fail(400,'Álbum de exemplo inválido.');
    return [id,slotFor(slot,physical)];
  }));
  return {names,sections,placements};
}
function cleanAlbum(raw,id,previous,sections){
  if(!record(raw)||!int(raw.year)||raw.year<1900||raw.year>2100||typeof raw.color!=='string'||!/^#[a-f0-9]{6}$/i.test(raw.color)||!Array.isArray(raw.photos)||raw.photos.length>40)fail(400,'Dados do álbum inválidos.');
  const ids=new Set();
  const photos=raw.photos.map(photo=>{
    if(!record(photo)||!uuid(photo.id)||ids.has(photo.id))fail(400,'Fotografia inválida ou repetida.');
    ids.add(photo.id);return {id:photo.id,caption:field(photo.caption,240)};
  });
  if(previous?.photos.some(p=>!ids.has(p.id)))fail(400,'As fotografias existentes não podem ser removidas por esta operação.');
  return {id,title:field(raw.title,70,true),location:field(raw.location,40,true),year:raw.year,color:raw.color,note:field(raw.note??'',240),slot:slotFor(raw.slot,sections),createdAt:previous?.createdAt??(int(raw.createdAt)&&raw.createdAt>0&&raw.createdAt<=Date.now()?raw.createdAt:Date.now()),photos};
}
function checkPlacements(albums,settings){
  const seen=new Set(),sections=restoreSections(settings);
  for(const a of [...albums,...demoAlbums]){
    const slot=a.demo?(settings.placements?.[a.id]||a.slot):a.slot,key=slotKey(slot);
    if(!validSlot(slot,sections)||seen.has(key))fail(409,'Esse lugar já está ocupado. Escolha um lugar livre.');
    seen.add(key);
  }
}

async function bytes(request,limit){
  const length=request.headers.get('Content-Length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>limit))fail(413,'O ficheiro ou pedido é demasiado grande.');
  if(!request.body)fail(400,'O pedido está vazio.');
  const reader=request.body.getReader(), chunks=[];
  let total=0;
  try{
    while(true){
      const {done,value}=await reader.read();if(done)break;
      total+=value.byteLength;
      if(total>limit){await reader.cancel();fail(413,'O ficheiro ou pedido é demasiado grande.');}
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  const result=new Uint8Array(total);let offset=0;
  for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.byteLength;}
  return result;
}
async function bodyJSON(request){
  if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json')fail(415,'Pedido inválido.');
  const data=await bytes(request,32*1024);
  try{return JSON.parse(new TextDecoder().decode(data));}catch{fail(400,'Pedido inválido.');}
}
function signature(buf,type){
  const b=new Uint8Array(buf);
  const magic={
    'image/jpeg':()=>b[0]===255&&b[1]===216&&b[2]===255,
    'image/png':()=>[137,80,78,71,13,10,26,10].every((n,i)=>b[i]===n),
    'image/webp':()=>[82,73,70,70].every((n,i)=>b[i]===n)&&[87,69,66,80].every((n,i)=>b[i+8]===n)
  };
  return !!(own(magic,type)&&magic[type]());
}
const photoKey=(id,variant)=>`photos/${id}/${variant}`;
function safeFilename(name,type){
  const stem=String(name).normalize('NFC').replace(/\.[^.]*$/,'').replace(/[\x00-\x1f\x7f/\\:]/g,'-');
  return `${Array.from(stem).slice(0,100).join('').trim()||'fotografia'}.${TYPES[type]}`;
}

async function snapshot(db){
  const [library,stored]=await db.batch([db.prepare('SELECT revision, settings FROM library WHERE id = 1'),db.prepare('SELECT data FROM albums ORDER BY id')]);
  const row=library.results[0];
  return {revision:row.revision,settings:JSON.parse(row.settings),albums:stored.results.map(r=>JSON.parse(r.data))};
}
async function change(request,url,env){
  const db=env.ATLAS_DB,current=await snapshot(db);
  if(request.headers.get('If-Match')!==`"${current.revision}"`)conflict();
  const payload=await bodyJSON(request), {settings,revision,albums}=current;
  if(url.pathname==='/api/settings'){
    const next=cleanSettings(payload,settings);checkPlacements(albums,next);
    const changed=await db.prepare('UPDATE library SET settings = ?, revision = revision + 1 WHERE id = 1 AND revision = ?').bind(JSON.stringify(next),revision).run();
    if(!changed.meta.changes)conflict();
    return json({revision:revision+1,settings:next});
  }
  const id=url.pathname.split('/')[3],previous=albums.find(a=>a.id===id);
  const album=cleanAlbum(payload,id,previous,restoreSections(settings));
  checkPlacements([...albums.filter(a=>a.id!==id),album],settings);
  try{
    const [saved]=await db.batch([
      db.prepare(`INSERT INTO albums (id,data) SELECT ?,? WHERE (SELECT revision FROM library WHERE id=1)=?
        ON CONFLICT(id) DO UPDATE SET data=excluded.data`).bind(id,JSON.stringify(album),revision),
      db.prepare('UPDATE library SET revision = revision + 1 WHERE id = 1 AND revision = ?').bind(revision)
    ]);
    if(!saved.meta.changes)conflict();
  }catch(error){
    if(error.message.includes('atlas_photo_unavailable'))fail(422,'Uma fotografia já não está disponível. Volte a escolhê-la.');
    throw error;
  }
  return json({revision:revision+1,album});
}

const quota=env=>{
  const value=Number(env.ATLAS_STORAGE_LIMIT_BYTES);
  return int(value)&&value>0?value:DEFAULT_QUOTA;
};
async function upload(request,env,albumId){
  const contentType=request.headers.get('Content-Type');
  if(!contentType?.toLowerCase().startsWith('multipart/form-data;'))fail(415,'Escolha uma fotografia em JPG, PNG ou WebP.');
  const raw=await bytes(request,MAX_FILE+MAX_PREVIEW+8*1024);
  let form;
  try{form=await new Response(raw,{headers:{'Content-Type':contentType}}).formData();}catch{fail(400,'Não foi possível ler a fotografia.');}
  const original=form.get('original'),preview=form.get('preview');
  if([...form].length!==2||!(original instanceof File)||!(preview instanceof File)||!own(TYPES,original.type)||preview.type!=='image/webp'||!original.size||!preview.size)fail(415,'Escolha uma fotografia em JPG, PNG ou WebP.');
  if(original.size>MAX_FILE||preview.size>MAX_PREVIEW)fail(413,'A fotografia é demasiado grande. São permitidos até 10 MB por original.');
  if(!signature(await original.slice(0,12).arrayBuffer(),original.type)||!signature(await preview.slice(0,12).arrayBuffer(),preview.type))fail(415,'O conteúdo do ficheiro não corresponde ao formato de imagem.');
  const db=env.ATLAS_DB,bucket=env.ATLAS_PHOTOS,id=crypto.randomUUID(),filename=safeFilename(original.name,original.type),size=original.size+preview.size;
  const reserved=await db.prepare(`INSERT INTO photos (id,album_id,original_type,filename,bytes,created_at,state)
    SELECT ?,?,?,?,?,?,'pending' WHERE (SELECT bytes FROM library WHERE id=1) + ? <= ?`)
    .bind(id,albumId,original.type,filename,size,Date.now(),size,quota(env)).run();
  if(!reserved.meta.changes)fail(413,'O Atlas atingiu o limite reservado para fotografias. Nenhum ficheiro foi acrescentado.');
  try{
    // At most one photo pair per request, so even when buffered this stays below the Worker memory limit.
    await bucket.put(photoKey(id,'original'),await original.arrayBuffer());
    await bucket.put(photoKey(id,'preview'),await preview.arrayBuffer());
    await db.prepare("UPDATE photos SET state='ready' WHERE id=? AND state='pending'").bind(id).run();
  }catch(error){
    try{await discard(env,id);}catch{/* O cron volta a tentar a limpeza. */}
    throw error;
  }
  return json({id},201);
}
async function discard(env,id){
  const db=env.ATLAS_DB;
  const marked=await db.prepare("UPDATE photos SET state='cleaning' WHERE id=? AND state IN ('pending','ready','cleaning')").bind(id).run();
  if(marked.meta.changes){
    await env.ATLAS_PHOTOS.delete([photoKey(id,'original'),photoKey(id,'preview')]);
    await db.prepare("DELETE FROM photos WHERE id=? AND state='cleaning'").bind(id).run();
  }
}
async function cleanup(env){
  // Claim expired entries atomically. Live photos remain ineligible even if selected earlier.
  const rows=await env.ATLAS_DB.prepare(`UPDATE photos SET state='cleaning' WHERE id IN (
    SELECT id FROM photos WHERE state IN ('pending','ready','cleaning') AND created_at < ? ORDER BY created_at LIMIT 100
  ) RETURNING id`).bind(Date.now()-24*60*60*1000).all();
  if(!rows.results.length)return;
  await env.ATLAS_PHOTOS.delete(rows.results.flatMap(({id})=>[photoKey(id,'original'),photoKey(id,'preview')]));
  await env.ATLAS_DB.prepare("DELETE FROM photos WHERE state='cleaning' AND id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(rows.results.map(r=>r.id))).run();
}
async function media(request,url,env,id,variant){
  const photo=await env.ATLAS_DB.prepare("SELECT original_type,filename FROM photos WHERE id=? AND state='live'").bind(id).first();
  if(!photo)fail(404,'Fotografia não encontrada.');
  const key=photoKey(id,variant),head=request.method==='HEAD';
  const object=await (head?env.ATLAS_PHOTOS.head(key):env.ATLAS_PHOTOS.get(key));
  if(!object)fail(404,'Fotografia não encontrada.');
  const headers=new Headers(privateHeaders);
  headers.set('Content-Type',variant==='preview'?'image/webp':photo.original_type);
  headers.set('Content-Length',String(object.size));
  headers.set('Content-Security-Policy',"default-src 'none'; sandbox");
  if(variant==='original'&&url.searchParams.get('download')==='1')headers.set('Content-Disposition',`attachment; filename*=UTF-8''${encodeURIComponent(photo.filename).replace(/['()*]/g,c=>`%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`);
  return new Response(head?null:object.body,{headers});
}

function editor(identity,env){
  const email=identity?.email?.trim().toLowerCase();
  return !!email&&email===env.ATLAS_EDITOR_EMAIL?.trim().toLowerCase();
}
async function api(request,url,env,identity){
  const {pathname}=url,canEdit=editor(identity,env);
  if(request.method==='GET'&&pathname==='/api/library'){
    const library=await snapshot(env.ATLAS_DB);
    if(!canEdit)return json({...library,canEdit});
    const used=await env.ATLAS_DB.prepare('SELECT bytes FROM library WHERE id=1').first('bytes');
    return json({...library,canEdit,storage:{used,limit:quota(env)}});
  }
  const image=pathname.match(/^\/api\/photos\/([^/]+)\/(original|preview)$/);
  if(image&&uuid(image[1])&&['GET','HEAD'].includes(request.method))return media(request,url,env,image[1],image[2]);
  if(['POST','PUT','PATCH','DELETE'].includes(request.method)){
    if(!canEdit)fail(403,'Só o responsável pela biblioteca pode fazer alterações.');
    if(request.headers.get('Origin')!==url.origin)fail(403,'Origem do pedido inválida.');
    const album=pathname.match(/^\/api\/albums\/([^/]+)(\/photos)?$/);
    if(request.method==='PUT'&&(pathname==='/api/settings'||(album&&uuid(album[1])&&!album[2])))return change(request,url,env);
    if(request.method==='POST'&&album&&uuid(album[1])&&album[2])return upload(request,env,album[1]);
    const staged=pathname.match(/^\/api\/uploads\/([^/]+)$/);
    if(request.method==='DELETE'&&staged&&uuid(staged[1])){await discard(env,staged[1]);return new Response(null,{status:204,headers:privateHeaders});}
  }
  fail(404,'Não encontrámos o que pediu.');
}

export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url),isAPI=url.pathname.startsWith('/api/');
    try{
      const identity=await identityFor(request,env,ctx);
      if(!identity)fail(401,'Entre no Atlas para continuar.');
      if(isAPI)return await api(request,url,env,identity);
      const asset=await env.ASSETS.fetch(request);
      const headers=new Headers(asset.headers);
      headers.set('X-Robots-Tag',privateHeaders['X-Robots-Tag']);
      headers.set('X-Content-Type-Options','nosniff');
      headers.set('Cross-Origin-Resource-Policy','same-origin');
      headers.set('Referrer-Policy','no-referrer');
      headers.set('X-Frame-Options','DENY');
      if(asset.ok&&headers.get('Content-Type')?.includes('text/html')){
        headers.set('Cache-Control','private, no-store');
        if(url.pathname==='/'||url.pathname==='/index.html')return new HTMLRewriter().on('html',{element(el){el.setAttribute('data-atlas-storage','cloud');}}).transform(new Response(asset.body,{status:asset.status,headers}));
      }
      return new Response(asset.body,{status:asset.status,headers});
    }catch(error){
      const status=error instanceof AtlasError?error.status:503;
      if(status===503)console.warn('Atlas request failed',{method:request.method});
      const message=status===503?'O arquivo está temporariamente indisponível. Tente novamente.':error.message;
      return isAPI?json({error:message},status):new Response(message,{status,headers:{...privateHeaders,'Content-Type':'text/plain; charset=utf-8'}});
    }
  },
  async scheduled(_event,env){await cleanup(env);}
};
