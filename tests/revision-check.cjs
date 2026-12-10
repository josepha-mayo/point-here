const {firefox}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const {serve}=require('./serve.cjs');
const {site}=require('./test-origins.cjs');
const assert=require('node:assert/strict');
(async()=>{
 const servers=[await serve('chart',8765),await serve('reader',8766)];let browser;
 try{
  browser=await firefox.launch({headless:true});
  for(const side of ['chart','reader']){
   const p=await browser.newPage({viewport:{width:320,height:780}});
   let changedRemaining=2;
   await p.route('**/readings.json',async route=>{
    const original=await route.fetch(), data=await original.json();
    const wrong=changedRemaining-- > 0;
    if(wrong&&side==='chart')data.CE02SHSM.find(x=>x[0].endsWith('20:00'))[1]='2.20E-08';
    if(wrong&&side==='reader')data['2017-08-02T20:00'].CE02SHSM='2.20E-08';
    if(!wrong&&side==='chart')for(const series of Object.values(data))series.reverse();
    await route.fulfill({response:original,json:Object.fromEntries(Object.entries(data).reverse())});
   });
   await p.goto(site[side]);
   const observed=await p.waitForFunction(({id})=>{
    const r=document.querySelector('#retry-readings'), label=document.querySelector(id);
    return !r.hidden?'retry':(label?.textContent.includes('Oregon · 20:00')&&document.querySelector('#data-load-status').hidden?'accepted':null);
   },{id:side==='chart'?'#readout':'#selected'});
   const outcome=await observed.jsonValue();
   console.log(side,outcome);
   if(outcome==='accepted'){
    assert.match(await p.locator(side==='chart'?'#readout':'#value').textContent(),/released/);
    if(!process.env.BASELINE)throw Error('numerically valid mismatched revision was displayed');
   }else{
    assert.ok(!process.env.BASELINE,'expected baseline to silently accept the wrong reading');
    const read=()=>p.evaluate(async()=>{const {defineExact}=await import('/site-actions.js');return defineExact().execute({station:'CE02SHSM',time:'2017-08-02T20:00'});});
    assert.deepEqual(await read(),{status:'no-exact-reading'});
    await p.locator('#retry-readings').press('Enter');
    await p.waitForFunction(()=>document.querySelector('#data-load-status').hidden);
    assert.match(await p.locator(side==='chart'?'#readout':'#value').textContent(),/-22\.0.*absorbed/);
    const valid=await read();assert.equal(valid.status,'exact');assert.equal(valid.value,'-2.20E-08');
   }
   await p.close();
  }
 }finally{await browser?.close();for(const s of servers)await new Promise(r=>s.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
