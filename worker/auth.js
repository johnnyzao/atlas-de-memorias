import {createRemoteJWKSet,jwtVerify} from 'jose';

const keys=new Map();
const isEmail=value=>typeof value==='string'&&value.length<=254&&/^[^\s@]+@[^\s@]+$/.test(value);

export async function identityFor(request,env,ctx){
  const {hostname}=new URL(request.url);
  if(env.ATLAS_LOCAL_AUTH==='1'&&ctx.access?.aud==='atlas-local'&&['localhost','127.0.0.1'].includes(hostname)){
    const identity=await ctx.access.getIdentity();
    return isEmail(identity?.email)?{email:identity.email}:null;
  }
  // The Static Assets router does not pass ctx.access to the user Worker in production.
  const issuer=env.ATLAS_ACCESS_ISSUER,audience=env.ATLAS_ACCESS_AUDIENCE;
  if(!issuer||!/^https:\/\/[a-z\d][a-z\d-]*\.cloudflareaccess\.com$/.test(issuer)||!audience)return null;
  const header=request.headers.get('Cf-Access-Jwt-Assertion');
  const cookie=request.headers.get('Cookie')?.match(/(?:^|;\s*)CF_Authorization=([^;]+)/)?.[1];
  const token=header||cookie;
  if(!token||token.length>8192)return null;
  try{
    if(!keys.has(issuer))keys.set(issuer,createRemoteJWKSet(new URL('/cdn-cgi/access/certs',issuer)));
    const {payload}=await jwtVerify(token,keys.get(issuer),{issuer,audience,algorithms:['RS256'],requiredClaims:['exp','iat','sub','email']});
    return payload.type==='app'&&isEmail(payload.email)?{email:payload.email}:null;
  }catch{return null;}
}
