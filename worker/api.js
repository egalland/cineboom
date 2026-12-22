import {GameError, createGame, enter, advance, command, project} from '../client/engine.js'

const ttl=6*60*60*1000
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function freshCode(){
  return Array.from(crypto.getRandomValues(new Uint8Array(5)),n=>alphabet[n%32]).join('')
}
function dto(bank,code,row,id,t,revision,known){
  if(known===revision)return {same:true,now:t,revision}
  const out=project(row.game,bank,id,t)
  out.code=code
  out.revision=revision
  out.players=out.players.map(p=>({...p,offline:!p.left&&t-row.members[p.id]?.seen>27000}))
  return out
}
export function storage(db){
  return {
    load:code=>db.prepare('SELECT revision,payload,expires FROM rooms WHERE code=?').bind(code).first(),
    add:async(code,row,t)=>{
      const result=await db.prepare('INSERT OR IGNORE INTO rooms(code,revision,payload,expires) VALUES(?,1,?,?)').bind(code,JSON.stringify(row),t+ttl).run()
      return result.meta.changes===1
    },
    put:async(code,row,t,rev)=>{
      const result=await db.prepare('UPDATE rooms SET revision=revision+1, payload=?, expires=? WHERE code=? AND revision=?')
        .bind(JSON.stringify(row),t+ttl,code,rev).run()
      return result.meta.changes===1
    },
    drop:async(code,rev)=>{
      const result=await db.prepare('DELETE FROM rooms WHERE code=? AND revision=?').bind(code,rev).run()
      return result.meta.changes===1
    },
    sweep:async t=>db.prepare('DELETE FROM rooms WHERE code IN (SELECT code FROM rooms WHERE expires<=? LIMIT 100)').bind(t).run()
  }
}
function tokenOwner(row,token){
  for(const [id,m] of Object.entries(row.members))if(m.token===token)return Number(id)
  return 0
}

export async function online(db,bank,input,clock=Date.now){
  const token=input?.token
  if(typeof token!=='string'||!/^[a-f0-9]{32}$/.test(token))throw new GameError('Identifiant de session invalide.',403)
  const {action,profile}=input
  if(action==='create'){
    const game=createGame(input.options)
    const who=enter(game,profile)
    const now=clock()
    const row={game,members:{[who]:{token,seen:now}}}
    await db.sweep(now)
    for(let i=0;i<5;i++){
      const code=freshCode()
      if(await db.add(code,row,now))return dto(bank,code,row,who,clock(),1)
    }
    throw new GameError('Salle indisponible. Réessaie.',503)
  }
  const code=input.code
  if(typeof code!=='string'||!/^[A-Z2-9]{5}$/.test(code))throw new GameError('Entre les cinq caractères du code.')
  // Révision atomique : une seule réponse par tour, y compris si deux onglets jouent à la fois.
  for(let attempt=0;attempt<6;attempt++){
    const current=await db.load(code)
    const now=clock()
    if(!current||current.expires<=now)throw new GameError('Salle introuvable ou expirée.',404)
    const row=JSON.parse(current.payload)
    const s=row.game,rev=current.revision
    let id=tokenOwner(row,token)
    let change=false
    if(!id&&action==='join'){
      id=enter(s,profile)
      row.members[id]={token,seen:now}
      change=true
    }
    if(!id)throw new GameError('Tu n’es plus dans la salle.',403)
    if(now-row.members[id].seen>=11000){row.members[id].seen=now;change=true}
    if(now-row.members[s.host].seen>46000&&s.host!==id){s.host=id;change=true}
    const advanced=advance(s,now,bank)
    change=change||advanced
    if((!advanced||action==='leave')&&action!=='sync'&&action!=='join'){
      command(s,bank,id,input,now)
      change=true
      if(action==='leave')delete row.members[id]
      if(action==='kick')delete row.members[input.member]
    }
    if(!change)return dto(bank,code,row,id,now,rev,input.revision)
    if(!s.host){
      if(await db.drop(code,rev))return {departed:true}
      continue
    }
    if(await db.put(code,row,now,rev)){
      if(!row.members[id])return {departed:true}
      return dto(bank,code,row,id,clock(),rev+1)
    }
  }
  throw new GameError('La salle se met à jour. Réessaie.',409)
}

export async function endpoint(request,db,bank){
  const respond=(body,status=200)=>Response.json(body,{status,headers:{
    'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'
  }})
  if(request.method!=='POST'||!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return respond({error:'Requête invalide.'},400)
  const origin=request.headers.get('origin')
  if(origin&&origin!==new URL(request.url).origin)return respond({error:'Origine inattendue.'},403)
  if(Number(request.headers.get('content-length'))>2048)return respond({error:'Message trop long.'},413)
  let data
  try{
    const reader=request.body.getReader(), chunks=[]
    let size=0
    for(;;){
      const {done,value}=await reader.read()
      if(done)break
      size+=value.byteLength
      if(size>2048){await reader.cancel();return respond({error:'Message trop long.'},413)}
      chunks.push(value)
    }
    data=JSON.parse(await new Blob(chunks).text())
  }catch{return respond({error:'Message illisible.'},400)}
  try{return respond(await online(db,bank,data))}
  catch(err){
    if(err instanceof GameError)return respond({error:err.message},err.status)
    return respond({error:'Connexion interrompue. Réessaie dans un instant.'},503)
  }
}
