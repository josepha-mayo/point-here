import {cp,mkdir,readdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {dirname,join,resolve} from 'node:path';

const source=dirname(fileURLToPath(import.meta.url));
const out=resolve(process.argv[2]??'preview/staged');
const input=(name)=>{
 const value=process.env[name]||'';
 const url=new URL(value);
 if(url.protocol!=='https:'||url.pathname!=='/'||url.search||url.hash||url.username||url.password)throw Error(name+' must be a bare HTTPS origin.');
 return url.origin;
};
const sites={chart:input('CHART_URL'),reader:input('READER_URL')};
if(sites.chart===sites.reader)throw Error('Chart and reader must have distinct origins.');
if(process.env.DEFAULT_ROUTER)throw Error('Keep the release visitor-key mode until a separately approved public provider is verified.');

await mkdir(out,{recursive:true});
if((await readdir(out)).length)throw Error('Choose an empty staging directory. This command never replaces a build.');
for(const site of Object.keys(sites))await cp(join(source,site),join(out,site),{recursive:true,force:false,errorOnExist:true});

await writeFile(join(out,'configure.mjs'),await readFile(join(source,'configure.mjs')));
try{
 execFileSync(process.execPath,['configure.mjs'],{cwd:out,env:{...process.env,CHART_URL:sites.chart,READER_URL:sites.reader,MODEL:process.env.MODEL||'alibaba/qwen3.8-flash'}});
}finally{
 const {unlink}=await import('node:fs/promises');
 await unlink(join(out,'configure.mjs'));
}
async function list(dir){
 const found=[];
 for(const entry of await readdir(dir,{withFileTypes:true})){
  if(entry.isDirectory())found.push(...await list(join(dir,entry.name)));
  else if(entry.isFile())found.push(join(dir,entry.name));
  else throw Error('Unexpected non-file in stage: '+entry.name);
 }
 return found.sort();
}
const assets={};
for(const [site,origin] of Object.entries(sites)){
 const siteDir=join(out,site);
 const files=(await list(siteDir)).map(p=>p.slice(siteDir.length+1));
 const m=JSON.parse(await readFile(join(siteDir,'agent-manifest.json')));
 const current=m.networks[0];
 const check=[current.hocon,m.actions.bridge,m.actions.module].map(p=>p.replace(/^\.\//,''));
 if(check.some(f=>!files.includes(f))||!files.includes('.well-known/agent-manifest.json'))throw Error('A declared artifact is missing.');
 const peerOrigin=sites[site==='chart'?'reader':'chart'];
 if(m.allowed_peers[0]!==peerOrigin||m.llm_router.publisher_funded===true||m.llm_router.mock!==false)throw Error('Unexpected release policy.');
 assets[site]={origin,peer:peerOrigin,paths:[]};
 for(const f of files){
  const bytes=await readFile(join(siteDir,f));
  assets[site].paths.push({file:f,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
 }
}
await writeFile(join(out,'release-checksums.json'),JSON.stringify({assets},null,2)+'\n');
console.log(JSON.stringify({out,sites,publicChanges:false,files:Object.values(assets).map(x=>x.paths.length)}));
