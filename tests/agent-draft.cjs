const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const assert=require('node:assert/strict');
const {serve}=require('./serve.cjs');
const {tls,site}=require('./test-origins.cjs');
const hosted=process.env.POINT_HERE_HOSTED==='1';
const urls=hosted?{chart:'https://point-here-chart.joseph-mayo.chatgpt.site',reader:'https://point-here-reader.joseph-mayo.chatgpt.site'}:site;
(async()=>{
 const servers=hosted?[]:[await serve('chart',8765,tls),await serve('reader',8766,tls)];
 let browser;
 try{
  const proxy=process.env.HTTPS_PROXY||process.env.https_proxy;
  browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage'],...(hosted&&proxy?{proxy:{server:proxy,bypass:'localhost,127.0.0.1'}}:{}),headless:true});
  const cases=await Promise.allSettled(Object.entries(urls).map(async ([side,origin])=>{
   const ctx=await browser.newContext({ignoreHTTPSErrors:hosted||!!tls,viewport:{width:430,height:960}});
   try{
    const page=await ctx.newPage();
    const external=[]; await ctx.route('**/*',r=>{
      if(new URL(r.request().url()).origin===origin)return r.continue();
      external.push(new URL(r.request().url()).origin);return r.abort();
    });
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await page.locator('summary').filter({hasText:'Open Web agent'}).click();
    const input=page.locator('#ns-input'), draft=page.getByRole('button',{name:'Draft check for selected reading'});
    await draft.waitFor(); await page.locator('#ns-key').waitFor();
    assert.equal(await page.locator('#ns-key').getAttribute('type'),'password');
    assert.equal(await page.locator('#ns-key').inputValue(),'');
    const providers=await page.locator('[data-ns-provider]').allTextContents();
    assert.ok(providers.some(p=>p.includes('Groq')));
    await page.getByText('Advanced settings (optional)',{exact:true}).click();
    assert.ok(await page.locator('#ns-router').isVisible());assert.ok(await page.locator('#ns-model').isVisible());
    await draft.press('Enter');
    assert.match(await input.inputValue(),/request exactly CE02SHSM 2017-08-02T20:00/);
    await page.getByRole('button',{name:'Switch station'}).click();
    await draft.press('Enter');
    assert.match(await input.inputValue(),/request exactly CP03ISSM 2017-08-02T20:00/);
    const custom=await input.inputValue()+' My unsent wording';
    await input.fill(custom);
    await draft.press('Enter');
    assert.equal(await input.inputValue(),custom,'a modified draft must not be replaced');
    await page.getByRole('status').filter({hasText:'Your existing draft was kept'}).waitFor();
    assert.equal(await page.locator(':focus').getAttribute('id'),'ns-input');
    await input.fill('');
    await draft.press('Enter');
    await page.getByRole('status').filter({hasText:'Draft ready. Set up a model'}).waitFor();
    assert.deepEqual(external,[],'Opening settings and drafting must make no provider or peer request');
    process.stdout.write(JSON.stringify({side,hosted,providers:providers.map(p=>p.trim()),retainedDraft:true,requestsOutsideSite:external.length})+'\n');
   }finally{await ctx.close();}
  }));
  for(const [i,r] of cases.entries())if(r.status==='rejected'){console.error(Object.keys(urls)[i],r.reason);process.exitCode=1;}
 }finally{await browser?.close();await Promise.all(servers.map(s=>new Promise(done=>s.close(done))));}
})().catch(e=>{console.error(e);process.exitCode=1;});
