import {PageFlip} from './vendor/page-flip.module.js';
import {escapeHTML as e} from './model.js';
import {icon} from './icons.js';
const $=s=>document.querySelector(s);
const mark=`<span class="page-ornament">${icon('mark')}</span>`;
export class AlbumReader {
  constructor(callbacks){this.callbacks=callbacks;this.motion=!matchMedia('(prefers-reduced-motion:reduce)').matches;this.dialog=$('#reader');$('#reader-close').addEventListener('click',()=>this.close());$('#reader-close-icon').addEventListener('click',()=>this.close());$('#prev-page').addEventListener('click',()=>this.previous());$('#next-page').addEventListener('click',()=>this.next());$('#reader-move').addEventListener('click',()=>{if(!callbacks.canEdit())return;const album=this.album;this.close();callbacks.onMove(album);});$('#reader-edit').addEventListener('click',()=>{if(!callbacks.canEdit())return;const album=this.album;this.close();callbacks.onEdit(album);});
    this.dialog.addEventListener('close',()=>{this.flip?.destroy();this.flip=null;$('#reader-stage').replaceChildren(Object.assign(document.createElement('div'),{id:'flipbook'}));this.callbacks.onClose();this.returnFocus?.focus?.({preventScroll:true});});
    this.dialog.addEventListener('keydown',event=>{if($('#lightbox').open)return;if(event.key==='ArrowRight'){event.preventDefault();this.next();}if(event.key==='ArrowLeft'){event.preventDefault();this.previous();}});
    this.dialog.addEventListener('click',event=>{const button=event.target.closest('[data-photo]');if(button){const p=this.album.photos[Number(button.dataset.photo)];$('#lightbox-image').src=p.originalSrc||p.src;$('#lightbox-image').alt=p.caption;$('#lightbox-caption').textContent=p.caption;$('#lightbox').showModal();}});
    $('#lightbox-close').addEventListener('click',()=>$('#lightbox').close());
  }
  cover(album,last=false){return `<div class="album-page cover-page" data-density="hard" style="--cover:${e(album.color)}"><div class="page-inner"><p class="page-heading">ATLAS DE MEMÓRIAS</p>${album.photos[0]&&!last?`<img class="cover-image" src="${e(album.photos[0].src)}" alt="" draggable="false">`:mark}${last?'':`<h3>${e(album.title)}</h3><p class="cover-title">${e(album.location)} · ${album.year}</p>`}</div></div>`;}
  page(album,photo,index){return `<div class="album-page" data-density="soft"><div class="page-inner"><div class="page-heading"><span>${e(album.location)}</span><span>${album.year}</span></div><figure class="photo-mount"><img src="${e(photo.src)}" alt="${e(photo.caption)}" draggable="false"><figcaption>${e(photo.caption)}</figcaption><button class="photo-zoom" data-photo="${index}" aria-label="Ampliar fotografia ${index+1}: ${e(photo.caption)}">${icon('zoom')}</button></figure><div class="page-footer"><span>Atlas de Memórias</span><span>${String(index+1).padStart(2,'0')}</span></div></div></div>`;}
  open(album){
    const count=album.photos.length,photoLabel=`${count} ${count===1?'fotografia':'fotografias'}`;
    const canEdit=this.callbacks.canEdit();
    this.returnFocus=document.activeElement;this.album=album;this.callbacks.onOpen();$('#reader-title').textContent=album.title;$('#reader-meta').textContent=`${album.location} · ${album.year} · ${photoLabel}${album.demo?' · Álbum de exemplo':''}`;$('#reader-move').hidden=!canEdit;$('#reader-edit').hidden=!canEdit||!!album.demo;
    const pages=[this.cover(album),`<div class="album-page dedication-page"><div class="page-inner">${mark}<h3>${e(album.title)}</h3>${album.note?`<p>${e(album.note)}</p>`:''}<small>${e(album.location)} · ${album.year}</small></div></div>`,...album.photos.map((p,i)=>this.page(album,p,i))];
    if(!count)pages.push(`<div class="album-page ending-page"><div class="page-inner">${mark}<h3>Sem fotografias</h3>${canEdit?'<p>Use «Juntar fotografias» para preencher o álbum.</p>':''}</div></div>`);
    pages.push(`<div class="album-page ending-page"><div class="page-inner">${mark}<small>${e(album.location)} · ${album.year} · ${photoLabel}</small></div></div>`);
    if(pages.length%2===0)pages.push('<div class="album-page"><div class="page-inner"></div></div>');pages.push(this.cover(album,true));
    $('#flipbook').innerHTML=pages.join('');this.dialog.showModal();if(this.motion)$('#reader-stage').animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:320,easing:'ease-out'});
    const height=Math.min(690,Math.max(280,$('#reader-stage').clientHeight));const width=Math.min(520,height*450/580);
    this.flip=new PageFlip($('#flipbook'),{width:450,height:580,size:'stretch',minWidth:Math.min(200,width),maxWidth:width,minHeight:250,maxHeight:height,drawShadow:true,maxShadowOpacity:.45,flippingTime:this.motion?950:1,usePortrait:true,autoSize:true,showCover:true,startPage:0,mobileScrollSupport:false,useMouseEvents:true,showPageCorners:this.motion,disableFlipByClick:true,clickEventForward:true,swipeDistance:35});
    this.flip.on('flip',()=>this.sync());this.flip.on('changeOrientation',()=>this.sync());this.flip.on('changeState',event=>{this.dialog.dataset.flipState=event.data;this.sync();});this.flip.loadFromHTML(document.querySelectorAll('#flipbook>.album-page'));this.dialog.dataset.flipState='read';this.sync();$('#reader-close').focus();
  }
  close(){this.dialog.close();}
  previous(){if(this.flip?.getState()==='read'){this.motion?this.flip.flipPrev('bottom'):this.flip.turnToPrevPage();this.sync();}}
  next(){if(this.flip?.getState()==='read'){this.motion?this.flip.flipNext('bottom'):this.flip.turnToNextPage();this.sync();}}
  sync(){if(!this.flip)return;const index=this.flip.getCurrentPageIndex(),total=this.flip.getPageCount(),portrait=this.flip.getOrientation()==='portrait';$('#page-count').textContent=index===0?'Capa':index>=total-1?'Contracapa':portrait?`Página ${index} de ${total-2}`:`Páginas ${index}–${Math.min(index+1,total-2)} de ${total-2}`;$('#prev-page').disabled=index===0;$('#next-page').disabled=index>=total-1;}
  setMotion(enabled){this.motion=enabled;if(this.flip){this.flip.getSettings().flippingTime=enabled?950:1;this.flip.getSettings().showPageCorners=enabled;}this.sync();}
}
