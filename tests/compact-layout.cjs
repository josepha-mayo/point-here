const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const {serve}=require('./serve.cjs');
const assert=require('node:assert/strict');
const hosted=process.env.POINT_HERE_HOSTED==='1';
const origins=hosted?['https://point-here-chart.joseph-mayo.chatgpt.site','https://point-here-reader.joseph-mayo.chatgpt.site']:['http://localhost:8765','http://localhost:8766'];
(async()=>{
 const servers=hosted?[]:[await serve('chart',8765),await serve('reader',8766)];
 let browser;
 try{
  const proxy=process.env.HTTPS_PROXY||process.env.https_proxy;
  browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage'],...(hosted&&proxy?{proxy:{server:proxy,bypass:'localhost,127.0.0.1'}}:{}),headless:true});
  const tested=await Promise.allSettled(origins.map(async (origin,i)=>{
   const context=await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:390,height:850},deviceScaleFactor:1,ignoreHTTPSErrors:hosted});
   try{
    await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    const tab=await context.newPage();
    await tab.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await tab.locator('summary').filter({hasText:'Open Web agent'}).tap();
    await tab.locator('#ns-key').waitFor();
    await tab.getByText('Advanced settings (optional)',{exact:true}).tap();
    const issues=[];
    for(const width of [430,390,360,320]){
      await tab.setViewportSize({width,height:850});
      await tab.locator('#ns-router').scrollIntoViewIfNeeded();
      const check=await tab.evaluate(()=>{
       const viewport=document.documentElement.clientWidth, doc=document.documentElement.scrollWidth;
       const widgets=['#ns-input','#ns-send','#ns-key','#ns-router','#ns-model','#ns-apply','#draft-peer-check','#ns-connect-otari','#ns-connect-openrouter','.ns-devtoggle'];
       const outside=widgets.filter(k=>{
        const element=document.querySelector(k);
        if(!element){if(k.startsWith('#ns-connect-'))return false;return true;}
        const r=element.getBoundingClientRect();
        let boundLeft=0,boundRight=viewport;
        for(let parent=element.parentElement;parent;parent=parent.parentElement){
          if(!['clip','hidden','auto','scroll'].includes(getComputedStyle(parent).overflowX))continue;
          const box=parent.getBoundingClientRect();
          boundLeft=Math.max(boundLeft,box.left+parent.clientLeft);
          boundRight=Math.min(boundRight,box.left+parent.clientLeft+parent.clientWidth);
        }
        return r.left<boundLeft-1||r.right>boundRight+1||r.width===0;
       });
       const shiftedAnchors=[...document.querySelectorAll('main *')].filter(e=>e.getBoundingClientRect().right>viewport+2).slice(0,10).map(e=>[e.tagName,e.id||e.className.baseVal||e.className,Math.round(e.getBoundingClientRect().right)]);
       const key=document.querySelector('#ns-key');
       const field=getComputedStyle(key);
       return {viewport,doc,outside,shiftedAnchors,foreground:field.color,background:field.backgroundColor,placeholder:getComputedStyle(key,'::placeholder').color};
      });
      if(check.viewport!==width||check.doc>width||check.outside.length)issues.push({width,...check});
      if(!hosted&&width===320){
       const luminosity=color=>{
        const channels=color.match(/\d+/g).slice(0,3).map(Number).map(n=>n/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4);
        return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
       };
       const contrast=(a,b)=>{const [dark,light]=[luminosity(a),luminosity(b)].sort((x,y)=>x-y);return (light+.05)/(dark+.05);};
       assert.ok(contrast(check.foreground,check.background)>=4.5);
       assert.ok(contrast(check.placeholder,check.background)>=4.5);
      }
      if(width===320&&process.env.POINT_HERE_CAPTURE)await tab.screenshot({path:process.env.POINT_HERE_CAPTURE+'-'+i+'.png'});
    }
    if(issues.length)console.log(JSON.stringify({origin,issues}));
    assert.deepEqual(issues,[]);
    await tab.getByRole('button',{name:'Developer'}).tap();
    await tab.locator('.ns-dev').waitFor({state:'visible'});
    const trace=await tab.locator('.ns-dev').boundingBox();
    assert.ok(trace.x>=0&&trace.x+trace.width<=320,'trace fits without sideways scrolling');
    console.log(JSON.stringify({origin,issues,developerTraceAt320:true}));
   }finally{await context.close();}
  }));
  for(const r of tested)if(r.status==='rejected'){console.error(r.reason);process.exitCode=1;}
 }finally{await browser?.close();await Promise.all(servers.map(s=>new Promise(done=>s.close(done))));}
})().catch(e=>{console.error(e);process.exitCode=1;});
