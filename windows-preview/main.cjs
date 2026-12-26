'use strict';
const fs=require('node:fs');
const path=require('node:path');

// Smoke trace exists before Electron imports / BrowserWindow startup. It records fixed
// phase names and sanitized failures, never argv, credentials, renderer logs or user data.
const smokeRequested=process.argv.includes('--self-test-ui');
const nonce=process.env.DOROTHY_PREVIEW_SMOKE_NONCE||'';
const smoke=smokeRequested&&/^[0-9a-f-]{36}$/i.test(nonce);
const traceRoot=smoke&&process.env.APPDATA?path.join(process.env.APPDATA,'Dorothy-Windows-Desktop-Preview'):null;
let traceCount=0;
let phase='entry';
function cleanMessage(value){
 let message=String(value||'').replace(/[\r\n\u0000-\u001f]/g,' ');
 for(const key of ['APPDATA','LOCALAPPDATA','USERPROFILE','HOME','GITHUB_WORKSPACE','RUNNER_TEMP']){
  const v=process.env[key];if(v)message=message.split(v).join('<'+key+'>');
 }
 return message.replace(/https?:\/\/[^\s]+/gi,'<external-url>').replace(/(?:token|key|password|secret)=[^\s&]+/gi,'<redacted>').slice(0,350);
}
function trace(stage,error){
 phase=stage;
 if(!traceRoot||traceCount++>=80)return;
 try{
  fs.mkdirSync(traceRoot,{recursive:true});
  const detail={time:new Date().toISOString(),nonce,stage};
  if(error)detail.error=cleanMessage(error.message||error);
  fs.appendFileSync(path.join(traceRoot,'ui-smoke-'+nonce+'.jsonl'),JSON.stringify(detail)+'\n');
 }catch{}
}
let app;
let failed=false;
let watchdog;
function fail(error){
 if(failed)return;
 failed=true;
 clearTimeout(watchdog);
 trace('failed:'+phase,error);
 console.error('Dorothy startup failed:',cleanMessage(error.message||error));
 if(app)app.exit(1);
 else process.exit(1);
}

trace('entry');
try{
 const electron=require('electron');
 app=electron.app;
 const {BrowserWindow,protocol,session}=electron;
 const {allowedURL,createResponder}=require('./protocol.cjs');
 if(process.platform!=='win32'||process.arch!=='x64')throw Error('Native Windows x64 desktop preview required.');
 if(smokeRequested&&!smoke)throw Error('Smoke nonce is missing or invalid.');
 trace('electron-imported');
 const root=path.join(app.getPath('appData'),'Dorothy-Windows-Desktop-Preview');
 fs.mkdirSync(root,{recursive:true});
 app.setPath('userData',root);
 trace('profile-ready');
 protocol.registerSchemesAsPrivileged([{scheme:'app',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}}]);
 trace('scheme-registered');
 if(!app.requestSingleInstanceLock()){
  if(smoke)throw Error('Single-instance lock was not acquired.');
  app.quit();
 }else{
  if(smoke)watchdog=setTimeout(()=>fail(Error('UI smoke startup timed out.')),45000);
  app.whenReady().then(()=>boot({BrowserWindow,protocol,session,allowedURL,createResponder})).catch(fail);
 }
}catch(err){fail(err);}

