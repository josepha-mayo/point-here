const {nvdaTest:test}=require('@guidepup/playwright');
const {expect}=require('@playwright/test');
const {serve}=require('../serve.cjs');

let chart,reader;
test.beforeAll(async()=>{chart=await serve('chart',8765);reader=await serve('reader',8766);});
test.afterAll(()=>{chart?.close();reader?.close();});

async function hear(nvda,words){
 await expect.poll(async()=>{
  return (await nvda.spokenPhraseLog()).join(' ').replace(/\s+/g,' ');
 },{timeout:18000,message:'Live NVDA speech log'}).toMatch(words);
}
const hour='(?:20[: ]00|twenty (?:hundred|zero zero)|8(?::00)?\\s*p\\.?m\\.?)';
const includes=(...terms)=>new RegExp(terms.map(t=>'(?=.*'+t+')').join(''),'i');
const oregon=includes('Oregon',hour,'(?:22(?:[.,]0)?|twenty[ -]two)','nanomoles','absorbed');
const newEngland=includes('New England',hour,'(?:8[.,]55|eight point five five)','nanomoles','released');

test('reads the exact point and announces the station change',async({page,nvda})=>{
 await page.goto('http://localhost:8765/');
 await page.getByRole('button',{name:'Load sample question'}).click();
 await page.getByRole('button',{name:'Prepare handoff'}).click();
 await page.goto(await page.getByRole('link',{name:'Open in reader'}).getAttribute('href'));
 await nvda.navigateToWebContent();
 await nvda.navigateNextHeadingUntil(/Explore readings/i);
 console.log('NVDA browser control:',await nvda.lastSpokenPhrase());
 await nvda.navigateNextHeadingUntil(/Review thread/i);
 await nvda.navigateNextUntil(/Open exact reading/i);
 await nvda.clearSpokenPhraseLog();
 await nvda.act();
 await expect(page.locator('#selected')).toBeFocused();
 await hear(nvda,oregon);
 console.log('NVDA exact reading:',(await nvda.spokenPhraseLog()).join(' | '));
 for(const id of ['prev','next','station']){
   await nvda.press('Tab');
   await expect(page.locator('#'+id)).toBeFocused();
 }
 await nvda.clearSpokenPhraseLog();
 await nvda.press('Enter');
 await expect(page.locator('#station')).toBeFocused();
 await hear(nvda,newEngland);
 console.log('NVDA station change:',(await nvda.spokenPhraseLog()).join(' | '));
});
