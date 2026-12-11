import {landing,anchor,direction,label,stations,timeOf,makeQuestion,encode,decode,findChart,validateChartRows,checkSampleRevision} from './protocol.mjs';
import {peer} from './peer.mjs';
const $=id=>document.getElementById(id);
const browseStatus=text=>{$('browse-status').textContent=text;};
function start(rows){
let current=anchor('CE02SHSM','2017-08-02T20:00'), received=null, questionTarget=null;
const svgNS='http://www.w3.org/2000/svg';
const node=(tag,attrs={},content='')=>{const e=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(content)e.textContent=content;return e;};
function select(a,{announce=false}={}){
 browseStatus('');closeStationPicker();current=a;draw();showQuestionTarget();
 if(announce){
  const value=findChart(rows,a);
  $('reading-live').textContent=label(a)+'. '+format(value)+' nanomoles per square metre per second. '+direction(value)+'.';
 }
}
const status=(text)=>{$('status').textContent=text;};
const format=v=>(Number(v)*1e9).toPrecision(3);
const readingSummary=(a,v)=>label(a)+' · '+format(v)+' nmol/m²/s · '+direction(v);
const sameReading=(a,b)=>a.station===b.station&&a.time===b.time;
const picker=$('station-picker');
function closeStationPicker(){picker.hidden=true;picker.replaceChildren();}
function chooseReading(choices,hour=null){
 picker.setAttribute('aria-label',hour?'Choose a station at '+hour:'Choose an exact reading');
 const heading=document.createElement('p');
 heading.textContent=hour?'These marks overlap. Choose a reading at '+hour+'.':'That tap was between hours. Choose the exact reading.';
 const controls=document.createElement('div');controls.className='controls';
 for(const [a,value] of choices){
  const b=document.createElement('button');b.type='button';
  b.textContent=(hour?stations[a.station]:label(a))+' · '+format(value)+' nmol/m²/s';
  b.addEventListener('click',()=>{select(a);status('');$('readout').focus({preventScroll:true});});
  controls.append(b);
 }
 if(!hour){
  const keep=document.createElement('button');keep.type='button';keep.textContent='Keep current reading';
  keep.addEventListener('click',()=>{closeStationPicker();$('readout').focus({preventScroll:true});});
  controls.append(keep);
 }
 picker.replaceChildren(heading,controls);picker.hidden=false;controls.firstChild.focus();
}
function chooseStation(t,choices){
 chooseReading(choices.map(([station,value])=>[anchor(station,t),value]),timeOf({time:t}));
}
picker.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closeStationPicker();$('graphic').focus({preventScroll:true});}});

