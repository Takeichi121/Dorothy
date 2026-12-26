'use strict';
const fs=require('node:fs');
const path=require('node:path');
const MIME={
 '.html':'text/html; charset=utf-8','.txt':'text/plain; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
 '.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2','.glb':'model/gltf-binary','.gltf':'model/gltf+json','.mp3':'audio/mpeg','.wav':'audio/wav'
};
const CSP="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'";
const EMPTY={stats:null,projects:[],plugins:[],skills:[],history:[],activeSessions:[],rateLimits:null,tokenStats:null};
function allowedURL(url){
 try{const u=new URL(url);return u.protocol==='app:'&&u.host==='dorothy'&&!u.username&&!u.password;}catch{return false;}
}
function mapFile(rawURL,root){
 if(!allowedURL(rawURL))return null;
 // URL parser normalizes plain dot segments, but reject encoded slash/backslash and malformed decoded data.
 const u=new URL(rawURL);if(/%(2f|5c|00|25)/i.test(u.pathname))return null;
 let decoded;try{decoded=decodeURIComponent(u.pathname);}catch{return null;}
 if(decoded.includes('\\')||decoded.includes('\0')||decoded.split('/').some(v=>v==='..'||v==='.'||v.includes(':')))return null;
 const relative=decoded.replace(/^\/+/, '');
 const full=path.resolve(root,relative);
 const rel=path.relative(root,full);
 if(rel.startsWith('..'+path.sep)||path.isAbsolute(rel))return null;
 const candidates=[full,path.join(full,'index.html')];
 for(const candidate of candidates){
  try{
   const real=fs.realpathSync(candidate),realRoot=fs.realpathSync(root),actualRel=path.relative(realRoot,real);
   if(actualRel==='..'||actualRel.startsWith('..'+path.sep)||path.isAbsolute(actualRel))continue;
   if(fs.statSync(real).isFile()&&MIME[path.extname(real).toLowerCase()])return real;
  }catch{}
 }
 return null;
}
function createResponder(root){
 return request=>{
  const headers={'Content-Security-Policy':CSP,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'};
  const respond=(body,status,type)=>new Response(body,{status,headers:{...headers,'Content-Type':type}});
  if(!allowedURL(request.url))return respond('Forbidden',403,'text/plain');
  if(request.method!=='GET'&&request.method!=='HEAD')return respond('Offline preview: writes disabled',405,'text/plain');
  const pathname=new URL(request.url).pathname;
  if(pathname==='/api/claude'||pathname==='/api/claude/')return respond(request.method==='HEAD'?null:JSON.stringify(EMPTY),200,'application/json');
  if(pathname.startsWith('/api/'))return respond('Offline UI: backend unavailable',404,'text/plain');
  const filename=mapFile(request.url,root);
  if(!filename)return respond('Not found',404,'text/plain');
  return respond(request.method==='HEAD'?null:fs.readFileSync(filename),200,MIME[path.extname(filename).toLowerCase()]);
 };
}
module.exports={allowedURL,mapFile,createResponder};
