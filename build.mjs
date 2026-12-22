import {readFileSync as read, writeFileSync, mkdirSync, readdirSync, cpSync, existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const types={png:'image/png',webp:'image/webp',bin:'application/octet-stream',woff2:'font/woff2',js:'text/javascript',html:'text/html',css:'text/css',json:'application/json',txt:'text/plain'}
const assets={}
for (const rel of readdirSync('client',{recursive:true,withFileTypes:true})){
  if(!rel.isFile())continue
  const path=(rel.parentPath+'/'+rel.name).replaceAll('\\','/').replace(/^client\//,'')
  const ext=path.split('.').pop()
  if(!types[ext])throw Error('Fichier inattendu '+path)
  const binary=['png','webp','woff2','bin'].includes(ext)
  const type=types[ext]+(binary?'':'; charset=utf-8')
  assets['/'+path]=[type,binary,read('client/'+path,binary?'base64':'utf8')]
}
if(!assets['/index.html']||!assets['/assets/models.bin'])throw Error('Ressources incomplètes')
const bank=read('data/bank.json','utf8')
JSON.parse(bank)
const js=file=>read(file,'utf8').replace(/^import .*?$/gm,'').replace(/^export (?!default)/gm,'')
const code=[
  js('client/engine.js'),js('worker/api.js'),
  'const assets='+JSON.stringify(assets),
  'const bankText='+JSON.stringify(bank),
  js('worker/main.js')
].join('\n')
mkdirSync('dist/server',{recursive:true})
writeFileSync('dist/server/index.js',code)
if(existsSync('.openai/hosting.json')){
  mkdirSync('dist/.openai',{recursive:true})
  cpSync('.openai/hosting.json','dist/.openai/hosting.json')
}
cpSync('drizzle','dist/drizzle',{recursive:true})
console.log('CinéBoom · '+Object.keys(assets).length+' fichiers · '+Math.round(gzipSync(code).length/1024)+' Kio compressés')
