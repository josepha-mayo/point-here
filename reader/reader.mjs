import {landing,anchor,direction,label,stations,timeOf,makeReply,encode,decode,findReader,validateReaderRows,checkSampleRevision} from './protocol.mjs';
import {peer} from './peer.mjs';
const $=id=>document.getElementById(id);
const browseStatus=text=>{$('browse-status').textContent=text;};
function start(rows){
const times=Object.keys(rows).sort();
let selected=anchor('CE02SHSM','2017-08-02T20:00'),question=null,replyTarget=null;
function format(v){return (Number(v)*1e9).toPrecision(3);}
function set(a,{focus=false,announce=false}={}){
 const v=findReader(rows,a);selected=a;browseStatus('');
 $('selected').textContent=label(a);
 $('selected').dataset.station=a.station;$('selected').dataset.time=a.time;
 $('value').textContent=format(v)+' nanomoles per square metre per second. '+direction(v)+'.';
 showReplyTarget();
 for(const tr of $('rows').rows)tr.dataset.active=String(tr.dataset.time===a.time);
 if(focus)$('selected').focus();
 if(announce)$('reading-live').textContent=label(a)+'. '+$('value').textContent;
}
function updateReplyTargetDescription(){
 const text='Reply points to '+label(replyTarget??selected)+'.';
 if($('reply-target').textContent!==text)$('reply-target').textContent=text;
}
function showReplyTarget(){
 updateReplyTargetDescription();
 $('retarget-reply').hidden=!replyTarget||(replyTarget.station===selected.station&&replyTarget.time===selected.time);
}
function status(t){$('status').textContent=t;}
for(const t of times){const tr=document.createElement('tr');tr.dataset.time=t;for(const [i,k] of ['time','CE02SHSM','CP03ISSM'].entries()){const n=document.createElement(i===0?'th':'td');if(i===0){n.scope='row';n.textContent=t.slice(11);}else{const v=rows[t][k];n.textContent=v===undefined?'No reading':format(v)+' · '+(Number(v)<0?'absorption':Number(v)>0?'release':'neutral');}tr.append(n);} $('rows').append(tr);}
function step(delta){const list=times.filter(t=>Object.hasOwn(rows[t],selected.station));const t=list[list.indexOf(selected.time)+delta];if(t){set(anchor(selected.station,t),{announce:true});status('');}else{browseStatus(delta<0?'First available reading for this station.':'Last available reading for this station.');}}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('station').onclick=()=>{const alt=anchor(selected.station==='CE02SHSM'?'CP03ISSM':'CE02SHSM',selected.time);try{set(alt,{announce:true});status('');}catch{browseStatus(stations[alt.station]+' has no reading at '+timeOf(alt)+'. Still showing '+stations[selected.station]+'.');}};
$('jump').onclick=()=>{try{set(question.anchor,{focus:true});status('');}catch(e){status(e.message);}};
$('draft').addEventListener('input',()=>{
 replyTarget=$('draft').value.trim()?(replyTarget??selected):null;
 const hadLink=!$('share').hidden;
 $('share').hidden=true;
 if(hadLink)status('Draft changed. Prepare a new link to share the update.');
 showReplyTarget();
});
$('retarget-reply').onclick=()=>{
 replyTarget=selected;
 $('share').hidden=true;
 status('Target changed. Prepare a new link to share the update.');
 updateReplyTargetDescription();
 $('draft').focus();
 $('retarget-reply').hidden=true;
};
$('prepare').onclick=()=>{try{if(!$('share').hidden){status('Reply link ready.');return;}const p=makeReply(question,replyTarget??selected,$('draft').value.trim());const url=new URL(peer);url.hash='reply='+encode(p);
 $('open-chart').href=url.href;$('share-url').value=url.href;$('share').hidden=false;status('Reply link ready.');
 }catch(e){status(e.message);}};
// Keep drafts local to this tab and attached to the exact question and reply point.
const drafts=new Map();
const draftKey=p=>JSON.stringify([p.id,p.anchor.revision,p.anchor.station,p.anchor.time,p.text]);
$('incoming-jump').onclick=()=>$('thread-heading').focus();
function loadLink(){
 browseStatus('');
 const previousKey=question?draftKey(question):null;
 const restorePrepared=previousKey!==null&&!$('share').hidden;
 if(question){
  const key=previousKey, text=$('draft').value;
  drafts.delete(key);
  if(text)drafts.set(key,{text,selected,replyTarget});
  if(drafts.size>24)drafts.delete(drafts.keys().next().value);
 }
 $('draft').value='';
 const params=new URLSearchParams(location.hash.slice(1));
 question=null;replyTarget=null;$('incoming-jump').hidden=true;$('reading-live').textContent='';$('thread').hidden=true;$('editor').hidden=true;$('share').hidden=true;$('empty').hidden=false;status('');
 try{
  if(params.has('question')){
   const p=decode(params.get('question'));if(p.kind!=='question')throw Error('The reader needs a question link.');
   findReader(rows,p.anchor);question=p;$('incoming').textContent=label(p.anchor);$('question').textContent=p.text;$('empty').hidden=true;$('thread').hidden=false;$('editor').hidden=false;const saved=drafts.get(draftKey(p));$('draft').value=saved?.text??'';replyTarget=saved?.replyTarget??null;set(saved?.selected??p.anchor);$('incoming-jump').hidden=false;
   if(restorePrepared&&draftKey(p)===previousKey){$('share').hidden=false;status('Reply link ready.');}
  }else{const a=landing(params);if(a){set(a);status('Exact reading ready.');}}
 }catch(e){status(e.message);}
}
set(selected);loadLink();window.addEventListener('hashchange',loadLink);

let latestCopy=0;
$('copy-link').addEventListener('click',async()=>{
 const share=$('share'),input=$('share-url'),value=input.value,attempt=++latestCopy;
 const stillCurrent=()=>attempt===latestCopy&&!share.hidden&&input.value===value;
 try{
  await navigator.clipboard.writeText(value);
  if(stillCurrent())status('Link copied.');
 }catch{
  if(!stillCurrent())return;
  input.closest('details').open=true;input.focus();input.select();
  status('Link selected. Copy it from this field.');
 }
});

for(const id of ['prev', 'next', 'station'])$(id).disabled=false;
$('data-load-status').hidden=true;
}
const retry=$('retry-readings'), loadStatus=$('data-load-status');
let loading=false;
async function loadReadings(){
 if(loading)return;
 loading=true;
 retry.setAttribute('aria-disabled','true');
 loadStatus.textContent='Loading the readings…';
 const request=new AbortController();
 const timeout=setTimeout(()=>request.abort(),30_000);
 let rows;
 try{
  const response=await fetch('./readings.json',{signal:request.signal,cache:retry.hidden?'default':'reload'});
  if(!response.ok)throw Error('Data unavailable');
  rows=validateReaderRows(await response.json());
  await checkSampleRevision(rows,'reader');
  findReader(rows,anchor('CE02SHSM','2017-08-02T20:00'));
 }catch{
  loadStatus.textContent='The readings couldn’t load. Try again without leaving this page.';
  retry.hidden=false;
  retry.removeAttribute('aria-disabled');
  loading=false;
  return;
 }finally{clearTimeout(timeout);}
 const shouldRestoreFocus=document.activeElement===retry;
 start(rows);
 retry.hidden=true;
 retry.removeAttribute('aria-disabled');
 if(shouldRestoreFocus)$('selected').focus();
}
retry.onclick=loadReadings;
void loadReadings();
