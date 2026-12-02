import {loadSaved} from './storage.js';

const list=document.querySelector('#albums'),status=document.querySelector('#status');
try{
  const [albums,settings]=await loadSaved();
  status.textContent=albums.length?'Escolha um álbum para descarregar.':'Não foram encontrados álbuns neste navegador. Experimente no dispositivo e no navegador onde os criou.';
  for(const album of albums){
    const item=document.createElement('li'),button=document.createElement('button');
    button.textContent=`Exportar ${album.title}`;
    button.addEventListener('click',async()=>{
      list.querySelectorAll('button').forEach(el=>{el.disabled=true;});
      status.textContent='A preparar a cópia…';
      try{
        const {exportAlbum}=await import('./archive.js');
        await exportAlbum(album,settings||{names:{},placements:{}},(step,total)=>{status.textContent=`A preparar original ${step} de ${total}…`;});
        status.textContent='O ZIP foi enviado para as descargas do navegador.';
      }catch{status.textContent='Não foi possível exportar este álbum. Os dados originais continuam neste navegador.';}
      finally{list.querySelectorAll('button').forEach(el=>{el.disabled=false;});}
    });
    item.append(button);list.append(item);
  }
}catch{status.textContent='Não foi possível ler o armazenamento deste navegador. Confirme se está no endereço onde criou os álbuns.';}
