const { createServer }=require('node:http');
const { createServer:createHttps }=require('node:https');
const { readFile }=require('node:fs/promises');
const { resolve,sep,extname }=require('node:path');
const mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json'};
async function serve(dir,port,{key,cert}={}){const root=resolve(process.env.POINT_HERE_SITE_ROOT||resolve(__dirname,'..'),dir);const handler=async(req,res)=>{const path=new URL(req.url,'http://localhost').pathname;
try{const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root+sep))return res.writeHead(404).end();
const data=await readFile(file);res.writeHead(200,{'content-type':mime[extname(file)]??'application/octet-stream','access-control-allow-origin':'*'});res.end(data);
}catch{res.writeHead(404).end();}};const s=key&&cert?createHttps({key,cert},handler):createServer(handler);await new Promise(resolve=>s.listen(port,resolve));return s;}
module.exports={serve};
