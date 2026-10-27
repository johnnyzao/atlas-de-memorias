'use strict';
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const demoAlbums = [
  {id:'italy',title:'Dias em Itália',location:'Itália',year:2024,color:'#365b48',note:'Entre ruas pequenas e vistas que pedem mais um minuto.',captions:['Casas com histórias para contar','O tempo, por aqui, corre devagar','Um último olhar antes de partir']},
  {id:'japan',title:'Do outro lado do mundo',location:'Japão',year:2023,color:'#a06d59',note:'Tão longe de casa. Tão perto de ficar para sempre.',captions:['Um caminho para descobrir','Entre a cidade e o silêncio','A beleza está nos pormenores']},
  {id:'portugal',title:'Perto de casa',location:'Portugal',year:2022,color:'#777e55',note:'Às vezes, não é preciso ir longe para encontrar o extraordinário.',captions:['Luz que sabe a casa','Um passeio sem horas','Há lugares a que se volta sempre']},
  {id:'iceland',title:'Onde a terra respira',location:'Islândia',year:2021,color:'#5e7580',note:'O vento, a água e a sensação de sermos pequeninos.',captions:['A natureza não tem pressa','Pelo caminho, o inesperado','Ficar só mais um bocadinho']},
  {id:'morocco',title:'Cores de Marrocos',location:'Marrocos',year:2019,color:'#ae8050',note:'Levar as cores nos olhos e as histórias na mala.',captions:['Mil cores numa rua','Luz, sombras e descobertas','Um lugar para guardar']},
  {id:'france',title:'Rendez-vous em Paris',location:'França',year:2018,color:'#6f7080',note:'Dias de andar sem mapa e encontrar sempre alguma coisa.',captions:['Um postal que ganhou vida','A cidade vista devagar','Até à próxima viagem']}
].map(a => ({...a,demo:true,photos:a.captions.map((caption,i)=>({src:`assets/${a.id}-${i+1}.jpg`,caption}))}));
let albums = [...demoAlbums], filter = 'all', activeAlbum, currentPage = 0, busy = false, returnFocus;
let database, toastTimeout, turnTimeout, renderTimeout;
const mobile = matchMedia('(max-width:760px)');
const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)');
let motionOverride;
const motionAllowed = () => motionOverride ?? !reducedMotion.matches;
function syncMotion() {
  const enabled=motionAllowed();
  document.body.classList.toggle('motion-enabled',enabled);
  document.body.classList.toggle('motion-paused',!enabled);
  $$('.motion-toggle').forEach(button=>{button.textContent=enabled?'Pausar movimento':'Ativar movimento';button.setAttribute('aria-pressed',String(enabled));});
}
$$('.motion-toggle').forEach(button=>button.addEventListener('click',()=>{motionOverride=!motionAllowed();syncMotion();}));
reducedMotion.addEventListener('change',syncMotion);
syncMotion();

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('O armazenamento local não está disponível neste browser.'));
    const request = indexedDB.open('atlas-de-memorias', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('albums',{keyPath:'id'});
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function getSavedAlbums(db) {
  return new Promise((resolve,reject) => {
    const request = db.transaction('albums').objectStore('albums').getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function saveAlbum(album) {
  return new Promise((resolve,reject) => {
    const transaction = database.transaction('albums','readwrite');
    transaction.objectStore('albums').put(album);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error('Não foi possível guardar.'));
  });
}
function hydrateAlbum(album) {
  return {...album,photos:album.photos.map(p=>({...p,src:URL.createObjectURL(p.blob)}))};
}
function showToast(message) {
  clearTimeout(toastTimeout); $('#toast').textContent = message; $('#toast').hidden = false;
  toastTimeout = setTimeout(()=>$('#toast').hidden = true, 5500);
}
function renderLibrary() {
  const search = $('#search').value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt');
  const list = albums.filter(a => (filter !== 'personal' || !a.demo) && `${a.title} ${a.location} ${a.year}`.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt').includes(search));
  const sort = $('#sort').value;
  list.sort((a,b) => sort === 'name' ? a.title.localeCompare(b.title,'pt') : sort === 'oldest' ? a.year-b.year : b.year-a.year || (b.createdAt||0)-(a.createdAt||0));
  $('#all-count').textContent = albums.length;
  $('#personal-count').textContent = albums.filter(a=>!a.demo).length;
  $('#collection-count').textContent = `${list.length} ${list.length===1?'álbum à sua espera':'álbuns à sua espera'}`;
  $('#album-grid').innerHTML = list.map(a=>`<article class="album-card"><button class="album-trigger" data-album="${escapeHTML(a.id)}" aria-label="Abrir ${escapeHTML(a.title)}, ${escapeHTML(a.location)}, ${a.year}, ${a.photos.length} fotografias${a.demo?', álbum de exemplo':''}"><div class="book-display"><div class="closed-book" style="--cover:${a.color}"><span class="book-top" aria-hidden="true"></span><div class="cover-frame"><p class="cover-kicker">UM LUGAR NA MEMÓRIA</p><div class="cover-photo"><img src="${escapeHTML(a.photos[0].src)}" alt="" loading="lazy" width="145" height="145"></div><p class="cover-title">${escapeHTML(a.location)}</p><span class="cover-year">— ${a.year} —</span></div><div class="book-open-hint"><span>Abrir o álbum ↗</span></div></div></div><div class="album-info"><div><h3>${escapeHTML(a.title)}</h3><p><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12.5 6.5c0 3-4.5 7-4.5 7s-4.5-4-4.5-7a4.5 4.5 0 1 1 9 0Z"/><circle cx="8" cy="6" r="1.5"/></svg>${escapeHTML(a.location)}<span>·</span>${a.photos.length} fotografias</p><span class="example-tag">${a.demo?'Álbum de exemplo':'Guardado neste browser'}</span></div><span class="album-year">${a.year}</span></div></button></article>`).join('');
  $('#empty-state').hidden = list.length > 0;
  $('#shelf-room').hidden = list.length === 0;
  $('#empty-copy').textContent = search ? 'Não encontrámos esse lugar. Experimente outro nome ou crie um novo álbum.' : 'Escolha as suas fotografias e crie o primeiro álbum.';
}
function pageTotal() { return mobile.matches ? Math.ceil(activeAlbum.photos.length/2)*2 : Math.ceil(activeAlbum.photos.length/2); }
function photoPage(photo,index,side) {
  const isFirst = index===0;
  return `<section class="paper-page ${side}"><div class="page-heading"><span>${escapeHTML(activeAlbum.location)}</span><span>${activeAlbum.year}</span></div>${isFirst?`<h3 class="page-intro">${escapeHTML(activeAlbum.title)}</h3><p class="page-note">${escapeHTML(activeAlbum.note||'Para voltar aqui, sempre que apetecer.')}</p>`:''}<button class="page-photo" data-photo="${index}" aria-label="Ampliar fotografia: ${escapeHTML(photo.caption)}"><img src="${escapeHTML(photo.src)}" alt="${escapeHTML(photo.caption)}"><span class="photo-caption">${escapeHTML(photo.caption)}</span></button><div class="page-footer"><span>atlas de memórias</span><span>${String(index+1).padStart(2,'0')}</span></div></section>`;
}
function outroPage(side) {
  return `<section class="paper-page outro-page ${side}"><span class="outro-star" aria-hidden="true">✧</span><h3>A viagem acaba.<br>A memória fica.</h3><p>${escapeHTML(activeAlbum.note||'Até à próxima história.')}</p><small>${escapeHTML(activeAlbum.location)} · ${activeAlbum.year}</small></section>`;
}
function renderBook() {
  if (!activeAlbum) return;
  const spreadIndex = mobile.matches ? Math.floor(currentPage/2) : currentPage;
  const start = spreadIndex*2;
  $('#spread').innerHTML = [0,1].map(i => activeAlbum.photos[start+i] ? photoPage(activeAlbum.photos[start+i],start+i,i?'right':'left') : outroPage(i?'right':'left')).join('');
  const pages = $$('.paper-page');
  pages[mobile.matches ? currentPage%2 : 0].classList.add('mobile-active');
  const total = pageTotal();
  $('#page-count').textContent = mobile.matches ? `Página ${currentPage+1} de ${total}` : `Páginas ${currentPage*2+1}–${currentPage*2+2} de ${total*2}`;
  $('#prev-page').disabled = currentPage===0 || busy;
  $('#next-page').disabled = currentPage>=total-1 || busy;
  $('#page-dots').innerHTML = Array.from({length:total},(_,i)=>`<button class="page-dot${i===currentPage?' active':''}" data-page="${i}" aria-label="Ir para ${mobile.matches?'a página':'as páginas'} ${mobile.matches?i+1:`${i*2+1} e ${i*2+2}`}" ${i===currentPage?'aria-current="page"':''}></button>`).join('');
}
function openAlbum(id) {
  activeAlbum = albums.find(a=>a.id===id); if (!activeAlbum) return;
  returnFocus = document.activeElement; currentPage = 0; busy = false;
  $('#reader-title').textContent = activeAlbum.title;
  $('#reader-meta').textContent = `${activeAlbum.location} · ${activeAlbum.year} · ${activeAlbum.photos.length} fotografias${activeAlbum.demo?' · Álbum de exemplo':''}`;
  renderBook(); $('#reader').showModal(); $('#reader-close').focus();
}
function turnTo(next) {
  if (busy || next<0 || next>=pageTotal() || next===currentPage) return;
  const direction = next>currentPage?'forward':'backward';
  if (!motionAllowed()) {currentPage=next;renderBook();return;}
  busy = true; $('#prev-page').disabled = true; $('#next-page').disabled = true;
  const visiblePages=$$('.paper-page',$('#spread'));
  const leaf=visiblePages[mobile.matches?currentPage%2:direction==='forward'?1:0].cloneNode(true);
  $('#turning-sheet').replaceChildren(leaf);
  $('#turning-sheet').inert=true;
  $('#turning-sheet').className = `turning-sheet ${direction}`;
  renderTimeout = setTimeout(()=>{currentPage=next;renderBook();},320);
  turnTimeout = setTimeout(()=>{busy=false;$('#turning-sheet').className='turning-sheet';renderBook();},660);
}
function closeReader() { $('#reader').close(); }
$('#reader').addEventListener('close',()=>{ clearTimeout(renderTimeout);clearTimeout(turnTimeout);busy=false;$('#turning-sheet').className='turning-sheet';returnFocus?.focus(); });
$('#reader-close').addEventListener('click',closeReader); $('#reader-close-icon').addEventListener('click',closeReader);
$('#prev-page').addEventListener('click',()=>turnTo(currentPage-1));$('#next-page').addEventListener('click',()=>turnTo(currentPage+1));
$('#reader').addEventListener('click',event=>{
  const dot = event.target.closest('[data-page]'); if(dot) turnTo(Number(dot.dataset.page));
  const photoButton = event.target.closest('[data-photo]');
  if(photoButton) {const photo=activeAlbum.photos[Number(photoButton.dataset.photo)];$('#lightbox-image').src=photo.src;$('#lightbox-image').alt=photo.caption;$('#lightbox-caption').textContent=photo.caption;$('#lightbox').showModal();}
});
$('#lightbox-close').addEventListener('click',()=>$('#lightbox').close());
$('#reader').addEventListener('keydown',event=>{if($('#lightbox').open)return;if(event.key==='ArrowRight'){event.preventDefault();turnTo(currentPage+1);}if(event.key==='ArrowLeft'){event.preventDefault();turnTo(currentPage-1);}});
let touchStart;
$('#open-book').addEventListener('touchstart',e=>{if(e.touches.length===1)touchStart={x:e.touches[0].clientX,y:e.touches[0].clientY};},{passive:true});
$('#open-book').addEventListener('touchend',e=>{if(!touchStart)return;const dx=e.changedTouches[0].clientX-touchStart.x,dy=e.changedTouches[0].clientY-touchStart.y;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.5)turnTo(currentPage+(dx<0?1:-1));touchStart=null;},{passive:true});
mobile.addEventListener('change',e=>{if(activeAlbum){clearTimeout(renderTimeout);clearTimeout(turnTimeout);busy=false;$('#turning-sheet').className='turning-sheet';currentPage=e.matches?currentPage*2:Math.floor(currentPage/2);renderBook();}});
$('#album-grid').addEventListener('click',event=>{const target=event.target.closest('[data-album]');if(target)openAlbum(target.dataset.album);});
$('#search').addEventListener('input',renderLibrary);$('#sort').addEventListener('change',renderLibrary);
function setLibraryView(simple) {
  document.body.classList.toggle('simple-view',simple);
  $('#view-simple').classList.toggle('active',simple);
  $('#view-simple').setAttribute('aria-pressed',String(simple));
  $('#view-3d').classList.toggle('active',!simple);
  $('#view-3d').setAttribute('aria-pressed',String(!simple));
  try { localStorage.setItem('atlas-library-view',simple?'simple':'3d'); } catch {}
}
$('#view-simple').addEventListener('click',()=>setLibraryView(true));
$('#view-3d').addEventListener('click',()=>setLibraryView(false));
try { setLibraryView(localStorage.getItem('atlas-library-view')==='simple'); } catch {}
let pointerFrame;
$('#shelf-room').addEventListener('pointermove',event=>{
  if (event.pointerType!=='mouse'||mobile.matches||!motionAllowed()||document.body.classList.contains('simple-view')) return;
  cancelAnimationFrame(pointerFrame);
  const box=event.currentTarget.getBoundingClientRect();
  const x=(event.clientX-box.left)/box.width-.5,y=(event.clientY-box.top)/box.height-.5;
  pointerFrame=requestAnimationFrame(()=>{ $('#album-grid').style.setProperty('--shelf-ry',`${x*3}deg`);$('#album-grid').style.setProperty('--shelf-rx',`${-y*1.4}deg`); });
});
$('#shelf-room').addEventListener('pointerleave',()=>{
  cancelAnimationFrame(pointerFrame);$('#album-grid').style.setProperty('--shelf-ry','0deg');$('#album-grid').style.setProperty('--shelf-rx','0deg');
});
$$('[data-filter]').forEach(button=>button.addEventListener('click',()=>{filter=button.dataset.filter;$$('[data-filter]').forEach(b=>{b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',String(b===button));});renderLibrary();}));
$$('[data-create]').forEach(button=>button.addEventListener('click',()=>{$('#create-dialog').showModal();}));
$$('[data-close]').forEach(button=>button.addEventListener('click',()=>document.getElementById(button.dataset.close).close()));
$('#about-open').addEventListener('click',()=>$('#about-dialog').showModal());
$$('.small-dialog').forEach(dialog=>dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}}));
$('#photo-files').addEventListener('change',()=>{const files=[...$('#photo-files').files];$('#file-summary').textContent=files.length?`${files.length} ${files.length===1?'fotografia escolhida':'fotografias escolhidas'} · ${(files.reduce((s,f)=>s+f.size,0)/1024/1024).toFixed(1)} MB`:'';$('#form-error').textContent='';});
$('#create-form').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget,submit=$('[type=submit]',form);$('#form-error').textContent='';
  const files=[...$('#photo-files').files];
  const title=form.elements.title.value.trim(),location=form.elements.location.value.trim();
  if(!title||!location){$('#form-error').textContent='Preencha o nome e o destino do álbum.';return;}
  if(files.length<1||files.length>40){$('#form-error').textContent='Escolha entre 1 e 40 fotografias.';return;}
  if(files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>10*1024*1024)){$('#form-error').textContent='Escolha fotografias JPG, PNG ou WebP com até 10 MB cada.';return;}
  if(files.reduce((s,f)=>s+f.size,0)>150*1024*1024){$('#form-error').textContent='Este álbum ultrapassa 150 MB. Escolha menos fotografias ou versões mais pequenas.';return;}
  submit.disabled=true;submit.textContent='A preparar as páginas…';
  try{
    database ||= await openDatabase();
    for(const file of files){try{const bitmap=await createImageBitmap(file);bitmap.close();}catch{throw new Error(`Não conseguimos abrir a fotografia “${file.name}”. Escolha outra versão deste ficheiro.`);}}
    const colors=['#365b48','#a06d59','#777e55','#5e7580','#ae8050','#6f7080'];
    const album={id:crypto.randomUUID(),title,location,year:Number(form.elements.year.value),note:form.elements.note.value.trim(),color:colors[albums.filter(a=>!a.demo).length%colors.length],createdAt:Date.now(),demo:false,photos:files.map((file,i)=>({blob:file,caption:file.name.replace(/\.[^.]+$/,'').replace(/[_-]/g,' ')||`Fotografia ${i+1}`}))};
    await saveAlbum(album);albums.unshift(hydrateAlbum(album));
    $('#search').value='';filter='all';$$('[data-filter]').forEach(b=>{const active=b.dataset.filter==='all';b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});$('#sort').value='recent';renderLibrary();
    $('#create-dialog').close();form.reset();$('#file-summary').textContent='';showToast('O seu álbum ficou guardado neste browser.');openAlbum(album.id);
  }catch(error){$('#form-error').textContent=error.name==='QuotaExceededError'?'O browser não tem espaço suficiente. Experimente menos fotografias ou ficheiros mais pequenos.':error.message||'Não foi possível guardar o álbum. Tente novamente.';}
  finally{submit.disabled=false;submit.innerHTML='Criar o meu álbum <span aria-hidden="true">↗</span>';}
});
renderLibrary();
(async()=>{try{database=await openDatabase();const saved=await getSavedAlbums(database);albums=[...saved.map(hydrateAlbum),...demoAlbums];renderLibrary();}catch{showToast('O armazenamento local não está disponível. Pode explorar os álbuns de exemplo.');}})();
