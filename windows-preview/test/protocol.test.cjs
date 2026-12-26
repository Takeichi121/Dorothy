'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {allowedURL,mapFile,createResponder}=require('../protocol.cjs');
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dorothy-static-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 fs.mkdirSync(path.join(dir,'settings'));fs.mkdirSync(path.join(dir,'_next'));
 fs.writeFileSync(path.join(dir,'index.html'),'<h1>Dashboard</h1>');
 fs.writeFileSync(path.join(dir,'settings/index.html'),'<h1>Settings</h1>');
 fs.writeFileSync(path.join(dir,'_next/test.js'),'console.log("asset");');
 fs.writeFileSync(path.join(dir,'secret.txt'),'fixture');
 return dir;
}
test('only own local app origin',()=>{
 assert.equal(allowedURL('app://dorothy/'),true);
 for(const url of ['https://dorothy/','app://else/','app://dorothy.example/','app://user@dorothy/','file:///C:/secret.txt','app://dorothy:443/'])assert.equal(allowedURL(url),false);
});
test('static route, nested route, asset and search query',t=>{
 const dir=fixture(t);assert.equal(mapFile('app://dorothy/',dir),fs.realpathSync(path.join(dir,'index.html')));
 assert.equal(mapFile('app://dorothy/settings/?_rsc=abc',dir),fs.realpathSync(path.join(dir,'settings/index.html')));
 assert.equal(mapFile('app://dorothy/_next/test.js',dir),fs.realpathSync(path.join(dir,'_next/test.js')));
});
test('reject encoded separators, colon, double encoding, NUL, missing paths',t=>{
 const dir=fixture(t);for(const url of ['app://dorothy/%2fsecret.txt','app://dorothy/%5csecret.txt','app://dorothy/%2500secret.txt','app://dorothy/a%00b','app://dorothy/C:/secret.txt','app://dorothy/missing'])assert.equal(mapFile(url,dir),null);
});
test('realpath confinement rejects symlink escape',t=>{
 const dir=fixture(t),outside=fs.mkdtempSync(path.join(os.tmpdir(),'dorothy-outside-'));
 t.after(()=>fs.rmSync(outside,{recursive:true,force:true}));
 fs.writeFileSync(path.join(outside,'private.txt'),'outside fixture');
 fs.symlinkSync(outside,path.join(dir,'escape'),process.platform==='win32'?'junction':'dir');
 assert.equal(mapFile('app://dorothy/escape/private.txt',dir),null);
});
test('static HTML CSP and assets content type',async t=>{
 const r=createResponder(fixture(t));
 const index=r({url:'app://dorothy/',method:'GET'});assert.equal(index.status,200);assert.equal(await index.text(),'<h1>Dashboard</h1>');
 assert.match(index.headers.get('Content-Security-Policy'),/connect-src 'self'/);
 const asset=r({url:'app://dorothy/_next/test.js',method:'GET'});assert.match(asset.headers.get('Content-Type'),/javascript/);
});
test('empty backend fixture only; writes and other routes blocked',async t=>{
 const respond=createResponder(fixture(t));
 const get=respond({url:'app://dorothy/api/claude',method:'GET'});assert.deepEqual((await get.json()).projects,[]);
 for(const method of ['POST','PUT','PATCH','DELETE'])assert.equal(respond({url:'app://dorothy/api/claude',method}).status,405);
 assert.equal(respond({url:'app://dorothy/api/other',method:'GET'}).status,404);
 assert.equal(respond({url:'https://example.com/',method:'GET'}).status,403);
});
