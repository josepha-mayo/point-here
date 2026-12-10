const {firefox}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const {serve}=require('./serve.cjs');
const {site}=require('./test-origins.cjs');
const assert=require('node:assert/strict');
(async()=>{
 const server=await serve('chart',8765);let browser;
 try {
  browser=await firefox.launch({headless:true});
  const reference=await browser.newPage({viewport:{width:320,height:785}});
  const shuffled=await browser.newPage({viewport:{width:320,height:785}});
  await shuffled.route('**/readings.json',async route=>{
    const original=await route.fetch();
    const rows=await original.json();
    for(const series of Object.values(rows))series.reverse();
    await route.fulfill({response:original,json:rows});
  });
  for(const p of [reference,shuffled]){
   await p.goto(site.chart);
   await p.locator('#readout').filter({hasText:'Oregon · 20:00'}).waitFor();
  }
  const directionTest=await (async()=>{
   await shuffled.getByRole('button',{name:'Next hour'}).press('Enter');
   const next=await shuffled.locator('#readout').getAttribute('data-time');
   await shuffled.getByRole('button',{name:'Previous hour'}).press('Enter');
   return [next,await shuffled.locator('#readout').getAttribute('data-time')];
  })();
  const paths=async p=>await p.locator('#graphic path').evaluateAll(xs=>xs.map(x=>x.getAttribute('d')));
  const originalPaths=await paths(reference), returnedPaths=await paths(shuffled);
  console.log('Next/back:',directionTest.join(' → '),'same plotted paths:',JSON.stringify(originalPaths)===JSON.stringify(returnedPaths));
  assert.deepEqual(directionTest,['2017-08-02T21:00','2017-08-02T20:00']);
  assert.deepEqual(returnedPaths,originalPaths);
  assert.equal((returnedPaths[0].match(/M/g)||[]).length,2,'The Oregon missing hour must still break its line');
  const input=shuffled.getByLabel('What should your teammate look at?');
  await input.fill('Check the same hour after the rows are reordered?');
  await shuffled.getByRole('button',{name:'Prepare handoff'}).press('Enter');
  const {decode}=await import('../chart/protocol.mjs');
  const q=decode(new URLSearchParams(new URL(await shuffled.getByLabel('Reader link').inputValue()).hash.slice(1)).get('question'));
  assert.equal(q.anchor.time,'2017-08-02T20:00');
  assert.equal(q.anchor.station,'CE02SHSM');
  console.log('PASS: exact reordered paths, genuine gap, chronological keys, and portable anchor');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
