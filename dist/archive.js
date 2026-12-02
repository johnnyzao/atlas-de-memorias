import './vendor/zip-native.min.js';

const {BlobReader,BlobWriter,TextReader,TextWriter,ZipReader,ZipWriter,configure}=globalThis.zip;
configure({useWebWorkers:false});
const MAX_FILE=10*1024*1024, MAX_ARCHIVE=40*MAX_FILE+1024*1024;
const EXTENSIONS={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
const safeName=s=>String(s||'').replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g,'-').trim().slice(0,100)||'fotografia';
const fail=()=>{throw new Error('Este ZIP não é uma cópia de álbum válida do Atlas.');};

function saveFile(blob,name){
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60_000);
}
async function original(photo){
  if(photo.blob)return {blob:photo.blob,name:photo.blob.name};
  const response=await fetch(`${photo.originalSrc}?download=1`,{credentials:'same-origin',cache:'no-store'});
  if(!response.ok||response.redirected||!Object.hasOwn(EXTENSIONS,response.headers.get('Content-Type')))throw new Error('Não foi possível descarregar um dos originais. Verifique a sessão e a ligação.');
  const filename=response.headers.get('Content-Disposition')?.split("UTF-8''")[1];
  return {blob:await response.blob(),name:filename?decodeURIComponent(filename):undefined};
}
export async function makeArchive(album,settings,onProgress=()=>{}){
  const zip=new ZipWriter(new BlobWriter('application/zip'),{level:0});
  const {id,title,location,year,color,note,slot,createdAt}=album,photos=[];
  for(const [index,photo] of album.photos.entries()){
    onProgress(index+1,album.photos.length);
    const {blob,name}=await original(photo);
    const type=blob.type;
    if(!blob.size||blob.size>MAX_FILE||!Object.hasOwn(EXTENSIONS,type))fail();
    const filename=safeName((name||photo.caption).replace(/\.[^.]*$/,''))+`.${EXTENSIONS[type]}`;
    const entry=`Originais/${String(index+1).padStart(2,'0')}-${filename}`;
    await zip.add(entry,new BlobReader(blob));photos.push({entry,caption:photo.caption,type,filename});
  }
  const metadata={format:'atlas-de-memorias/album',version:1,album:{id,title,location,year,color,note,slot,createdAt,photos},settings:{names:settings.names,placements:settings.placements,sections:settings.sections||[]}};
  await zip.add('album.json',new TextReader(JSON.stringify(metadata,null,2)));
  return zip.close();
}
export async function exportAlbum(album,settings,onProgress){saveFile(await makeArchive(album,settings,onProgress),`Atlas - ${safeName(album.title)}.zip`);}

export async function readArchive(file){
  if(!file?.size||file.size>MAX_ARCHIVE)fail();
  const zip=new ZipReader(new BlobReader(file));
  try{
    const entries=new Map();
    for await(const entry of zip.getEntriesGenerator()){
      // The Atlas only exports stored entries. Never inflate user-supplied compressed content.
      if(entries.size>=41||entry.directory||entry.encrypted||entry.compressedSize!==entry.uncompressedSize||entry.compressionMethod!==0||entries.has(entry.filename))fail();
      entries.set(entry.filename,entry);
    }
    const metadata=entries.get('album.json');
    if(!metadata||metadata.uncompressedSize>64*1024)fail();
    let data;
    try{data=JSON.parse(await metadata.getData(new TextWriter(),{checkSignature:true}));}catch{fail();}
    const album=data?.album;
    if(data?.format!=='atlas-de-memorias/album'||data.version!==1||!uuid(album?.id)||typeof album.title!=='string'||!album.title.trim()||album.title.length>70||typeof album.location!=='string'||!album.location.trim()||album.location.length>40||!Number.isInteger(album.year)||album.year<1900||album.year>2100||typeof album.color!=='string'||!/^#[a-f0-9]{6}$/i.test(album.color)||!Array.isArray(album.photos)||album.photos.length>40||album.photos.length!==entries.size-1)fail();
    const photos=[],seen=new Set();
    for(const p of album.photos){
      if(!p||typeof p.entry!=='string'||!/^Originais\/\d{2}-[^/\\]+$/.test(p.entry)||seen.has(p.entry)||!Object.hasOwn(EXTENSIONS,p.type)||typeof p.caption!=='string'||typeof p.filename!=='string')fail();
      seen.add(p.entry);
      const e=entries.get(p.entry);
      if(!e||!e.uncompressedSize||e.uncompressedSize>MAX_FILE)fail();
      const blob=await e.getData(new BlobWriter(p.type),{checkSignature:true});
      photos.push({blob:new File([blob],safeName(p.filename),{type:p.type}),caption:p.caption.slice(0,240)});
    }
    const {id,title,location,year,color,slot,createdAt}=album;
    return {album:{id,title,location,year,color,slot,createdAt,note:typeof album.note==='string'?album.note.slice(0,240):'',photos},settings:data.settings};
  }finally{await zip.close();}
}
