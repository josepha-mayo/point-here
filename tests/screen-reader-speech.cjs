// Real Orca or NVDA, not a browser accessibility snapshot or a virtual screen reader.
const assert=require('node:assert/strict');
const usingNvda=process.argv.includes('--nvda');
const name=usingNvda?'NVDA':'Orca';
const pick=(provided,standard)=>{
 if(provided)return require(provided);
 try{return require('./speech/node_modules/'+standard);}catch(error){
  if(error.code!=='MODULE_NOT_FOUND')throw error;
  return require(standard);
 }
};
const {chromium,firefox}=pick(process.env.PLAYWRIGHT_CORE,'playwright');
const {orca,nvda}=pick(process.env.GUIDEPUP_MODULE,'@guidepup/guidepup');
const speech=usingNvda?nvda:orca;
const engine=usingNvda?chromium:firefox;
const {serve}=require('./serve.cjs');
const hour=/(?:20[: ]00|twenty (?:hundred|zero zero)|8(?::00)?\s*p\.?m\.?)/i;
const oregonValue=/(?:\b22(?:[.,]0)?\b|twenty[ -]two)/i;
const newEnglandValue=/(?:\b8[.,]55\b|eight point five five)/i;

async function hear(check,words){
 const deadline=Date.now()+12000;
 let spoken='';
 while(Date.now()<deadline){
  spoken=(await speech.spokenPhraseLog()).join(' ').replace(/\s+/g,' ');
  if(words.every(word=>word.test(spoken)))return spoken;
  await new Promise(r=>setTimeout(r,250));
 }
 throw new Error(check+' did not speak the expected terms. '+name+' heard: '+spoken);
}
(async()=>{
 const chart=await serve('chart',8765),reader=await serve('reader',8766);
 let browser,started=false;
 try{
  await speech.start();
  started=true;
  console.log(name+' version:',speech.version);
  browser=await engine.launch({headless:false,...(process.env.SPEECH_BROWSER?{executablePath:process.env.SPEECH_BROWSER}:{})});
  const page=await browser.newPage();
  await page.goto('http://localhost:8765/');
  await page.getByLabel('What should your teammate look at?').fill('Can you check the other station at this time?');
  await page.getByRole('button',{name:'Prepare handoff'}).click();
  await page.goto(await page.getByLabel('Reader link').inputValue());
  const open=page.getByRole('button',{name:'Open exact reading'});
  await page.bringToFront();
  await open.focus();
  await speech.clearSpokenPhraseLog();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator(':focus').getAttribute('id'),'selected');
  console.log(name+' on the initial reading:',await hear('Exact reading',[/Oregon/i,hour,oregonValue,/nanomoles/i,/absorbed/i]));
  for(const id of ['prev','next','station']){
   await page.keyboard.press('Tab');
   assert.equal(await page.locator(':focus').getAttribute('id'),id);
  }
  await speech.clearSpokenPhraseLog();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator(':focus').getAttribute('id'),'station');
  console.log(name+' after switching stations:',await hear('Station change',[/New England/i,hour,newEnglandValue,/nanomoles/i,/released/i]));
 }finally{
  try{await browser?.close();}finally{
   try{if(started)await speech.stop();}finally{chart.close();reader.close();}
  }
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
