const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const assert=require('node:assert/strict');
const {serve}=require('./serve.cjs');
const {site,tls}=require('./test-origins.cjs');
(async()=>{
 const servers=await Promise.all([serve('chart',8765,tls),serve('reader',8766,tls)]);
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
  const ctx=await browser.newContext({ignoreHTTPSErrors:!!tls,viewport:{width:320,height:720}});
  const c=await ctx.newPage(), r=await ctx.newPage(); c.setDefaultTimeout(8000);r.setDefaultTimeout(8000);
  const button=(p,name)=>p.getByRole('button',{name,exact:true});
  await c.goto(site.chart+'/');await button(c,'Prepare handoff').waitFor();
  const question=c.getByLabel('What should your teammate look at?');
  async function link(text){
   await question.fill(text);await button(c,'Prepare handoff').click();
   return c.getByLabel('Reader link').inputValue();
  }
  const first=await link('Check Oregon’s CO₂?'), second=await link('A separate review of the same reading.');
  await r.goto(first);await button(r,'Open exact reading').waitFor();
  const draft=r.getByLabel('Your reply on the selected reading');
  await button(r,'Switch station').click();
  await draft.fill('New England releases CO₂ — same hour.');
  await button(r,'Prepare reply link').click();
  await r.goto(second);await r.getByText('A separate review of the same reading.',{exact:true}).waitFor();
  assert.equal(await draft.inputValue(),'','Different questions must not inherit a reply draft.');
  assert.equal(await r.getByRole('link',{name:'Preview reply in chart'}).isVisible(),false);
  await draft.fill('Second review draft.');
  await r.goBack();await r.getByText('Check Oregon’s CO₂?',{exact:true}).waitFor();
  assert.equal(await draft.inputValue(),'New England releases CO₂ — same hour.');
  assert.match(await r.locator('#reply-target').innerText(),/New England · 20:00/);
  assert.equal(await r.getByRole('link',{name:'Preview reply in chart'}).isVisible(),false);
  await r.goForward();await r.getByText('A separate review of the same reading.',{exact:true}).waitFor();
  assert.equal(await draft.inputValue(),'Second review draft.');
  const separate=await browser.newContext({ignoreHTTPSErrors:!!tls});const fresh=await separate.newPage();
  await fresh.goto(first);
  assert.equal(await fresh.getByLabel('Your reply on the selected reading').inputValue(),'');
  await c.goto(site.chart+'/#reply=bogus');
  await c.getByRole('status').filter({hasText:'Invalid share link.'}).waitFor();
  assert.equal(await c.getByRole('link',{name:'Open in reader'}).isVisible(),false);
  assert.equal(await question.inputValue(),'A separate review of the same reading.');
  console.log('PASS: back/forward restores only the matching in-tab reply and target; different and fresh sessions stay blank; invalid chart reply hides stale handoff without deleting question.');
 }finally{await browser?.close();servers.forEach(s=>s.close());}
})().catch(e=>{console.error(e);process.exitCode=1;});
