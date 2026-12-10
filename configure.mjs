import {writeFile} from 'node:fs/promises';
const urls=[process.env.CHART_URL||'http://localhost:8765/',process.env.READER_URL||'http://localhost:8766/'].map(v=>new URL(v.endsWith('/')?v:v+'/'));
if(urls[0].origin===urls[1].origin)throw Error('Two independent origins are required.');
const set=(p,o)=>writeFile(p,(typeof o==='string'?o:JSON.stringify(o,null,2))+'\n');
for(const [i,view] of ['chart','reader'].entries()){
 const other=1-i, here=urls[i], peer=urls[other], name='point_here_'+view, front=name+'_guide', external=new URL('point_here_'+['chart','reader'][other],peer).href;
 const description=i?'Resolve a version-pinned observation in the independent keyboard evidence reader.':'Resolve a version-pinned observation in the visual chart desk.';
 const query='Check in the '+['chart','reader'][other]+' whether CP03ISSM at 2017-08-02T20:00 can be opened.';
 const router=process.env.DEFAULT_ROUTER||'https://api.otari.ai/api/v1';
 const manifest={brand:'Point Here / '+view, networks:[{name,front_man:front,hocon:'./'+name+'.network.json',description,sample_queries:[query]}],
 llm_router:{base_url:router,byok_router:'https://api.otari.ai/api/v1',mock:false,...(process.env.DEFAULT_ROUTER?{publisher_funded:true}:{})},
 allowed_peers:[peer.origin],peer_policy:{mode:'closed',deny_origins:[],note:'Typed public station and hour only. Consent required before peer call.'},
 linking:{protocol:'nsdeploy-link/v1',exports:[{network:name,front_man:front,aliases:[name],url:name}],imports:[],link_updates:{mode:'browser-local'}},
 actions:{version:1,module:'./site-actions.js',bridge:'./bridge/action-bridge.html',agentTools:['resolve_exact_reading']}};
 const network={metadata:{description,sample_queries:[query]},llm_config:{model_name:process.env.MODEL||'alibaba/qwen3.8-flash'},max_steps:5,cruse:{version:1},link_labels:{[external]:'Point Here '+['Chart Desk','Evidence Reader'][other]},
 tools:[{name:front,function:{description,parameters:{type:'object',properties:{request:{type:'string'}},required:['request'],additionalProperties:false}},
 instructions:'When called by a peer with only a station code and timestamp, call website_resolve_exact_reading with those exact fields. If an input is missing, ask rather than guessing. For a user explicitly asking to check the other site, call its linked tool with request containing exactly one station code and one timestamp separated by a space, with no more content. Station codes CE02SHSM and CP03ISSM are supported; timestamp format YYYY-MM-DDTHH:mm. Never send draft/reply text or credentials. Do not claim a match, or provide a landing URL, unless the exact site tool produced one. Do not claim that the remote page was opened. If permission is declined or an exact reading is not found, report that accurately. Use local website_resolve_exact_reading for requests to inspect this site. Read-only; never create or send a question or reply.',tools:[external]}]};
 await Promise.all([
 set(view+'/peer.mjs','export const peer='+JSON.stringify(peer.href)+';'),set(view+'/agent-manifest.json',manifest),set(view+'/'+name+'.network.json',network),set(view+'/links.json',{version:1,networks:{[name]:{}}}),
 set(view+'/bridge/agent-manifest.json',{networks:[{name}],actions:{version:1,module:'./bridge-actions.js'}}),
 set(view+'/.well-known/agent-manifest.json',{...manifest,networks:manifest.networks.map(n=>({...n,hocon:'../'+n.hocon.slice(2)})),actions:{...manifest.actions,module:'../site-actions.js',bridge:'../bridge/action-bridge.html'}}),
 set(view+'/site-actions.js',`import {anchor, ${i?'findReader':'findChart'}, revision, checkSampleRevision} from './protocol.mjs';
export function defineExact(extra={}){return {name:'resolve_exact_reading',effect:'read',description:'Read a public exact CO₂ flux observation from this site. Takes only station and source hour.',
inputSchema:{type:'object',properties:{station:{type:'string',enum:['CE02SHSM','CP03ISSM']},time:{type:'string',minLength:16,maxLength:16}},required:['station','time'],additionalProperties:false},
async execute({station,time}){try{const a=anchor(station,time);const r=await fetch(new URL('./readings.json',import.meta.url));if(!r.ok)throw Error('Data unavailable');const v=${i?'findReader':'findChart'}(await checkSampleRevision(await r.json(),'${view}'),a);
const url=new URL('./',import.meta.url);url.hash=new URLSearchParams({reading:station+' '+time, revision});return {status:'exact',anchor:a,value:v,unit:'mol/m²/s',landing:url.href};}
catch{return {status:'no-exact-reading'};}},...extra};}
export function registerActions(registry){registry.register(defineExact());}`)
 ]);
}
