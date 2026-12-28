const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),zlib=require('node:zlib');
const addr=process.argv[2],port=Number(process.argv[3]||8091);
if(!/^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(addr))throw Error('Supply a private LAN IPv4 address');
const files=new Map();
for(const name of ['index.html','game.js']){
 const data=fs.readFileSync(path.resolve(__dirname,'../web',name));
 files.set('/'+name,{data,zip:zlib.gzipSync(data,{level:4}),type:name.endsWith('.js')?'text/javascript':'text/html'});
}
http.createServer((req,res)=>{
 const url=req.url.split('?')[0],item=files.get(url==='/'?'/index.html':url);
 if(!item||!['GET','HEAD'].includes(req.method))return res.writeHead(404).end();
 const compressed=/\bgzip\b/i.test(req.headers['accept-encoding']||'');
 const data=compressed?item.zip:item.data;
 if(compressed)res.setHeader('Content-Encoding','gzip');
 res.writeHead(200,{'Content-Type':item.type+'; charset=utf-8','Content-Length':data.length,'Vary':'Accept-Encoding','Cache-Control':'no-store'});
 res.end(req.method==='HEAD'?undefined:data)
}).listen(port,addr,()=>console.log('http://'+addr+':'+port+'/'));
