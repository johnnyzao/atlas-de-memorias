export const DEFAULT_SECTIONS=[{id:'europe',name:'Europa',side:-1,z:9},{id:'asia',name:'Ásia',side:1,z:9},{id:'americas',name:'Américas',side:-1,z:-1},{id:'africa',name:'África',side:1,z:-1},{id:'oceania',name:'Oceânia',side:-1,z:-11},{id:'family',name:'Em família',side:1,z:-11}];
export const ROWS=3,COLS=6;
export const MAX_SECTIONS=12;
// The six original bays never move. New bays occupy the existing upper gallery.
export function restoreSections(settings={}){
  const sections=DEFAULT_SECTIONS.map(s=>({...s,name:settings.names?.[s.id]||s.name,level:0}));
  const extras=Array.isArray(settings.sections)?settings.sections:[];
  for(const saved of extras){
    if(sections.length===MAX_SECTIONS)break;
    if(!saved||typeof saved.id!=='string'||!saved.id||sections.some(s=>s.id===saved.id))continue;
    if(typeof saved.name!=='string'||!saved.name.trim())continue;
    const bay=DEFAULT_SECTIONS[sections.length-DEFAULT_SECTIONS.length];
    sections.push({id:saved.id,name:saved.name.trim().slice(0,32),side:bay.side,z:bay.z,level:1});
  }
  return sections;
}
export function addSection(sections,name,id){
  name=name.trim();
  if(!name||name.length>32)throw new Error('Escolha um nome com 1 a 32 caracteres.');
  if(sections.some(s=>s.name.normalize('NFC').toLocaleLowerCase('pt')===name.normalize('NFC').toLocaleLowerCase('pt')))throw new Error('Escolha um nome diferente para cada secção.');
  if(sections.length>=MAX_SECTIONS)throw new Error('As 12 estantes da biblioteca já têm uma secção.');
  if(!id||sections.some(s=>s.id===id))throw new Error('Não foi possível identificar a nova secção.');
  const bay=DEFAULT_SECTIONS[sections.length-DEFAULT_SECTIONS.length];
  return [...sections,{id,name,side:bay.side,z:bay.z,level:1}];
}
export const sectionLabel=s=>`${s.level?'Galeria superior':'Piso principal'} · ${s.side<0?'ala esquerda':'ala direita'}`;
export const slotKey=slot=>slot?`${slot.section}:${slot.row}:${slot.col}`:'';
export function validSlot(slot,sections=DEFAULT_SECTIONS){return !!slot&&sections.some(s=>s.id===slot.section)&&Number.isInteger(slot.row)&&slot.row>=0&&slot.row<ROWS&&Number.isInteger(slot.col)&&slot.col>=0&&slot.col<COLS;}
export function freeSlot(slot,albums,ignoreId,sections=DEFAULT_SECTIONS){return validSlot(slot,sections)&&!albums.some(a=>a.id!==ignoreId&&slotKey(a.slot)===slotKey(slot));}
export function firstFreeSlot(section,albums,ignoreId,sections=DEFAULT_SECTIONS){for(let row=0;row<ROWS;row++)for(let col=0;col<COLS;col++){const slot={section,row,col};if(freeSlot(slot,albums,ignoreId,sections))return slot;}return null;}
export function resolvePlacements(albums,overrides={},sections=DEFAULT_SECTIONS){const used=[];return albums.map(album=>{const preferred=overrides[album.id]||album.slot;const section=validSlot(preferred,sections)?preferred.section:sections[0].id;const slot=freeSlot(preferred,used,undefined,sections)?preferred:firstFreeSlot(section,used,undefined,sections)||sections.map(s=>firstFreeSlot(s.id,used,undefined,sections)).find(Boolean);const resolved={...album,slot};used.push(resolved);return resolved;});}
export function validateFiles(files,existing=0){if(files.length+existing>40)throw new Error('Cada álbum pode ter até 40 fotografias.');if(files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>10*1024*1024))throw new Error('Escolha fotografias JPG, PNG ou WebP com até 10 MB cada.');if(files.reduce((sum,f)=>sum+f.size,0)>150*1024*1024)throw new Error('Escolha até 150 MB de fotografias de cada vez.');}
export const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
