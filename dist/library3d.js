import * as THREE from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { ROWS,COLS,slotKey,freeSlot } from './model.js';

const UP=new THREE.Vector3(0,1,0);
const clamp=THREE.MathUtils.clamp;
const smooth=t=>t*t*(3-2*t);
const randomSeed=(seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;})(74193);
function canvasTexture(w,h,paint){const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
export class LibraryRoom {
  static async create(host,sections,callbacks){const room=new LibraryRoom(host,sections,callbacks);await room.build();return room;}
  constructor(host,sections,callbacks){
    this.host=host;this.sections=sections;this.callbacks=callbacks;this.albums=[];this.bookObjects=[];this.targets=[];this.anchorRecords=[];this.placement=null;this.selectedSlot=null;this.currentSection=null;this.dirty=true;this.paused=false;this.motion=!matchMedia('(prefers-reduced-motion:reduce)').matches;this.keys=new Set();this.staticBatches=new Map();this.dynamic=new THREE.Group();this.lastTime=performance.now();
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#9b8c6f');this.scene.fog=new THREE.Fog('#a39171',47,105);
    this.camera=new THREE.PerspectiveCamera(59,1,.08,110);this.camera.position.set(0,4.4,20);this.lookAt=new THREE.Vector3(0,4.8,-9);this.camera.lookAt(this.lookAt);
    this.renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:true});this.renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth<700?1.35:1.65));this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.16;this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFShadowMap;host.append(this.renderer.domElement);this.renderer.domElement.setAttribute('aria-hidden','true');
    this.raycaster=new THREE.Raycaster();this.pointer=new THREE.Vector2();this.occluders=[];this.scene.add(this.dynamic);this.loader=new THREE.TextureLoader();this.anchorHost=document.getElementById('scene-anchors');this.hoverLabel=document.getElementById('hover-label');
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(host);this.bindControls();
  }
  mat(color,extra={}){return new THREE.MeshStandardMaterial({color,roughness:.86,metalness:0,...extra});}
  addGeometry(geometry,material,position=new THREE.Vector3(),rotation=new THREE.Euler(),scale=new THREE.Vector3(1,1,1)){
    const g=geometry.index?geometry.toNonIndexed():geometry.clone();g.applyMatrix4(new THREE.Matrix4().compose(position,new THREE.Quaternion().setFromEuler(rotation),scale));if(!this.staticBatches.has(material))this.staticBatches.set(material,[]);this.staticBatches.get(material).push(g);geometry.dispose();
  }
  box(w,h,d,x,y,z,material,ry=0){this.addGeometry(new THREE.BoxGeometry(w,h,d),material,new THREE.Vector3(x,y,z),new THREE.Euler(0,ry,0));}
  cylinder(top,bottom,height,x,y,z,material){this.addGeometry(new THREE.CylinderGeometry(top,bottom,height,16),material,new THREE.Vector3(x,y,z));}
  sphere(radius,x,y,z,material){this.addGeometry(new THREE.SphereGeometry(radius,18,12),material,new THREE.Vector3(x,y,z));}
  beam(a,b,width,material){const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),delta=end.clone().sub(start);const g=new THREE.BoxGeometry(width,delta.length(),width);const m=new THREE.Matrix4().compose(start.clone().add(end).multiplyScalar(.5),new THREE.Quaternion().setFromUnitVectors(UP,delta.normalize()),new THREE.Vector3(1,1,1));g.applyMatrix4(m);this.addGeometry(g,material);}
  world(section,x,y,z){const angle=-section.side*Math.PI/2;return new THREE.Vector3(section.side*9.65+Math.cos(angle)*x+Math.sin(angle)*z,y,section.z-Math.sin(angle)*x+Math.cos(angle)*z);}
  sectionBox(section,w,h,d,x,y,z,material){const p=this.world(section,x,y,z);this.box(w,h,d,p.x,p.y,p.z,material,-section.side*Math.PI/2);}
  slotPosition(slot){const section=this.sections.find(s=>s.id===slot.section);return this.world(section,-3.25+slot.col*1.3,1.04+slot.row*1.7,.81);}
  async build(){
    const [woodMap,bumpMap,roughMap]=await Promise.all(['hardwood2_diffuse.jpg','hardwood2_bump.jpg','hardwood2_roughness.jpg'].map(file=>this.loader.loadAsync(`assets/${file}`)));
    woodMap.colorSpace=THREE.SRGBColorSpace;[woodMap,bumpMap,roughMap].forEach(t=>{t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(4,7);t.anisotropy=Math.min(8,this.renderer.capabilities.getMaxAnisotropy());});
    const floor=this.mat('#b9ae95',{map:woodMap,bumpMap,bumpScale:.025,roughness:.92});const panelMap=woodMap.clone();panelMap.repeat.set(1.2,2.8);const wood=this.mat('#8c765c',{map:panelMap,roughness:.8});const darkWood=this.mat('#574b3b',{map:panelMap,roughness:.87});const trim=this.mat('#b39a70',{map:panelMap,roughness:.76});const plaster=this.mat('#c6b99c');const brass=this.mat('#aa8851',{metalness:.68,roughness:.36});const black=this.mat('#29261c');const leather=this.mat('#61442d');const lampGlass=this.mat('#eadbb1',{emissive:'#e3be70',emissiveIntensity:.5,roughness:.53});
    this.wood=wood;this.brass=brass;
    this.scene.add(new THREE.HemisphereLight('#fff2d8','#8b7659',2.5));
    const sun=new THREE.DirectionalLight('#ffdeb0',2.5);sun.position.set(-3,13,-19);sun.target.position.set(2,0,9);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-19,right:19,top:26,bottom:-26,near:.5,far:65});sun.shadow.bias=-.0005;sun.shadow.normalBias=.035;this.scene.add(sun,sun.target);
    const fill=new THREE.DirectionalLight('#e3d6bc',.65);fill.position.set(0,8,20);this.scene.add(fill);
    this.box(22,.2,44,0,-.1,-1,floor);this.box(.4,12,44,-11.1,6,-1,plaster);this.box(.4,12,44,11.1,6,-1,plaster);this.box(22,12,.5,0,6,-22,wood);this.box(22,12,.35,0,6,21.2,wood);
    for(const z of [-21.9,21.05]){const gable=new THREE.Shape();gable.moveTo(-11,12);gable.lineTo(11,12);gable.lineTo(0,15.2);gable.closePath();this.addGeometry(new THREE.ShapeGeometry(gable),wood,new THREE.Vector3(0,0,z));}
    for(const side of [-1,1]){this.box(1.45,5.8,.2,side*.76,2.95,20.95,darkWood);this.box(.1,5.65,.12,side*1.51,2.95,20.78,trim);this.sphere(.065,side*.18,2.9,20.7,brass);}this.box(3.3,.18,.28,0,5.94,20.83,trim);
    // Side panelling, skirtings and gallery: all built as solid geometry.
    for(const side of [-1,1]){
      this.box(.25,.38,44,side*10.82,.19,-1,darkWood);this.box(2.7,.25,43,side*9.4,6.55,-1,darkWood);this.box(.22,.18,43,side*8,6.74,-1,trim);this.box(.13,.12,43,side*8,8,-1,darkWood);
      for(let z=-21;z<21;z+=.65)this.box(.07,1.2,.07,side*8,7.37,z,darkWood);
      for(let z=-21;z<22;z+=5.3){this.box(.54,11.7,.5,side*10.2,5.9,z,darkWood);this.box(.88,.26,.9,side*10.2,6.31,z,trim);this.box(.85,.32,.8,side*10.2,11.75,z,trim);this.beam([side*10.15,5.55,z],[side*8,6.4,z],.19,darkWood);}
      // Upper gallery bookcases, with moulded horizontal shelves.
      this.box(.32,3.15,41,side*10.72,9.6,-1,darkWood);
      for(let y=8.1;y<=11.5;y+=1.1)this.box(.9,.12,42,side*10.3,y,-1,wood);
      for(let z=-21;z<21;z+=4.5)this.box(1,3.4,.15,side*10.3,9.7,z,wood);
    }
    // Timber pitched roof and repeated trusses.
    this.beam([-11,12,-1],[0,15.1,-1],.3,darkWood);this.beam([0,15.1,-1],[11,12,-1],.3,darkWood);
    for(const side of [-1,1]){
      const angle=-side*Math.atan2(3.1,11);this.addGeometry(new THREE.BoxGeometry(11.55,.22,44),wood,new THREE.Vector3(side*5.5,13.55,-1),new THREE.Euler(0,0,angle));
      for(let x=1;x<11;x+=1.05)this.box(.12,.17,44,side*x,15.1-x*3.1/11,-1,trim);
    }
    // Double-sided roof avoids backface gaps when walking under the eaves.
    wood.side=THREE.DoubleSide;
    for(let z=-21;z<=21;z+=5.3){this.beam([-11,11.9,z],[0,15.1,z],.35,darkWood);this.beam([0,15.1,z],[11,11.9,z],.35,darkWood);this.beam([-10.7,11.8,z],[10.7,11.8,z],.21,darkWood);this.beam([-5.7,11.8,z],[0,14.95,z],.18,trim);this.beam([5.7,11.8,z],[0,14.95,z],.18,trim);}
    // Six walkable sections. Front covers occupy real, persistent shelf slots.
    for(const section of this.sections){
      this.sectionBox(section,8.65,5.7,.23,0,2.91,-.17,darkWood);
      for(const x of [-4.35,-1.45,1.45,4.35])this.sectionBox(section,.15,5.6,1.35,x,2.9,.36,wood);
      for(let row=0;row<=3;row++)this.sectionBox(section,8.85,.16,1.6,0,.29+row*1.7,.45,wood);
      this.sectionBox(section,9.05,.25,1.8,0,5.65,.43,trim);this.sectionBox(section,8.95,.13,1.9,0,5.82,.43,darkWood);
      this.sectionBox(section,9.05,.35,1.8,0,.15,.43,darkWood);
      const sign=this.createSign(section.name);sign.position.copy(this.world(section,0,6.08,.58));sign.rotation.y=-section.side*Math.PI/2;sign.userData={kind:'section',id:section.id};this.scene.add(sign);section.sign=sign;this.targets.push(sign);
      // Small volumes behind the personal albums give the room a lived-in scale.
    }
    this.makeDecorativeBooks(wood);
    // End windows, carved surrounds and reading-room clock.
    const windowMat=new THREE.MeshBasicMaterial({color:'#fff0ca',side:THREE.DoubleSide});
    for(const x of [-2.25,0,2.25]){
      const shape=new THREE.Shape();shape.moveTo(-.8,0);shape.lineTo(.8,0);shape.lineTo(.8,6.4);shape.absarc(0,6.4,.8,0,Math.PI,false);shape.lineTo(-.8,0);
      this.addGeometry(new THREE.ShapeGeometry(shape),windowMat,new THREE.Vector3(x,2.1,-21.7));
      this.box(.14,7.5,.2,x-.9,5.65,-21.55,darkWood);this.box(.14,7.5,.2,x+.9,5.65,-21.55,darkWood);this.box(1.9,.2,.35,x,2,-21.5,trim);this.box(.07,6.8,.1,x,5.5,-21.5,trim);
      for(let y=3.4;y<9;y+=1.35)this.box(1.6,.07,.1,x,y,-21.48,trim);
    }
    for(let x=-10;x<=10;x+=2.5){if(Math.abs(x)<3)continue;this.box(.13,10.6,.25,x,5.5,-21.6,trim);}
    const clockTexture=canvasTexture(256,256,(ctx,w,h)=>{ctx.fillStyle='#d6c8a5';ctx.beginPath();ctx.arc(128,128,120,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#725634';ctx.lineWidth=8;ctx.stroke();ctx.font='18px Georgia';ctx.textAlign='center';ctx.textBaseline='middle';for(let i=1;i<=12;i++){const a=i*Math.PI/6;ctx.fillStyle='#4a3b28';ctx.fillText(i,128+Math.sin(a)*90,128-Math.cos(a)*90);}ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(128,128);ctx.lineTo(95,90);ctx.moveTo(128,128);ctx.lineTo(180,110);ctx.stroke();});
    this.addGeometry(new THREE.CircleGeometry(1.1,48),new THREE.MeshBasicMaterial({map:clockTexture}),new THREE.Vector3(0,11,-21.65));
    // Reading tables and chairs leave the central aisle clear.
    for(const z of [11,1,-9])for(const side of [-1,1]){
      const x=side*5.15;
      this.box(3.3,.2,6,x,1.72,z,wood);this.box(3.5,.09,6.15,x,1.85,z,trim);
      for(const dx of [-1.28,1.28])for(const dz of [-2.45,2.45]){this.box(.15,1.65,.15,x+dx,.84,z+dz,darkWood);this.box(.18,.16,5,x+dx,.55,z,darkWood);}
      for(const dz of [-1.8,0,1.8])for(const dir of [-1,1]){
        const cx=x+dir*2.05,cz=z+dz;this.box(.8,.13,.85,cx,.87,cz,leather);this.box(.1,.95,.81,cx+dir*.36,1.38,cz,wood);
        for(const dx of [-.3,.3])for(const dz2 of [-.3,.3])this.box(.07,.87,.07,cx+dx,.43,cz+dz2,darkWood);
      }
      for(const dz of [-1.65,1.65]){
        this.cylinder(.26,.33,.07,x,1.95,z+dz,brass);this.cylinder(.035,.05,.67,x,2.3,z+dz,brass);this.cylinder(.16,.44,.5,x,2.83,z+dz,lampGlass);this.sphere(.055,x,3.1,z+dz,brass);
      }
      this.box(.8,.05,.6,x+.6,1.94,z+.3,leather);this.box(.7,.035,.51,x+.6,1.98,z+.3,this.mat('#d2c5a4'));
    }
    // A globe at the end of the aisle belongs to a library of journeys.
    this.cylinder(.7,1.1,.18,0,.15,-17.7,darkWood);this.cylinder(.18,.3,1.45,0,.9,-17.7,wood);
    const globeMap=canvasTexture(512,256,(ctx,w,h)=>{ctx.fillStyle='#8c9e88';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#c0b687';ctx.lineWidth=1;for(let x=0;x<w;x+=32){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}for(let y=0;y<h;y+=32){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}ctx.fillStyle='#c6b37f';for(let i=0;i<15;i++){ctx.beginPath();ctx.ellipse(randomSeed()*w,randomSeed()*h,20+randomSeed()*40,10+randomSeed()*25,randomSeed()*3,0,7);ctx.fill();}});
    this.sphere(1.05,0,2.45,-17.7,this.mat('#d6c599',{map:globeMap,roughness:.7}));
    this.flushStatic();this.resize();this.updateSectionAnchors();this.animate();await new Promise(requestAnimationFrame);this.renderer.shadowMap.autoUpdate=false;
  }
  flushStatic(){for(const [material,geometries]of this.staticBatches){const geometry=mergeGeometries(geometries,false);if(!geometry)throw new Error('Não foi possível montar a sala.');const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=!material.isMeshBasicMaterial;mesh.receiveShadow=true;this.scene.add(mesh);this.occluders.push(mesh);geometries.forEach(g=>g.dispose());}this.staticBatches.clear();}
  createSign(text){const map=canvasTexture(1024,180,(ctx,w,h)=>{ctx.fillStyle='#493324';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#ad8a50';ctx.lineWidth=3;ctx.strokeRect(12,12,w-24,h-24);ctx.fillStyle='#e1cb96';ctx.font=`${text.length>18?48:64}px Georgia`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,w/2,h/2);});return new THREE.Mesh(new THREE.PlaneGeometry(3.5,.61),new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide}));}
  makeDecorativeBooks(){
    const placements=[];const palette=['#68644b','#9e6147','#7b3b32','#c3a779','#4a6158','#78684a','#827b68','#4b4340','#a78b5d','#85754c'];
    for(const side of [-1,1])for(let row=0;row<3;row++)for(let z=-20.3;z<20;){const w=.15+randomSeed()*.2,h=.62+randomSeed()*.27;placements.push({x:side*10.12,y:8.16+row*1.1+h/2,z,w,h,depth:.55,side});z+=w+.035;}
    for(const section of this.sections)for(let row=0;row<3;row++)for(let lx=-4;lx<4.1;){const w=.13+randomSeed()*.15,h=.55+randomSeed()*.35;const p=this.world(section,lx,.38+row*1.7+h/2,.03);placements.push({x:p.x,y:p.y,z:p.z,w,h,depth:.42,side:section.side});lx+=w+.06;}
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),this.mat('#fff',{roughness:.84}),placements.length);const dummy=new THREE.Object3D();placements.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(0,-p.side*Math.PI/2,0);dummy.scale.set(p.w,p.h,p.depth);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,new THREE.Color(palette[Math.floor(randomSeed()*palette.length)]));});mesh.receiveShadow=true;this.scene.add(mesh);
    // Thin gilded bands add detail without adding a draw call for each volume.
    const bands=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),this.mat('#bda36d',{metalness:.25,roughness:.65}),placements.length*2);placements.forEach((p,i)=>{for(let b=0;b<2;b++){dummy.position.set(p.x-p.side*(p.depth/2+.006),p.y+p.h*(b?.32:-.32),p.z);dummy.rotation.set(0,-p.side*Math.PI/2,0);dummy.scale.set(p.w*.83,.017,.014);dummy.updateMatrix();bands.setMatrixAt(i*2+b,dummy.matrix);}});this.scene.add(bands);
  }
  async coverTexture(album){
    let image;try{if(album.photos[0])image=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=album.photos[0].src;});}catch{}
    return canvasTexture(512,720,(ctx,w,h)=>{ctx.fillStyle=album.color||'#365b48';ctx.fillRect(0,0,w,h);for(let y=0;y<h;y+=3){ctx.fillStyle=y%2?'#ffffff07':'#0000000a';ctx.fillRect(0,y,w,1);}ctx.fillStyle='#00000025';ctx.fillRect(0,0,24,h);ctx.strokeStyle='#e2c88e80';ctx.lineWidth=2;ctx.strokeRect(40,35,w-67,h-70);ctx.strokeStyle='#e2c88e40';ctx.strokeRect(47,42,w-81,h-84);ctx.fillStyle='#ebd7a5';ctx.font='13px Georgia';ctx.textAlign='center';ctx.fillText('ATLAS DE MEMÓRIAS',w/2,85);
      if(image){ctx.fillStyle='#efe3c4';ctx.fillRect(81,130,350,325);const scale=Math.max(334/image.width,309/image.height);const sw=334/scale,sh=309/scale;ctx.drawImage(image,(image.width-sw)/2,(image.height-sh)/2,sw,sh,89,138,334,309);}else{ctx.strokeStyle='#ddc996';ctx.lineWidth=3;ctx.beginPath();ctx.arc(256,290,86,0,Math.PI*2);ctx.moveTo(170,290);ctx.lineTo(342,290);ctx.moveTo(256,204);ctx.lineTo(256,376);ctx.stroke();ctx.font='38px Georgia';ctx.fillText('✧',256,304);}
      ctx.font=`${album.location.length>15?31:47}px Georgia`;ctx.fillStyle='#f3e5bb';ctx.fillText(album.location,w/2,535,w-90);ctx.font='18px Georgia';ctx.fillText(`— ${album.year} —`,w/2,583);ctx.font='italic 19px Georgia';const title=album.title.length>35?album.title.slice(0,33)+'…':album.title;ctx.fillText(title,w/2,645,w-90);
    });
  }
  disposeBooks(){for(const group of this.bookObjects){group.traverse(o=>{if(o.isMesh){o.geometry.dispose();for(const mat of Array.isArray(o.material)?o.material:[o.material]){mat.map?.dispose();mat.dispose();}}});this.dynamic.remove(group);}this.bookObjects=[];this.targets=this.targets.filter(t=>t.userData.kind==='section');}
  async setAlbums(albums){
    this.albums=albums;const generation=(this.bookGeneration||0)+1;this.bookGeneration=generation;
    const covers=await Promise.all(albums.map(a=>this.coverTexture(a)));
    if(generation!==this.bookGeneration){covers.forEach(c=>c.dispose());return;}
    this.disposeBooks();albums.forEach((album,i)=>{if(!album.slot)return;const section=this.sections.find(s=>s.id===album.slot.section);const group=new THREE.Group();group.position.copy(this.slotPosition(album.slot));group.rotation.y=-section.side*Math.PI/2;
      const cover=this.mat('#fff',{map:covers[i],roughness:.82});const cloth=this.mat(album.color||'#365b48');const paper=this.mat('#e8ddbd');const mesh=new THREE.Mesh(new THREE.BoxGeometry(.96,1.37,.2),[paper,cloth,paper,paper,cover,cloth]);mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData={kind:'album',id:album.id,section:section.id};group.add(mesh);this.targets.push(mesh);
      for(const y of [-.65,.65]){const binding=new THREE.Mesh(new THREE.BoxGeometry(1.01,.035,.24),cloth);binding.position.y=y;group.add(binding);}
      group.userData={base:group.position.clone(),album};this.dynamic.add(group);this.bookObjects.push(group);
    });this.renderer.shadowMap.needsUpdate=true;this.refreshPlacement();this.dirty=true;
  }
  setSections(sections){this.sections.forEach(s=>{const updated=sections.find(n=>n.id===s.id);s.name=updated.name;const fresh=this.createSign(s.name);s.sign.material.map.dispose();s.sign.material.dispose();s.sign.material=fresh.material;fresh.geometry.dispose();});this.updateSectionAnchors();this.dirty=true;}
  updateSectionAnchors(){this.anchorHost.replaceChildren();this.anchorRecords=[];for(const s of this.sections){const b=document.createElement('button');b.className='section-anchor';b.textContent=s.name;b.setAttribute('aria-label',`Entrer na secção ${s.name}`.replace('Entrer','Entrar'));b.addEventListener('click',()=>this.goToSection(s.id));this.anchorHost.append(b);this.anchorRecords.push({element:b,position:this.world(s,0,6.25,1.1),section:s.id,kind:'section'});}this.refreshPlacement();this.dirty=true;}
  clearGhost(){if(!this.ghost)return;this.scene.remove(this.ghost);this.ghost.geometry.dispose();for(const m of this.ghost.material){m.map?.dispose();m.dispose();}this.ghost=null;}
  setPlacement(draft){this.placement=draft;this.selectedSlot=null;this.clearGhost();const token=(this.placementGeneration||0)+1;this.placementGeneration=token;if(draft)this.coverTexture(draft).then(map=>{if(this.placementGeneration!==token){map.dispose();return;}const cloth=this.mat(draft.color,{transparent:true,opacity:.78,depthWrite:false});const face=this.mat('#ffffff',{map,transparent:true,opacity:.88,depthWrite:false});this.ghost=new THREE.Mesh(new THREE.BoxGeometry(.98,1.4,.22),[cloth,cloth,cloth,cloth,face,cloth]);this.ghost.visible=false;this.scene.add(this.ghost);this.positionGhost();});this.refreshPlacement();this.dirty=true;}
  positionGhost(){if(!this.ghost)return;this.ghost.visible=!!this.selectedSlot;if(this.selectedSlot){const section=this.sections.find(s=>s.id===this.selectedSlot.section);this.ghost.position.copy(this.slotPosition(this.selectedSlot));this.ghost.rotation.y=-section.side*Math.PI/2;}this.dirty=true;}
  selectSlot(slot){this.selectedSlot=slot;this.positionGhost();this.refreshPlacement();this.dirty=true;}
  refreshPlacement(){this.anchorRecords=this.anchorRecords.filter(a=>{if(a.kind==='slot'){a.element.remove();return false;}return true;});if(!this.placement||!this.currentSection)return;for(let row=0;row<ROWS;row++)for(let col=0;col<COLS;col++){const slot={section:this.currentSection,row,col};if(!freeSlot(slot,this.albums,this.placement.id))continue;const b=document.createElement('button');b.className='slot-anchor'+(slotKey(slot)===slotKey(this.selectedSlot)?' selected':'');b.textContent=slotKey(slot)===slotKey(this.selectedSlot)?'✓':'+';b.setAttribute('aria-label',`Escolher prateleira ${row+1}, lugar ${col+1}`);b.addEventListener('click',()=>{this.selectSlot(slot);this.callbacks.onSelectSlot(slot);});this.anchorHost.append(b);const position=this.slotPosition(slot);position.x-=this.sections.find(s=>s.id===slot.section).side*.17;this.anchorRecords.push({element:b,position,section:slot.section,kind:'slot'});}}
  sectionPose(s){const mobile=innerWidth<680,offset=mobile?(this.shelfOffset||0):0;return {position:mobile?this.world(s,offset,3.1,3.5):new THREE.Vector3(s.side*6.1,3.1,s.z+.6),target:this.world(s,offset,2.85,.4),fov:mobile?88:79};}
  goToSection(id){const s=this.sections.find(s=>s.id===id);if(!s)return;this.currentSection=id;this.shelfOffset=0;const pose=this.sectionPose(s);this.flyTo(pose.position,pose.target,pose.fov);this.refreshPlacement();this.callbacks.onNavigate(id);}
  slideShelf(direction){if(!this.currentSection)return;this.shelfOffset=clamp((this.shelfOffset||0)+direction*1.3,-2.9,2.9);const pose=this.sectionPose(this.sections.find(s=>s.id===this.currentSection));this.flyTo(pose.position,pose.target,pose.fov);}
  goHome(){this.currentSection=null;this.flyTo(new THREE.Vector3(0,4.4,20),new THREE.Vector3(0,4.8,-9),innerWidth<680?73:59);this.refreshPlacement();this.callbacks.onNavigate(null);}
  flyTo(position,target,fov=this.camera.fov){this.keys.clear();this.tween={start:performance.now(),duration:this.motion?1250:0,from:this.camera.position.clone(),to:position,lookFrom:this.lookAt.clone(),lookTo:target,fovFrom:this.camera.fov,fovTo:fov};this.dirty=true;this.hoverLabel.hidden=true;}
  setPaused(paused){this.paused=paused;this.keys.clear();if(!paused){this.lastTime=performance.now();this.dirty=true;}}
  setMotion(enabled){this.motion=enabled;}
  resize(){const {width,height}=this.host.getBoundingClientRect(),mobile=innerWidth<680;this.renderer.setSize(width,height);this.camera.aspect=width/height;if(!this.currentSection)this.camera.fov=mobile?73:59;else if(this.lastMobile!==undefined&&this.lastMobile!==mobile){const pose=this.sectionPose(this.sections.find(s=>s.id===this.currentSection));this.flyTo(pose.position,pose.target,pose.fov);}this.lastMobile=mobile;this.camera.updateProjectionMatrix();this.dirty=true;}
  pick(event){const rect=this.renderer.domElement.getBoundingClientRect();this.pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);this.raycaster.setFromCamera(this.pointer,this.camera);const hit=this.raycaster.intersectObjects(this.targets,false)[0];if(!hit)return;const wall=this.raycaster.intersectObjects(this.occluders,false)[0];return wall&&wall.distance<hit.distance-.035?undefined:hit;}
  bindControls(){
    const canvas=this.renderer.domElement;let drag;
    canvas.addEventListener('pointerdown',e=>{if(this.paused||e.button!==0)return;this.host.focus({preventScroll:true});drag={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:false};canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener('pointermove',e=>{if(this.paused)return;if(drag){const dx=e.clientX-drag.lastX,dy=e.clientY-drag.lastY;drag.lastX=e.clientX;drag.lastY=e.clientY;if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5)drag.moved=true;if(drag.moved){this.tween=null;const offset=this.lookAt.clone().sub(this.camera.position);const sphere=new THREE.Spherical().setFromVector3(offset);sphere.theta+=dx*.003;sphere.phi=clamp(sphere.phi-dy*.003,.45,2.5);offset.setFromSpherical(sphere);this.lookAt.copy(this.camera.position).add(offset);this.camera.lookAt(this.lookAt);this.dirty=true;this.hoverLabel.hidden=true;}return;}
      const hit=this.pick(e),data=hit?.object.userData;canvas.style.cursor=data?'pointer':'grab';if(data?.kind==='album'&&!this.placement){const album=this.albums.find(a=>a.id===data.id);this.hoverLabel.textContent=album.title;this.hoverLabel.style.left=`${clamp(e.clientX+16,8,innerWidth-270)}px`;this.hoverLabel.style.top=`${e.clientY+18}px`;this.hoverLabel.hidden=false;}else this.hoverLabel.hidden=true;
    });
    canvas.addEventListener('pointerup',e=>{if(!drag)return;const clicked=!drag.moved;drag=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);if(!clicked||this.paused)return;const hit=this.pick(e);if(hit){const d=hit.object.userData;if(d.kind==='section')this.goToSection(d.id);else if(d.kind==='album'){if(this.placement){this.goToSection(d.section);return;}this.callbacks.onOpenAlbum(d.id);}return;}
      // Clicking the central floor walks there; shelves remain reachable via section labels.
      if(this.placement)return;const floor=new THREE.Plane(UP,0),point=new THREE.Vector3();if(this.raycaster.ray.intersectPlane(floor,point)&&Math.abs(point.x)<2.9&&point.z>-18&&point.z<18){const delta=point.clone().sub(this.camera.position);delta.y=0;const target=this.lookAt.clone().add(delta);this.flyTo(new THREE.Vector3(point.x,3.5,point.z),target);}
    });
    canvas.addEventListener('pointercancel',()=>{drag=null;});canvas.addEventListener('pointerleave',()=>{this.hoverLabel.hidden=true;});
    canvas.addEventListener('wheel',e=>{if(this.paused)return;e.preventDefault();this.tween=null;this.camera.fov=clamp(this.camera.fov+e.deltaY*.025,35,80);this.camera.updateProjectionMatrix();this.dirty=true;},{passive:false});
    this.host.addEventListener('keydown',e=>{if(['w','a','s','d','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)&&!this.paused&&!this.placement){e.preventDefault();this.keys.add(e.key);this.tween=null;}});this.host.addEventListener('keyup',e=>this.keys.delete(e.key));this.host.addEventListener('blur',()=>this.keys.clear());window.addEventListener('blur',()=>this.keys.clear());
  }
  animate=()=>{
    requestAnimationFrame(this.animate);const now=performance.now(),dt=Math.min((now-this.lastTime)/1000,.05);this.lastTime=now;if(document.hidden||this.paused)return;
    if(this.tween){const t=this.tween;const p=t.duration?clamp((performance.now()-t.start)/t.duration,0,1):1;this.camera.position.lerpVectors(t.from,t.to,smooth(p));this.lookAt.lerpVectors(t.lookFrom,t.lookTo,smooth(p));this.camera.fov=THREE.MathUtils.lerp(t.fovFrom,t.fovTo,smooth(p));this.camera.lookAt(this.lookAt);this.camera.updateProjectionMatrix();this.dirty=true;if(p===1)this.tween=null;}
    if(this.keys.size){const direction=this.lookAt.clone().sub(this.camera.position);direction.y=0;direction.normalize();const right=new THREE.Vector3().crossVectors(direction,UP);const delta=new THREE.Vector3();for(const key of this.keys){if(key==='w'||key==='ArrowUp')delta.add(direction);if(key==='s'||key==='ArrowDown')delta.sub(direction);if(key==='d'||key==='ArrowRight')delta.add(right);if(key==='a'||key==='ArrowLeft')delta.sub(right);}delta.normalize().multiplyScalar(dt*4.5);const next=this.camera.position.clone().add(delta);next.x=clamp(next.x,-7.9,7.9);next.z=clamp(next.z,-18.9,19.5);const blocked=[11,1,-9].some(z=>Math.abs(next.z-z)<3.3&&Math.abs(next.x)>2.9&&Math.abs(next.x)<7.3);if(!blocked){delta.copy(next).sub(this.camera.position);this.camera.position.copy(next);this.lookAt.add(delta);this.camera.lookAt(this.lookAt);this.dirty=true;}}
    if(this.dirty){this.renderer.render(this.scene,this.camera);this.projectAnchors();this.dirty=false;}
  }
  projectAnchors(){this.camera.updateMatrixWorld();const w=this.host.clientWidth,h=this.host.clientHeight;for(const a of this.anchorRecords){const p=a.position.clone().project(this.camera);let visible=p.z>-1&&p.z<1&&Math.abs(p.x)<.96&&Math.abs(p.y)<.98;if(a.kind==='section'&&(this.placement||this.currentSection))visible=false;const x=(p.x*.5+.5)*w,y=(-p.y*.5+.5)*h,bottom=a.kind==='slot'&&innerWidth<680?h-6:h-85;if(y<90||y>bottom)visible=false;a.element.hidden=!visible;a.element.style.left=`${x}px`;a.element.style.top=`${y}px`;}}
}
