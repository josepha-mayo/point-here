const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_CORE);
const {serve}=require('./serve.cjs');
const {site}=require('./test-origins.cjs');
(async()=>{
const a=await serve('chart',8765),b=await serve('reader',8766);
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:320,height:800}});
 await context.addInitScript(()=>{const calls=[];window.testClipboard=calls;Object.defineProperty(navigator,'clipboard',{value:{writeText(value){return new Promise((resolve,reject)=>calls.push({value,resolve,reject}));}}});});
 const chart=await context.newPage(),reader=await context.newPage();
 await chart.goto(site.chart);
 await chart.locator('#sample').click();await chart.locator('#prepare').click();
 await reader.goto(await chart.locator('#share-url').inputValue());
 await reader.locator('#draft').fill('Same hour, other side.');
 await reader.locator('#prepare').click();
 let staleFailures=[];
 for(const [role,page] of [['chart',chart],['reader',reader]]){
  const btn=page.locator('#copy-link'),input=page.locator('#draft'),status=page.locator('#status'),share=page.locator('#share'),field=page.locator('#share-url');
  // The clipboard permission completes only after the user edits a prepared handoff.
  for(const outcome of ['resolve','reject']){
   if(!(await share.isVisible()))await page.locator('#prepare').click();
   const before=await field.inputValue();
   await btn.press('Enter');
   assert.equal(await page.evaluate(()=>testClipboard.at(-1).value),before);
   await input.fill('Updated evidence after '+outcome);
   await page.evaluate(o=>testClipboard.at(-1)[o](new Error('Denied by test')),outcome);
   const report=await status.textContent();
   if(!/^Draft changed/.test(report)||await input.evaluate(x=>document.activeElement!==x))staleFailures.push(role+' '+outcome+': '+report);
   assert.equal(await share.isVisible(),false);
  }
  await page.locator('#prepare').click();
  await btn.press('Enter');await page.evaluate(()=>testClipboard.at(-1).reject(new Error('Denied by test')));
  assert.match(await status.textContent(),/^Link selected/);
  assert.ok(await field.evaluate(x=>document.activeElement===x));
  assert.equal(await field.evaluate(x=>x.selectionEnd-x.selectionStart),(await field.inputValue()).length);
  await btn.press('Enter');await page.evaluate(()=>testClipboard.at(-1).resolve());assert.equal(await status.textContent(),'Link copied.');
 }
 assert.deepEqual(staleFailures,[]);console.log('PASS: Chart and Reader keep the updated-draft notice and focus after late clipboard success or denial; current-link copy and manual fallback still work.');
}finally{await browser?.close();a.close();b.close();}
})().catch(err=>{console.error(err);process.exitCode=1});