const dashboardWait=`(async()=>{
 const wait=async fn=>{for(let i=0;i<80;i++){if(fn())return true;await new Promise(r=>setTimeout(r,150));}throw Error('Dashboard UI not ready');};
 await wait(()=>document.body.innerText.includes('Dashboard')&&document.body.innerText.includes('offline UI only'));
 if(window.electronAPI)throw Error('Provider bridge must be absent');
 return true;
})()`;
async function boot({BrowserWindow,protocol,session,allowedURL,createResponder}){
 trace('app-ready');
 const root=path.join(__dirname,'out');
 if(!fs.existsSync(path.join(root,'index.html')))throw Error('Static UI not built. Run export:ui.');
 trace('static-root-ready');
 protocol.handle('app',createResponder(root));
 trace('protocol-ready');
 const ses=session.defaultSession;
 ses.setPermissionRequestHandler((_c,_p,callback)=>callback(false));ses.setPermissionCheckHandler(()=>false);
 ses.webRequest.onBeforeRequest({urls:['<all_urls>']},(details,callback)=>{
  callback({cancel:!allowedURL(details.url)&&!details.url.startsWith('data:')&&!details.url.startsWith('blob:app://dorothy/')});
 });
 ses.on('will-download',event=>event.preventDefault());
 trace('network-policy-ready');
 const win=new BrowserWindow({title:'Dorothy Windows Desktop Preview',show:false,width:1440,height:900,minWidth:900,minHeight:640,webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true}});
 trace('window-created');
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',(event,url)=>{if(!allowedURL(url))event.preventDefault();});
 win.webContents.on('will-redirect',event=>event.preventDefault());
 win.webContents.on('render-process-gone',(_event,details)=>fail(Error('Renderer terminated: '+details.reason+' ('+details.exitCode+')')));
 win.webContents.on('did-fail-load',(_event,code,description,_url,isMainFrame)=>{
  // The loadURL promise supplies the error; this trace adds a bounded main-frame diagnostic.
  if(isMainFrame)trace('main-frame-load-error',Error(String(code)+' '+description));
 });
 app.on('window-all-closed',()=>{if(smoke&&!failed)fail(Error('Window closed during UI smoke.'));else app.quit();});
 trace('dashboard-load-start');
 await win.loadURL('app://dorothy/');
 trace('dashboard-load-complete');
 win.show();
 trace('window-shown');
 if(!smoke)return;

 trace('dashboard-assert-start');
 await win.webContents.executeJavaScript(dashboardWait);
 trace('dashboard-assert-pass');
 trace('offline-fixture-start');
 await win.webContents.executeJavaScript(`(async()=>{
  const r=await fetch('/api/claude');const j=await r.json();
  if(!r.ok||!Array.isArray(j.projects)||j.projects.length)throw Error('Offline fixture invalid');return true;
 })()`);
 trace('offline-fixture-pass');
 trace('write-rejection-start');
 await win.webContents.executeJavaScript(`(async()=>{const r=await fetch('/api/claude',{method:'POST'});if(r.status!==405)throw Error('Writes not blocked');return true;})()`);
 trace('write-rejection-pass');
 trace('settings-navigation-start');
 const settingsNavigated=await win.webContents.executeJavaScript(`(async()=>{
  const nav=Array.from(document.querySelectorAll('a')).find(a=>a.getAttribute('href')?.startsWith('/settings'));
  if(!nav)throw Error('Upstream Settings navigation missing');
  nav.click();
  for(let i=0;i<80;i++){if(location.pathname.startsWith('/settings')&&document.body.innerText.includes('offline UI only'))return location.pathname;await new Promise(r=>setTimeout(r,150));}
  throw Error('Settings navigation timed out');
 })()`);
 trace('settings-navigation-pass');
 await win.loadURL('app://dorothy/');
 await win.webContents.executeJavaScript(dashboardWait);
 trace('dashboard-restored');
 // A shown window with a hydrated dashboard avoids racing hidden capturePage.
 await win.webContents.executeJavaScript('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
 trace('screenshot-start');
 const img=await win.webContents.capturePage();if(img.isEmpty())throw Error('Empty screenshot');
 trace('screenshot-pass');
 const output={nonce,platform:process.platform,arch:process.arch,packaged:app.isPackaged,dashboardRendered:true,settingsNavigated,providerBridge:false,offlineFixture:true,writesBlocked:true};
 fs.writeFileSync(path.join(app.getPath('userData'),'ui-smoke.png'),img.toPNG());
 fs.writeFileSync(path.join(app.getPath('userData'),'ui-smoke.json'),JSON.stringify(output,null,2));
 trace('complete');
 clearTimeout(watchdog);failed=true;app.exit(0);
}
