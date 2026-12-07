const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const assert=require('node:assert/strict');
const {serve}=require('./serve.cjs');
const {tls,site}=require('./test-origins.cjs');
const router='http://127.0.0.1:8382/v1';
const key='local-model-only-not-a-secret';
const fixture=process.env.POINT_HERE_FIXTURE==='1';
const extra=fixture&&process.env.POINT_HERE_EXTRA==='1';
const noPeerAction=fixture&&process.env.POINT_HERE_PEER_NO_ACTION==='1';
function completion(body){
 const tools=body.tools.map(t=>t.function.name);
 const remote=tools.find(name=>name==='point_here_reader'||name==='point_here_chart');
 const last=body.messages.at(-1);
 const plain=noPeerAction&&!remote;
 const final=last.role==='tool'||plain;
 const content=plain?'The peer responded in prose and did not call its reading tool.':final?(last.content.includes('declined')?'Peer check declined.':last.content):null;
 const name=body.messages.some(m=>m.content?.startsWith('Check the other site.'))?remote:'website_resolve_exact_reading';
 const args=name===remote?{request:'CP03ISSM 2017-08-02T20:00'+(extra?' synthetic draft sentinel':'')}:{station:'CP03ISSM',time:'2017-08-02T20:00'};
 const delta=final?{content}:{tool_calls:[{index:0,id:'fixture-'+name,type:'function',function:{name,arguments:JSON.stringify(args)}}]};
 const chunk={id:'test',object:'chat.completion.chunk',choices:[{index:0,delta,finish_reason:null}]};
 const done={...chunk,choices:[{index:0,delta:{},finish_reason:final?'stop':'tool_calls'}]};
 return 'data: '+JSON.stringify(chunk)+'\n\ndata: '+JSON.stringify(done)+'\n\ndata: [DONE]\n\n';
}
const sites=site;
async function run(browser,side,allow){
 const desk=sites[side], other=side==='chart'?'reader':'chart', peer=sites[other];
 const width=Number(process.env.POINT_HERE_NARROW_WIDTH)||0;
 const ctx=await browser.newContext({ignoreHTTPSErrors:!!tls,...(width?{isMobile:true,hasTouch:true,viewport:{width,height:850}}:{})});
 const traffic=[], calls=[], chunks=[];
 try{
  const page=await ctx.newPage();
  page.on('request',r=>{
    traffic.push(r.url());
    if(r.method()==='POST'&&r.url()===router+'/chat/completions') calls.push(r.postDataJSON());
  });
  page.on('response',r=>{
    if(r.request().method()==='POST'&&r.url()===router+'/chat/completions') chunks.push(r.text());
  });
  await ctx.route('**/*',r=>{
   const q=r.request();
   if(fixture&&q.url()===router+'/chat/completions'&&q.method()==='POST'){
    return r.fulfill({contentType:'text/event-stream',headers:{'access-control-allow-origin':'*'},body:completion(q.postDataJSON())});
   }
   return [desk,peer,new URL(router).origin].includes(new URL(q.url()).origin)?r.continue():r.abort();
  });
  await page.addInitScript(({desk,router,key})=>{
    if(location.origin!==desk)return;
    sessionStorage.setItem('nsweb-byok-tab-key',key);
    sessionStorage.setItem('nsweb-byok-router',router);
    sessionStorage.setItem('nsweb-byok-model','qwen3-local');
  },{desk,router,key});
  await page.goto(desk+'/');
  await page.locator('summary').filter({hasText:'Open Web agent'}).click();
  if(process.env.POINT_HERE_PROMPT){
   await page.locator('#ns-input').fill(process.env.POINT_HERE_PROMPT);
  }else{
   await page.getByRole('button',{name:'Switch station'}).click();
   await page.getByRole('button',{name:'Draft check for selected reading'}).click();
   assert.match(await page.locator('#ns-input').inputValue(),/request exactly CP03ISSM 2017-08-02T20:00/);
   assert.equal(calls.length,0,'Drafting does not call the model');
   assert.equal(traffic.filter(u=>u.startsWith(peer+'/')).length,0);
  }
  await page.locator('#ns-send').click();
  if(extra){
   await page.getByRole('status').filter({hasText:'The peer was not contacted.'}).waitFor();
   assert.equal(await page.locator('.ns-consent').count(),0);
   assert.equal(traffic.filter(u=>u.startsWith(peer+'/')).length,0);
   console.log('PASS: requests containing text beyond the public station and hour are refused before contacting the peer.');
   return;
  }
  const choice=page.locator('.ns-consent button[data-d="'+(allow?'allow':'decline')+'"]');
  await choice.waitFor({timeout:45000});
  const peerTraffic=()=>traffic.filter(u=>u.startsWith(peer+'/'));
  assert.deepEqual(peerTraffic(),[],'No peer traffic before consent');
  if(width){
    await choice.scrollIntoViewIfNeeded();
    assert.ok(await choice.evaluate(e=>{
      const r=e.getBoundingClientRect(); const t=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);return r.left>=0&&r.right<=document.documentElement.clientWidth&&e.contains(t);
    }), 'Peer consent button is completely visible and can be tapped');
    await choice.tap();
  }else await choice.click();
  await page.waitForFunction(()=>document.querySelector('.ns-inputbar')?.dataset.turnActive==='false',{},{timeout:105000});
  const receipts=calls.flatMap(c=>c.messages.filter(m=>m.role==='tool'));
  const sse=(await Promise.all(chunks)).join('\n');
  assert.match(sse,/"tool_calls"/);
  assert.ok(calls.every(c=>c.stream===true));
  if(allow&&noPeerAction){
    assert.ok(peerTraffic().some(x=>x.endsWith('/bridge/action-bridge.html')));
    assert.ok(!peerTraffic().some(x=>x.endsWith('/readings.json')));
    assert.equal(await page.locator('#peer-evidence').isVisible(),false);
    await page.getByRole('status').filter({hasText:'No verified reading came back from the other site.'}).waitFor();
    console.log('PASS: '+side+' distinguishes consent from a verified reading when its peer never calls the tool.');
    return;
  }
  if(allow){
    await page.getByRole('status').filter({hasText:'Verified reading received.'}).waitFor();
    assert.ok(peerTraffic().some(x=>x.endsWith('/bridge/action-bridge.html')));
    assert.ok(peerTraffic().some(x=>x.endsWith('/readings.json')));
    const receipt=receipts.find(m=>/8\.55e-0?9/i.test(m.content)&&m.content.includes(peer));
    assert.ok(receipt,'Expected exact value and peer landing URL in tool response');
    const link=page.getByRole('link',{name:'Open exact reading on peer site'});
    await link.waitFor();
    const destination=new URL(await link.getAttribute('href'));
    assert.equal(destination.origin,peer);
    assert.equal(new URLSearchParams(destination.hash.slice(1)).get('reading'),'CP03ISSM 2017-08-02T20:00');
    assert.match(await page.locator('#peer-proof').innerText(),/New England · 20:00 · 8\.55 nanomoles.*released/);
    const [opened]=await Promise.all([page.waitForEvent('popup'),width?link.tap():link.click()]);
    await opened.locator(side==='chart'?'#selected[data-station=CP03ISSM]':'#readout[data-station=CP03ISSM]').waitFor();
    assert.equal(opened.url(),destination.href);
  } else {
    assert.equal(await page.locator('#peer-evidence').isVisible(),false);
    assert.deepEqual(peerTraffic(),[],'Decline must send zero peer requests');
    assert.ok(receipts.some(m=>m.content.includes('declined')));
  }
  const chat=(await page.locator('#ns-msgs .ns-msg.bot').last().innerText()).trim();
  if(allow) assert.match(chat,/8\.55\s*(?:e[-−]0?9|×\s*10)/i);
  else await page.getByRole('status').filter({hasText:'Peer check declined. The other site was not contacted.'}).waitFor();
  console.log(JSON.stringify({fixture,side,allow,modelRequests:calls.length,peerRequests:peerTraffic().length,chat:fixture?undefined:chat}));
 }catch(e){
  const [p]=ctx.pages(); console.error(await p?.locator('#ns-msgs').innerText({timeout:1200}).catch(()=>'')); console.error(JSON.stringify(calls.map(c=>({tools:c.tools?.map(t=>t.function.name),receipts:c.messages.filter(m=>m.role==='tool')}))).slice(-4000));
  console.error('stream:',(await Promise.allSettled(chunks)).map(x=>x.value?.slice(0,600)));
  throw e;
 } finally{await ctx.close();}
}
(async()=>{
 const a=await serve('chart',8765,tls), b=await serve('reader',8766,tls);
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage'],headless:true});
  const modes=process.argv[2]?[process.argv[2].split(':')]:[['chart','allow'],['chart','deny'],['reader','allow']];
  for(const [side,decision] of modes)await run(browser,side,decision==='allow');
 }finally{await browser?.close();a.close();b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
