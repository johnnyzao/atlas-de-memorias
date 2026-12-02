export const cloudMode=document.documentElement.dataset.atlasStorage==='cloud';
let revision;

async function request(path,options={}){
  let response;
  try{response=await fetch(path,{credentials:'same-origin',cache:'no-store',...options});}
  catch{throw new Error('Não foi possível contactar o Atlas. Reveja a ligação e tente novamente.');}
  if(response.status===204)return;
  const isJSON=response.headers.get('Content-Type')?.includes('application/json');
  if(!isJSON||response.redirected)throw new Error('A sessão do Atlas poderá ter terminado. Atualize a página para voltar a entrar.');
  const json=await response.json();
  if(!response.ok)throw new Error(json.error||'Não foi possível concluir o pedido.');
  return json;
}
export const hydrateCloudAlbum=album=>({...album,photos:album.photos.map(p=>({...p,src:`/api/photos/${p.id}/preview`,originalSrc:`/api/photos/${p.id}/original`}))});

export async function loadCloud(){
  const data=await request('/api/library');
  revision=data.revision;
  return {...data,albums:data.albums.map(hydrateCloudAlbum)};
}
async function update(path,body){
  const result=await request(path,{method:'PUT',headers:{'Content-Type':'application/json','If-Match':`"${revision}"`},body:JSON.stringify(body)});
  revision=result.revision;
  return result;
}
export async function saveCloudSettings({names,placements,sections=[]}){return (await update('/api/settings',{names,placements,sections})).settings;}

async function makePreview(original){
  const bitmap=await createImageBitmap(original),canvas=document.createElement('canvas');
  try{
    for(const max of [1280,896,640,384]){
      const ratio=Math.min(1,max/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
      const context=canvas.getContext('2d');
      if(!context)break;
      context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const preview=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.8));
      if(preview?.type==='image/webp'&&preview.size<=512*1024)return preview;
    }
    throw new Error('Não foi possível criar uma versão leve desta fotografia.');
  }finally{bitmap.close();canvas.width=canvas.height=1;}
}

export async function saveCloudAlbum(album,onProgress=()=>{}){
  const staged=[],photos=[],total=album.photos.filter(p=>!p.id).length;
  try{
    for(const photo of album.photos){
      const caption=photo.caption.slice(0,240);
      if(photo.id){photos.push({id:photo.id,caption});continue;}
      onProgress(staged.length+1,total);
      const form=new FormData();
      form.append('original',photo.blob,photo.blob.name||'fotografia');
      form.append('preview',await makePreview(photo.blob),'preview.webp');
      const {id}=await request(`/api/albums/${album.id}/photos`,{method:'POST',body:form});
      staged.push(id);photos.push({id,caption});
    }
    const {id,title,location,year,color,note,slot,createdAt}=album;
    const saved=await update(`/api/albums/${id}`,{title,location,year,color,note,slot,createdAt,photos});
    return hydrateCloudAlbum(saved.album);
  }catch(error){
    // Never delete live photos. Even if the commit succeeded but the response was lost, cleanup is safe.
    for(let i=0;i<staged.length;i+=4)await Promise.allSettled(staged.slice(i,i+4).map(id=>request(`/api/uploads/${id}`,{method:'DELETE'})));
    throw error;
  }
}
