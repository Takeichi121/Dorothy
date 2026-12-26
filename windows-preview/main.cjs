'use strict';
const {app,BrowserWindow,protocol,session}=require('electron');
const fs=require('node:fs');
const path=require('node:path');
const {allowedURL,createResponder}=require('./protocol.cjs');
if(process.platform!=='win32'||process.arch!=='x64'){
 console.error('Native Windows x64 desktop preview required.');app.exit(1);
}else{
 const root=path.join(app.getPath('appData'),'Dorothy-Windows-Desktop-Preview');
 fs.mkdirSync(root,{recursive:true});app.setPath('userData',root);
 protocol.registerSchemesAsPrivileged([{scheme:'app',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}}]);
 if(!app.requestSingleInstanceLock())app.quit();
 else app.whenReady().then(boot).catch(err=>{console.error(err.message);app.exit(1);});
}
async function boot(){
 const smokeNonce=process.env.DOROTHY_PREVIEW_SMOKE_NONCE;
 const smoke=process.argv.includes('--self-test-ui')&&/^[0-9a-f-]{36}$/i.test(smokeNonce||'');
 const root=path.join(__dirname,'out');
 if(!fs.existsSync(path.join(root,'index.html')))throw Error('Static UI not built. Run export:ui.');
 protocol.handle('app',createResponder(root));
 const ses=session.defaultSession;
 ses.setPermissionRequestHandler((_c,_p,callback)=>callback(false));ses.setPermissionCheckHandler(()=>false);
 // Only app://dorothy assets. Block remote network requests even if original web UI attempts them.
 ses.webRequest.onBeforeRequest({urls:['<all_urls>']},(details,callback)=>{
  callback({cancel:!allowedURL(details.url)&&!details.url.startsWith('data:')&&!details.url.startsWith('blob:app://dorothy/')});
 });
 ses.on('will-download',event=>event.preventDefault());
 const win=new BrowserWindow({title:'Dorothy Windows Desktop Preview',show:!smoke,width:1440,height:900,minWidth:900,minHeight:640,webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',(event,url)=>{if(!allowedURL(url))event.preventDefault();});win.webContents.on('will-redirect',event=>event.preventDefault());
 app.on('window-all-closed',()=>app.quit());
 await win.loadURL('app://dorothy/');
 if(smoke){
  try{
   const result=await win.webContents.executeJavaScript(`(async()=>{
    const wait=async fn=>{for(let i=0;i<80;i++){const x=fn();if(x)return x;await new Promise(r=>setTimeout(r,150));}throw Error('UI not ready');};
    await wait(()=>document.body.innerText.includes('Dashboard'));
    if(window.electronAPI)throw Error('Provider bridge must be absent');
    const r=await fetch('/api/claude');const j=await r.json();if(!r.ok||!Array.isArray(j.projects)||j.projects.length)throw Error('Offline fixture invalid');
    const write=await fetch('/api/claude',{method:'POST'});if(write.status!==405)throw Error('Writes not blocked');
    const nav=Array.from(document.querySelectorAll('a')).find(a=>a.getAttribute('href')?.startsWith('/settings'));
    if(!nav)throw Error('Upstream Settings navigation missing');
    nav.click();await wait(()=>location.pathname.startsWith('/settings'));
    const here=location.pathname;
    return {dashboardRendered:true,settingsNavigated:here,providerBridge:false,offlineFixture:true,writesBlocked:true};
   })()`);
   await win.loadURL('app://dorothy/');
   const img=await win.webContents.capturePage();if(img.isEmpty())throw Error('Empty screenshot');
   const output={nonce:smokeNonce,platform:process.platform,arch:process.arch,packaged:app.isPackaged,...result};
   fs.writeFileSync(path.join(app.getPath('userData'),'ui-smoke.png'),img.toPNG());fs.writeFileSync(path.join(app.getPath('userData'),'ui-smoke.json'),JSON.stringify(output,null,2));
   app.exit(0);
  }catch(err){console.error('UI smoke failed:',err.message);app.exit(1);}
 }
}
