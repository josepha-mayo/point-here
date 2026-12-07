import {boot} from './runtime/index.js';
import {peer} from './peer.mjs';
import {anchor,validateAnchor,landing,label,direction} from './protocol.mjs';

const status=document.getElementById('agent-status');
const root=new URL('./',import.meta.url);
try {
 const {engine}=await boot('#agent-ui',{originUrl:root.href,sandboxWorkerUrl:new URL('runtime/sandbox-worker.js',root).href});
 const draftButton=document.getElementById('draft-peer-check');
 const widgetInput=document.getElementById('ns-input');
 draftButton.disabled=false;
 draftButton.addEventListener('click',()=>{
   const selection=document.getElementById('selected');
   if(!selection?.dataset.time||widgetInput.disabled)return;
   const {station,time}=validateAnchor(anchor(selection.dataset.station,selection.dataset.time));
   widgetInput.value='Check the other site. For '+station+' at '+time+', first call website_resolve_exact_reading with the station and time. Then call point_here_chart with request exactly '+station+' '+time+'. Use both results to confirm the reading.';
   widgetInput.dispatchEvent(new Event('input',{bubbles:true}));
   widgetInput.focus();
 });
 const proof=document.getElementById('peer-evidence');
 const inputBar=document.querySelector('#agent-ui .ns-inputbar');
 new MutationObserver(()=>{if(inputBar.dataset.turnActive==='true')proof.hidden=true;})
   .observe(inputBar,{attributes:true,attributeFilter:['data-turn-active']});
 const execute=engine.actions.execute.bind(engine.actions);
 engine.actions.execute=async (...args)=>{
   const receipts=await execute(...args);
   for(const r of receipts??[]){
     try{
       const v=r.result, dest=new URL(v.landing);
       if(r.status!=='succeeded'||v.status!=='exact'||dest.origin!==new URL(peer).origin)continue;
       if(dest.pathname!==new URL(peer).pathname||dest.search||dest.username||dest.password)continue;
       const params=new URLSearchParams(dest.hash.slice(1));
       if([...params.keys()].sort().join(',')!=='reading,revision')continue;
       const a=validateAnchor(v.anchor), target=landing(params);
       if(target?.station!==a.station||target.time!==a.time||typeof v.value!=='string'||!v.value.trim()||!Number.isFinite(Number(v.value))||v.unit!=='mol/m²/s')continue;
       document.getElementById('peer-proof').textContent=label(a)+' · '+(Number(v.value)*1e9).toPrecision(3)+' nanomoles per square metre per second. '+direction(v.value)+'.';
       document.getElementById('peer-landing').href=dest.href;
       proof.hidden=false;
     }catch{ /* Ignore incomplete receipts; model prose never creates a verified link. */ }
   }
   return receipts;
 };
 const requestConsent=engine.requestConsent.bind(engine);
 // Check every request, even when the visitor previously allowed this peer.
 // Only the two public fields may cross from the caller to the peer network.
 engine.requestConsent=(info)=>{
   if(info.kind==='network'){
     proof.hidden=true;
     const fields=typeof info.requestText==='string'?info.requestText.split(' '):[];
     try{
       if(info.peerOrigin!==new URL(peer).host||fields.length!==2)throw Error('Not a public reading request');
       validateAnchor(anchor(...fields));
     }catch{
       status.textContent='The peer was not contacted. Send only a public station code and source hour.';
       return Promise.resolve('decline');
     }
   }
   return requestConsent(info).then(decision=>{
     if(info.kind==='network'&&decision==='decline'){
       status.textContent='Peer check declined. The other site was not contacted.';
     }else if(info.kind==='network'){
       status.textContent='Peer check allowed. Only the public station code and source hour are shared with the other site.';
     }
     return decision;
   });
 };
 status.textContent='Select a tool-capable model under AI settings. The review above works without a key.';
}catch(e){status.textContent='The agent panel could not start. The review above is still available.';console.warn(e);}
