import * as THREE from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { ROWS,COLS,slotKey,freeSlot } from './model.js';
import {QUALITY,renderPixelRatio,placementFrame,PLACEMENT_DURATION} from './motion.js';
import {paintGlobe,positionLabel} from './scene-details.js';

const UP=new THREE.Vector3(0,1,0);
const clamp=THREE.MathUtils.clamp;
const smooth=t=>t*t*(3-2*t);
const randomSeed=(seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;})(74193);
function canvasTexture(w,h,paint){const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
function timberUV(geometry){
  const {width,height,depth}=geometry.parameters;
  const uv=geometry.attributes.uv,n=geometry.attributes.normal;
  for(let i=0;i<uv.count;i++){
    const x=Math.abs(n.getX(i)),y=Math.abs(n.getY(i)),u=uv.getX(i),v=uv.getY(i);
    const across=x>.5?depth:width,along=y>.5?depth:height;
    uv.setXY(i,across>along?v*along/.9:u*across/.9,across>along?u*across/3.2:v*along/3.2);
  }
}
export class LibraryRoom {
  static async create(host,sections,callbacks){const room=new LibraryRoom(host,sections,callbacks);await room.build();return room;}
  constructor(host,sections,callbacks){
    this.host=host;this.sections=sections;this.callbacks=callbacks;this.albums=[];this.bookObjects=[];this.targets=[];this.anchorRecords=[];this.placement=null;this.selectedSlot=null;this.currentSection=null;this.dirty=true;this.paused=false;this.motion=!matchMedia('(prefers-reduced-motion:reduce)').matches;this.keys=new Set();this.staticBatches=new Map();this.dynamic=new THREE.Group();this.lastTime=performance.now();this.quality=innerWidth<700?'light':'high';this.hoveredBook=null;this.lastAmbientFrame=0;
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#665b49');this.scene.fog=new THREE.Fog('#a39171',52,110);
    this.camera=new THREE.PerspectiveCamera(59,1,.08,110);this.camera.position.set(0,4.4,20);this.lookAt=new THREE.Vector3(0,4.8,-9);this.camera.lookAt(this.lookAt);
    this.renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:false});this.renderer.setPixelRatio(1);this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.05;this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;host.append(this.renderer.domElement);this.renderer.domElement.setAttribute('aria-hidden','true');
    this.raycaster=new THREE.Raycaster();this.pointer=new THREE.Vector2();this.occluders=[];this.scene.add(this.dynamic);this.loader=new THREE.TextureLoader();this.anchorHost=document.getElementById('scene-anchors');this.hoverLabel=document.getElementById('hover-label');
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(host);this.bindControls();
  }
  mat(color,extra={}){return new THREE.MeshStandardMaterial({color,roughness:.86,metalness:0,...extra});}
  addGeometry(geometry,material,position=new THREE.Vector3(),rotation=new THREE.Euler(),scale=new THREE.Vector3(1,1,1)){
    if(material.userData.timber&&geometry.type==='BoxGeometry')timberUV(geometry);
    const g=geometry.index?geometry.toNonIndexed():geometry.clone();g.applyMatrix4(new THREE.Matrix4().compose(position,new THREE.Quaternion().setFromEuler(rotation),scale));if(!this.staticBatches.has(material))this.staticBatches.set(material,[]);this.staticBatches.get(material).push(g);geometry.dispose();
  }
  box(w,h,d,x,y,z,material,ry=0){this.addGeometry(new THREE.BoxGeometry(w,h,d),material,new THREE.Vector3(x,y,z),new THREE.Euler(0,ry,0));}
  cylinder(top,bottom,height,x,y,z,material){this.addGeometry(new THREE.CylinderGeometry(top,bottom,height,16),material,new THREE.Vector3(x,y,z));}
  sphere(radius,x,y,z,material){this.addGeometry(new THREE.SphereGeometry(radius,18,12),material,new THREE.Vector3(x,y,z));}
  beam(a,b,width,material){const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),delta=end.clone().sub(start);const g=new THREE.BoxGeometry(width,delta.length(),width);const rotation=new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP,delta.normalize()));this.addGeometry(g,material,start.add(end).multiplyScalar(.5),rotation);}
  world(section,x,y,z){const angle=-section.side*Math.PI/2;return new THREE.Vector3(section.side*(section.level?10.3:9.65)+Math.cos(angle)*x+Math.sin(angle)*z,y,section.z-Math.sin(angle)*x+Math.cos(angle)*z);}
  sectionBox(section,w,h,d,x,y,z,material){const p=this.world(section,x,y,z);this.box(w,h,d,p.x,p.y,p.z,material,-section.side*Math.PI/2);}
  slotPosition(slot){const section=this.sections.find(s=>s.id===slot.section);return this.world(section,-3.25+slot.col*1.3,section.level?8.65+slot.row*1.1:1.04+slot.row*1.7,section.level?.62:.81);}
  async build(){
    const [woodMap,bumpMap,panelMap]=await Promise.all(['hardwood2_diffuse.jpg','hardwood2_bump.jpg','walnut-grain.webp'].map(file=>this.loader.loadAsync(`assets/${file}`)));
    await Promise.all([document.fonts?.load('500 28px Alegreya'),document.fonts?.load('italic 400 24px Alegreya')]);
    woodMap.colorSpace=panelMap.colorSpace=THREE.SRGBColorSpace;
    [woodMap,bumpMap,panelMap].forEach(t=>{t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=Math.min(8,this.renderer.capabilities.getMaxAnisotropy());});
    [woodMap,bumpMap].forEach(t=>t.repeat.set(4,7));
    const panelBump=panelMap.clone();panelBump.colorSpace=THREE.NoColorSpace;panelBump.needsUpdate=true;
    const timber=(color,roughness)=>{const material=this.mat(color,{map:panelMap,bumpMap:panelBump,bumpScale:.009,roughness});material.userData.timber=true;return material;};
    const floor=this.mat('#af9f87',{map:woodMap,bumpMap,bumpScale:.013,roughness:.94});
    const wood=timber('#d1b18e',.78),darkWood=timber('#907c67',.86),trim=timber('#e2c29a',.72);
    const plaster=this.mat('#c6b99c'),brass=this.mat('#b18b52',{metalness:.48,roughness:.44}),leather=this.mat('#634239');
    const lampWeave=canvasTexture(128,128,(ctx,w,h)=>{
      ctx.fillStyle='#d5b684';ctx.fillRect(0,0,w,h);
      for(let x=0;x<w;x+=4){ctx.fillStyle=x%8?'#f5e1b751':'#8c704a51';ctx.fillRect(x,0,1,h);}
      for(let y=0;y<h;y+=2){ctx.fillStyle='#fff0c52d';ctx.fillRect(0,y,w,1);}
    });
    const lampGlass=this.mat('#efdfbe',{map:lampWeave,emissive:'#ba893d',emissiveIntensity:.27,roughness:.88});
    const paper=this.mat('#ded0b0',{roughness:1});
    this.wood=wood;this.brass=brass;this.darkWood=darkWood;this.trim=trim;this.buildSurfaceTextures();
    this.scene.add(new THREE.HemisphereLight('#f0e2c8','#765b48',1.95));
    const sun=new THREE.DirectionalLight('#ffdfb6',1.85);sun.position.set(-3,13,-19);sun.target.position.set(2,0,9);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-19,right:19,top:26,bottom:-26,near:.5,far:65});sun.shadow.bias=-.0005;sun.shadow.normalBias=.035;this.sun=sun;this.scene.add(sun,sun.target);
    const fill=new THREE.DirectionalLight('#e8d9c7',.82);fill.position.set(0,8,20);this.scene.add(fill);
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
    // Original bays are permanent; additional sections use the upper gallery.
    for(const section of this.sections)this.buildSection(section);
    this.makeDecorativeBooks(wood);
    // End windows, carved surrounds and reading-room clock.
    const windowMap=canvasTexture(128,256,(ctx,w,h)=>{
      const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#a4b9b5');sky.addColorStop(.46,'#dedace');sky.addColorStop(1,'#ffdea4');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
      const light=ctx.createRadialGradient(w*.62,h*.65,0,w*.62,h*.65,w*.95);light.addColorStop(0,'#fff7ddae');light.addColorStop(1,'#fff7dd00');ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
    });
    const windowMat=new THREE.MeshBasicMaterial({map:windowMap,side:THREE.DoubleSide,toneMapped:false});
    for(const x of [-2.25,0,2.25]){
      const shape=new THREE.Shape();shape.moveTo(-.8,0);shape.lineTo(.8,0);shape.lineTo(.8,6.4);shape.absarc(0,6.4,.8,0,Math.PI,false);shape.lineTo(-.8,0);
      const glazing=new THREE.ShapeGeometry(shape),uv=glazing.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setXY(i,(uv.getX(i)+.8)/1.6,uv.getY(i)/7.2);
      this.addGeometry(glazing,windowMat,new THREE.Vector3(x,2.1,-21.7));
      this.box(.14,7.5,.2,x-.9,5.65,-21.55,darkWood);this.box(.14,7.5,.2,x+.9,5.65,-21.55,darkWood);this.box(1.9,.2,.35,x,2,-21.5,trim);this.box(.07,6.8,.1,x,5.5,-21.5,trim);
      this.addGeometry(new THREE.TorusGeometry(.86,.06,8,24,Math.PI),trim,new THREE.Vector3(x,8.5,-21.47));
      for(let y=3.4;y<9;y+=1.35)this.box(1.6,.07,.1,x,y,-21.48,trim);
    }
    for(let x=-10;x<=10;x+=2.5){if(Math.abs(x)<3)continue;this.box(.13,10.6,.25,x,5.5,-21.6,trim);}
    const clockTexture=canvasTexture(256,256,(ctx,w,h)=>{ctx.fillStyle='#d6c8a5';ctx.beginPath();ctx.arc(128,128,120,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#725634';ctx.lineWidth=8;ctx.stroke();ctx.font='500 23px Alegreya, Georgia';ctx.textAlign='center';ctx.textBaseline='middle';for(let i=1;i<=12;i++){const a=i*Math.PI/6;ctx.fillStyle='#4a3b28';ctx.fillText(i,128+Math.sin(a)*90,128-Math.cos(a)*90);}ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(128,128);ctx.lineTo(95,90);ctx.moveTo(128,128);ctx.lineTo(180,110);ctx.stroke();});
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
        for(const [radius,y] of [[.439,2.594],[.162,3.074]])this.addGeometry(new THREE.TorusGeometry(radius,.014,5,20),brass,new THREE.Vector3(x,y,z+dz),new THREE.Euler(-Math.PI/2,0,0));
      }
      const tableAngle=side*.19;
      this.box(.8,.038,.61,x+.56,1.923,z+.3,leather,tableAngle);
      this.box(.72,.053,.54,x+.56,1.961,z+.3,paper,tableAngle);
      this.box(.09,.023,.55,x+.57,1.992,z+.3,darkWood,tableAngle);
    }
    // A globe at the end of the aisle belongs to a library of journeys.
    this.cylinder(.7,1.1,.18,0,.15,-17.7,darkWood);this.cylinder(.18,.3,1.45,0,.9,-17.7,wood);
    const globeMap=canvasTexture(768,384,paintGlobe);
    this.addGeometry(new THREE.SphereGeometry(1.05,32,20),this.mat('#f4e3b9',{map:globeMap,roughness:.77}),new THREE.Vector3(0,2.45,-17.7),new THREE.Euler(0,1.3,-.24));
    this.addGeometry(new THREE.TorusGeometry(1.12,.047,8,48),brass,new THREE.Vector3(0,2.45,-17.7),new THREE.Euler(0,-.52,-.24));
    this.addGeometry(new THREE.TorusGeometry(1.17,.045,8,48),brass,new THREE.Vector3(0,2.43,-17.7),new THREE.Euler(-1.36,0,-.13));
    this.cylinder(.25,.36,.15,0,1.58,-17.7,brass);
    this.buildAtmosphere();this.flushStatic();this.setQuality(this.quality);this.resize();this.updateSectionAnchors();this.animate();await new Promise(requestAnimationFrame);this.renderer.shadowMap.autoUpdate=false;
  }
  buildSection(section){
    const {wood,darkWood,trim}=this;
    if(!section.level){
      this.sectionBox(section,8.65,5.7,.23,0,2.91,-.17,darkWood);
      for(const x of [-4.35,-1.45,1.45,4.35])this.sectionBox(section,.15,5.6,1.35,x,2.9,.36,wood);
      for(let row=0;row<=3;row++){
        this.sectionBox(section,8.85,.16,1.6,0,.29+row*1.7,.45,wood);
        // A carved lip and recessed shadow define each shelf, even at a distance.
        this.sectionBox(section,8.85,.055,.065,0,.22+row*1.7,1.27,trim);
        this.sectionBox(section,8.65,.08,.05,0,.43+row*1.7,-.015,darkWood);
      }
      this.sectionBox(section,9.05,.25,1.8,0,5.65,.43,trim);this.sectionBox(section,8.95,.13,1.9,0,5.82,.43,darkWood);
      this.sectionBox(section,9.05,.35,1.8,0,.15,.43,darkWood);
    }else{
      for(const x of [-4.35,4.35])this.sectionBox(section,.12,3.48,.95,x,9.82,.02,wood);
      this.sectionBox(section,8.8,.12,1,0,11.54,.02,trim);
    }
    const sign=this.createSign(section.name);sign.position.copy(this.world(section,0,section.level?11.98:6.08,.58));sign.rotation.y=-section.side*Math.PI/2;sign.userData={kind:'section',id:section.id};this.scene.add(sign);section.sign=sign;this.targets.push(sign);
  }
  buildSurfaceTextures(){
    this.clothMap=canvasTexture(128,128,(ctx,w,h)=>{ctx.fillStyle='#c2c2c2';ctx.fillRect(0,0,w,h);for(let y=0;y<h;y+=2){ctx.strokeStyle=y%4?'#ffffff28':'#00000028';ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}for(let x=0;x<w;x+=3){ctx.fillStyle='#00000018';ctx.fillRect(x,0,1,h);}});
    this.pageMap=canvasTexture(128,256,(ctx,w,h)=>{ctx.fillStyle='#e8ddbd';ctx.fillRect(0,0,w,h);for(let y=0;y<h;y+=3){ctx.fillStyle=y%9?'#a493632c':'#76654145';ctx.fillRect(0,y,w,1);}});
    this.sharedPaper=this.mat('#ffffff',{map:this.pageMap,roughness:.95});
  }
  buildAtmosphere(){
    const rugMap=canvasTexture(384,1536,(ctx,w,h)=>{
      ctx.fillStyle='#613934';ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#3b4134';ctx.fillRect(17,17,w-34,h-34);
      ctx.fillStyle='#70443a';ctx.fillRect(43,27,w-86,h-54);
      ctx.strokeStyle='#be9a62';ctx.lineWidth=3;ctx.strokeRect(15,15,w-30,h-30);ctx.strokeRect(42,26,w-84,h-52);
      for(let y=40;y<h-30;y+=22)for(const x of [30,w-30]){
        ctx.strokeStyle='#c19b69b0';ctx.beginPath();ctx.moveTo(x-6,y);ctx.lineTo(x,y-5);ctx.lineTo(x+6,y);ctx.lineTo(x,y+5);ctx.closePath();ctx.stroke();
      }
      for(let y=82;y<h-40;y+=96){
        ctx.save();ctx.translate(w/2,y);ctx.scale(1,.65);ctx.rotate(Math.PI/4);
        ctx.strokeStyle='#d3a5709e';ctx.lineWidth=3;ctx.strokeRect(-43,-43,86,86);ctx.strokeRect(-36,-36,72,72);
        ctx.strokeStyle='#d8b484';ctx.strokeRect(-9,-9,18,18);ctx.restore();
      }
      for(let x=0;x<w;x+=3){ctx.fillStyle=x%6?'#ead6a617':'#1f130c20';ctx.fillRect(x,0,1,h);}
      for(let y=0;y<h;y+=2){ctx.fillStyle=y%4?'#ead6a61a':'#1f130c17';ctx.fillRect(0,y,w,1);}
    });
    const rug=new THREE.Mesh(new THREE.PlaneGeometry(3.1,30),this.mat('#c6b19a',{map:rugMap,roughness:1}));rug.rotation.x=-Math.PI/2;rug.position.set(0,.012,1);rug.receiveShadow=true;this.scene.add(rug);
    // Window light is soft and local; it does not need extra shadow-casting lights.
    const glowMap=canvasTexture(128,128,(ctx,w,h)=>{const g=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);g.addColorStop(0,'#ffe1a28c');g.addColorStop(.4,'#ffe1a23d');g.addColorStop(1,'#ffe1a200');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);});
    const lightLattice=canvasTexture(128,256,(ctx,w,h)=>{
      const falloff=ctx.createRadialGradient(w/2,h/2,1,w/2,h/2,h*.49);
      falloff.addColorStop(0,'#ffdea674');falloff.addColorStop(.65,'#ffdea63e');falloff.addColorStop(1,'#ffdea600');
      ctx.fillStyle=falloff;ctx.beginPath();ctx.moveTo(6,h-5);ctx.lineTo(6,43);ctx.quadraticCurveTo(w/2,-8,w-6,43);ctx.lineTo(w-6,h-5);ctx.closePath();ctx.fill();
      ctx.globalCompositeOperation='destination-out';ctx.fillStyle='#0009';ctx.fillRect(w/2-3,13,6,h);
      for(let y=52;y<h-5;y+=34)ctx.fillRect(6,y,w-12,5);
    });
    const poolMaterial=new THREE.MeshBasicMaterial({map:lightLattice,transparent:true,opacity:.37,depthWrite:false,blending:THREE.AdditiveBlending});
    const poolGeometry=new THREE.PlaneGeometry(2.4,9.5);
    for(const x of [-2.25,0,2.25]){
      const pool=new THREE.Mesh(poolGeometry,poolMaterial);pool.rotation.x=-Math.PI/2;pool.rotation.z=-.24;pool.position.set(x+1,.026,-12);this.scene.add(pool);
    }
    // A single shared point buffer; each quality setting changes only its draw range.
    const positions=new Float32Array(320*3);for(let i=0;i<320;i++){positions[i*3]=(randomSeed()-.5)*16;positions[i*3+1]=.6+randomSeed()*11;positions[i*3+2]=-20+randomSeed()*39;}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
    this.dust=new THREE.Points(geometry,new THREE.PointsMaterial({map:glowMap,color:'#f6deb0',size:.045,transparent:true,opacity:.3,depthWrite:false,blending:THREE.AdditiveBlending}));this.scene.add(this.dust);
    // Real joinery details along the tables and a pair of brass library ladders.
    for(const side of [-1,1]){
      for(const z of [-6,14]){
        for(const dz of [-.38,.38])this.beam([side*8.4,.1,z+dz],[side*9.7,5.35,z+dz],.055,this.brass);
        for(let y=.45;y<5.3;y+=.42)this.box(.2,.055,.85,side*(8.4+y/5.35*1.3),y,z,this.wood);
      }
    }
    const ringMat=new THREE.MeshBasicMaterial({color:'#ebc67e',transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});
    this.revealRing=new THREE.Mesh(new THREE.RingGeometry(.48,.51,64),ringMat);this.revealRing.visible=false;this.scene.add(this.revealRing);
    const motes=new Float32Array(16*3);this.revealMotes=new THREE.Points(new THREE.BufferGeometry(),new THREE.PointsMaterial({map:glowMap,color:'#ffe7a4',size:.065,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));this.revealMotes.geometry.setAttribute('position',new THREE.BufferAttribute(motes,3));this.revealMotes.visible=false;this.scene.add(this.revealMotes);
  }
  setQuality(quality){
    this.quality=QUALITY[quality]?quality:'high';const q=QUALITY[this.quality];
    if(this.sun){const size=Math.min(q.shadow,this.renderer.capabilities.maxTextureSize);if(this.sun.shadow.mapSize.x!==size){this.sun.shadow.map?.dispose();this.sun.shadow.map=null;this.sun.shadow.mapSize.set(size,size);}}
    if(this.dust)this.dust.geometry.setDrawRange(0,q.dust);
    this.renderer.shadowMap.needsUpdate=true;this.resize();
  }
  flushStatic(){for(const [material,geometries]of this.staticBatches){const geometry=mergeGeometries(geometries,false);if(!geometry)throw new Error('Não foi possível montar a sala.');const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=!material.isMeshBasicMaterial;mesh.receiveShadow=true;this.scene.add(mesh);this.occluders.push(mesh);geometries.forEach(g=>g.dispose());}this.staticBatches.clear();}
  createSign(text){const map=canvasTexture(1024,180,(ctx,w,h)=>{ctx.fillStyle='#422c22';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#ba9661';ctx.lineWidth=3;ctx.strokeRect(13,13,w-26,h-26);ctx.fillStyle='#c5a275';for(const x of [34,w-34]){ctx.beginPath();ctx.arc(x,h/2,6,0,Math.PI*2);ctx.fill();}ctx.fillStyle='#efdbac';ctx.font=`500 ${text.length>18?53:73}px Alegreya, Georgia`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,w/2,h/2+4,w-130);});return new THREE.Mesh(new THREE.PlaneGeometry(3.5,.61),new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide}));}
  makeDecorativeBooks(){
    for(const mesh of this.decorativeMeshes||[]){this.scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();}this.decorativeMeshes=[];
    const placements=[];const palette=['#68644b','#9e6147','#7b3b32','#c3a779','#4a6158','#78684a','#827b68','#4b4340','#a78b5d','#85754c'];
    for(const side of [-1,1])for(let row=0;row<3;row++)for(let z=-20.3;z<20;){const w=.15+randomSeed()*.2,h=.62+randomSeed()*.27;if(!this.sections.some(s=>s.level&&s.side===side&&Math.abs(s.z-z)<4.4))placements.push({x:side*10.12,y:8.16+row*1.1+h/2,z,w,h,depth:.55,side});z+=w+.035;}
    for(const section of this.sections.filter(s=>!s.level))for(let row=0;row<3;row++)for(let lx=-4;lx<4.1;){const w=.13+randomSeed()*.15,h=.55+randomSeed()*.35;const p=this.world(section,lx,.38+row*1.7+h/2,.03);placements.push({x:p.x,y:p.y,z:p.z,w,h,depth:.42,side:section.side});lx+=w+.06;}
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),this.mat('#fff',{roughness:.84}),placements.length);const dummy=new THREE.Object3D();placements.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(0,-p.side*Math.PI/2,0);dummy.scale.set(p.w,p.h,p.depth);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,new THREE.Color(palette[Math.floor(randomSeed()*palette.length)]));});mesh.receiveShadow=true;this.scene.add(mesh);this.decorativeMeshes.push(mesh);
    // Thin gilded bands add detail without adding a draw call for each volume.
    const bands=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),this.mat('#bda36d',{metalness:.25,roughness:.65}),placements.length*2);placements.forEach((p,i)=>{for(let b=0;b<2;b++){dummy.position.set(p.x-p.side*(p.depth/2+.006),p.y+p.h*(b?.32:-.32),p.z);dummy.rotation.set(0,-p.side*Math.PI/2,0);dummy.scale.set(p.w*.83,.017,.014);dummy.updateMatrix();bands.setMatrixAt(i*2+b,dummy.matrix);}});this.scene.add(bands);this.decorativeMeshes.push(bands);
  }
  async coverTexture(album){
    let image;try{if(album.photos[0])image=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=album.photos[0].src;});}catch{}
    return canvasTexture(512,720,(ctx,w,h)=>{ctx.fillStyle=album.color||'#365b48';ctx.fillRect(0,0,w,h);for(let y=0;y<h;y+=3){ctx.fillStyle=y%2?'#ffffff07':'#0000000a';ctx.fillRect(0,y,w,1);}ctx.fillStyle='#00000025';ctx.fillRect(0,0,24,h);ctx.strokeStyle='#e2c88e80';ctx.lineWidth=2;ctx.strokeRect(40,35,w-67,h-70);ctx.strokeStyle='#e2c88e40';ctx.strokeRect(47,42,w-81,h-84);ctx.fillStyle='#ebd7a5';ctx.font='500 17px Alegreya, Georgia';ctx.textAlign='center';ctx.fillText('ATLAS DE MEMÓRIAS',w/2,85);
      if(image){ctx.fillStyle='#efe3c4';ctx.fillRect(81,130,350,325);const scale=Math.max(334/image.width,309/image.height);const sw=334/scale,sh=309/scale;ctx.drawImage(image,(image.width-sw)/2,(image.height-sh)/2,sw,sh,89,138,334,309);}else{ctx.strokeStyle='#ddc996';ctx.lineWidth=3;ctx.beginPath();ctx.arc(256,290,86,0,Math.PI*2);ctx.moveTo(170,290);ctx.lineTo(342,290);ctx.moveTo(256,204);ctx.lineTo(256,376);ctx.stroke();ctx.font='38px Georgia';ctx.fillText('✧',256,304);}
      ctx.font=`500 ${album.location.length>15?35:53}px Alegreya, Georgia`;ctx.fillStyle='#f3e5bb';ctx.fillText(album.location,w/2,535,w-90);ctx.font='500 24px Alegreya, Georgia';ctx.fillText(album.year,w/2,583);ctx.font='italic 24px Alegreya, Georgia';const title=album.title.length>35?album.title.slice(0,33)+'…':album.title;ctx.fillText(title,w/2,645,w-90);
    });
  }
  disposeBooks(){this.reveal=null;if(this.revealRing)this.revealRing.visible=false;if(this.revealMotes)this.revealMotes.visible=false;const geometries=new Set(),materials=new Set(),maps=new Set();for(const group of this.bookObjects){group.traverse(o=>{if(o.isMesh){geometries.add(o.geometry);for(const mat of Array.isArray(o.material)?o.material:[o.material])if(mat!==this.sharedPaper){materials.add(mat);if(mat.map&&mat.map!==this.clothMap)maps.add(mat.map);}}});this.dynamic.remove(group);}geometries.forEach(g=>g.dispose());maps.forEach(t=>t.dispose());materials.forEach(m=>m.dispose());this.bookObjects=[];this.hoveredBook=null;this.targets=this.targets.filter(t=>t.userData.kind==='section');}
  async setAlbums(albums){
    this.albums=albums;const generation=(this.bookGeneration||0)+1;this.bookGeneration=generation;
    const covers=await Promise.all(albums.map(a=>this.coverTexture(a)));
    if(generation!==this.bookGeneration){covers.forEach(c=>c.dispose());return;}
    this.disposeBooks();albums.forEach((album,i)=>{if(!album.slot)return;const section=this.sections.find(s=>s.id===album.slot.section);const group=new THREE.Group();group.position.copy(this.slotPosition(album.slot));group.rotation.y=-section.side*Math.PI/2;
      const cover=this.mat('#fff',{map:covers[i],bumpMap:this.clothMap,bumpScale:.008,roughness:.7});const cloth=this.mat(album.color||'#365b48',{map:this.clothMap,roughness:.78});
      const pages=new THREE.Mesh(new THREE.BoxGeometry(.91,1.29,.17),this.sharedPaper);pages.position.set(.015,0,-.005);group.add(pages);
      const mesh=new THREE.Mesh(new THREE.PlaneGeometry(.98,1.4),cover);mesh.position.z=.129;mesh.userData={kind:'album',id:album.id,section:section.id};group.add(mesh);this.targets.push(mesh);
      const front=new THREE.BoxGeometry(.98,1.4,.045);front.translate(0,0,.104);
      const back=new THREE.BoxGeometry(.98,1.4,.035);back.translate(0,0,-.105);
      const spine=new THREE.CylinderGeometry(.12,.12,1.4,12,1,false,0,Math.PI);spine.rotateY(Math.PI);spine.translate(-.465,0,0);
      const pieces=[front,back,spine],body=new THREE.Mesh(mergeGeometries(pieces,false),cloth);pieces.forEach(g=>g.dispose());body.castShadow=true;body.receiveShadow=true;group.add(body);
      const bands=[-.53,.53].map(y=>{const g=new THREE.BoxGeometry(.05,.025,.245);g.translate(-.48,y,0);return g;});const binding=new THREE.Mesh(mergeGeometries(bands,false),this.mat('#c7ad75',{metalness:.55,roughness:.45}));bands.forEach(g=>g.dispose());group.add(binding);
      const scale=section.level?.68:1;group.scale.setScalar(scale);group.userData={base:group.position.clone(),album,scale,hover:0};this.dynamic.add(group);this.bookObjects.push(group);
    });this.renderer.shadowMap.needsUpdate=true;this.refreshPlacement();this.dirty=true;
  }
  setSections(sections){
    const previous=this.sections;
    for(const section of sections){const old=previous.find(s=>s.id===section.id);
      if(old){section.sign=old.sign;if(section.name!==old.sign.userData.name){const fresh=this.createSign(section.name);old.sign.material.map.dispose();old.sign.material.dispose();old.sign.material=fresh.material;fresh.geometry.dispose();}section.sign.userData.name=section.name;}
      else this.buildSection(section);
    }
    this.sections=sections;this.flushStatic();if(sections.length!==previous.length)this.makeDecorativeBooks();this.renderer.shadowMap.needsUpdate=true;this.updateSectionAnchors();this.dirty=true;
  }
  updateSectionAnchors(){this.anchorHost.replaceChildren();this.anchorRecords=[];for(const s of this.sections){const b=document.createElement('button');b.className='section-anchor';b.textContent=s.name;b.setAttribute('aria-label',`Entrar na secção ${s.name}`);b.addEventListener('click',()=>this.goToSection(s.id));this.anchorHost.append(b);this.anchorRecords.push({element:b,position:this.world(s,0,s.level?12.05:6.25,1.1),section:s.id,kind:'section'});}this.refreshPlacement();this.dirty=true;}
  clearGhost(){if(!this.ghost)return;this.scene.remove(this.ghost);this.ghost.geometry.dispose();for(const m of this.ghost.material){m.map?.dispose();m.dispose();}this.ghost=null;}
  setPlacement(draft){this.placement=draft;this.selectedSlot=null;this.clearGhost();const token=(this.placementGeneration||0)+1;this.placementGeneration=token;if(draft)this.coverTexture(draft).then(map=>{if(this.placementGeneration!==token){map.dispose();return;}const cloth=this.mat(draft.color,{transparent:true,opacity:.78,depthWrite:false});const face=this.mat('#ffffff',{map,transparent:true,opacity:.88,depthWrite:false});this.ghost=new THREE.Mesh(new THREE.BoxGeometry(.98,1.4,.22),[cloth,cloth,cloth,cloth,face,cloth]);this.ghost.visible=false;this.scene.add(this.ghost);this.positionGhost();});this.refreshPlacement();this.dirty=true;}
  positionGhost(){if(!this.ghost)return;this.ghost.visible=!!this.selectedSlot;if(this.selectedSlot){const section=this.sections.find(s=>s.id===this.selectedSlot.section);this.ghost.position.copy(this.slotPosition(this.selectedSlot));this.ghost.rotation.y=-section.side*Math.PI/2;this.ghost.scale.setScalar(section.level?.68:1);}this.dirty=true;}
  setSlotLabel(element,selected){element.className=selected?'slot-anchor selected':'slot-anchor';element.textContent=selected?'✓':'+';element.setAttribute('aria-pressed',String(selected));}
  selectSlot(slot){this.selectedSlot=slot;this.positionGhost();for(const anchor of this.anchorRecords)if(anchor.kind==='slot')this.setSlotLabel(anchor.element,anchor.key===slotKey(slot));this.dirty=true;}
  refreshPlacement(){this.anchorRecords=this.anchorRecords.filter(a=>{if(a.kind==='slot'){a.element.remove();return false;}return true;});if(!this.placement||!this.currentSection)return;for(let row=0;row<ROWS;row++)for(let col=0;col<COLS;col++){const slot={section:this.currentSection,row,col};if(!freeSlot(slot,this.albums,this.placement.id,this.sections))continue;const b=document.createElement('button'),key=slotKey(slot);this.setSlotLabel(b,key===slotKey(this.selectedSlot));b.setAttribute('aria-label',`Escolher prateleira ${row+1}, lugar ${col+1}`);b.addEventListener('click',()=>this.callbacks.onSelectSlot(slot));this.anchorHost.append(b);const position=this.slotPosition(slot);position.x-=this.sections.find(s=>s.id===slot.section).side*.17;this.anchorRecords.push({element:b,position,section:slot.section,kind:'slot',key});}}
  sectionPose(s){const mobile=innerWidth<=680,offset=this.shelfOffset||0,y=s.level?9.65:3.1;return {position:mobile?this.world(s,offset,y,3.5):new THREE.Vector3(s.side*(s.level?7.05:5.4),y,s.z+s.side*offset+.6),target:this.world(s,offset,s.level?9.75:2.85,.4),fov:mobile?88:79};}
  goToSection(id){const s=this.sections.find(s=>s.id===id);if(!s)return;this.currentSection=id;this.shelfOffset=0;const pose=this.sectionPose(s);this.flyTo(pose.position,pose.target,pose.fov);this.refreshPlacement();this.callbacks.onNavigate(id);}
  slideShelf(direction){if(!this.currentSection)return;this.shelfOffset=clamp((this.shelfOffset||0)+direction*1.3,-2.9,2.9);const pose=this.sectionPose(this.sections.find(s=>s.id===this.currentSection));this.flyTo(pose.position,pose.target,pose.fov);}
  goHome(){this.currentSection=null;this.flyTo(new THREE.Vector3(0,4.4,20),new THREE.Vector3(0,4.8,-9),innerWidth<680?73:59);this.refreshPlacement();this.callbacks.onNavigate(null);}
  flyTo(position,target,fov=this.camera.fov){this.keys.clear();this.tween={start:performance.now(),duration:this.motion?1250:0,from:this.camera.position.clone(),to:position,lookFrom:this.lookAt.clone(),lookTo:target,fovFrom:this.camera.fov,fovTo:fov};this.dirty=true;this.hoverLabel.hidden=true;}
  setPaused(paused){this.paused=paused;this.keys.clear();this.hoveredBook=null;this.hoverLabel.hidden=true;if(!paused){this.lastTime=performance.now();this.dirty=true;}}
  setMotion(enabled){this.motion=enabled;if(!enabled){this.reveal=null;if(this.revealRing)this.revealRing.visible=false;if(this.revealMotes)this.revealMotes.visible=false;for(const group of this.bookObjects){group.position.copy(group.userData.base);group.scale.setScalar(group.userData.scale);group.rotation.z=0;group.userData.hover=0;}if(this.tween)this.tween.duration=0;}this.dirty=true;}
  revealAlbum(id){const group=this.bookObjects.find(g=>g.userData.album.id===id);if(!group||!this.motion)return;this.reveal={group,start:performance.now()};this.dirty=true;}
  updateBookMotion(now,dt){
    let moving=false;
    for(const group of this.bookObjects){const data=group.userData,target=this.motion&&this.hoveredBook===data.album.id&&!this.placement?1:0;data.hover=THREE.MathUtils.damp(data.hover,target,14,dt);if(Math.abs(data.hover-target)<.001)data.hover=target;
      const reveal=this.reveal?.group===group?placementFrame(now-this.reveal.start):null,section=this.sections.find(s=>s.id===data.album.slot.section),depth=(reveal?.depth||0)+data.hover*.19;
      group.position.copy(data.base);group.position.x-=section.side*depth;group.position.y+=data.hover*.035;group.scale.setScalar(data.scale*(reveal?.scale||1));group.rotation.z=reveal?.tilt||0;
      if(data.hover!==target)moving=true;
      if(reveal){const scale=data.scale;this.revealRing.position.copy(data.base);this.revealRing.position.x-=section.side*.25;this.revealRing.rotation.y=-section.side*Math.PI/2;this.revealRing.scale.setScalar(scale*(1+reveal.spread*1.6));this.revealRing.material.opacity=reveal.glow*.5;this.revealRing.visible=reveal.glow>0;
        const attr=this.revealMotes.geometry.attributes.position;for(let i=0;i<16;i++){const angle=i*2.399963;const radius=(.35+reveal.spread*.8)*scale;attr.setXYZ(i,data.base.x-section.side*(.25+reveal.spread*.18),data.base.y+Math.sin(angle)*radius-reveal.spread*reveal.spread*.3,data.base.z+Math.cos(angle)*radius);}attr.needsUpdate=true;this.revealMotes.geometry.computeBoundingSphere();this.revealMotes.material.opacity=reveal.particles*.75;this.revealMotes.visible=reveal.particles>0;
        moving=true;if(reveal.done){this.reveal=null;this.revealRing.visible=false;this.revealMotes.visible=false;}
      }
    }return moving;
  }
  resize(){const {width,height}=this.host.getBoundingClientRect(),mobile=innerWidth<680;this.renderer.setPixelRatio(renderPixelRatio(this.quality,devicePixelRatio,width,height));this.renderer.setSize(width,height);this.camera.aspect=width/height;if(!this.currentSection)this.camera.fov=mobile?73:59;else if(this.lastMobile!==undefined&&this.lastMobile!==mobile){const pose=this.sectionPose(this.sections.find(s=>s.id===this.currentSection));this.flyTo(pose.position,pose.target,pose.fov);}this.lastMobile=mobile;this.camera.updateProjectionMatrix();this.dirty=true;}
  pick(event){const rect=this.renderer.domElement.getBoundingClientRect();this.pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);this.raycaster.setFromCamera(this.pointer,this.camera);const hit=this.raycaster.intersectObjects(this.targets,false)[0];if(!hit)return;const wall=this.raycaster.intersectObjects(this.occluders,false)[0];return wall&&wall.distance<hit.distance-.035?undefined:hit;}
  bindControls(){
    const canvas=this.renderer.domElement;let drag;
    canvas.addEventListener('pointerdown',e=>{if(this.paused||e.button!==0)return;this.host.focus({preventScroll:true});drag={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:false};canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener('pointermove',e=>{if(this.paused)return;if(drag){const dx=e.clientX-drag.lastX,dy=e.clientY-drag.lastY;drag.lastX=e.clientX;drag.lastY=e.clientY;if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5)drag.moved=true;if(drag.moved){this.tween=null;const offset=this.lookAt.clone().sub(this.camera.position);const sphere=new THREE.Spherical().setFromVector3(offset);sphere.theta+=dx*.003;sphere.phi=clamp(sphere.phi-dy*.003,.45,2.5);offset.setFromSpherical(sphere);this.lookAt.copy(this.camera.position).add(offset);this.camera.lookAt(this.lookAt);this.dirty=true;this.hoverLabel.hidden=true;}return;}
      const hit=this.pick(e),data=hit?.object.userData;const hovered=data?.kind==='album'?data.id:null;if(hovered!==this.hoveredBook){this.hoveredBook=hovered;this.dirty=true;}canvas.style.cursor=data?'pointer':'grab';if(data?.kind==='album'&&!this.placement){const album=this.albums.find(a=>a.id===data.id);this.hoverLabel.textContent=album.title;this.hoverLabel.style.left=`${clamp(e.clientX+16,8,innerWidth-270)}px`;this.hoverLabel.style.top=`${e.clientY+18}px`;this.hoverLabel.hidden=false;}else this.hoverLabel.hidden=true;
    });
    canvas.addEventListener('pointerup',e=>{if(!drag)return;const clicked=!drag.moved;drag=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);if(!clicked||this.paused)return;const hit=this.pick(e);if(hit){const d=hit.object.userData;if(d.kind==='section')this.goToSection(d.id);else if(d.kind==='album'){if(this.placement){this.goToSection(d.section);return;}this.callbacks.onOpenAlbum(d.id);}return;}
      // Clicking the central floor walks there; shelves remain reachable via section labels.
      if(this.placement)return;const floor=new THREE.Plane(UP,0),point=new THREE.Vector3();if(this.raycaster.ray.intersectPlane(floor,point)&&Math.abs(point.x)<2.9&&point.z>-18&&point.z<18){const delta=point.clone().sub(this.camera.position);delta.y=0;const target=this.lookAt.clone().add(delta);this.flyTo(new THREE.Vector3(point.x,3.5,point.z),target);}
    });
    canvas.addEventListener('pointercancel',()=>{drag=null;});canvas.addEventListener('pointerleave',()=>{this.hoverLabel.hidden=true;this.hoveredBook=null;this.dirty=true;});
    canvas.addEventListener('wheel',e=>{if(this.paused)return;e.preventDefault();this.tween=null;this.camera.fov=clamp(this.camera.fov+e.deltaY*.025,35,80);this.camera.updateProjectionMatrix();this.dirty=true;},{passive:false});
    this.host.addEventListener('keydown',e=>{if(['w','a','s','d','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)&&!this.paused&&!this.placement){e.preventDefault();this.keys.add(e.key);this.tween=null;}});this.host.addEventListener('keyup',e=>this.keys.delete(e.key));this.host.addEventListener('blur',()=>this.keys.clear());window.addEventListener('blur',()=>this.keys.clear());
  }
  animate=()=>{
    requestAnimationFrame(this.animate);const now=performance.now(),dt=Math.min((now-this.lastTime)/1000,.05);this.lastTime=now;if(document.hidden||this.paused)return;
    if(this.tween){const t=this.tween;const p=t.duration?clamp((performance.now()-t.start)/t.duration,0,1):1;this.camera.position.lerpVectors(t.from,t.to,smooth(p));this.lookAt.lerpVectors(t.lookFrom,t.lookTo,smooth(p));this.camera.fov=THREE.MathUtils.lerp(t.fovFrom,t.fovTo,smooth(p));this.camera.lookAt(this.lookAt);this.camera.updateProjectionMatrix();this.dirty=true;if(p===1)this.tween=null;}
    if(this.keys.size){const direction=this.lookAt.clone().sub(this.camera.position);direction.y=0;direction.normalize();const right=new THREE.Vector3().crossVectors(direction,UP);const delta=new THREE.Vector3();for(const key of this.keys){if(key==='w'||key==='ArrowUp')delta.add(direction);if(key==='s'||key==='ArrowDown')delta.sub(direction);if(key==='d'||key==='ArrowRight')delta.add(right);if(key==='a'||key==='ArrowLeft')delta.sub(right);}delta.normalize().multiplyScalar(dt*4.5);const next=this.camera.position.clone().add(delta);next.x=clamp(next.x,-7.9,7.9);next.z=clamp(next.z,-18.9,19.5);const blocked=[11,1,-9].some(z=>Math.abs(next.z-z)<3.3&&Math.abs(next.x)>2.9&&Math.abs(next.x)<7.3);if(!blocked){delta.copy(next).sub(this.camera.position);this.camera.position.copy(next);this.lookAt.add(delta);this.camera.lookAt(this.lookAt);this.dirty=true;}}
    const booksMoving=this.updateBookMotion(now,dt);if(booksMoving)this.dirty=true;
    if(this.motion&&this.dust&&now-this.lastAmbientFrame>=1000/QUALITY[this.quality].fps){this.dust.rotation.y+=dt*.009;this.dust.position.y=Math.sin(now*.00012)*.12;this.lastAmbientFrame=now;this.dirty=true;}
    if(this.dust)this.dust.visible=this.motion;
    if(this.dirty){this.renderer.render(this.scene,this.camera);this.projectAnchors();this.dirty=false;}
  }
  projectAnchors(){
    this.camera.updateMatrixWorld();
    const w=this.host.clientWidth,h=this.host.clientHeight,matrix=this.camera.matrixWorld.elements,prior=this.anchorLayout;
    if(prior?.w===w&&prior.h===h&&prior.fov===this.camera.fov&&prior.records===this.anchorRecords&&matrix.every((v,i)=>v===prior.matrix[i]))return;
    this.anchorLayout={w,h,fov:this.camera.fov,records:this.anchorRecords,matrix:[...matrix]};
    const onMobile=w<=680,showSigns=!this.placement&&!this.currentSection;
    const heading=showSigns?document.getElementById('room-heading')?.getBoundingClientRect():null;
    const panel=this.placement?document.getElementById('placement-panel')?.getBoundingClientRect():null;
    const occupied=heading?[heading]:[];
    const candidates=[];
    for(const a of this.anchorRecords){
      const p=a.position.clone().project(this.camera),x=(p.x*.5+.5)*w,y=(-p.y*.5+.5)*h;
      const visible=p.z>-1&&p.z<1&&Math.abs(p.x)<.96&&Math.abs(p.y)<.98;
      if(a.kind==='slot'){
        const behindPanel=panel&&x+17>panel.left&&x-17<panel.right&&y+17>panel.top&&y-17<panel.bottom;
        a.element.hidden=!visible||behindPanel||y<(onMobile?73:90)||y>h-(onMobile?6:77);
        if(!a.element.hidden){a.element.style.left=`${x}px`;a.element.style.top=`${y}px`;}
      }else if(showSigns&&visible){
        if(a.widthAt!==w){a.element.hidden=false;a.widthAt=w;a.width=a.element.offsetWidth;a.height=a.element.offsetHeight;}
        candidates.push({a,x,y,z:p.z});
      }else a.element.hidden=true;
    }
    candidates.sort((a,b)=>a.z-b.z);
    const bounds={left:8,right:w-8,top:onMobile?68:90,bottom:h-(onMobile?86:77)};
    for(const {a,x,y} of candidates){
      const fit=positionLabel(x,y,a.width,a.height,bounds,occupied);a.element.hidden=!fit;
      if(fit){occupied.push(fit.box);a.element.style.left=`${x}px`;a.element.style.top=`${fit.y}px`;}
    }
  }
}
