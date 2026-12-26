'use strict';
// Serializes into the renderer. Do not bypass the upstream navigation: wait for
// actual hydration, use the visible desktop link or open the responsive drawer,
// click the real Settings link and assert the expected no-provider inner panel.
async function navigateSettings({attempts=80,delayMs=150}={}){
 const pause=()=>new Promise(r=>setTimeout(r,delayMs));
 const wait=async (fn,message)=>{for(let i=0;i<attempts;i++){const result=fn();if(result)return result;await pause();}throw Error(message);};
 const visible=element=>element.getClientRects().length>0&&getComputedStyle(element).visibility!=='hidden'&&getComputedStyle(element).display!=='none';
 const findSettings=()=>Array.from(document.querySelectorAll('a[href]')).find(a=>/^\/settings\/?$/.test(a.getAttribute('href')||'')&&visible(a));
 const findMenu=()=>Array.from(document.querySelectorAll('button[aria-label="Toggle menu"]')).find(visible);
 await wait(()=>document.documentElement.getAttribute('data-dorothy-preview-hydrated')==='true','Dashboard hydration timed out');
 if(window.electronAPI)throw Error('Provider bridge must be absent');
 const viewportWidth=window.innerWidth;
 const initial=await wait(()=>{const settings=findSettings();if(settings)return {settings};const menu=findMenu();return menu?{menu}:null;},'Neither the visible Settings link nor mobile menu appeared');
 let settings=initial.settings,mode='sidebar';
 if(!settings){mode='drawer';initial.menu.click();settings=await wait(findSettings,'Mobile drawer opened but no visible Settings link appeared');}
 settings.click();
 await wait(()=>/^\/settings\/?$/.test(location.pathname)&&document.body.innerText.includes('offline UI only')&&document.querySelector('main')?.innerText.includes('Settings are only available in the desktop app'),'Navigation did not render the expected offline Settings panel');
 if(window.electronAPI)throw Error('Provider bridge must be absent');
 return {pathname:location.pathname,mode,viewportWidth};
}
module.exports={navigateSettings};
