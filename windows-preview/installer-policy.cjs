'use strict';
const path=require('node:path');
const {build}=require('./package.json');
function installerConfig(){return {...build,directories:{output:'installer-release'},artifactName:'Dorothy-Setup-${version}-${arch}.${ext}',win:{...build.win,target:[{target:'nsis',arch:['x64']}]},nsis:{oneClick:false,perMachine:false,allowElevation:false,allowToChangeInstallationDirectory:true,createStartMenuShortcut:true,createDesktopShortcut:true,runAfterFinish:false,deleteAppDataOnUninstall:false,shortcutName:'Dorothy Windows Desktop Preview'},publish:null,npmRebuild:false};}
const buildArgs=cli=>[cli,'--win','nsis','--x64','--config','installer-config.cjs','--publish','never'];
function makeInstallerArgs(dir){
 if(!path.win32.isAbsolute(dir)||/\s/.test(dir)||!/^dorothy-p3-[a-z0-9-]+$/i.test(path.win32.basename(dir)))throw Error('Dedicated CI installer directory required');
 return ['/S','/D='+dir];
}
module.exports={installerConfig,buildArgs,makeInstallerArgs};
