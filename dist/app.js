import {LibraryRoom} from './library3d.js';
import {AlbumReader} from './reader.js';
import {DEFAULT_SECTIONS,MAX_SECTIONS,restoreSections,addSection,sectionLabel,escapeHTML as e,freeSlot,firstFreeSlot,resolvePlacements,validateFiles} from './model.js';
import {loadSaved,saveSettings,saveAlbum,hydrateAlbum} from './storage.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const demoAlbums=[
  {id:'italy',title:'Dias em Itália',location:'Itália',year:2024,color:'#365b48',note:'Entre ruas pequenas e vistas que pedem mais um minuto.',section:'europe',row:1,col:1,captions:['Casas com histórias para contar','O tempo, por aqui, corre devagar','Um último olhar antes de partir']},
  {id:'japan',title:'Do outro lado do mundo',location:'Japão',year:2023,color:'#a06d59',note:'Tão longe de casa. Tão perto de ficar para sempre.',section:'asia',row:1,col:2,captions:['Um caminho para descobrir','Entre a cidade e o silêncio','A beleza está nos pormenores']},
  {id:'portugal',title:'Perto de casa',location:'Portugal',year:2022,color:'#777e55',note:'Às vezes, não é preciso ir longe para encontrar o extraordinário.',section:'europe',row:1,col:3,captions:['Luz que sabe a casa','Um passeio sem horas','Há lugares a que se volta sempre']},
  {id:'iceland',title:'Onde a terra respira',location:'Islândia',year:2021,color:'#5e7580',note:'O vento, a água e a sensação de sermos pequeninos.',section:'europe',row:2,col:2,captions:['A natureza não tem pressa','Pelo caminho, o inesperado','Ficar só mais um bocadinho']},
  {id:'morocco',title:'Cores de Marrocos',location:'Marrocos',year:2019,color:'#ae8050',note:'Levar as cores nos olhos e as histórias na mala.',section:'africa',row:1,col:2,captions:['Mil cores numa rua','Luz, sombras e descobertas','Um lugar para guardar']},
  {id:'france',title:'Rendez-vous em Paris',location:'França',year:2018,color:'#6f7080',note:'Dias de andar sem mapa e encontrar sempre alguma coisa.',section:'europe',row:1,col:5,captions:['Um postal que ganhou vida','A cidade vista devagar','Até à próxima viagem']}
].map(a=>({...a,demo:true,slot:{section:a.section,row:a.row,col:a.col},photos:a.captions.map((caption,i)=>({src:`assets/${a.id}-${i+1}.jpg`,caption}))}));
let sections=DEFAULT_SECTIONS.map(s=>({...s})),albums=[...demoAlbums],settings={names:{},placements:{}},room,currentSection=null,pendingDraft=null,selectedSlot=null,editingAlbum=null,savingPlacement=false,toastTimer,motionOverride,sectionDraft=[];
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const motionEnabled=()=>motionOverride??!reduced.matches;
const reader=new AlbumReader({onOpen:()=>room?.setPaused(true),onClose:()=>updatePause(),onMove:album=>beginPlacement({...album},true),onEdit:album=>openCreate(album.slot?.section,album),onToggleMotion:toggleMotion});
function toast(message){clearTimeout(toastTimer);$('#toast').textContent=message;$('#toast').hidden=false;toastTimer=setTimeout(()=>$('#toast').hidden=true,6000);}
function updatePause(){room?.setPaused(!!document.querySelector('dialog[open]'));}
function enter(element,delay=0){if(!motionEnabled())return;element.animate([{opacity:0,transform:'translateY(18px) scale(.975)'},{opacity:1,transform:'translateY(-2px) scale(1.005)',offset:.72},{opacity:1,transform:'none'}],{duration:420,delay,easing:'cubic-bezier(.2,.7,.2,1)',fill:'backwards'});}
function showDialog(id){$(id).showModal();enter($(id));updatePause();}
function syncMotion(){const enabled=motionEnabled();document.body.dataset.motion=String(enabled);if(!enabled)document.getAnimations().forEach(a=>a.cancel());room?.setMotion(enabled);reader.setMotion(enabled);$('#motion-toggle').textContent=enabled?'Pausar transições':'Ativar transições';$('#motion-toggle').setAttribute('aria-pressed',String(enabled));}
function toggleMotion(){motionOverride=!motionEnabled();syncMotion();}
$('#motion-toggle').addEventListener('click',toggleMotion);reduced.addEventListener('change',syncMotion);
function navigate(sectionId){if(savingPlacement)return;currentSection=sectionId;document.body.classList.toggle('in-section',!!sectionId);$('#shelf-navigation').hidden=!sectionId;$('#breadcrumb-section').hidden=!sectionId;const section=sections.find(s=>s.id===sectionId);$('#breadcrumb-section').textContent=section?.name||'';$('#section-panel').hidden=!sectionId||!!pendingDraft;if(sectionId&&pendingDraft){$('#placement-section').value=sectionId;selectedSlot=null;$('#selected-place').textContent='Escolha um espaço dourado na estante.';$('#placement-confirm').disabled=true;room.selectSlot(null);}renderSection();if(sectionId){enter($('#section-panel'));$$('.section-album').forEach((el,i)=>enter(el,80+i*35));}}
function renderSection(){const section=sections.find(s=>s.id===currentSection);if(!section)return;const list=albums.filter(a=>a.slot?.section===currentSection);$('#section-title').textContent=section.name;$('#section-count').textContent=`${list.length} ${list.length===1?'álbum':'álbuns'} nesta ala · ${18-list.length} lugares livres`;
  $('#section-albums').innerHTML=list.length?list.map(a=>`<button class="section-album" data-album="${e(a.id)}"><span class="mini-cover" style="--cover:${a.color}">${a.photos[0]?`<img src="${e(a.photos[0].src)}" alt="">`:'<span aria-hidden="true">✧</span>'}</span><span><strong>${e(a.title)}</strong><small>${a.year} · ${a.photos.length} fotografias${a.demo?' · Exemplo':''}<br>Prateleira ${a.slot.row+1} · lugar ${a.slot.col+1}</small></span></button>`).join(''):'<p class="section-empty">Esta estante ainda tem<br>histórias por guardar.</p>';
}
function renderMap(){const display=[...sections].sort((a,b)=>(a.level||0)-(b.level||0)||a.z-b.z||a.side-b.side);$('#section-map').innerHTML=display.map(s=>{const count=albums.filter(a=>a.slot?.section===s.id).length;return `<button class="map-section" data-section="${s.id}"><span>${e(s.name)}</span><small>${count} ${count===1?'álbum':'álbuns'} · ${e(sectionLabel(s))}</small><b aria-hidden="true">↗</b></button>`;}).join('');}
function sectionOptions(){return sections.map(s=>`<option value="${s.id}">${e(s.name)}</option>`).join('');}
function openCreate(sectionId=currentSection,album=null){if(pendingDraft)return;editingAlbum=album;const form=$('#create-form');form.reset();$('#file-summary').textContent='';$('#form-error').textContent='';$('#create-section').innerHTML=sectionOptions();$('#create-section').value=sectionId||'europe';$('#create-title').textContent=album?'Mais memórias para este álbum.':'Vamos fazer um álbum.';
  if(album){form.elements.title.value=album.title;form.elements.location.value=album.location;form.elements.year.value=album.year;form.elements.note.value=album.note||'';}
  showDialog('#create-dialog');
}
function beginPlacement(draft,moving=false){pendingDraft={album:draft,moving};selectedSlot=null;$('#placement-error').textContent='';$('#placement-title').textContent=moving?'Um novo lugar para esta viagem.':'Onde fica esta viagem?';$('#placement-instruction').textContent=`“${draft.title}” — escolha um espaço dourado na prateleira.`;$('#placement-section').innerHTML=sectionOptions();$('#selected-place').textContent='Nenhum lugar escolhido';$('#placement-confirm').disabled=true;$('#placement-panel').hidden=false;$('#section-panel').hidden=true;document.body.classList.add('placing');room.setPlacement(draft);const section=draft.slot?.section||draft.preferredSection||currentSection||'europe';$('#placement-section').value=section;room.goToSection(section);room.setPaused(false);}
function chooseSlot(slot){if(savingPlacement||!pendingDraft)return;if(!freeSlot(slot,albums,pendingDraft.album.id,sections)){toast('Esse lugar já tem um álbum. Escolha um espaço livre.');return;}selectedSlot=slot;room.selectSlot(slot);const section=sections.find(s=>s.id===slot.section);$('#selected-place').textContent=`${section.name} · Prateleira ${slot.row+1} · lugar ${slot.col+1}`;$('#placement-confirm').disabled=false;$('#placement-error').textContent='';}
function finishPlacement(){pendingDraft=null;selectedSlot=null;$('#placement-panel').hidden=true;document.body.classList.remove('placing');room.setPlacement(null);$('#section-panel').hidden=!currentSection;renderSection();}
function cancelPlacement(){if(savingPlacement)return;const wasMoving=pendingDraft?.moving;const freshPhotos=pendingDraft?.album.photos.filter(p=>p.fresh)||[];freshPhotos.forEach(p=>URL.revokeObjectURL(p.src));finishPlacement();if(!wasMoving)showDialog('#create-dialog');}
$('#placement-confirm').addEventListener('click',async()=>{
  if(!pendingDraft||!selectedSlot||savingPlacement)return;
  if(!freeSlot(selectedSlot,albums,pendingDraft.album.id,sections)){$('#placement-error').textContent='Esse lugar foi ocupado. Escolha outro.';return;}
  savingPlacement=true;$('#placement-confirm').disabled=true;$('#placement-confirm').textContent='A guardar…';$('#placement-cancel').disabled=true;$('#placement-section').disabled=true;room.setPaused(true);
  const album={...pendingDraft.album,slot:{...selectedSlot}};delete album.preferredSection;
  try{
    if(album.demo){const nextSettings={...settings,placements:{...settings.placements,[album.id]:album.slot}};await saveSettings(nextSettings);settings=nextSettings;}else await saveAlbum(album);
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
  $('#section-fields').innerHTML=sectionDraft.map((s,i)=>`<div class="section-name-field"><span aria-hidden="true">${String(i+1).padStart(2,'0')}</span><label><small>${e(sectionLabel(s))}</small><input name="${e(s.id)}" aria-label="Nome da secção ${i+1}" value="${e(s.name)}" maxlength="32" required></label></div>`).join('');
  $('#section-capacity').textContent=`${sectionDraft.length} de ${MAX_SECTIONS} secções · 18 lugares por estante`;
  $('#section-add').disabled=sectionDraft.length>=MAX_SECTIONS;
}
function readSectionFields(){return sectionDraft.map(s=>({...s,name:$('#organize-form').elements.namedItem(s.id).value.trim()}));}
$('#organize-open').addEventListener('click',()=>{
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
    await saveSettings(updated);settings=updated;const added=next.find(s=>!sections.some(old=>old.id===s.id));sections=next;room.setSections(sections);renderSection();if(currentSection)$('#breadcrumb-section').textContent=names[currentSection];
    $('#organize-dialog').close();if(added)room.goToSection(added.id);toast(added?'A nova secção está pronta na galeria superior.':'As secções ficaram organizadas.');
  }catch(error){$('#organize-error').textContent=error.message||'Não foi possível guardar.';}finally{submit.disabled=false;$('#section-add').disabled=sectionDraft.length>=MAX_SECTIONS;}
});
$('#quality-select').addEventListener('change',async event=>{
  const quality=event.target.value;room?.setQuality(quality);
  try{const updated={...settings,quality};await saveSettings(updated);settings=updated;}catch{toast('A qualidade foi alterada, mas não foi possível guardar a preferência.');}
});
$$('[data-close]').forEach(button=>button.addEventListener('click',()=>document.getElementById(button.dataset.close).close()));$$('dialog').forEach(dialog=>dialog.addEventListener('close',()=>updatePause()));
$('#photo-files').addEventListener('change',()=>{const files=[...$('#photo-files').files];$('#file-summary').textContent=files.length?`${files.length} fotografias escolhidas · ${(files.reduce((s,f)=>s+f.size,0)/1024/1024).toFixed(1)} MB`:'';});
$('#create-form').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget,button=form.querySelector('button[type=submit]');$('#form-error').textContent='';const files=[...$('#photo-files').files];const title=form.elements.title.value.trim(),location=form.elements.location.value.trim();if(!title||!location){$('#form-error').textContent='Preencha o nome e o destino do álbum.';return;}
  button.disabled=true;button.textContent='A preparar o álbum…';
  try{
    validateFiles(files,editingAlbum?.photos.length||0);for(const file of files){try{const bitmap=await createImageBitmap(file);bitmap.close();}catch{throw new Error(`Não conseguimos abrir “${file.name}”. Escolha outra versão dessa fotografia.`);}}
    const preferredSection=form.elements.section.value;if(!firstFreeSlot(preferredSection,albums,editingAlbum?.id,sections))throw new Error('Essa secção está cheia. Escolha outra secção.');
    const colors=['#365b48','#a06d59','#777e55','#5e7580','#ae8050','#6f7080'];const draft={id:editingAlbum?.id||crypto.randomUUID(),title,location,year:Number(form.elements.year.value),color:editingAlbum?.color||colors[albums.filter(a=>!a.demo).length%colors.length],note:form.elements.note.value.trim(),demo:false,createdAt:editingAlbum?.createdAt||Date.now(),photos:[...(editingAlbum?.photos||[]),...files.map(file=>({blob:file,src:URL.createObjectURL(file),caption:file.name.replace(/\.[^.]+$/,'').replace(/[_-]/g,' '),fresh:true}))],preferredSection};$('#create-dialog').close();beginPlacement(draft);
  }catch(error){$('#form-error').textContent=error.message||'Não foi possível preparar o álbum.';}
  finally{button.disabled=false;button.innerHTML='Escolher lugar na biblioteca <span aria-hidden="true">→</span>';}
});
syncMotion();
async function start(){
  const saved=loadSaved().catch(error=>{toast(error.message||'O armazenamento local está indisponível. Pode explorar os exemplos.');return [[],null];});
  try{
    const [personal,storedSettings]=await saved;if(storedSettings)settings={...settings,...storedSettings};sections=restoreSections(settings);
    room=await LibraryRoom.create($('#world'),sections,{onNavigate:navigate,onOpenAlbum:id=>{if(!pendingDraft)reader.open(albums.find(a=>a.id===id));},onSelectSlot:chooseSlot});syncMotion();
    const quality=['light','high','ultra'].includes(settings.quality)?settings.quality:(innerWidth<700?'light':'high');$('#quality-select').value=quality;room.setQuality(quality);
    albums=resolvePlacements([...personal.map(hydrateAlbum),...demoAlbums],settings.placements,sections);await room.setAlbums(albums);$('#scene-status').hidden=true;room.goHome();

  }catch(error){console.error(error);$('#scene-status').innerHTML='<span class="loading-mark">✧</span><h2>Não conseguimos abrir a sala.</h2><p>Esta experiência precisa de WebGL 2 e aceleração gráfica. Experimente atualizar este separador num browser com suporte 3D.</p><button class="button brass" id="retry-scene">Tentar novamente</button>';$('#retry-scene').addEventListener('click',()=>location.reload());}
}
start();
