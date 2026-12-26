'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const {EventEmitter}=require('node:events');
const {spawnSync}=require('node:child_process');
const {makeLaunchSpec,sanitize,validateResult}=require('../run-ui-smoke.cjs');
const nonce='11111111-2222-4333-8444-555555555555';

test('absolute app argument and explicit cwd survive spaces and a different executable directory',t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'Dorothy ไทย '));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 const root=path.join(tmp,'app dir'),exeDir=path.join(tmp,'bin');fs.mkdirSync(root);fs.mkdirSync(exeDir);
 const spec=makeLaunchSpec(root,'unpackaged',path.join(exeDir,'electron.exe'),nonce,{PATH:'/bin',API_KEY:'do not inherit',ELECTRON_RUN_AS_NODE:'1'});
 assert.equal(spec.options.cwd,root);assert.equal(spec.file,path.join(exeDir,'electron.exe'));assert.deepEqual(spec.args,[root,'--self-test-ui']);
 assert.equal(spec.options.shell,false);assert.equal(spec.options.env.API_KEY,undefined);assert.equal(spec.options.env.ELECTRON_RUN_AS_NODE,undefined);
 const fixture=path.join(exeDir,'capture.cjs');fs.writeFileSync(fixture,"console.log(JSON.stringify({cwd:process.cwd(),args:process.argv.slice(2)}));");
 const result=spawnSync(process.execPath,[fixture,...spec.args],spec.options);assert.equal(result.status,0);
 assert.deepEqual(JSON.parse(result.stdout),{cwd:root,args:[root,'--self-test-ui']});
 const packaged=makeLaunchSpec(root,'packaged',path.join(exeDir,'portable.exe'),nonce,{});
 assert.deepEqual(packaged.args,['--self-test-ui']);assert.equal(packaged.options.cwd,root);
});
test('validate result refuses old nonce, no navigation, wrong packaged state, absent test fields',()=>{
 const valid={nonce,platform:'win32',arch:'x64',packaged:false,dashboardRendered:true,settingsNavigated:'/settings/',settingsNavigationMode:'sidebar',settingsViewportWidth:1440,providerBridge:false,offlineFixture:true,writesBlocked:true};
 assert.equal(validateResult(valid,nonce,'unpackaged'),valid);
 for(const changed of [{nonce:'old'},{packaged:true},{settingsNavigated:'/other'},{settingsNavigationMode:'drawer'},{settingsViewportWidth:900},{writesBlocked:false},{providerBridge:true}])assert.throws(()=>validateResult({...valid,...changed},nonce,'unpackaged'));
});
test('diagnostic redaction omits home paths and key assignments',()=>{
 assert.equal(sanitize('C:\\Users\\Test secret=abc https://example.test?a=b',{USERPROFILE:'C:\\Users\\Test'}),'<USERPROFILE> <redacted> <external-url>');
});

