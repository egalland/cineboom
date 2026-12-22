import {catalog} from '../client/engine.js'
import {endpoint,storage} from './api.js'

// Le constructeur fournit bankText et assets au module déployé.
let bankCache
export default {
  async fetch(request,env){
    const path=new URL(request.url).pathname
    if(path==='/api/game'){
      bankCache??=catalog(JSON.parse(bankText))
      return endpoint(request,storage(env.DB),bankCache)
    }
    const route=path==='/'?'/index.html':path
    const bank=route==='/bank.json'
    if(!['GET','HEAD'].includes(request.method)||(!bank&&!Object.hasOwn(assets,route)))return new Response('Introuvable',{status:404})
    const [mime,binary,value]=bank?['application/json; charset=utf-8',false,bankText]:assets[route]
    const headers={
      'Content-Type':mime,'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
      'Cache-Control':binary||route.startsWith('/vendor/')?'public, max-age=86400':'no-cache'
    }
    return new Response(request.method==='HEAD'?null:binary?Uint8Array.from(atob(value),v=>v.charCodeAt(0)):value,{headers})
  }
}
