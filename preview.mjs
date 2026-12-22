import {createServer} from 'node:http'
import {readFileSync,readdirSync,statSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {fileURLToPath} from 'node:url'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const sqlite=new DatabaseSync(':memory:')
for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort()){
  for(const sql of readFileSync('drizzle/'+file,'utf8').split('--> statement-breakpoint'))sqlite.exec(sql)
}
const DB={prepare(sql){
  const stmt=sqlite.prepare(sql)
  return {bind(...args){return {first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)})}}}
}}
const port=Number(process.env.PORT)||48177
createServer(async(req,res)=>{
  try{
    const mtime=statSync('dist/server/index.js').mtimeMs
    const {default:app}=await import('./dist/server/index.js?v='+mtime)
    const chunks=[]
    for await(const b of req)chunks.push(b)
    const request=new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,
      body:chunks.length?Buffer.concat(chunks):undefined})
    const response=await app.fetch(request,{DB})
    res.writeHead(response.status,Object.fromEntries(response.headers))
    res.end(Buffer.from(await response.arrayBuffer()))
  }catch(e){console.error(e.message);res.writeHead(500).end()}
}).listen(port,'127.0.0.1',()=>console.log('CinéBoom http://127.0.0.1:'+port+'/'))
