const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const {serve}=require('./serve.cjs');
const {site}=require('./test-origins.cjs');
(async()=>{
 const a=await serve('chart',8765),b=await serve('reader',8766);let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
  const c=await browser.newPage(),r=await browser.newPage({viewport:{width:320,height:780}});r.setDefaultTimeout(6000);
  const click=(p,name)=>p.getByRole('button',{name,exact:true}).press('Enter');
  const payload=url=>JSON.parse(Buffer.from(new URL(url).hash.split('=')[1],'base64url'));
  await c.goto(site.chart);await click(c,'Load sample question');await click(c,'Prepare handoff');const q=await c.getByLabel('Reader link').inputValue();
  await r.goto(q);await click(r,'Open exact reading');await click(r,'Switch station');
  const draft=r.locator('#draft');
  await draft.fill('New England release at 20:00');
  await click(r,'Next hour');
  assert.match(await r.locator('#selected').innerText(),/21:00/);
  const getReply=async()=>{await click(r,'Prepare reply link');return payload(await r.getByLabel('Chart reply link').inputValue());};
  const preserved=await getReply();
  assert.equal(preserved.anchor.time,process.env.BASELINE==='1'?'2017-08-02T21:00':'2017-08-02T20:00');
  if(process.env.BASELINE==='1'){console.log('Reproduced: an existing 20:00 reply generates a link to 21:00 after browsing nearby.');return;}
  assert.equal(preserved.anchor.station,'CP03ISSM');assert.equal(preserved.original.station,'CE02SHSM');
  assert.match(await r.locator('#reply-target').innerText(),/New England · 20:00/);
  await click(c,'Prepare handoff');const q2=await c.getByLabel('Reader link').inputValue();
  assert.notEqual(q,q2);
  await r.goto(q2);await r.waitForFunction(()=>document.querySelector('#draft').value==='');
  await r.goBack();await r.waitForFunction(()=>document.querySelector('#draft').value==='New England release at 20:00');
  assert.match(await r.locator('#selected').innerText(),/21:00/);assert.equal((await getReply()).anchor.time,'2017-08-02T20:00');
  await draft.evaluate(e=>e.addEventListener('focus',()=>window.firstLabel=document.getElementById(e.getAttribute('aria-describedby')).textContent,{once:true}));
  await click(r,'Use selected reading for reply');
  assert.match(await r.evaluate(()=>window.firstLabel),/New England · 21:00/);
  assert.equal(await draft.evaluate(e=>e===document.activeElement),true);
  assert.equal((await getReply()).anchor.time,'2017-08-02T21:00');
  await draft.fill('');await click(r,'Previous hour');await draft.fill('Fresh at 20:00');assert.equal((await getReply()).anchor.time,'2017-08-02T20:00');
  assert.equal(await r.evaluate(()=>document.documentElement.scrollWidth),320);
  console.log('PASS: 320px keyboard reply keeps its original target across browsing and thread history, retargets explicitly with correct focus description, and restarts cleanly after clearing.');
 }finally{await browser?.close();a.close();b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
