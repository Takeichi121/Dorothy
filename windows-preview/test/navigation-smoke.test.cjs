'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {navigateSettings}=require('../navigation-smoke.cjs');

// Exercise the actual closure serialized into Electron's isolated renderer.
function fixture({width=1440,hydrated=true,missing=false,wrongPanel=false,bridge=false}={}){
 let drawer=false, toggles=0, clicked=0, navigation=false;
 const location={pathname:'/'};
 const rects=visible=>visible?[{width:100,height:30}]:[];
 function control({visible,onClick,href,label,text}){return {getClientRects:()=>rects(visible()),getAttribute:n=>n==='href'?href:n==='aria-label'?label:null,click:onClick,textContent:text||''};}
 const desktop=control({visible:()=>width>=1024&&!missing&&!navigation,href:'/settings/',onClick:()=>goto()});
 const mobile=control({visible:()=>width<1024&&drawer&&!missing&&!navigation,href:'/settings/',onClick:()=>goto()});
 const toggle=control({visible:()=>width<1024&&!navigation,label:'Toggle menu',onClick:()=>{toggles++;drawer=!drawer;}});
 const panel={innerText:'Failed to load settings\nSettings are only available in the desktop app'};
 function goto(){clicked++;navigation=true;location.pathname='/settings/';}
 const document={documentElement:{getAttribute:key=>key==='data-dorothy-preview-hydrated'&&hydrated?'true':null},body:{innerText:'Dorothy Windows desktop preview — offline UI only'},querySelectorAll:selector=>selector==='a[href]'?[desktop,mobile]:selector==='button[aria-label="Toggle menu"]'?[toggle]:[],querySelector:selector=>selector==='main'&&navigation&&!wrongPanel?panel:null};
 const window={innerWidth:width,electronAPI:bridge?{}:undefined};
 const result=vm.runInNewContext('('+navigateSettings.toString()+')({attempts:4,delayMs:0})',{document,window,location,getComputedStyle:()=>({visibility:'visible',display:'block'}),setTimeout});
 return {result,stats:()=>({toggles,clicked})};
}
for(const width of [1440,1024,1023,900,390])test('viewport '+width+' clicks actual visible Settings link',async()=>{
 const {result,stats}=fixture({width});const data=await result;assert.equal(data.pathname,'/settings/');assert.equal(data.viewportWidth,width);assert.equal(data.mode,width<1024?'drawer':'sidebar');assert.deepEqual(stats(),{toggles:width<1024?1:0,clicked:1});
});
for(const [name,input,pattern] of [['unhydrated',{hydrated:false},/hydration/],['missing Settings',{width:900,missing:true},/visible Settings link/],['wrong panel',{wrongPanel:true},/offline Settings panel/],['provider available',{bridge:true},/Provider bridge/]])test('rejects '+name,async()=>{
 const {result}=fixture(input);await assert.rejects(result,pattern);
});
