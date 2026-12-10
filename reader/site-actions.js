import {anchor, findReader, revision, checkSampleRevision} from './protocol.mjs';
export function defineExact(extra={}){return {name:'resolve_exact_reading',effect:'read',description:'Read a public exact CO₂ flux observation from this site. Takes only station and source hour.',
inputSchema:{type:'object',properties:{station:{type:'string',enum:['CE02SHSM','CP03ISSM']},time:{type:'string',minLength:16,maxLength:16}},required:['station','time'],additionalProperties:false},
async execute({station,time}){try{const a=anchor(station,time);const r=await fetch(new URL('./readings.json',import.meta.url));if(!r.ok)throw Error('Data unavailable');const v=findReader(await checkSampleRevision(await r.json(),'reader'),a);
const url=new URL('./',import.meta.url);url.hash=new URLSearchParams({reading:station+' '+time, revision});return {status:'exact',anchor:a,value:v,unit:'mol/m²/s',landing:url.href};}
catch{return {status:'no-exact-reading'};}},...extra};}
export function registerActions(registry){registry.register(defineExact());}
