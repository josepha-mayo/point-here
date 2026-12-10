const assert=require('node:assert/strict');
const {firefox}=require(process.env.PLAYWRIGHT_CORE);
const {serve}=require('./serve.cjs');
const {site}=require('./test-origins.cjs');
const {readFileSync}=require('node:fs');
(async()=>{
 const {revision}=await import('../protocol.mjs');
 const servers=[await serve('chart',8765),await serve('reader',8766)];
 let browser;
 try {
  browser=await firefox.launch({timeout:13000,headless:true});
  const context=await browser.newContext({viewport:{width:320,height:800}});
  const pages={}, errors=[];
  for(const side of ['chart','reader']){
   const page=pages[side]=await context.newPage();page.setDefaultTimeout(5000);
   page.on('pageerror',e=>errors.push(side+': '+e.message));
   const stock=readFileSync(side+'/readings.json','utf8'),bad=JSON.parse(stock);
   if(side==='chart')bad.CP03ISSM.push(null);
   else bad['2017-08-02T00:00']=null;
   let requests=0;
   await page.route(site[side]+'/readings.json',async route=>{
    if(++requests===1)await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(bad)});
    else await route.continue();
   });
   let hash='#'+new URLSearchParams({reading:'CP03ISSM 2017-08-02T09:00',revision});
   await page.goto(site[side]+hash);
   const recovery=page.locator('#retry-readings');
   if(process.env.BASELINE){
    await page.waitForTimeout(500);
    assert.equal(await recovery.isVisible(),false);
    assert.match(await page.locator('#data-load-status').textContent(),/Loading the readings/);
    continue;
   }
   await recovery.waitFor({state:'visible'});
   await recovery.press('Enter');
   const readout=page.locator(side==='reader'?'#value':'#readout');
   await readout.getByText(/2\.25/).or(readout.filter({hasText:/2\.25/})).first().waitFor();
   assert.equal(requests,2);
   await page.locator('#station').press('Enter');
   assert.match(await page.locator('#status').textContent(),/exact reading/);
   assert.match(await readout.textContent(),/2\.25.*releas/i);
   if(side==='reader')assert.equal(await page.locator('tr[data-time="2017-08-02T09:00"]').getByText('No reading').count(),1);
  }
  if(process.env.BASELINE){assert.equal(errors.length,2);console.log('BASELINE: both published handlers throw and leave Retry hidden after malformed HTTP 200. '+errors.join('; '));return;}
  const c=pages.chart,r=pages.reader;
  await c.locator('#sample').press('Enter');await c.locator('#prepare').press('Enter');
  await r.goto(await c.locator('#share-url').inputValue());
  await r.locator('#jump').press('Enter');assert.match(await r.locator('#value').textContent(),/-22\.0.*absorbed/);
  await r.locator('#station').press('Enter');assert.match(await r.locator('#value').textContent(),/8\.55.*released/);
  await r.locator('#draft').fill('Same hour, opposite flux.');await r.locator('#prepare').press('Enter');
  await c.goto(await r.locator('#share-url').inputValue());
  await c.locator('#received').getByRole('heading').waitFor();
  assert.match(await c.locator('#received').textContent(),/Original: Oregon · 20:00.*-22\.0.*Reply points to: New England · 20:00.*8\.55/);
  assert.deepEqual(errors,[]);
  console.log('PASS: both malformed HTTP 200 bodies show Retry; keyboard retry restores the exact data, preserves the real 09:00 gap and completes the two-way handoff.');
 }finally{await browser?.close();for(const s of servers)s.close();}
})().catch(err=>{console.error(err);process.exitCode=1});