function draw(){
 const values=Object.values(rows).flat().map(([,v])=>Number(v)*1e9);
 let lo=Math.floor(Math.min(...values)/100)*100, hi=Math.ceil(Math.max(...values)/100)*100;
 if(hi===lo){const margin=Math.max(100,Math.abs(lo)*0.01);lo-=margin;hi+=margin;}
 const X=t=>65+Number(t.slice(11,13))/23*510,Y=v=>32+(hi-Number(v))/(hi-lo)*207;
 const byTime=new Map(),touchMarks=[];
 for(const [station,points] of Object.entries(rows))for(const [t,v] of points){
  if(!byTime.has(t))byTime.set(t,[]);
  byTime.get(t).push([station,v]);
 }
 const svg=node('svg',{viewBox:'0 0 600 293',role:'group','aria-label':'Interactive chart of hourly carbon dioxide flux in Oregon and New England'});
 svg.append(node('text',{x:65,y:18},'CO₂ flux (nmol/m²/s)'));
 const tickStep=Math.max(100,Math.ceil((hi-lo)/1200)*100);
 for(let tick=0;tick<=12;tick++){const y=lo+tick*tickStep;if(y>hi)break;svg.append(node('line',{x1:64,x2:575,y1:Y(y),y2:Y(y),stroke:y===0?'#8199a9':'#304155','stroke-dasharray':y===0?'5 4':'none'}),node('text',{x:55,y:Y(y)+5,'text-anchor':'end'},String(y)));}
 for(const h of [0,6,12,18,23]){const s=String(h).padStart(2,'0')+':00';svg.append(node('text',{x:X('2017-08-02T'+s),y:265,'text-anchor':'middle'},s));}
 for(const [station,points] of Object.entries(rows)){
 const color=station==='CE02SHSM'?'#70efd0':'#fabb74';
 let d='',prior=-2;
 for(const [t,v] of points){const hour=Number(t.slice(11,13));d+=(hour===prior+1?'L':'M')+X(t)+','+Y(Number(v)*1e9)+' ';prior=hour;}
 svg.append(node('path',{d,fill:'none',stroke:color,'stroke-width':2.2,'stroke-dasharray':station==='CP03ISSM'?'4 3':'none'}));
 for(const [t,v] of points){
 const a=anchor(station,t), active=t===current.time&&station===current.station, orig=received?.original.time===t&&received.original.station===station, answer=received?.anchor.time===t&&received.anchor.station===station;
 if(active||orig||answer)svg.append(node('circle',{cx:X(t),cy:Y(Number(v)*1e9),r:answer?11:8,fill:'none','pointer-events':'none',stroke:answer?'#9dcaff':color,'stroke-width':2}));
 const px=X(t),py=Y(Number(v)*1e9),size=active?5:4;
 const mark=station==='CP03ISSM'?node('rect',{x:px-size,y:py-size,width:size*2,height:size*2,rx:1,fill:color,class:'mark'}):node('circle',{cx:px,cy:py,r:size,fill:color,class:'mark'});
 mark.append(node('title',{},label(a)+' · '+direction(v)));mark.addEventListener('click',()=>{const peers=byTime.get(t);
  // A selected mark grows to 5 SVG units; a neighbouring mark is 4.
  if(peers.length===2&&Math.abs(Y(Number(peers[0][1])*1e9)-Y(Number(peers[1][1])*1e9))<=9){chooseStation(t,peers);return;}
  select(a,{announce:true});status('');});svg.append(mark);touchMarks.push({mark,a});
 }}
 // Touch can land between the small rendered marks at phone widths.
 // Recover nearby marks and ask which reading when the tap spans hours.
 let touchUp=null;
 svg.addEventListener('pointerdown',()=>{touchUp=null;},{capture:true});
 svg.addEventListener('pointercancel',()=>{touchUp=null;},{capture:true});
 svg.addEventListener('pointerup',event=>{
  if(event.pointerType==='touch')touchUp={x:event.clientX,y:event.clientY,t:event.timeStamp};
 },{capture:true});
 svg.addEventListener('click',event=>{
  const tap=touchUp;touchUp=null;
  // Some WebKit versions label the click following a touch as mouse.
  const paired=event.detail>0&&tap&&event.timeStamp>=tap.t&&event.timeStamp-tap.t<=750&&Math.hypot(event.clientX-tap.x,event.clientY-tap.y)<=16;
  if((event.pointerType!=='touch'&&!paired)||!(['svg','line','path'].includes(event.target.localName)||event.target.classList.contains('mark')))return;
  const {x,y}=paired?tap:{x:event.clientX,y:event.clientY};
  const nearby=touchMarks.map(({mark,a})=>{
   const box=mark.getBoundingClientRect(),dx=Math.abs(x-(box.left+box.right)/2);
   return {a,dx,distance:Math.hypot(dx,y-(box.top+box.bottom)/2)};
  }).filter(({distance})=>distance<=8).sort((x,y)=>x.dx-y.dx||x.distance-y.distance);
  if(!nearby.length)return;
  if(nearby.some(({a})=>a.time!==nearby[0].a.time)){
   event.stopPropagation();
   chooseReading(nearby.map(({a})=>a).sort((a,b)=>a.time.localeCompare(b.time)||a.station.localeCompare(b.station)).map(a=>[a,findChart(rows,a)]));
   return;
  }
  const sameHour=nearby;
  if(sameHour.length>1){event.stopPropagation();chooseStation(sameHour[0].a.time,byTime.get(sameHour[0].a.time));}
  else if(!event.target.classList.contains('mark')){select(sameHour[0].a,{announce:true});status('');}
 },{capture:true});
 $('graphic').replaceChildren(svg);
 const v=findChart(rows,current);$('readout').textContent=readingSummary(current,v);
 $('readout').dataset.station=current.station;$('readout').dataset.time=current.time;
 for(const b of $('received').querySelectorAll('button[data-station]'))b.setAttribute('aria-pressed',String(sameReading(current,b.dataset)));
}
function step(delta){const rr=rows[current.station],i=rr.findIndex(([t])=>t===current.time);const hit=rr[i+delta];if(hit){select(anchor(current.station,hit[0]),{announce:true});status('');}else{browseStatus(delta<0?'First available reading for this station.':'Last available reading for this station.');}}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('station').onclick=()=>{const alt=anchor(Object.keys(stations).find(k=>k!==current.station),current.time);try{findChart(rows,alt);select(alt,{announce:true});status('');}catch{browseStatus(stations[alt.station]+' has no reading at '+timeOf(alt)+'. Still showing '+stations[current.station]+'.');}};
function updateQuestionTargetDescription(){
 const description='Question points to '+label(questionTarget??current)+'.';
 if($('question-target').textContent!==description)$('question-target').textContent=description;
}
function showQuestionTarget(){
 updateQuestionTargetDescription();
 $('retarget-question').hidden=!questionTarget||sameReading(questionTarget,current);
}
$('draft').addEventListener('input',()=>{
 questionTarget=$('draft').value.trim()?(questionTarget??current):null;
 const hadLink=!$('share').hidden;
 $('share').hidden=true;
 if(hadLink)status('Draft changed. Prepare a new link to share the update.');
 showQuestionTarget();
});
$('retarget-question').onclick=()=>{
 questionTarget=current;
 $('share').hidden=true;
 status('Target changed. Prepare a new link to share the update.');
 updateQuestionTargetDescription();
 $('draft').focus();
 $('retarget-question').hidden=true;
};
const sampleText='Can you check New England at the same hour?';
$('sample').onclick=()=>{
 const draft=$('draft');
 if(draft.value.trim()&&draft.value.trim()!==sampleText){status('Your question is still here. Clear it first to load the sample.');return;}
 const sampleAnchor=anchor('CE02SHSM','2017-08-02T20:00');
 const reuse=!$('share').hidden&&draft.value.trim()===sampleText&&sameReading(questionTarget??current,sampleAnchor);
 select(sampleAnchor);
 if(reuse){status('Handoff ready.');return;}
 draft.value=sampleText;
 questionTarget=current;
 showQuestionTarget();
 $('share').hidden=true;
 status('Sample loaded on Oregon at 20:00. Prepare the handoff to open it in the reader.');
};
$('prepare').onclick=()=>{try{
 if(!$('share').hidden){status('Handoff ready.');return;}
 const p=makeQuestion(questionTarget??current,$('draft').value.trim());const link=new URL(peer);link.hash='question='+encode(p);$('share-url').value=link.href;$('open-reader').href=link.href;$('share').hidden=false;status('Handoff ready.');
 }catch(e){status(e.message);}};
