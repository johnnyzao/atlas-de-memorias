const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
export const PLACEMENT_DURATION=1100;
// One seekable clock drives the book, the local glow and the falling motes.
export function placementFrame(milliseconds){
  const t=Math.max(0,milliseconds);
  const arrival=smooth((t-90)/380),settle=smooth((t-470)/280);
  return {depth:(1-arrival)*.7,scale:1+.055*Math.sin(arrival*Math.PI)*(1-settle),tilt:(1-arrival)*-.07,
    glow:smooth((t-220)/150)*(1-smooth((t-520)/480)),
    spread:smooth((t-300)/700),particles:smooth((t-260)/150)*(1-smooth((t-580)/520)),done:t>=PLACEMENT_DURATION};
}
export const QUALITY={
  light:{label:'Leve',pixelRatio:1,pixels:3000000,shadow:1024,dust:48,fps:30},
  high:{label:'Alta',pixelRatio:2,pixels:8000000,shadow:2048,dust:160,fps:60},
  ultra:{label:'Ultra',pixelRatio:2.5,pixels:12000000,shadow:4096,dust:320,fps:60}
};
export function renderPixelRatio(quality,dpr,width,height){
  const q=QUALITY[quality]||QUALITY.high;
  const requested=quality==='ultra'?Math.max(dpr,1.5):dpr;
  return Math.min(requested,q.pixelRatio,Math.sqrt(q.pixels/Math.max(1,width*height)));
}
