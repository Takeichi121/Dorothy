'use strict';
if(process.platform!=='win32'||process.arch!=='x64'){
 console.error('Build only on native Windows x64. Native module ABI cannot be verified on Linux.');process.exit(1);
}
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const cli=path.resolve(__dirname,'node_modules/electron-builder/out/cli/cli.js');
const run=spawnSync(process.execPath,[cli,'--win','portable','--x64','--publish','never'],{cwd:__dirname,stdio:'inherit',shell:false,env:{...process.env,CSC_IDENTITY_AUTO_DISCOVERY:'false'}});
if(run.error)throw run.error;
process.exit(run.status??1);