$('incoming-jump').onclick=()=>$('received-heading')?.focus();
function restore(){
 browseStatus('');
 const params=new URLSearchParams(location.hash.slice(1)), value=params.get('reply');received=null;$('incoming-jump').hidden=true;closeStationPicker();$('reading-live').textContent='';$('received').replaceChildren();$('received').hidden=true;status('');draw();
 try{if(!value){const a=landing(params);if(a){findChart(rows,a);select(a);status('Exact reading ready.');}return;}const p=decode(value);if(p.kind!=='reply')throw Error('The chart needs a reply link.');const origin=findChart(rows,p.original), answer=findChart(rows,p.anchor);received=p;select(p.anchor);
 const heading=document.createElement('h3');heading.id='received-heading';heading.tabIndex=-1;heading.textContent='Reply received';
 const evidence=(prefix,a,v)=>{const n=document.createElement('p');n.textContent=prefix+': '+readingSummary(a,v);return n;};
 const replyText=document.createElement('blockquote');replyText.textContent=p.text;
 const children=[heading,evidence('Original',p.original,origin),evidence('Reply points to',p.anchor,answer),replyText];
 const controls=document.createElement('div');controls.className='controls';controls.setAttribute('role','group');controls.setAttribute('aria-label','Locate readings on chart');
 const locate=(text,a)=>{const button=document.createElement('button');button.type='button';button.textContent=text;button.dataset.station=a.station;button.dataset.time=a.time;button.setAttribute('aria-pressed',String(sameReading(current,a)));
  button.addEventListener('click',()=>{select(a,{announce:true});status('');});return button;};
 if(sameReading(p.original,p.anchor)){controls.append(locate('Select shared reading',p.anchor));}
 else{controls.append(locate('Select original reading',p.original),locate('Select reply reading',p.anchor));}
 $('received').replaceChildren(...children,controls);$('received').hidden=false;$('incoming-jump').hidden=false;
 }catch(e){$('share').hidden=true;status(e.message);}
}
restore();if($('draft').value.trim())questionTarget=current;showQuestionTarget();window.addEventListener('hashchange',restore);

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

for(const id of ['prev', 'next', 'station', 'prepare', 'sample'])$(id).disabled=false;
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
  rows=validateChartRows(await response.json());
  await checkSampleRevision(rows,'chart');
  findChart(rows,anchor('CE02SHSM','2017-08-02T20:00'));
  // The data file's row order is not part of a reading's identity.
  rows=Object.fromEntries(Object.entries(rows).map(([station,series])=>[
   station,series.slice().sort(([left],[right])=>left<right?-1:left>right?1:0)
  ]));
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
 if(shouldRestoreFocus)$('readout').focus();
}
retry.onclick=loadReadings;
void loadReadings();
