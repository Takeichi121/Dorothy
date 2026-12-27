'use strict';
// Native Windows CI only. Exact unsigned NSIS setup -> installed EXE -> uninstall.
// Never use a user's real existing install directory/profile.
const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {execute}=require('./run-ui-smoke.cjs'),{makeInstallerArgs}=require('./installer-policy.cjs');
function run(exe,args,options={}){
 const r=spawnSync(exe,args,{cwd:__dirname,timeout:120000,stdio:'inherit',shell:false,windowsHide:true,...options});
 if(r.error)throw r.error;if(r.status!==0)throw Error('Installer/uninstaller exited '+r.status);
}
async function main(){
 if(process.platform!=='win32'||process.arch!=='x64'||process.env.CI!=='true'||!process.env.RUNNER_TEMP)throw Error('This smoke is restricted to disposable Windows CI');
 const dir=path.join(process.env.RUNNER_TEMP,'dorothy-p3-'+crypto.randomUUID());
 if(fs.existsSync(dir))throw Error('Unexpected install directory');
 const release=path.join(__dirname,'installer-release');
 const setups=fs.readdirSync(release).filter(x=>/^Dorothy-Setup-.*\.exe$/i.test(x));if(setups.length!==1)throw Error('Expected exact setup EXE');
 const profile=path.join(process.env.APPDATA,'Dorothy-Windows-Desktop-Preview');
 fs.mkdirSync(profile,{recursive:true});const marker=path.join(profile,'installer-preserve-'+crypto.randomUUID()+'.txt');fs.writeFileSync(marker,'synthetic sentinel');
 try{
  run(path.join(release,setups[0]),makeInstallerArgs(dir));
  const exe=path.join(dir,'Dorothy Windows Desktop Preview.exe');
  if(!fs.existsSync(exe))throw Error('Installed EXE missing');
  execute('packaged',exe,'installed');
  const uninstall=fs.readdirSync(dir).filter(x=>/^Uninstall.*\.exe$/i.test(x));if(uninstall.length!==1)throw Error('Uninstaller missing');
  run(path.join(dir,uninstall[0]),['/S']);
  for(let i=0;i<60&&fs.existsSync(exe);i++)await new Promise(r=>setTimeout(r,500));
  if(fs.existsSync(exe))throw Error('Installed EXE remains after uninstall');
  if(!fs.existsSync(marker)||fs.readFileSync(marker,'utf8')!=='synthetic sentinel')throw Error('Uninstall removed app profile');
  fs.mkdirSync(path.join(__dirname,'smoke'),{recursive:true});
  fs.writeFileSync(path.join(__dirname,'smoke','installer-lifecycle.json'),JSON.stringify({installed:true,installedNativeSmoke:true,uninstalled:true,profilePreserved:true,providers:false,arch:process.arch},null,2));
  console.log('PASS NSIS install -> native Dashboard+Settings -> uninstall, profile preserved');
 }finally{if(fs.existsSync(marker))fs.unlinkSync(marker)}
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
