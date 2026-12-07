const {withGuidepup}=require('@guidepup/playwright');
module.exports=withGuidepup({
 testDir:'.',
 testMatch:'nvda.spec.cjs',
 timeout:120000,
 reporter:'line',
 projects:[{name:'chromium',use:{browserName:'chromium'}}]
});
