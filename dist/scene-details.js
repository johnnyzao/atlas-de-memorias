// Stylised continent silhouettes for the library globe, not a navigation map.
const continents=[
  [[.06,.22],[.11,.16],[.17,.16],[.22,.21],[.29,.21],[.28,.27],[.24,.31],[.22,.4],[.18,.4],[.17,.45],[.14,.42],[.12,.34],[.08,.32]],
  [[.20,.46],[.25,.45],[.29,.49],[.34,.51],[.33,.6],[.29,.66],[.28,.73],[.25,.83],[.23,.8],[.22,.7],[.19,.61],[.18,.52]],
  [[.3,.12],[.36,.1],[.39,.14],[.36,.26],[.32,.27],[.31,.2]],
  [[.44,.34],[.45,.29],[.49,.28],[.49,.22],[.53,.17],[.57,.22],[.65,.18],[.72,.2],[.76,.18],[.84,.22],[.9,.25],[.87,.31],[.81,.35],[.78,.44],[.73,.46],[.73,.52],[.7,.51],[.66,.44],[.63,.43],[.6,.48],[.57,.43],[.55,.37],[.5,.36],[.48,.39]],
  [[.44,.38],[.49,.36],[.54,.41],[.58,.46],[.55,.51],[.54,.57],[.5,.67],[.47,.69],[.45,.63],[.43,.57],[.43,.51],[.39,.48],[.4,.42]],
  [[.55,.66],[.56,.6],[.58,.57],[.58,.64],[.56,.69]],
  [[.75,.65],[.78,.61],[.82,.62],[.85,.58],[.87,.64],[.9,.69],[.88,.75],[.85,.74],[.81,.72],[.76,.74]],
  [[.9,.77],[.93,.72],[.94,.76],[.91,.81]]
];
export function paintGlobe(ctx,w,h){
  ctx.fillStyle='#777f64';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#d5bc8a';ctx.strokeStyle='#514c36';ctx.lineWidth=1.1;
  for(const polygon of continents){
    ctx.beginPath();polygon.forEach(([x,y],i)=>i?ctx.lineTo(x*w,y*h):ctx.moveTo(x*w,y*h));
    ctx.closePath();ctx.fill();ctx.stroke();
  }
  ctx.strokeStyle='#f0da9f58';ctx.lineWidth=1;
  for(let i=1;i<12;i++){
    const x=i*w/12;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();
  }
  for(let i=1;i<8;i++){
    const y=i*h/8;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();
  }
}

// The first candidate that clears the interface and other labels wins.
const overlaps=(a,b,gap=5)=>a.left<b.right+gap&&a.right>b.left-gap&&a.top<b.bottom+gap&&a.bottom>b.top-gap;
export function positionLabel(x,y,width,height,bounds,occupied){
  for(const offset of [0,30,-30,57,-57]){
    const box={left:x-width/2,right:x+width/2,top:y+offset-height/2,bottom:y+offset+height/2};
    if(box.left<bounds.left||box.right>bounds.right||box.top<bounds.top||box.bottom>bounds.bottom)continue;
    if(occupied.some(other=>overlaps(box,other)))continue;
    return {box,y:y+offset};
  }
  return null;
}
