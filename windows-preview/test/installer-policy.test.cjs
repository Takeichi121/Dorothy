'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const path=require('node:path');
const {installerConfig,buildArgs,makeInstallerArgs}=require('../installer-policy.cjs');
test('NSIS install is x64, separate output, unsigned and no publication',()=>{
 const c=installerConfig();assert.deepEqual(c.win.target,[{target:'nsis',arch:['x64']}]);
 assert.equal(c.directories.output,'installer-release');assert.equal(c.publish,null);assert.equal(c.npmRebuild,false);
 assert.equal(c.nsis.perMachine,false);assert.equal(c.nsis.oneClick,false);assert.equal(c.nsis.allowElevation,false);
 assert.equal(c.nsis.deleteAppDataOnUninstall,false);assert.equal(c.nsis.runAfterFinish,false);
 assert.equal(c.nsis.createStartMenuShortcut,true);assert.equal(c.nsis.createDesktopShortcut,true);
 assert.deepEqual(buildArgs('builder-cli'),['builder-cli','--win','nsis','--x64','--config','installer-config.cjs','--publish','never']);
});
test('silent installer args use a dedicated absolute test directory and /D last',()=>{
 let dir=path.win32.join('C:\\Temp','dorothy-p3-123');assert.deepEqual(makeInstallerArgs(dir),['/S','/D='+dir]);
 for(const bad of ['relative','C:\\User Name\\x','C:\\','C:\\Temp\\some-other-app'])assert.throws(()=>makeInstallerArgs(bad));
});
