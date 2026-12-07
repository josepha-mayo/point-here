const { chromium }=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const {serve}=require('./serve.cjs');
const assert=require('node:assert/strict');
const {tls,site}=require('./test-origins.cjs');
(async()=>{
 const a=await serve('chart',8765,tls), b=await serve('reader',8766,tls);let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage'],headless:true});
  const chart=await browser.newContext({ignoreHTTPSErrors:!!tls,viewport:{width:1280,height:850}}), reader=await browser.newContext({ignoreHTTPSErrors:!!tls,viewport:{width:390,height:820}}), returned=await browser.newContext({ignoreHTTPSErrors:!!tls});
  const c=await chart.newPage(), rr=await reader.newPage(), back=await returned.newPage();
  [c,rr,back].forEach(p=>{p.setDefaultTimeout(7000);p.on('pageerror',e=>console.error('PAGE',p.url(),e.message));});
  await c.goto(site.chart+'/');await c.locator('#readout').filter({hasText:'Oregon · 20:00'}).waitFor();
  const input=c.getByLabel('What should your teammate look at?');
  const calls=[];
  c.on('request',r=>calls.push(r.url()));
  await input.fill('Keep this draft');
  await c.getByRole('button',{name:'Load sample question'}).click();
  assert.equal(await input.inputValue(),'Keep this draft');
  await input.fill('');
  await c.getByRole('button',{name:'Switch station'}).click();
  await c.getByRole('button',{name:'Load sample question'}).click();
  assert.equal(await input.inputValue(),'Can you check New England at the same hour?');
  assert.equal(await c.locator('#readout').getAttribute('data-station'),'CE02SHSM');
  assert.equal(await c.getByRole('link',{name:'Open in reader'}).isVisible(),false);
  assert.equal(calls.filter(u=>!u.startsWith(site.chart+'/')).length,0);
  console.log('PASS: sample pins Oregon without overwriting a draft, preparing a link, or contacting another site.');
  await c.getByRole('button',{name:'Prepare handoff'}).click();const handoff=await c.getByLabel('Reader link').inputValue();
  assert.equal(new URL(handoff).origin,site.reader);
  await rr.goto(handoff);await rr.getByRole('button',{name:'Open exact reading'}).waitFor();
  await rr.getByRole('button',{name:'Open exact reading'}).press('Enter');
  assert.equal(await rr.locator(':focus').getAttribute('id'),'selected');
  assert.match(await rr.locator('#selected').ariaSnapshot(),/heading "Oregon · 20:00"\s+\[level=3\]/);
  assert.equal(await rr.locator('#reading-live').textContent(),'');
  const ax=await reader.newCDPSession(rr);
  await ax.send('Accessibility.enable');
  const {root:{nodeId}}=await ax.send('DOM.getDocument');
  const {nodeId:headingId}=await ax.send('DOM.querySelector',{nodeId,selector:'#selected'});
  const {nodes}=await ax.send('Accessibility.getPartialAXTree',{nodeId:headingId,fetchRelatives:false});
  assert.match(nodes[0].description.value,/nanomoles per square metre per second.*absorbed/i);
  assert.match(await rr.locator('#value').innerText(),/absorbed/);
  for(const id of ['prev','next','station']){await rr.keyboard.press('Tab');assert.equal(await rr.locator(':focus').getAttribute('id'),id);}
  await rr.keyboard.press('Enter');
  assert.match(await rr.locator('#selected').innerText(),/New England · 20:00/);
  assert.match(await rr.locator('#value').innerText(),/released/);
  assert.match(await rr.locator('#reading-live').textContent(),/New England · 20:00.*8\.55 nanomoles.*released/);
  assert.equal(await rr.locator(':focus').getAttribute('id'),'station');
  await rr.getByRole('button',{name:'Next hour'}).press('Enter');
  assert.equal(await rr.locator(':focus').getAttribute('id'),'next');
  assert.match(await rr.locator('#selected').innerText(),/New England · 21:00/);
  await rr.getByRole('button',{name:'Previous hour'}).press('Enter');
  assert.match(await rr.locator('#reply-target').innerText(),/New England · 20:00/);
  assert.equal(await rr.evaluate(()=>document.documentElement.scrollWidth),390);
  await rr.getByLabel('Your reply on the selected reading').fill('New England shows release at the same hour.');
  await rr.getByRole('button',{name:'Prepare reply link'}).press('Enter');const reply=await rr.getByLabel('Chart reply link').inputValue();
  await back.goto(reply);await back.getByRole('heading',{name:'Reply received'}).waitFor();
  assert.match(await back.locator('#received').innerText(),/Original: Oregon · 20:00[\s\S]*Reply points to: New England · 20:00/);
  assert.equal(await back.locator('#readout').getAttribute('data-station'),'CP03ISSM');
  if(process.env.POINT_HERE_SCREENSHOTS){await c.screenshot({path:'/tmp/point-here-chart.png'});await rr.screenshot({path:'/tmp/point-here-reader.png'});await back.screenshot({path:'/tmp/point-here-reply.png'});}
  console.log('PASS: desktop chart → fresh mobile-width keyboard reader → fresh chart; original and reply pin different stations; no horizontal page overflow.');
  const u=new URL(handoff), p=JSON.parse(Buffer.from(u.hash.split('=')[1],'base64url'));p.anchor.revision='sha256:unknown';u.hash='question='+Buffer.from(JSON.stringify(p)).toString('base64url');
  await rr.goto(u.origin+'/');await rr.goto(u.href);await rr.getByRole('status').filter({hasText:/does not have that data revision/}).waitFor();
  assert.equal(await rr.getByRole('button',{name:'Open exact reading'}).isVisible(),false);
  assert.notEqual(await rr.evaluate(()=>document.activeElement.id),'selected');
  console.log('PASS: wrong data revision cannot open or move focus.');
  const native=await c.evaluate(async peer=>{
   const {ActionBridgeClient}=await import('/runtime/action-transport.js');
   const bridge=new ActionBridgeClient(peer+'/bridge/action-bridge.html','Point Here Reader');
   await bridge.connect();try{
    const catalog=await bridge.request('catalog');
    const result=await bridge.request('execute',{name:'resolve_exact_reading',args:{station:'CP03ISSM',time:'2017-08-02T20:00'},requestId:'test-exact'});
    const invalid=await bridge.request('execute',{name:'resolve_exact_reading',args:{station:'CP03ISSM',time:'2017-08-02T99:00'},requestId:'test-missing'});
    let draftRejected=false;try{await bridge.request('execute',{name:'resolve_exact_reading',args:{station:'CP03ISSM',time:'2017-08-02T20:00',draft:'not allowed'},requestId:'test-extra'});}catch{draftRejected=true;}
    return {catalog,result,invalid,draftRejected};
   }finally{bridge.dispose();}
  },site.reader);
  assert.equal(native.catalog.length,1);
  assert.equal(native.catalog[0].effect,'read');
  assert.equal(native.result.status,'exact');
  assert.equal(Number(native.result.value),8.55e-9);
  assert.equal(native.invalid.status,'no-exact-reading');
  assert.ok(native.draftRejected);
  await rr.goto(native.result.landing);
  await rr.locator('#selected').filter({hasText:'New England · 20:00'}).waitFor();
  console.log('PASS: organizer ActionBridge reads the exact observation from the second origin, rejects extra draft data, and returns a working landing link. No model invoked.');

 } finally {await browser?.close();a.close();b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