async function simulate(t,{loadFail=false,missing=false,screenshotFail=false,electronImportFail=false}={}){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'dorothy-mock-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const appDir=path.join(root,'app'),appData=path.join(root,'appdata');fs.mkdirSync(appDir);fs.mkdirSync(appData);
 if(!missing){fs.mkdirSync(path.join(appDir,'out'));fs.writeFileSync(path.join(appDir,'out','index.html'),'<h1>fixture</h1>');}
 const profile=path.join(appData,'Dorothy-Windows-Desktop-Preview');
 const observations={shown:false,capture:false,load:[],js:[],blocked:[],protocol:false};
 const app=new EventEmitter();app.getPath=key=>key==='appData'?appData:profile;
 app.setPath=()=>{};app.requestSingleInstanceLock=()=>true;app.isPackaged=false;
 app.whenReady=()=>Promise.resolve();
 let finish;const complete=new Promise(resolve=>{finish=resolve;});
 app.exit=code=>finish(code);app.quit=()=>finish(0);
 class Window {
  constructor(opts){observations.options=opts;this.webContents=new EventEmitter();this.webContents.setWindowOpenHandler=()=>{};
   this.webContents.executeJavaScript=async script=>{
    observations.js.push(script);
    return script.includes('Navigation did not render the expected offline Settings panel')?{pathname:'/settings/',mode:'sidebar',viewportWidth:1440}:true;
   };
   this.webContents.capturePage=async()=>{observations.capture=true;assert.equal(observations.shown,true);return {isEmpty:()=>screenshotFail,toPNG:()=>Buffer.from('fixture png')};};
  }
  async loadURL(url){observations.load.push(url);if(loadFail)throw Error('mock navigation failure');}
  show(){observations.shown=true;}
 }
 const electron={app,BrowserWindow:Window,protocol:{
  registerSchemesAsPrivileged(){},handle(scheme){assert.equal(scheme,'app');observations.protocol=true;}
 },session:{defaultSession:{
  setPermissionRequestHandler(){},setPermissionCheckHandler(){},webRequest:{onBeforeRequest(_filter,cb){
   for(const url of ['app://dorothy/','https://example.com/','file:///C:/secret'])cb({url},r=>observations.blocked.push(r.cancel));
  }},on(){}
 }}};
 const code=fs.readFileSync(path.join(__dirname,'../main.cjs'),'utf8');
 const fakeProcess={platform:'win32',arch:'x64',argv:['electron',appDir,'--self-test-ui'],env:{APPDATA:appData,DOROTHY_PREVIEW_SMOKE_NONCE:nonce},exit:code=>finish(code)};
 vm.runInNewContext(code,{require:id=>{if(id==='electron'){if(electronImportFail)throw Error('mock import failure');return electron;}if(id==='./protocol.cjs')return require('../protocol.cjs');if(id==='./navigation-smoke.cjs')return require('../navigation-smoke.cjs');return require(id);},__dirname:appDir,process:fakeProcess,console:{error:()=>{}},setTimeout,clearTimeout});
 const codeResult=await complete;
 const trace=fs.readFileSync(path.join(profile,'ui-smoke-'+nonce+'.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
 return {codeResult,trace,observations,profile};
}
test('startup mock records each stage and produces success only after shown dashboard/screenshot',async t=>{
 const {codeResult,trace,observations,profile}=await simulate(t);
 assert.equal(codeResult,0);assert.equal(trace.at(-1).stage,'complete');assert.deepEqual(observations.load,['app://dorothy/','app://dorothy/']);
 assert.deepEqual(observations.blocked,[false,true,true]);assert.equal(observations.protocol,true);assert.equal(observations.options.webPreferences.sandbox,true);
 assert.equal(observations.options.webPreferences.nodeIntegration,false);assert.equal(observations.options.webPreferences.webSecurity,true);
 assert.equal(JSON.parse(fs.readFileSync(path.join(profile,'ui-smoke.json'))).nonce,nonce);
});
test('startup mock logs failure before renderer on missing static root',async t=>{
 const {codeResult,trace,profile}=await simulate(t,{missing:true});
 assert.equal(codeResult,1);assert.equal(trace.at(-1).stage,'failed:app-ready');assert.match(trace.at(-1).error,/Static UI not built/);
 assert.equal(fs.existsSync(path.join(profile,'ui-smoke.json')),false);
});
test('startup mock logs load failure and never saves success',async t=>{
 const {codeResult,trace,profile}=await simulate(t,{loadFail:true});assert.equal(codeResult,1);assert.equal(trace.at(-1).stage,'failed:dashboard-load-start');
 assert.match(trace.at(-1).error,/mock navigation failure/);assert.equal(fs.existsSync(path.join(profile,'ui-smoke.json')),false);
});
test('startup mock logs screenshot failure during exact stage',async t=>{
 const {codeResult,trace}=await simulate(t,{screenshotFail:true});assert.equal(codeResult,1);assert.equal(trace.at(-1).stage,'failed:screenshot-start');
});
test('startup mock logs Electron import failure even before app ready',async t=>{
 const {codeResult,trace}=await simulate(t,{electronImportFail:true});assert.equal(codeResult,1);assert.equal(trace.at(-1).stage,'failed:entry');
});
