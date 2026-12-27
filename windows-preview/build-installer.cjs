'use strict';
if(process.platform!=='win32'||process.arch!=='x64'){console.error('Build installer only on native Windows x64.');process.exit(1)}
const {spawnSync}=require('node:child_process');const path=require('node:path');const {buildArgs}=require('./installer-policy.cjs');
const cli=path.resolve(__dirname,'node_modules/electron-builder/out/cli/cli.js');
const r=spawnSync(process.execPath,buildArgs(cli),{cwd:__dirname,stdio:'inherit',shell:false,env:{...process.env,CSC_IDENTITY_AUTO_DISCOVERY:'false'}});
if(r.error)throw r.error;process.exit(r.status??1);
