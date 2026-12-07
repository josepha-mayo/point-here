const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const assert=require('node:assert/strict');
const {serve}=require('./serve.cjs');
const hosted=process.env.POINT_HERE_HOSTED==='1';
const sites=hosted?{chart:'https://point-here-chart.joseph-mayo.chatgpt.site',reader:'https://point-here-reader.joseph-mayo.chatgpt.site'}:
 {chart:'http://localhost:8765',reader:'http://localhost:8766'};
(async()=>{
 const servers=hosted?[]:[await serve('chart',8765),await serve('reader',8766)];
 const proxy=process.env.HTTPS_PROXY||process.env.https_proxy;
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage'],...(hosted&&proxy?{proxy:{server:proxy}}:{})});
  for(const [side,origin] of Object.entries(sites)){
   const context=await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:320,height:750},ignoreHTTPSErrors:hosted});
   const page=await context.newPage();
   let unstall; const stalled=new Promise(resolve=>{unstall=resolve});
   let fail=false;
   await context.route(origin+'/readings.json',async route=>{
    if(new URL(route.request().frame().url()).origin!==origin)return route.continue();
    await stalled;
    return fail?route.fulfill({status:503,body:'Test-only failure'}):route.continue();
   });
   await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
   const controls=side==='chart'?['#prev','#next','#station','#prepare','#sample']:['#prev','#next','#station'];
   const heading=page.locator(side==='chart'?'#readout[data-station]':'#selected[data-station]');
   const click=page.locator(side==='chart'?'#prepare':'#station');
   if(hosted){
    assert.equal(await click.isEnabled(),true,'The live control presents as available before data load');
    await click.tap();
    assert.equal(await heading.count(),0);
    assert.equal(await page.locator('#share').isVisible(),false);
    console.log('Reproduced live early tap that is silently ignored: '+side);
    unstall();
    await heading.waitFor();
   }else{
    for(const selector of controls)assert.equal(await page.locator(selector).isEnabled(),false);
    await page.getByRole('status').filter({hasText:'Loading the readings'}).waitFor();
    if(side==='chart')await page.locator('#draft').fill('Keep this text while the data loads.');
    unstall();
    await heading.waitFor();
    for(const selector of controls)assert.equal(await page.locator(selector).isEnabled(),true);
    if(side==='chart'){
     await page.locator('#prepare').tap();
     await page.getByRole('link',{name:'Open in reader'}).waitFor();
     assert.equal(await page.locator('#draft').inputValue(),'Keep this text while the data loads.');
    }else{
     await page.locator('#station').tap();
     assert.equal(await heading.getAttribute('data-station'),'CP03ISSM');
    }
    fail=true;
    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByRole('status').filter({hasText:'The readings could not load.'}).waitFor();
    for(const selector of controls)assert.equal(await page.locator(selector).isEnabled(),false);
    console.log('PASS '+side+': honest loading and failure, controls activate with data, early chart drafts preserved.');
   }
   await context.close();
  }
 }finally{await browser?.close();for(const server of servers)server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
