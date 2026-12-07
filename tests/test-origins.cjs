const {readFileSync}=require('node:fs');
if(Boolean(process.env.POINT_HERE_TEST_KEY)!==Boolean(process.env.POINT_HERE_TEST_CERT))throw Error('Supply both a local test TLS key and certificate.');
const tls=process.env.POINT_HERE_TEST_KEY?{
 key:readFileSync(process.env.POINT_HERE_TEST_KEY),cert:readFileSync(process.env.POINT_HERE_TEST_CERT)
}:undefined;
const scheme=tls?'https':'http';
module.exports={tls,site:{chart:scheme+'://localhost:8765',reader:scheme+'://localhost:8766'}};
