'use strict';
// P2 Windows ships only the isolated UI preview. Do not initialize upstream
// provider services even if somebody launches Electron against the root manifest.
if(process.platform==='win32'){
 const {app}=require('electron');
 console.error('Use windows-preview for the Windows desktop-only Community Port P2. Upstream provider runtime is disabled.');
 app.exit(1);
}else{
 require('./dist/main.js');
}
