import {LibraryRoom} from './library3d.js';
import {AlbumReader} from './reader.js';
import {DEFAULT_SECTIONS,MAX_SECTIONS,restoreSections,addSection,sectionLabel,escapeHTML as e,freeSlot,firstFreeSlot,resolvePlacements,validateFiles} from './model.js';
import {loadSaved,saveSettings as saveLocalSettings,saveAlbum as saveLocalAlbum,hydrateAlbum} from './storage.js';
import {cloudMode,loadCloud,saveCloudSettings,saveCloudAlbum} from './cloud-storage.js';
import {demoAlbums} from './demo-albums.js';
import {icon} from './icons.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
let sections=DEFAULT_SECTIONS.map(s=>({...s})),albums=[...demoAlbums],settings={names:{},placements:{}},room,currentSection=null,pendingDraft=null,selectedSlot=null,editingAlbum=null,savingPlacement=false,toastTimer,sectionDraft=[];
let canEdit=!cloudMode,localAlbums=[],archiveBusy=false;
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const motionEnabled=()=>!reduced.matches;
const reader=new AlbumReader({onOpen:()=>room?.setPaused(true),onClose:()=>updatePause(),canEdit:()=>canEdit,onMove:album=>beginPlacement({...album},true),onEdit:album=>openCreate(album.slot?.section,album)});
async function saveSettings(next){
  if(cloudMode)return {...next,...await saveCloudSettings(next)};
  await saveLocalSettings(next);return next;
}
function renderPermissions(){
  for(const id of ['#create-open','#organize-open','#section-create'])$(id).hidden=!canEdit;
  $('#archive-import-group').hidden=!cloudMode||!canEdit;
  if(cloudMode)$('#create-storage-note').textContent='Os originais ficam guardados no Atlas privado e podem ser exportados.';
}
renderPermissions();
function toast(message){clearTimeout(toastTimer);$('#toast').textContent=message;$('#toast').hidden=false;toastTimer=setTimeout(()=>$('#toast').hidden=true,6000);}
function updatePause(){room?.setPaused(!!document.querySelector('dialog[open]'));}
function enter(element){if(!motionEnabled())return;element.animate([{opacity:0,transform:'translateY(7px)'},{opacity:1,transform:'none'}],{duration:220,easing:'ease-out'});}
function showDialog(id){$(id).showModal();enter($(id));updatePause();}
function syncMotion(){const enabled=motionEnabled();document.body.dataset.motion=String(enabled);if(!enabled)document.getAnimations().forEach(a=>a.cancel());room?.setMotion(enabled);reader.setMotion(enabled);}
reduced.addEventListener('change',syncMotion);
function navigate(sectionId){if(savingPlacement)return;currentSection=sectionId;document.body.classList.toggle('in-section',!!sectionId);$('#shelf-navigation').hidden=!sectionId;$('#breadcrumb-section').hidden=!sectionId;const section=sections.find(s=>s.id===sectionId);$('#breadcrumb-section').textContent=section?.name||'';$('#section-panel').hidden=!sectionId||!!pendingDraft;if(sectionId&&pendingDraft){$('#placement-section').value=sectionId;selectedSlot=null;$('#selected-place').textContent='Nenhum lugar escolhido';$('#placement-confirm').disabled=true;room.selectSlot(null);}renderSection();if(sectionId&&!pendingDraft)enter($('#section-panel'));}
const albumCount = n => `${n} ${n===1?'álbum':'álbuns'}`;
const photoCount = n => `${n} ${n===1?'fotografia':'fotografias'}`;
function renderSection(){
  const section=sections.find(s=>s.id===currentSection);if(!section)return;
  const list=albums.filter(a=>a.slot?.section===currentSection).sort((a,b)=>a.slot.row-b.slot.row||a.slot.col-b.slot.col);
  const free=18-list.length;
  $('#section-title').textContent=section.name;
  $('#section-location').textContent=sectionLabel(section);
  $('#section-count').textContent=`${albumCount(list.length)} · ${free} ${free===1?'lugar livre':'lugares livres'}`;
  $('#section-albums').innerHTML=list.length?list.map(a=>`<button class="section-album" data-album="${e(a.id)}"><span class="mini-cover" style="--cover:${e(a.color)}">${a.photos[0]?`<img src="${e(a.photos[0].src)}" alt="">`:icon('mark')}</span><span><strong>${e(a.title)}</strong><small>${a.year} · ${photoCount(a.photos.length)}${a.demo?' · Exemplo':''}<br>Prateleira ${a.slot.row+1} · lugar ${a.slot.col+1}</small></span></button>`).join(''):'<p class="section-empty">Ainda não há álbuns nesta estante.</p>';
}
function renderMap(){
  $('#section-map').innerHTML=[0,1].map(level=>{
    const display=sections.filter(s=>(s.level||0)===level).sort((a,b)=>a.z-b.z||a.side-b.side);
    if(!display.length)return '';
    const items=display.map(s=>`<button class="map-section" data-section="${e(s.id)}"><span><strong>${e(s.name)}</strong><small>${s.side<0?'Ala esquerda':'Ala direita'} · ${albumCount(albums.filter(a=>a.slot?.section===s.id).length)}</small></span>${icon('shelves')}</button>`).join('');
    return `<section class="map-floor"><h3 class="eyebrow">${level?'Galeria superior':'Piso principal'}</h3><div class="map-grid">${items}</div></section>`;
  }).join('');
}
function sectionOptions(){return sections.map(s=>`<option value="${s.id}">${e(s.name)}</option>`).join('');}
function openCreate(sectionId=currentSection,album=null){if(pendingDraft||!canEdit||!room)return;editingAlbum=album;const form=$('#create-form');form.reset();$('#file-summary').textContent='';$('#form-error').textContent='';$('#create-section').innerHTML=sectionOptions();$('#create-section').value=sectionId||'europe';$('#create-title').textContent=album?'Juntar fotografias':'Criar álbum';$('#create-intro').textContent=album?'Escolha as fotografias e confirme o lugar do álbum na estante.':'Preencha a ficha do álbum. A seguir, escolha um lugar na estante.';
  if(album){form.elements.title.value=album.title;form.elements.location.value=album.location;form.elements.year.value=album.year;form.elements.note.value=album.note||'';}
  showDialog('#create-dialog');
}
function beginPlacement(draft,moving=false){pendingDraft={album:draft,moving};selectedSlot=null;$('#placement-error').textContent='';$('#placement-title').textContent=moving?'Mudar de lugar':'Colocar álbum';$('#placement-instruction').textContent=`Escolha um espaço dourado para «${draft.title}».`;$('#placement-section').innerHTML=sectionOptions();$('#selected-place').textContent='Nenhum lugar escolhido';$('#placement-confirm').disabled=true;$('#placement-panel').hidden=false;$('#section-panel').hidden=true;document.body.classList.add('placing');room.setPlacement(draft);const section=draft.slot?.section||draft.preferredSection||currentSection||'europe';$('#placement-section').value=section;room.goToSection(section);room.setPaused(false);$('#placement-section').focus({preventScroll:true});}
function chooseSlot(slot){if(savingPlacement||!pendingDraft)return;if(!freeSlot(slot,albums,pendingDraft.album.id,sections)){toast('Esse lugar já tem um álbum. Escolha um espaço livre.');return;}selectedSlot=slot;room.selectSlot(slot);const section=sections.find(s=>s.id===slot.section);$('#selected-place').textContent=`${section.name} · Prateleira ${slot.row+1} · lugar ${slot.col+1}`;$('#placement-confirm').disabled=false;$('#placement-error').textContent='';}
function finishPlacement(){pendingDraft=null;selectedSlot=null;$('#placement-panel').hidden=true;document.body.classList.remove('placing');room.setPlacement(null);$('#section-panel').hidden=!currentSection;renderSection();}
function cancelPlacement(){if(savingPlacement)return;const wasMoving=pendingDraft?.moving,wasImporting=pendingDraft?.album.importing;const freshPhotos=pendingDraft?.album.photos.filter(p=>p.fresh)||[];freshPhotos.forEach(p=>URL.revokeObjectURL(p.src));finishPlacement();if(wasImporting)openArchive();else if(!wasMoving)showDialog('#create-dialog');}
$('#placement-confirm').addEventListener('click',async()=>{
  if(!pendingDraft||!selectedSlot||savingPlacement)return;
  if(!freeSlot(selectedSlot,albums,pendingDraft.album.id,sections)){$('#placement-error').textContent='Esse lugar foi ocupado. Escolha outro.';return;}
  savingPlacement=true;$('#placement-confirm').disabled=true;$('#placement-confirm').textContent='A guardar…';$('#placement-cancel').disabled=true;$('#placement-section').disabled=true;room.setPaused(true);
  let album={...pendingDraft.album,slot:{...selectedSlot}};delete album.preferredSection;delete album.importing;
  try{
    if(album.demo){settings=await saveSettings({...settings,placements:{...settings.placements,[album.id]:album.slot}});}
    else if(cloudMode){
      const local=album.photos.filter(p=>p.fresh);
      album=await saveCloudAlbum(album,(step,total)=>{$('#placement-confirm').textContent=`A enviar ${step} de ${total}…`;});
      local.forEach(p=>URL.revokeObjectURL(p.src));
    }else await saveLocalAlbum(album);
    album.photos.forEach(p=>delete p.fresh);const index=albums.findIndex(a=>a.id===album.id);if(index<0)albums.push(album);else albums[index]=album;
    await room.setAlbums(albums);finishPlacement();room.revealAlbum(album.id);toast('O álbum ficou guardado no lugar que escolheu.');
  }catch(error){$('#placement-error').textContent=error.name==='QuotaExceededError'?'O browser não tem espaço suficiente para estas fotografias. Escolha ficheiros mais pequenos.':error.message||'Não foi possível guardar. Tente novamente.';}
  finally{savingPlacement=false;$('#placement-confirm').textContent='Guardar neste lugar';$('#placement-confirm').disabled=!selectedSlot;$('#placement-cancel').disabled=false;$('#placement-section').disabled=false;room.setPaused(false);}
});
$('#placement-cancel').addEventListener('click',cancelPlacement);$('#placement-section').addEventListener('change',()=>room.goToSection($('#placement-section').value));
$('#shelf-left').addEventListener('click',()=>room?.slideShelf(-1));$('#shelf-right').addEventListener('click',()=>room?.slideShelf(1));
$('#home-camera').addEventListener('click',()=>{if(pendingDraft){toast('Guarde o álbum num lugar ou cancele a colocação.');return;}room?.goHome();});$('#section-close').addEventListener('click',()=>room?.goHome());
$('#section-albums').addEventListener('click',event=>{const button=event.target.closest('[data-album]');if(button)reader.open(albums.find(a=>a.id===button.dataset.album));});$('#section-create').addEventListener('click',()=>openCreate());$('#create-open').addEventListener('click',()=>openCreate());
$('#map-open').addEventListener('click',()=>{renderMap();showDialog('#map-dialog');});$('#section-map').addEventListener('click',event=>{const button=event.target.closest('[data-section]');if(button){$('#map-dialog').close();room.goToSection(button.dataset.section);}});
function renderSectionFields(){
  $('#section-fields').innerHTML=sectionDraft.map((s,i)=>`<div class="section-name-field">${icon('shelves')}<label><small>${e(sectionLabel(s))}</small><input name="${e(s.id)}" aria-label="Nome da secção ${i+1}" value="${e(s.name)}" maxlength="32" required></label></div>`).join('');
  $('#section-capacity').textContent=`${sectionDraft.length} de ${MAX_SECTIONS} secções · 18 lugares por estante`;
  $('#section-add').disabled=sectionDraft.length>=MAX_SECTIONS;
}
function readSectionFields(){return sectionDraft.map(s=>({...s,name:$('#organize-form').elements.namedItem(s.id).value.trim()}));}
$('#organize-open').addEventListener('click',()=>{
  if(!canEdit||!room)return;
  if(pendingDraft){toast('Termine primeiro a colocação do álbum.');return;}
  sectionDraft=sections.map(({id,name,side,z,level})=>({id,name,side,z,level:level||0}));renderSectionFields();$('#organize-error').textContent='';showDialog('#organize-dialog');
});
$('#section-add').addEventListener('click',()=>{
  sectionDraft=readSectionFields();let name='Nova secção',number=2;while(sectionDraft.some(s=>s.name===name))name=`Nova secção ${number++}`;
  try{sectionDraft=addSection(sectionDraft,name,crypto.randomUUID());renderSectionFields();const input=$('#section-fields').lastElementChild.querySelector('input');input.focus();input.select();enter(input.closest('.section-name-field'));}catch(error){$('#organize-error').textContent=error.message;}
});
$('#organize-form').addEventListener('submit',async event=>{
  event.preventDefault();const next=readSectionFields();
  if(next.some(s=>!s.name)){$('#organize-error').textContent='Cada secção precisa de um nome.';return;}
  if(new Set(next.map(s=>s.name.normalize('NFC').toLocaleLowerCase('pt'))).size!==next.length){$('#organize-error').textContent='Escolha um nome diferente para cada secção.';return;}
  const submit=$('#organize-form button[type=submit]');submit.disabled=true;$('#section-add').disabled=true;
  try{
    const names=Object.fromEntries(next.map(s=>[s.id,s.name]));const updated={...settings,names,sections:next.filter(s=>s.level).map(({id,name})=>({id,name}))};
    settings=await saveSettings(updated);const added=next.find(s=>!sections.some(old=>old.id===s.id));sections=next;room.setSections(sections);renderSection();if(currentSection)$('#breadcrumb-section').textContent=names[currentSection];
    $('#organize-dialog').close();if(added)room.goToSection(added.id);toast(added?'A nova secção está pronta na galeria superior.':'As secções ficaram organizadas.');
  }catch(error){$('#organize-error').textContent=error.message||'Não foi possível guardar.';}finally{submit.disabled=false;$('#section-add').disabled=sectionDraft.length>=MAX_SECTIONS;}
});
$('#quality-select').addEventListener('change',async event=>{
  const quality=event.target.value;room?.setQuality(quality);
  try{
    if(cloudMode)localStorage.setItem('atlas-quality',quality);
    else await saveLocalSettings({...settings,quality});
    settings={...settings,quality};
  }catch{toast('A qualidade foi alterada, mas não foi possível guardar a preferência.');}
});
$$('[data-close]').forEach(button=>button.addEventListener('click',()=>document.getElementById(button.dataset.close).close()));$$('dialog').forEach(dialog=>dialog.addEventListener('close',()=>updatePause()));
$('#photo-files').addEventListener('change',()=>{const files=[...$('#photo-files').files];$('#file-summary').textContent=files.length?`${photoCount(files.length)} · ${new Intl.NumberFormat('pt-PT',{maximumFractionDigits:1}).format(files.reduce((s,f)=>s+f.size,0)/1024/1024)} MB`:'';});
$('#create-form').addEventListener('submit',async event=>{
  event.preventDefault();if(!canEdit||!room)return;const form=event.currentTarget,button=form.querySelector('button[type=submit]');$('#form-error').textContent='';const files=[...$('#photo-files').files];const title=form.elements.title.value.trim(),location=form.elements.location.value.trim();if(!title||!location){$('#form-error').textContent='Preencha o nome e o destino do álbum.';return;}
  button.disabled=true;button.textContent='A preparar o álbum…';
  try{
    validateFiles(files,editingAlbum?.photos.length||0);for(const file of files){try{const bitmap=await createImageBitmap(file);bitmap.close();}catch{throw new Error(`Não conseguimos abrir “${file.name}”. Escolha outra versão dessa fotografia.`);}}
    const preferredSection=form.elements.section.value;if(!firstFreeSlot(preferredSection,albums,editingAlbum?.id,sections))throw new Error('Essa secção está cheia. Escolha outra secção.');
    const colors=['#365b48','#a06d59','#777e55','#5e7580','#ae8050','#6f7080'];const draft={id:editingAlbum?.id||crypto.randomUUID(),title,location,year:Number(form.elements.year.value),color:editingAlbum?.color||colors[albums.filter(a=>!a.demo).length%colors.length],note:form.elements.note.value.trim(),demo:false,createdAt:editingAlbum?.createdAt||Date.now(),photos:[...(editingAlbum?.photos||[]),...files.map(file=>({blob:file,src:URL.createObjectURL(file),caption:file.name.replace(/\.[^.]+$/,'').replace(/[_-]/g,' '),fresh:true}))],preferredSection};$('#create-dialog').close();beginPlacement(draft);
  }catch(error){$('#form-error').textContent=error.message||'Não foi possível preparar o álbum.';}
  finally{button.disabled=false;button.textContent='Escolher lugar na estante';}
});
function openArchive(){
  if(!room||pendingDraft||archiveBusy)return;
  const personal=albums.filter(a=>!a.demo);
  const available=localAlbums.filter(a=>!personal.some(b=>a.id===b.id));
  $('#archive-exports').innerHTML=personal.length?personal.map(a=>`<li><button class="button ghost" data-export="${e(a.id)}" aria-label="Exportar ${e(a.title)}">${e(a.title)} <small>ZIP</small></button></li>`).join(''):'<li>Ainda não há álbuns pessoais para exportar.</li>';
  $('#archive-local').innerHTML=available.map(a=>`<li><button class="button ghost" data-import-local="${e(a.id)}">Importar ${e(a.title)}</button></li>`).join('');
  $('#archive-local-heading').hidden=!available.length;
  $('#archive-status').textContent='';showDialog('#archive-dialog');
}
function startImport(album){
  if(!canEdit||!cloudMode||pendingDraft||!$('#archive-dialog').open)throw new Error('Não é possível importar neste momento.');
  if(albums.some(a=>a.id===album.id))throw new Error('Este álbum já existe na biblioteca.');
  const originalSection=sections.some(s=>s.id===album.slot?.section)?album.slot.section:'europe';
  const preferred=firstFreeSlot(originalSection,albums,album.id,sections)||sections.map(s=>firstFreeSlot(s.id,albums,album.id,sections)).find(Boolean);
  if(!preferred)throw new Error('Não há lugares livres para importar este álbum.');
  const old=freeSlot(album.slot,albums,album.id,sections)?album.slot:null;
  const draft={...album,slot:old||preferred,importing:true,photos:album.photos.map(({blob,caption})=>({blob,caption,src:URL.createObjectURL(blob),fresh:true}))};
  $('#archive-dialog').close();beginPlacement(draft);if(old)chooseSlot(old);
}
async function archiveAction(operation){
  if(archiveBusy)return;
  archiveBusy=true;const panel=$('#archive-dialog');panel.querySelectorAll('button:not(.dialog-close),input').forEach(el=>{el.disabled=true;});
  try{await operation($('#archive-status'));}
  catch(error){$('#archive-status').textContent=error.message||'Não foi possível concluir a operação.';}
  finally{archiveBusy=false;panel.querySelectorAll('button,input').forEach(el=>{el.disabled=false;});}
}
$('#archive-open').addEventListener('click',openArchive);
$('#archive-exports').addEventListener('click',event=>{
  const button=event.target.closest('[data-export]');if(!button)return;
  archiveAction(async status=>{
    const album=albums.find(a=>a.id===button.dataset.export);
    if(!album||album.demo)return;
    status.textContent='A preparar o ZIP…';
    const {exportAlbum}=await import('./archive.js');
    await exportAlbum(album,settings,(step,total)=>{status.textContent=`A preparar original ${step} de ${total}…`;});
    status.textContent='O ZIP foi enviado para as descargas do navegador.';
  });
});
$('#archive-local').addEventListener('click',event=>{
  const button=event.target.closest('[data-import-local]');if(!button)return;
  archiveAction(async()=>{const album=localAlbums.find(a=>a.id===button.dataset.importLocal);if(album)startImport(album);});
});
$('#archive-file').addEventListener('change',event=>{
  const file=event.target.files[0];event.target.value='';if(!file)return;
  archiveAction(async status=>{status.textContent='A verificar o ZIP…';const {readArchive}=await import('./archive.js');startImport((await readArchive(file)).album);});
});
syncMotion();
async function start(){
  const local=loadSaved().catch(error=>{if(!cloudMode)toast(error.message||'O armazenamento local está indisponível. Pode explorar os exemplos.');return [[],null];});
  let personal=[],loadError;
  try{
    if(cloudMode){
      const data=await loadCloud();personal=data.albums;settings={...settings,...data.settings};canEdit=data.canEdit;
      try{settings.quality=localStorage.getItem('atlas-quality');}catch{/* A preferência é opcional. */}
      if(canEdit)local.then(([stored])=>{localAlbums=stored;});
    }else{
      const [stored,storedSettings]=await local;personal=stored.map(hydrateAlbum);
      if(storedSettings)settings={...settings,...storedSettings};
    }
  }catch(error){loadError=error;}
  try{
    if(loadError)throw loadError;
    renderPermissions();sections=restoreSections(settings);
    room=await LibraryRoom.create($('#world'),sections,{onNavigate:navigate,onOpenAlbum:id=>{if(!pendingDraft)reader.open(albums.find(a=>a.id===id));},onSelectSlot:chooseSlot});syncMotion();
    const quality=['light','high','ultra'].includes(settings.quality)?settings.quality:(innerWidth<700?'light':'high');$('#quality-select').value=quality;room.setQuality(quality);
    albums=resolvePlacements([...personal,...demoAlbums],settings.placements,sections);await room.setAlbums(albums);$('#scene-status').hidden=true;room.goHome();

  }catch(error){console.error(error);$('#scene-status').innerHTML=`${icon('mark')}<h2>Não foi possível abrir a biblioteca</h2><p>${loadError?e(loadError.message):'A sala precisa de WebGL 2. Ative a aceleração gráfica no browser e volte a tentar.'}</p><button class="button brass" id="retry-scene">Tentar novamente</button>`;$('#retry-scene').addEventListener('click',()=>location.reload());}
}
start();
