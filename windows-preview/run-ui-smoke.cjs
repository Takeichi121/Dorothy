'use strict';
// Launch the exact executable with an explicit absolute app directory and argv.
// Unlike PowerShell Start-Process defaults, process cwd and path do not depend on
// the Electron binary's parent directory, and spaces require no shell quoting.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const WINDOWS_ENV=new Set(['PATH','PATHEXT','SYSTEMROOT','SYSTEMDRIVE','WINDIR','COMSPEC','TEMP','TMP','APPDATA','LOCALAPPDATA','USERPROFILE','HOMEDRIVE','HOMEPATH','PROGRAMFILES','PROGRAMFILES(X86)','PROGRAMW6432','COMMONPROGRAMFILES','COMMONPROGRAMFILES(X86)','COMMONPROGRAMW6432','PROGRAMDATA','OS','PROCESSOR_ARCHITECTURE','NUMBER_OF_PROCESSORS','COMPUTERNAME','USERNAME']);
function makeLaunchSpec(root,mode,exe,nonce,parent=process.env){
 if(!['unpackaged','packaged'].includes(mode))throw Error('Unsupported smoke mode');
 if(!path.isAbsolute(root)||!path.isAbsolute(exe)||!/^[0-9a-f-]{36}$/i.test(nonce))throw Error('Absolute paths and a fresh nonce required');
 const env={};
 for(const [key,value] of Object.entries(parent))if(WINDOWS_ENV.has(key.toUpperCase())&&typeof value==='string')env[key]=value;
 env.DOROTHY_PREVIEW_SMOKE_NONCE=nonce;
 env.ELECTRON_ENABLE_LOGGING='1';
 return {file:exe,args:mode==='unpackaged'?[root,'--self-test-ui']:['--self-test-ui'],options:{
  cwd:root,env,shell:false,windowsHide:false,windowsVerbatimArguments:false,encoding:'utf8',timeout:65000,maxBuffer:2*1024*1024
 }};
}
function sanitize(text,parent=process.env){
 let s=String(text||'');
 for(const key of ['APPDATA','LOCALAPPDATA','USERPROFILE','HOME','GITHUB_WORKSPACE','RUNNER_TEMP']){
  const value=parent[key];if(value)s=s.split(value).join('<'+key+'>');
 }
 return s.replace(/https?:\/\/[^\s]+/gi,'<external-url>').replace(/(?:token|key|password|secret)=[^\s&]+/gi,'<redacted>').slice(-12000);
}
function validateResult(data,nonce,mode){
 if(data?.nonce!==nonce||data.platform!=='win32'||data.arch!=='x64'||data.packaged!==(mode==='packaged')||data.dashboardRendered!==true||data.providerBridge!==false||typeof data.settingsNavigated!=='string'||!/^\/settings(?:\/|$)/.test(data.settingsNavigated)||!Number.isInteger(data.settingsViewportWidth)||data.settingsViewportWidth<1||data.settingsNavigationMode!==(data.settingsViewportWidth<1024?'drawer':'sidebar')||data.offlineFixture!==true||data.writesBlocked!==true)throw Error('Unexpected native UI smoke result');
 return data;
}
function execute(mode, exactExe=null, label=mode){
 if(process.platform!=='win32'||process.arch!=='x64')throw Error('Native Windows x64 smoke only.');
 const root=path.resolve(__dirname);
 let exe;
 if(mode==='unpackaged')exe=path.join(root,'node_modules','electron','dist','electron.exe');
 else if(mode==='packaged' && exactExe){exe=path.resolve(exactExe);}
 else if(mode==='packaged'){
  const release=path.join(root,'release');
  const files=fs.readdirSync(release,{withFileTypes:true}).filter(x=>x.isFile()&&x.name.endsWith('.exe'));
  if(files.length!==1)throw Error('Expected exactly one portable EXE');
  exe=path.join(release,files[0].name);
 }else throw Error('Use unpackaged or packaged.');
 if(!fs.statSync(exe).isFile())throw Error('Electron executable is missing');
 const appData=process.env.APPDATA;
 if(!appData||!path.isAbsolute(appData))throw Error('APPDATA must be available');
 const profile=path.join(appData,'Dorothy-Windows-Desktop-Preview');
 const nonce=crypto.randomUUID();
 const output=path.join(root,'smoke');fs.mkdirSync(output,{recursive:true});
 const spec=makeLaunchSpec(root,mode,exe,nonce);
 const result=spawnSync(spec.file,spec.args,spec.options);
 const traceFile=path.join(profile,'ui-smoke-'+nonce+'.jsonl');
 const trace=fs.existsSync(traceFile)?sanitize(fs.readFileSync(traceFile,'utf8')):'No main-process trace was created. Electron did not reach smoke entry, or trace initialization failed.';
 const stderr=sanitize(result.stderr);
 const stdout=sanitize(result.stdout);
 fs.writeFileSync(path.join(output,label+'-diagnostic.txt'),['trace:',trace,'stderr:',stderr,'stdout:',stdout].join('\n'));
 try{
  if(result.error)throw Error('Electron launch error: '+result.error.message);
  if(result.status!==0)throw Error('Electron UI smoke failed ('+result.status+', signal '+result.signal+')');
  const data=validateResult(JSON.parse(fs.readFileSync(path.join(profile,'ui-smoke.json'),'utf8')),nonce,mode);
  const image=fs.readFileSync(path.join(profile,'ui-smoke.png'));
  if(image.length<100||!image.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error('UI smoke PNG is invalid');
  fs.writeFileSync(path.join(output,label+'.png'),image);
  fs.writeFileSync(path.join(output,label+'.json'),JSON.stringify(data,null,2));
  console.log('PASS native UI smoke:',mode);
 }catch(e){
  console.error(sanitize(e.message)+'\n'+trace+'\nstderr:\n'+stderr+'\nstdout:\n'+stdout);
  throw e;
 }
}
if(require.main===module){
 try{execute(process.argv[2]);}catch(error){console.error(sanitize(error.message));process.exitCode=1;}
}
module.exports={makeLaunchSpec,sanitize,validateResult,execute};
