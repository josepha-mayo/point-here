export const revision='sha256:753aa5eeb9d2d48f5130be6486fcd3f680d536ed1d798f68d49df1712a09f1cf';
export const measure='air-sea-co2-flux';
export const stations=Object.freeze({CE02SHSM:'Oregon',CP03ISSM:'New England'});
const idRE=/^[0-9a-f-]{36}$/;
const keys=(o,s)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===s;
export function anchor(station,time){return {revision,measure,station,time};}
export function validateAnchor(a){
 if(!keys(a,'measure,revision,station,time'))throw Error('Invalid reading reference.');
 if(a.revision!==revision)throw Error('This site does not have that data revision.');
 if(a.measure!==measure)throw Error('This site does not support that measurement.');
 if(!Object.hasOwn(stations,a.station)||typeof a.time!=='string'||!/^2017-08-02T(?:[01][0-9]|2[0-3]):00$/.test(a.time))throw Error('No exact reading for that station and time.');
 return a;
}
export function makeQuestion(a,text){return validate({v:1,kind:'question',id:crypto.randomUUID(),anchor:a,text});}
export function makeReply(question, a, text){return validate({v:1,kind:'reply',id:crypto.randomUUID(),parent:question.id,original:question.anchor,anchor:a,text});}
export function validate(p){
 if(!keys(p,p?.kind==='question'?'anchor,id,kind,text,v':'anchor,id,kind,original,parent,text,v')||p.v!==1||!['question','reply'].includes(p.kind)||typeof p.id!=='string'||!idRE.test(p.id)||typeof p.text!=='string'||!p.text.trim()||p.text.length>600)throw Error('This is not a Point Here question or reply.');
 validateAnchor(p.anchor);
 if(p.kind==='reply'){validateAnchor(p.original);if(typeof p.parent!=='string'||!idRE.test(p.parent)||p.parent===p.id)throw Error('Invalid reply thread.');}
 return p;
}
export const encode=p=>btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(validate(p))))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
export function decode(s){if(typeof s!=='string'||!s||s.length>6000||!/^[\w-]+$/.test(s))throw Error('Invalid share link.');let parsed;try{parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))));}catch{throw Error('Invalid share link.');}return validate(parsed);}
const record=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const decimal=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const flux=v=>typeof v==='string'&&decimal.test(v)&&Number.isFinite(Number(v)*4e9);
function checkFlux(v){if(!flux(v))throw Error('Invalid flux value.');}
export function validateChartRows(rows){
 if(!record(rows)||!Object.keys(rows).length)throw Error('Invalid chart readings.');
 for(const [station,series] of Object.entries(rows)){
  if(!Object.hasOwn(stations,station)||!Array.isArray(series)||!series.length)throw Error('Invalid chart series.');
  const seen=new Set();
  for(const pair of series){
   if(!Array.isArray(pair)||pair.length!==2)throw Error('Invalid chart row.');
   const [time,value]=pair;
   validateAnchor(anchor(station,time));checkFlux(value);
   if(seen.has(time))throw Error('Duplicate chart reading.');
   seen.add(time);
  }
 }
 return rows;
}
export function validateReaderRows(rows){
 if(!record(rows)||!Object.keys(rows).length)throw Error('Invalid reader readings.');
 for(const [time,row] of Object.entries(rows)){
  if(!record(row)||!Object.keys(row).length)throw Error('Invalid reader row.');
  for(const [station,value] of Object.entries(row)){validateAnchor(anchor(station,time));checkFlux(value);}
 }
 return rows;
}
export function findChart(rows,a){validateAnchor(a);const matches=Array.isArray(rows?.[a.station])?rows[a.station].filter(pair=>Array.isArray(pair)&&pair[0]===a.time):null;if(matches?.length!==1||matches[0].length!==2||!flux(matches[0][1]))throw Error('The chart cannot locate that exact reading.');return matches[0][1];}
export function findReader(rows,a){validateAnchor(a);const v=rows?.[a.time]?.[a.station];if(!flux(v))throw Error('The reader does not have that exact reading.');return v;}
export const timeOf=a=>a.time.slice(11);
export const label=a=>stations[a.station]+' · '+timeOf(a);
export function direction(v){return Number(v)<0?'Ocean absorbed CO₂':Number(v)>0?'Ocean released CO₂':'No net exchange';}
export function landing(param){
 const input=param.get('reading');if(!input)return null;
 const [station,time,...rest]=input.split(' ');if(rest.length)throw Error('Invalid reading link.');
 return validateAnchor({revision:param.get('revision'),measure,station,time});
}

// Digest of the 47 expected [station, source hour, original value] triples.
// This checks the bundled data for the declared revision, not who hosts it.
const sampleDigest='1a7232390853594cc151b7bc39ef845e7fcf4dcfa9481383bf90cf43b4c18fc9';
export async function checkSampleRevision(rows,side){
 const triples=side==='chart'
  ?Object.entries(rows).flatMap(([s,series])=>series.map(([t,v])=>[s,t,v]))
  :Object.entries(rows).flatMap(([t,row])=>Object.entries(row).map(([s,v])=>[s,t,v]));
 const bytes=new TextEncoder().encode(JSON.stringify(triples.map(triple=>JSON.stringify(triple)).sort()));
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
 if(digest!==sampleDigest)throw Error('Readings do not match this data revision.');
 return rows;
}
