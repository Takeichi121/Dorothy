'use strict';
// Read-only original checkout: build in a disposable staging directory, with no backend routes or credentials.
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const stage=fs.mkdtempSync(path.join(__dirname,'.ui-build-'));
try{
 for(const name of ['src','public','package.json','package-lock.json','next.config.ts','postcss.config.mjs','tsconfig.json','tsconfig.base.json','tsconfig.electron-build.json','next-env.d.ts']){
  const source=path.join(root,name);if(fs.existsSync(source))fs.cpSync(source,path.join(stage,name),{recursive:true});
 }
 for(const target of ['src/app/api','src/app/icon.tsx','src/proxy.ts','src/middleware.ts','proxy.ts','middleware.ts']){
  fs.rmSync(path.join(stage,target),{recursive:true,force:true});
 }
 // Label every screen. Original visual layout stays intact, and no Electron bridge is supplied.
 const layout=path.join(stage,'src/app/layout.tsx');
 let content=fs.readFileSync(layout,'utf8');
 const needle='<ClientLayout>{children}</ClientLayout>';
 if(!content.includes(needle))throw Error('Unexpected upstream layout: review exact source');
 content=content.replace(needle,'<div role="status" className="p-2 text-center text-sm bg-amber-100 text-amber-900">Dorothy Windows desktop preview — offline UI only · agent execution disabled</div>'+needle);
 fs.writeFileSync(layout,content);
 // Hydration marker is emitted only by the copied ClientLayout's effect (never static HTML).
 const clientLayout=path.join(stage,'src/components/ClientLayout.tsx');
 let clientSource=fs.readFileSync(clientLayout,'utf8');
 const clientNeedle='  const isMobile = useIsMobile();';
 if(clientSource.split(clientNeedle).length!==2)throw Error('Unexpected responsive layout: review exact source');
 clientSource=clientSource.replace(clientNeedle,clientNeedle+"\n  useEffect(() => { document.documentElement.setAttribute('data-dorothy-preview-hydrated', 'true'); return () => document.documentElement.removeAttribute('data-dorothy-preview-hydrated'); }, []);");
 fs.writeFileSync(clientLayout,clientSource);
 const agents=path.join(stage,'src/app/agents/page.tsx');
 let agentSource=fs.readFileSync(agents,'utf8');
 const condition="if (!hasElectron && typeof window !== 'undefined')";
 if(agentSource.includes(condition)){agentSource=agentSource.replace(condition,'if (!hasElectron)');fs.writeFileSync(agents,agentSource);}
 const nextCli=path.join(root,'node_modules','next','dist','bin','next');
 if(!fs.existsSync(nextCli))throw Error('Run npm ci --ignore-scripts at root first.');
 // Next resolves modules through root checkout; staging is nested within root. Never symlink/copy secrets.
 const result=spawnSync(process.execPath,[nextCli,'build'],{
  cwd:stage,stdio:'inherit',shell:false,env:{...process.env,ELECTRON_BUILD:'1',DOROTHY_WEB_PREVIEW:'1',NEXT_TELEMETRY_DISABLED:'1'}
 });
 if(result.error)throw result.error;
 if(result.status!==0)throw Error('Static ui build failed ('+result.status+')');
 const output=path.join(stage,'out');
 if(!fs.existsSync(path.join(output,'index.html')))throw Error('Missing export');
 if(fs.existsSync(path.join(output,'api')))throw Error('Unexpected API output; abort package');
 // Replace only generated output in Windows preview target, never original sources.
 fs.rmSync(path.join(__dirname,'out'),{recursive:true,force:true});
 fs.cpSync(output,path.join(__dirname,'out'),{recursive:true});
 console.log('Static UI copied to windows-preview/out');
}finally{fs.rmSync(stage,{recursive:true,force:true});}
