import {boot} from './runtime/index.js';
import {peer} from './peer.mjs';
import {anchor,validateAnchor,landing,label,direction} from './protocol.mjs';

const status=document.getElementById('agent-status');
const root=new URL('./',import.meta.url);
try {
 const {engine}=await boot('#agent-ui',{originUrl:root.href,sandboxWorkerUrl:new URL('runtime/sandbox-worker.js',root).href});
 // Expose the vendor splitter's existing keyboard/pointer resize as a
 // labeled value that follows the rendered pane, not a fixed ARIA number.
 const divider=document.querySelector('#agent-ui .ns-split');
 const pane=document.querySelector('#agent-ui .ns-main');
 const rail=document.querySelector('#agent-ui .ns-agents');
 const layout=document.querySelector('#agent-ui .ns-app');
 if(divider&&pane&&rail&&layout){
   pane.id='point-here-agent-chat';
   divider.setAttribute('aria-label','Chat panel width');
   divider.setAttribute('aria-controls',pane.id);
   const agentDetails=layout.closest('details');
   const sync=()=>{
     if(agentDetails&&!agentDetails.open)return;
     const columns=getComputedStyle(layout).gridTemplateColumns.split(/ +/).map(parseFloat);
     if(columns.length!==3||!columns.every(Number.isFinite))return;
     const [left,,right]=columns;
     const width=left+right;
     const value=Math.round(100*left/width);
     divider.setAttribute('aria-valuemin','0');
     divider.setAttribute('aria-valuemax','100');
     divider.setAttribute('aria-valuenow',String(value));
     divider.setAttribute('aria-valuetext',value+'% chat width');
   };
   const watch=new MutationObserver(sync);
   watch.observe(layout,{attributes:true,attributeFilter:['style']});
   agentDetails?.addEventListener('toggle',sync);
   window.addEventListener('resize',sync);
   sync();
 }
 const draftButton=document.getElementById('draft-peer-check');
 const widgetInput=document.getElementById('ns-input');
 const inputBar=document.querySelector('#agent-ui .ns-inputbar');
 let generatedDraft='';
 draftButton.disabled=false;
 draftButton.addEventListener('click',()=>{
   const selection=document.getElementById('readout');
   if(!selection?.dataset.time||widgetInput.disabled||inputBar.dataset.turnActive==='true')return;
   // A shortcut can update its own unchanged suggestion, but not visitor text.
   if(widgetInput.value.trim()&&widgetInput.value!==generatedDraft){
     status.textContent='Your existing draft was kept. Clear it to draft a check for this reading.';
     widgetInput.focus();
     return;
   }
   const {station,time}=validateAnchor(anchor(selection.dataset.station,selection.dataset.time));
   generatedDraft='Check the other site. For '+station+' at '+time+', first call website_resolve_exact_reading with the station and time. Then call point_here_reader with request exactly '+station+' '+time+'. Use both results to confirm the reading.';
   widgetInput.value=generatedDraft;
   widgetInput.dispatchEvent(new Event('input',{bubbles:true}));
   status.textContent=engine.byokKey&&engine.byokKey!=='demo'
     ? 'Draft ready. Review it, then choose Send.'
     : 'Draft ready. Set up a model in AI model settings before sending.';
   widgetInput.focus();
 });
 const proof=document.getElementById('peer-evidence');
 let peerAllowed=false;
 new MutationObserver(()=>{
   if(inputBar.dataset.turnActive==='true'){
     peerAllowed=false;
     proof.hidden=true;
   }else if(peerAllowed){
     status.textContent=proof.hidden
       ? 'No verified reading came back from the other site. The chat answer may use only this site’s reading.'
       : 'Verified reading received. Open the exact reading on the other site.';
   }
 }).observe(inputBar,{attributes:true,attributeFilter:['data-turn-active']});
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
       peerAllowed=false;
       status.textContent='The peer was not contacted. Send only a public station code and source hour.';
       return Promise.resolve('decline');
     }
   }
   return requestConsent(info).then(decision=>{
     if(info.kind==='network'&&decision==='decline'){
       peerAllowed=false;
       status.textContent='Peer check declined. The other site was not contacted.';
     }else if(info.kind==='network'){
       peerAllowed=true;
       status.textContent='Peer check allowed. Only the public station code and source hour are shared with the other site.';
     }
     return decision;
   });
 };
 status.textContent='Select a tool-capable model under AI settings. The review above works without a key.';
}catch(e){status.textContent='The agent panel could not start. The review above is still available.';console.warn(e);}
