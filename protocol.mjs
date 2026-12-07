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
export function decode(s){if(typeof s!=='string'||!s||s.length>6000||!/^[\w-]+$/.test(s))throw Error('Invalid share link.');try{return validate(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0)))));}catch(e){if(e instanceof SyntaxError||e instanceof DOMException)throw Error('Invalid share link.');throw e;}}
export function findChart(rows,a){validateAnchor(a);const matches=rows[a.station]?.filter(([t])=>t===a.time);if(matches?.length!==1)throw Error('The chart cannot locate that exact reading.');return matches[0][1];}
export function findReader(rows,a){validateAnchor(a);const v=rows[a.time]?.[a.station];if(typeof v!=='string'||!Number.isFinite(Number(v)))throw Error('The reader does not have that exact reading.');return v;}
export const timeOf=a=>a.time.slice(11);
export const label=a=>stations[a.station]+' · '+timeOf(a);
export function direction(v){return Number(v)<0?'Ocean absorbed CO₂':Number(v)>0?'Ocean released CO₂':'No net exchange';}
export function landing(param){
 const input=param.get('reading');if(!input)return null;
 const [station,time,...rest]=input.split(' ');if(rest.length)throw Error('Invalid reading link.');
 return validateAnchor({revision:param.get('revision'),measure,station,time});
}
